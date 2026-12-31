import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { MongoClient } from 'mongodb';
import { setup, teardown } from './helpers.js';

let app: FastifyInstance;
let client: MongoClient;
let ctx: Awaited<ReturnType<typeof setup>>;

beforeAll(async () => {
  ctx = await setup();
  app = ctx.app;
  client = ctx.client;
});
afterAll(async () => teardown(ctx));

const PROBLEM = /application\/problem\+json/;

describe('leitura', () => {
  it('lista membros e projetos', async () => {
    const m = await app.inject({ method: 'GET', url: '/api/members' });
    expect(m.statusCode).toBe(200);
    expect(m.json()).toHaveLength(7);
    expect(m.json()[0]).toMatchObject({ id: 'mem_001', name: 'Ana Prado', weeklyHours: 40 });
    const p = await app.inject({ method: 'GET', url: '/api/projects' });
    expect(p.json()).toHaveLength(4);
  });

  it('entrega: últimas N semanas em ordem crescente, terminando na semana atual', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/metrics/delivery?weeks=4' });
    const weeks = r.json().map((w: { weekStart: string }) => w.weekStart);
    expect(weeks).toHaveLength(4);
    expect(weeks).toEqual([...weeks].sort());
    expect(weeks[3]).toBe('2026-12-21');
  });

  it('entrega: weeks fora do intervalo gera 422 problem+json', async () => {
    for (const q of ['weeks=3', 'weeks=27', 'weeks=abc', 'weeks=4.5']) {
      const r = await app.inject({ method: 'GET', url: `/api/metrics/delivery?${q}` });
      expect(r.statusCode).toBe(422);
      expect(r.headers['content-type']).toMatch(PROBLEM);
      expect(r.json()).toMatchObject({ status: 422, code: 'invalid_weeks' });
    }
  });

  it('capacidade: todo membro aparece na semana, mesmo sem registro', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/capacity?weekStart=2026-12-21' });
    expect(r.json()).toHaveLength(7);
    const dias = r.json().find((c: { memberId: string }) => c.memberId === 'mem_004');
    expect(dias.availableHours).toBe(0);
    const sem = await app.inject({ method: 'GET', url: '/api/capacity?weekStart=2027-02-01' });
    expect(sem.json()[0]).toEqual({ memberId: 'mem_001', weekStart: '2027-02-01', availableHours: 40, allocations: [] });
  });

  it('capacidade: data que não é segunda gera 422', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/capacity?weekStart=2026-12-22' });
    expect(r.statusCode).toBe(422);
    expect(r.json().errors.weekStart).toEqual(['weekStart deve ser uma segunda-feira']);
  });

  it('capacidade: data impossível é rejeitada', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/capacity?weekStart=2026-02-30' });
    expect(r.statusCode).toBe(422);
  });

  it('operador na query não vira filtro; memberId repetido é recusado', async () => {
    // Operador escrito na chave vira um nome de parâmetro desconhecido: é ignorado, não vira filtro.
    const r = await app.inject({ method: 'GET', url: '/api/one-on-ones?memberId[$ne]=x' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toHaveLength(14);
    const r2 = await app.inject({ method: 'GET', url: '/api/one-on-ones?memberId=a&memberId=b' });
    expect(r2.statusCode).toBe(422);
  });
});

