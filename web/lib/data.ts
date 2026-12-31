// Uma interface, dois adaptadores. `mock` roda em memória com as mesmas regras da API;
// `http` fala com o backend real. A escolha é feita no build (NEXT_PUBLIC_DATA).
import fixture from './generated/fixture.json';
import {
  ApiError, assertAllocations, assertCreateOneOnOne, assertPatchOneOnOne, assertWeekStart, assertWeeks, type ItemInput,
} from './rules';
import type { Allocation, Capacity, DeliveryWeek, Member, OneOnOne, Project } from './types';

export interface DataRepo {
  context(): Promise<{ currentWeek: string }>;
  members(): Promise<Member[]>;
  projects(): Promise<Project[]>;
  delivery(weeks: number): Promise<DeliveryWeek[]>;
  capacity(weekStart: string): Promise<Capacity[]>;
  setAllocations(memberId: string, weekStart: string, allocations: Allocation[]): Promise<Capacity>;
  oneOnOnes(memberId?: string): Promise<OneOnOne[]>;
  createOneOnOne(input: { memberId: string; date: string; notes?: string }): Promise<OneOnOne>;
  patchOneOnOne(id: string, patch: { notes?: string; actionItems?: ItemInput[] }): Promise<OneOnOne>;
}

export const DATA_MODE: 'mock' | 'http' = process.env.NEXT_PUBLIC_DATA === 'http' ? 'http' : 'mock';

let counter = 0;
const newId = (prefix: string) => `${prefix}_${(Date.now() + counter++).toString(16).slice(-8)}`;

export class MockRepo implements DataRepo {
  private m = structuredClone(fixture.members) as Member[];
  private p = structuredClone(fixture.projects) as Project[];
  private d = structuredClone(fixture.delivery) as DeliveryWeek[];
  private cap = new Map<string, Capacity>(fixture.capacity.map((c): [string, Capacity] => [`${c.memberId}|${c.weekStart}`, structuredClone(c) as Capacity]));
  private oo = structuredClone(fixture.oneOnOnes) as OneOnOne[];

  async context() { return { currentWeek: fixture.currentWeek }; }
  async members() { return structuredClone(this.m); }
  async projects() { return structuredClone(this.p); }

  async delivery(weeks: number) {
    assertWeeks(weeks);
    return structuredClone(this.d.slice(-weeks));
  }

  async capacity(weekStart: string): Promise<Capacity[]> {
    assertWeekStart(weekStart);
    // Igual à API: sem registro na semana, vale weeklyHours e nenhuma alocação.
    return this.m.map((m): Capacity => {
      const stored = this.cap.get(`${m.id}|${weekStart}`);
      return structuredClone(stored ?? { memberId: m.id, weekStart, availableHours: m.weeklyHours, allocations: [] });
    });
  }

  async setAllocations(memberId: string, weekStart: string, allocations: Allocation[]) {
    assertWeekStart(weekStart);
    const member = this.m.find((x) => x.id === memberId);
    if (!member) throw new ApiError(404, 'unknown_member', 'Membro não encontrado.');
    assertAllocations(allocations, new Set(this.p.map((x) => x.id)));
    const key = `${memberId}|${weekStart}`;
    // Como na API: a disponibilidade já gravada na semana é preservada.
    const next: Capacity = {
      memberId, weekStart, availableHours: this.cap.get(key)?.availableHours ?? member.weeklyHours, allocations: structuredClone(allocations),
    };
    this.cap.set(key, next);
    return structuredClone(next);
  }

  async oneOnOnes(memberId?: string) {
    const list = memberId === undefined ? this.oo : this.oo.filter((o) => o.memberId === memberId);
    return structuredClone(list).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  async createOneOnOne(input: { memberId: string; date: string; notes?: string }) {
    assertCreateOneOnOne(input);
    if (!this.m.some((x) => x.id === input.memberId)) throw new ApiError(404, 'unknown_member', 'Membro não encontrado.');
    const o: OneOnOne = { id: newId('ooo'), memberId: input.memberId, date: input.date, notes: input.notes ?? '', actionItems: [] };
    this.oo.push(o);
    return structuredClone(o);
  }

  async patchOneOnOne(id: string, patch: { notes?: string; actionItems?: ItemInput[] }) {
    assertPatchOneOnOne(patch);
    const o = this.oo.find((x) => x.id === id);
    if (!o) throw new ApiError(404, 'unknown_one_on_one', 'Registro de 1:1 não encontrado.');
    if (patch.notes !== undefined) o.notes = patch.notes;
    if (patch.actionItems !== undefined) o.actionItems = patch.actionItems.map((i) => ({ id: i.id ?? newId('act'), text: i.text, done: i.done }));
    return structuredClone(o);
  }
}

export class HttpRepo implements DataRepo {
  constructor(private readonly base: string) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { code?: string; title?: string; errors?: Record<string, string[]> };
      throw new ApiError(res.status, p.code ?? 'http_error', p.title ?? 'Erro', p.errors);
    }
    return (await res.json()) as T;
  }

  context = () => this.call<{ currentWeek: string }>('GET', '/context');
  members = () => this.call<Member[]>('GET', '/members');
  projects = () => this.call<Project[]>('GET', '/projects');
  delivery = (weeks: number) => this.call<DeliveryWeek[]>('GET', `/metrics/delivery?weeks=${weeks}`);
  capacity = (weekStart: string) => this.call<Capacity[]>('GET', `/capacity?weekStart=${encodeURIComponent(weekStart)}`);
  setAllocations = (memberId: string, weekStart: string, allocations: Allocation[]) =>
    this.call<Capacity>('PUT', `/capacity/${encodeURIComponent(memberId)}/${weekStart}`, { allocations });
  oneOnOnes = (memberId?: string) =>
    this.call<OneOnOne[]>('GET', memberId === undefined ? '/one-on-ones' : `/one-on-ones?memberId=${encodeURIComponent(memberId)}`);
  createOneOnOne = (input: { memberId: string; date: string; notes?: string }) => this.call<OneOnOne>('POST', '/one-on-ones', input);
  patchOneOnOne = (id: string, patch: { notes?: string; actionItems?: ItemInput[] }) =>
    this.call<OneOnOne>('PATCH', `/one-on-ones/${encodeURIComponent(id)}`, patch);
}

let repo: DataRepo | undefined;
// Uma instância por aba: o mock guarda o estado em memória enquanto a página não recarrega.
export function getRepo(): DataRepo {
  if (!repo) {
    repo = DATA_MODE === 'http' ? new HttpRepo(process.env.NEXT_PUBLIC_API_BASE ?? 'http://127.0.0.1:4730/api') : new MockRepo();
  }
  return repo;
}
