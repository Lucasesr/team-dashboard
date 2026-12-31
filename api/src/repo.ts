import { randomBytes } from 'node:crypto';
import type { Db, Document } from 'mongodb';
import { notFound, unprocessable } from './errors.js';
import { assertNoDuplicateProjects, assertUniqueActionIds } from './validation.js';

// Formatos de saída = schemas de contracts/team-dashboard.yaml.
export interface Member { id: string; name: string; role: string; level: string; weeklyHours: number }
export interface Project { id: string; name: string; status: string }
export interface DeliveryWeek {
  weekStart: string; itemsDone: number; leadTimeDaysMedian: number; deployments: number; changeFailureRate: number;
}
export interface Allocation { projectId: string; hours: number }
export interface Capacity { memberId: string; weekStart: string; availableHours: number; allocations: Allocation[] }
export interface ActionItem { id: string; text: string; done: boolean }
export interface OneOnOne { id: string; memberId: string; date: string; notes: string; actionItems: ActionItem[] }
export interface ActionItemInput { id?: string | undefined; text: string; done: boolean }

export interface Repo {
  context(): Promise<{ currentWeek: string }>;
  listMembers(): Promise<Member[]>;
  listProjects(): Promise<Project[]>;
  getDelivery(weeks: number): Promise<DeliveryWeek[]>;
  listCapacity(weekStart: string): Promise<Capacity[]>;
  setAllocations(memberId: string, weekStart: string, allocations: Allocation[]): Promise<Capacity>;
  listOneOnOnes(memberId?: string): Promise<OneOnOne[]>;
  createOneOnOne(input: { memberId: string; date: string; notes?: string }): Promise<OneOnOne>;
  updateOneOnOne(id: string, patch: { notes?: string; actionItems?: ActionItemInput[] }): Promise<OneOnOne>;
  ping(): Promise<void>;
}

// Ids gerados pelo servidor: aleatórios e curtos, nunca vindos do cliente.
const newId = (prefix: string) => `${prefix}_${randomBytes(6).toString('hex')}`;

// No banco o id fica em _id; estas funções convertem nos dois sentidos.
const toDto = <T>(d: { _id: string } & Record<string, unknown>, idKey: 'id' | 'weekStart' = 'id'): T => {
  const { _id, ...rest } = d;
  return (idKey === 'id' ? { id: _id, ...rest } : { weekStart: _id, ...rest }) as T;
};

export class MongoRepo implements Repo {
  constructor(private readonly db: Db) {}

  private members = () => this.db.collection('members');
  private projects = () => this.db.collection('projects');
  private delivery = () => this.db.collection('delivery');
  private capacity = () => this.db.collection('capacity');
  private oneOnOnes = () => this.db.collection('oneOnOnes');

  async ping(): Promise<void> {
    await this.db.command({ ping: 1 });
  }

  async context(): Promise<{ currentWeek: string }> {
    const doc = await this.db.collection('meta').findOne({ _id: 'context' } as Document);
    if (!doc) throw new Error('contexto ausente: banco não semeado');
    return { currentWeek: doc['currentWeek'] as string };
  }

  async listMembers(): Promise<Member[]> {
    const docs = await this.members().find({}).sort({ _id: 1 }).toArray();
    return docs.map((d) => toDto<Member>(d as never));
  }

  async listProjects(): Promise<Project[]> {
    const docs = await this.projects().find({}).sort({ _id: 1 }).toArray();
    return docs.map((d) => toDto<Project>(d as never));
  }

  async getDelivery(weeks: number): Promise<DeliveryWeek[]> {
    // Últimas N semanas, devolvidas da mais antiga para a mais nova.
    const docs = await this.delivery().find({}).sort({ _id: -1 }).limit(weeks).toArray();
    return docs.map((d) => toDto<DeliveryWeek>(d as never, 'weekStart')).reverse();
  }

