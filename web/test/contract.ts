import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';
import { expect, it, describe } from 'vitest';
import type { DataRepo } from '../lib/data';
import { ApiError } from '../lib/rules';

// Os schemas vêm do próprio contrato, não de cópia: se o contrato mudar, o teste percebe.
const CONTRACT = parse(readFileSync(join(process.cwd(), '../contracts/team-dashboard.yaml'), 'utf8'));
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ ...CONTRACT, $id: 'contract' }, 'contract');
const check = (name: string, value: unknown) => {
  const validate = ajv.getSchema(`contract#/components/schemas/${name}`);
  if (!validate) throw new Error(`schema ${name} não existe`);
  const ok = validate(value);
  expect(ok, `${name}: ${ajv.errorsText(validate.errors)}`).toBe(true);
};

const WEEK = '2027-03-01'; // segunda-feira fora dos dados da fixture, para não depender da data real
const FIRST_OUT_OF_FIXTURE_MONDAY = WEEK;

export function contractSuite(label: string, make: () => DataRepo, currentWeek: string) {
  describe(`contrato: ${label}`, () => {
    it('membros e projetos seguem o schema', async () => {
      const repo = make();
      const members = await repo.members();
      expect(members).toHaveLength(7);
      members.forEach((m) => check('Member', m));
      const projects = await repo.projects();
      projects.forEach((p) => check('Project', p));
    });

    it('entrega: N semanas, da mais antiga para a mais nova', async () => {
      const weeks = await make().delivery(4);
      expect(weeks).toHaveLength(4);
      weeks.forEach((w) => check('DeliveryWeek', w));
      expect(weeks[3]?.weekStart).toBe(currentWeek);
      expect([...weeks].map((w) => w.weekStart).sort()).toEqual(weeks.map((w) => w.weekStart));
    });

    it('capacidade da semana atual: um registro por membro', async () => {
      const cap = await make().capacity(currentWeek);
      expect(cap).toHaveLength(7);
      cap.forEach((c) => check('Capacity', c));
    });

    it('data que não é segunda-feira é recusada com 422', async () => {
      await expect(make().capacity('2027-03-02')).rejects.toMatchObject({ status: 422 });
    });

    it('alocação: grava, devolve o schema e preserva disponibilidade', async () => {
      const repo = make();
      const saved = await repo.setAllocations('mem_006', WEEK, [{ projectId: 'prj_001', hours: 12 }, { projectId: 'prj_003', hours: 4 }]);
      check('Capacity', saved);
      expect(saved.availableHours).toBe(40);
      const read = (await repo.capacity(WEEK)).find((c) => c.memberId === 'mem_006');
      expect(read?.allocations).toEqual([{ projectId: 'prj_001', hours: 12 }, { projectId: 'prj_003', hours: 4 }]);
    });

    it('alocação acima da disponibilidade é aceita', async () => {
      const saved = await make().setAllocations('mem_005', WEEK, [{ projectId: 'prj_002', hours: 55 }]);
      expect(saved.allocations[0]?.hours).toBe(55);
    });

    it('projeto repetido, projeto inexistente e membro inexistente são erros tipados', async () => {
      const repo = make();
      await expect(repo.setAllocations('mem_006', WEEK, [{ projectId: 'prj_001', hours: 1 }, { projectId: 'prj_001', hours: 2 }]))
        .rejects.toMatchObject({ status: 422, code: 'duplicate_project' });
      await expect(repo.setAllocations('mem_006', WEEK, [{ projectId: 'prj_999', hours: 1 }]))
        .rejects.toMatchObject({ status: 422, code: 'unknown_project' });
      await expect(repo.setAllocations('mem_999', WEEK, [])).rejects.toMatchObject({ status: 404 });
      await expect(repo.setAllocations('mem_006', WEEK, [{ projectId: 'prj_001', hours: 61 }])).rejects.toBeInstanceOf(ApiError);
    });

    it('1:1: criar, anotar e concluir ação; ids de ação vêm do servidor', async () => {
      const repo = make();
      const created = await repo.createOneOnOne({ memberId: 'mem_007', date: '2027-03-01', notes: 'Teste de contrato' });
      check('OneOnOne', created);
      expect(created.id).toMatch(/^ooo_/);
      const withItem = await repo.patchOneOnOne(created.id, { actionItems: [{ text: 'Revisar guia', done: false }] });
      check('OneOnOne', withItem);
      const itemId = withItem.actionItems[0]?.id ?? '';
      expect(itemId).toMatch(/^act_/);
      const done = await repo.patchOneOnOne(created.id, { actionItems: [{ id: itemId, text: 'Revisar guia', done: true }] });
      expect(done.actionItems[0]?.done).toBe(true);
      expect(done.notes).toBe('Teste de contrato');
    });

    it('1:1 com membro inexistente ou id inexistente responde 404', async () => {
      const repo = make();
      await expect(repo.createOneOnOne({ memberId: 'mem_999', date: '2027-03-01' })).rejects.toMatchObject({ status: 404 });
      await expect(repo.patchOneOnOne('ooo_nao_existe', { notes: 'x' })).rejects.toMatchObject({ status: 404 });
    });

    it('contexto: semana atual vinda do servidor, em formato de segunda-feira', async () => {
      const ctx = await make().context();
      expect(ctx).toEqual({ currentWeek });
    });

    it('1:1 com regras da API: patch vazio, texto vazio, notas longas, ids repetidos e data inválida', async () => {
      const repo = make();
      const created = await repo.createOneOnOne({ memberId: 'mem_003', date: '2027-03-01' });
      await expect(repo.patchOneOnOne(created.id, {})).rejects.toMatchObject({ status: 422, code: 'validation_failed' });
      await expect(repo.patchOneOnOne(created.id, { actionItems: [{ text: '', done: false }] })).rejects.toMatchObject({ status: 422, code: 'validation_failed' });
      await expect(repo.patchOneOnOne(created.id, { notes: 'x'.repeat(4001) })).rejects.toMatchObject({ status: 422, code: 'validation_failed' });
      await expect(repo.patchOneOnOne(created.id, { actionItems: [{ id: 'a', text: 'x', done: false }, { id: 'a', text: 'y', done: false }] }))
        .rejects.toMatchObject({ status: 422, code: 'duplicate_action_item' });
      await expect(repo.createOneOnOne({ memberId: 'mem_003', date: '2027-02-30' })).rejects.toMatchObject({ status: 422, code: 'validation_failed' });
      await expect(repo.createOneOnOne({ memberId: 'mem_003', date: '2027-03-01', notes: 'x'.repeat(4001) })).rejects.toMatchObject({ status: 422 });
    });

    it('entrega: semanas fora do intervalo 4..26 são recusadas', async () => {
      await expect(make().delivery(3)).rejects.toMatchObject({ status: 422, code: 'invalid_weeks' });
      await expect(make().delivery(27)).rejects.toMatchObject({ status: 422, code: 'invalid_weeks' });
    });

    it('1:1s de um membro vêm do mais recente para o mais antigo', async () => {
      const list = await make().oneOnOnes('mem_001');
      list.forEach((o) => check('OneOnOne', o));
      const dates = list.map((o) => o.date);
      expect([...dates].sort().reverse()).toEqual(dates);
    });
  });
}

export { FIRST_OUT_OF_FIXTURE_MONDAY };
