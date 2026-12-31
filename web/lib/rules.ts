// Regras de entrada compartilhadas pelo adaptador mock. Espelham as regras da API (zod + validação de negócio),
// com os mesmos códigos de erro, para que a suíte de contrato valide os dois lados.
import type { Allocation } from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly errors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const isMonday = (s: string) => new Date(`${s}T00:00:00Z`).getUTCDay() === 1;

const invalid = (code: string, field: string, msg: string) =>
  new ApiError(422, code, 'Dados inválidos', { [field]: [msg] });

export function assertWeekStart(s: string): void {
  if (!isIsoDate(s)) throw invalid('invalid_week', 'weekStart', 'use a data no formato AAAA-MM-DD');
  if (!isMonday(s)) throw invalid('invalid_week', 'weekStart', 'weekStart deve ser uma segunda-feira');
}

export function assertWeeks(n: number): void {
  if (!Number.isInteger(n) || n < 4 || n > 26) throw invalid('invalid_weeks', 'weeks', 'intervalo 4..26');
}

export function assertAllocations(allocations: Allocation[], projectIds: Set<string>): void {
  if (allocations.length > 50) throw invalid('validation_failed', 'allocations', 'no máximo 50 alocações');
  const seen = new Set<string>();
  for (const a of allocations) {
    if (!Number.isFinite(a.hours) || a.hours < 0 || a.hours > 60) throw invalid('validation_failed', 'allocations', 'horas entre 0 e 60');
    if (seen.has(a.projectId)) throw new ApiError(422, 'duplicate_project', 'Cada projeto pode aparecer uma vez por semana.');
    seen.add(a.projectId);
    if (!projectIds.has(a.projectId)) throw new ApiError(422, 'unknown_project', 'Há projeto inexistente na alocação.');
  }
}

export function assertNotes(notes: string | undefined): void {
  if (notes !== undefined && notes.length > 4000) throw invalid('validation_failed', 'notes', 'no máximo 4000 caracteres');
}

export function assertCreateOneOnOne(input: { memberId: string; date: string; notes?: string | undefined }): void {
  if (typeof input.memberId !== 'string' || input.memberId.length === 0 || input.memberId.length > 64) {
    throw invalid('validation_failed', 'memberId', 'informe a pessoa');
  }
  if (!isIsoDate(input.date)) throw invalid('validation_failed', 'date', 'use AAAA-MM-DD');
  assertNotes(input.notes);
}

export type ItemInput = { id?: string | undefined; text: string; done: boolean };

export function assertPatchOneOnOne(patch: { notes?: string | undefined; actionItems?: ItemInput[] | undefined }): void {
  if (patch.notes === undefined && patch.actionItems === undefined) throw invalid('validation_failed', 'body', 'envie ao menos um campo');
  assertNotes(patch.notes);
  if (patch.actionItems === undefined) return;
  if (patch.actionItems.length > 50) throw invalid('validation_failed', 'actionItems', 'no máximo 50 itens');
  const seen = new Set<string>();
  for (const i of patch.actionItems) {
    if (typeof i.text !== 'string' || i.text.length === 0) throw invalid('validation_failed', 'actionItems', 'o texto do item não pode ficar vazio');
    if (i.text.length > 500) throw invalid('validation_failed', 'actionItems', 'no máximo 500 caracteres por item');
    if (typeof i.done !== 'boolean') throw invalid('validation_failed', 'actionItems', 'done deve ser verdadeiro ou falso');
    if (i.id !== undefined) {
      if (i.id.length === 0 || i.id.length > 64) throw invalid('validation_failed', 'actionItems', 'id inválido');
      if (seen.has(i.id)) throw new ApiError(422, 'duplicate_action_item', 'ids de itens repetidos.');
      seen.add(i.id);
    }
  }
}