describe('alocações', () => {
  it('substitui alocações atomicamente e preserva a disponibilidade da semana', async () => {
    const r = await app.inject({
      method: 'PUT',
      url: '/api/capacity/mem_004/2026-12-21',
      payload: { allocations: [{ projectId: 'prj_001', hours: 10 }] },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ memberId: 'mem_004', weekStart: '2026-12-21', availableHours: 0, allocations: [{ projectId: 'prj_001', hours: 10 }] });
  });

  it('aceita alocação acima da disponibilidade (a interface sinaliza)', async () => {
    const r = await app.inject({
      method: 'PUT',
      url: '/api/capacity/mem_001/2027-01-11',
      payload: { allocations: [{ projectId: 'prj_001', hours: 50 }] },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().availableHours).toBe(40);
  });

  it('recusa projeto repetido na mesma lista', async () => {
    const r = await app.inject({
      method: 'PUT',
      url: '/api/capacity/mem_001/2027-01-11',
      payload: { allocations: [{ projectId: 'prj_001', hours: 1 }, { projectId: 'prj_001', hours: 2 }] },
    });
    expect(r.statusCode).toBe(422);
    expect(r.json().code).toBe('duplicate_project');
  });

  it('recusa projeto inexistente e campos extras', async () => {
    const a = await app.inject({ method: 'PUT', url: '/api/capacity/mem_001/2027-01-11', payload: { allocations: [{ projectId: 'prj_999', hours: 1 }] } });
    expect(a.json().code).toBe('unknown_project');
    const b = await app.inject({ method: 'PUT', url: '/api/capacity/mem_001/2027-01-11', payload: { allocations: [], extra: 1 } });
    expect(b.statusCode).toBe(422);
  });

  it('valida horas e segunda-feira', async () => {
    const h = await app.inject({ method: 'PUT', url: '/api/capacity/mem_001/2027-01-11', payload: { allocations: [{ projectId: 'prj_001', hours: 61 }] } });
    expect(h.statusCode).toBe(422);
    const s = await app.inject({ method: 'PUT', url: '/api/capacity/mem_001/2027-01-12', payload: { allocations: [] } });
    expect(s.statusCode).toBe(422);
  });

  it('membro inexistente gera 404', async () => {
    const r = await app.inject({ method: 'PUT', url: '/api/capacity/mem_999/2027-01-11', payload: { allocations: [] } });
    expect(r.statusCode).toBe(404);
    expect(r.headers['content-type']).toMatch(PROBLEM);
  });
});

describe('1:1s', () => {
  let created: { id: string };

  it('cria 1:1 com id gerado pelo servidor', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/one-on-ones', payload: { memberId: 'mem_002', date: '2026-12-22', notes: 'Pauta nova' } });
    expect(r.statusCode).toBe(201);
    created = r.json();
    expect(created.id).toMatch(/^ooo_[0-9a-f]{12}$/);
    expect(created.actionItems).toEqual([]);
  });

  it('cria 1:1 com campos extras é recusado', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/one-on-ones', payload: { memberId: 'mem_002', date: '2026-12-22', id: 'x' } });
    expect(r.statusCode).toBe(422);
  });

  it('membro inexistente ao criar 1:1 gera 404', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/one-on-ones', payload: { memberId: 'mem_999', date: '2026-12-22' } });
    expect(r.statusCode).toBe(404);
  });

  it('PATCH: ação sem id recebe um id do servidor; campos ausentes ficam', async () => {
    const r = await app.inject({
      method: 'PATCH',
      url: `/api/one-on-ones/${created.id}`,
      payload: { actionItems: [{ text: 'Mandar material', done: false }] },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.notes).toBe('Pauta nova');
    expect(body.actionItems[0].id).toMatch(/^act_/);
    expect(body.actionItems[0]).toMatchObject({ text: 'Mandar material', done: false });
  });

  it('PATCH: marcar ação como feita sem repetir os outros campos', async () => {
    const list = (await app.inject({ method: 'GET', url: '/api/one-on-ones?memberId=mem_002' })).json();
    const one = list.find((o: { id: string }) => o.id === created.id);
    const itemId = one.actionItems[0].id;
    const r = await app.inject({ method: 'PATCH', url: `/api/one-on-ones/${created.id}`, payload: { actionItems: [{ id: itemId, text: 'Mandar material', done: true }] } });
    expect(r.json().actionItems[0].done).toBe(true);
  });

  it('PATCH: ids de itens repetidos são recusados; corpo vazio também', async () => {
    const dup = await app.inject({ method: 'PATCH', url: `/api/one-on-ones/${created.id}`, payload: { actionItems: [{ id: 'a', text: 'x', done: false }, { id: 'a', text: 'y', done: false }] } });
    expect(dup.json().code).toBe('duplicate_action_item');
    const empty = await app.inject({ method: 'PATCH', url: `/api/one-on-ones/${created.id}`, payload: {} });
    expect(empty.statusCode).toBe(422);
  });

  it('PATCH de 1:1 inexistente gera 404', async () => {
    const r = await app.inject({ method: 'PATCH', url: '/api/one-on-ones/ooo_nao_existe', payload: { notes: 'x' } });
    expect(r.statusCode).toBe(404);
  });

  it('lista mais recentes primeiro', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/one-on-ones?memberId=mem_001' });
    const dates = r.json().map((o: { date: string }) => o.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

describe('erros', () => {
  it('rota desconhecida responde problem+json', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/nada' });
    expect(r.statusCode).toBe(404);
    expect(r.headers['content-type']).toMatch(PROBLEM);
  });

  it('JSON malformado responde 400 em problem+json', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/one-on-ones', headers: { 'content-type': 'application/json' }, payload: '{' });
    expect(r.statusCode).toBe(400);
    expect(r.json().status).toBe(400);
  });

  it('health responde ok com o banco', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health' });
    expect(r.json()).toEqual({ status: 'ok' });
  });
});

describe('contexto e seed', () => {
  it('GET /context devolve a semana atual da fixture', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/context' });
    expect(r.json()).toEqual({ currentWeek: '2026-12-21' });
  });

  it('seed só semeia banco vazio: edições sobrevivem a novo seed', async () => {
    const { seedIfEmpty, loadFixture } = await import('../src/seed.js');
    const { FIXTURE } = await import('./helpers.js');
    const changed = await app.inject({ method: 'PUT', url: '/api/capacity/mem_001/2027-01-18', payload: { allocations: [{ projectId: 'prj_001', hours: 7 }] } });
    expect(changed.statusCode).toBe(200);
    expect(await seedIfEmpty(client.db(ctx.dbName), loadFixture(FIXTURE))).toBe(false);
    const again = await app.inject({ method: 'GET', url: '/api/capacity?weekStart=2027-01-18' });
    expect(again.json().find((c: { memberId: string }) => c.memberId === 'mem_001').allocations).toEqual([{ projectId: 'prj_001', hours: 7 }]);
  });

  it('banco semeado sem contexto ganha o contexto sem tocar nos dados', async () => {
    const { seedIfEmpty, loadFixture } = await import('../src/seed.js');
    const { FIXTURE } = await import('./helpers.js');
    await client.db(ctx.dbName).collection('meta').deleteMany({});
    expect(await seedIfEmpty(client.db(ctx.dbName), loadFixture(FIXTURE))).toBe(false);
    const r = await app.inject({ method: 'GET', url: '/api/context' });
    expect(r.json()).toEqual({ currentWeek: '2026-12-21' });
    const again = await app.inject({ method: 'GET', url: '/api/capacity?weekStart=2027-01-18' });
    expect(again.json().find((c: { memberId: string }) => c.memberId === 'mem_001').allocations).toEqual([{ projectId: 'prj_001', hours: 7 }]);
  });

  it('reset explícito restaura a fixture', async () => {
    const { resetAndSeed, loadFixture } = await import('../src/seed.js');
    const { FIXTURE } = await import('./helpers.js');
    await resetAndSeed(client.db(ctx.dbName), loadFixture(FIXTURE));
    const r = await app.inject({ method: 'GET', url: '/api/capacity?weekStart=2027-01-18' });
    expect(r.json().find((c: { memberId: string }) => c.memberId === 'mem_001').allocations).toEqual([]);
  });
});

describe('segurança', () => {
  it('operadores do MongoDB no lugar de texto são recusados', async () => {
    const calls = [
      { method: 'GET', url: '/api/one-on-ones?memberId[$ne]=x&memberId=a&memberId=b' },
      { method: 'POST', url: '/api/one-on-ones', payload: { memberId: { $ne: null }, date: '2026-12-21' } },
      { method: 'PUT', url: '/api/capacity/mem_001/2026-12-21', payload: { allocations: [{ projectId: { $gt: '' }, hours: 1 }] } },
      { method: 'PATCH', url: '/api/one-on-ones/x', payload: { notes: { $set: 'x' } } },
      { method: 'PATCH', url: '/api/one-on-ones/x', payload: { notes: 'a', $where: 'sleep(1000)' } },
    ] as const;
    for (const c of calls) expect((await app.inject(c as never)).statusCode, JSON.stringify(c)).toBe(422);
  });
  it('escrita vinda de outro site é recusada', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/one-on-ones', headers: { origin: 'https://outro.example' }, payload: { memberId: 'mem_001', date: '2026-12-21' } });
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject({ code: 'origin_not_allowed' });
  });
});