  async listCapacity(weekStart: string): Promise<Capacity[]> {
    const [members, caps] = await Promise.all([this.listMembers(), this.capacity().find({ weekStart }).toArray()]);
    const byMember = new Map(caps.map((c) => [c['memberId'] as string, c]));
    // Todo membro aparece na semana; sem registro, vale a jornada padrão e nenhuma alocação.
    return members.map((m) => {
      const c = byMember.get(m.id);
      return c
        ? { memberId: c['memberId'] as string, weekStart, availableHours: c['availableHours'] as number, allocations: c['allocations'] as Allocation[] }
        : { memberId: m.id, weekStart, availableHours: m.weeklyHours, allocations: [] };
    });
  }

  async setAllocations(memberId: string, weekStart: string, allocations: Allocation[]): Promise<Capacity> {
    assertNoDuplicateProjects(allocations);
    const member = await this.members().findOne({ _id: memberId } as Document);
    if (!member) throw notFound('unknown_member', 'Membro não encontrado.');

    const projectIds = [...new Set(allocations.map((a) => a.projectId))];
    if (projectIds.length > 0) {
      const found = await this.projects().countDocuments({ _id: { $in: projectIds } } as Document);
      if (found !== projectIds.length) throw unprocessable('unknown_project', 'Há projeto inexistente na alocação.');
    }

    // Uma operação atômica: cria a semana se faltar e substitui as alocações.
    // $setOnInsert preserva a disponibilidade já gravada numa semana existente.
    const filter = { memberId, weekStart };
    const update = {
      $set: { allocations },
      $setOnInsert: { _id: `${memberId}:${weekStart}`, availableHours: member['weeklyHours'] },
    };
    let doc;
    try {
      doc = await this.capacity().findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after' });
    } catch (e) {
      // Dois upserts simultâneos na mesma semana podem bater no índice único; uma nova tentativa resolve.
      if ((e as { code?: number }).code !== 11000) throw e;
      doc = await this.capacity().findOneAndUpdate(filter, update, { returnDocument: 'after' });
    }
    if (!doc) throw new Error('upsert de capacidade não retornou documento');
    return { memberId, weekStart, availableHours: doc['availableHours'] as number, allocations: doc['allocations'] as Allocation[] };
  }

  async listOneOnOnes(memberId?: string): Promise<OneOnOne[]> {
    // memberId já chega validado como string; o filtro é sempre um valor literal, nunca um operador.
    const filter: Document = memberId === undefined ? {} : { memberId };
    const docs = await this.oneOnOnes().find(filter).sort({ date: -1, _id: -1 }).toArray();
    return docs.map((d) => toDto<OneOnOne>(d as never));
  }

  async createOneOnOne(input: { memberId: string; date: string; notes?: string }): Promise<OneOnOne> {
    const member = await this.members().findOne({ _id: input.memberId } as Document);
    if (!member) throw notFound('unknown_member', 'Membro não encontrado.');
    const doc = { _id: newId('ooo'), memberId: input.memberId, date: input.date, notes: input.notes ?? '', actionItems: [] };
    await this.oneOnOnes().insertOne(doc as Document);
    return toDto<OneOnOne>(doc as never);
  }

  async updateOneOnOne(id: string, patch: { notes?: string; actionItems?: ActionItemInput[] }): Promise<OneOnOne> {
    const $set: Document = {};
    if (patch.notes !== undefined) $set['notes'] = patch.notes;
    if (patch.actionItems !== undefined) {
      assertUniqueActionIds(patch.actionItems);
      // Itens sem id recebem um novo; itens com id mantêm o id informado.
      $set['actionItems'] = patch.actionItems.map((i) => ({ id: i.id ?? newId('act'), text: i.text, done: i.done }));
    }
    // Uma só operação no documento: o 1:1 inteiro muda ou nada muda.
    const doc = await this.oneOnOnes().findOneAndUpdate({ _id: id } as Document, { $set }, { returnDocument: 'after' });
    if (!doc) throw notFound('unknown_one_on_one', 'Registro de 1:1 não encontrado.');
    return toDto<OneOnOne>(doc as never);
  }
}
