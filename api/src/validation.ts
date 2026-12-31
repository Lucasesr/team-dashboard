import { z } from 'zod';
import { unprocessable } from './errors.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Aceita só datas reais no calendário (rejeita 2026-02-30).
export function isIsoDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const isMonday = (s: string) => new Date(`${s}T00:00:00Z`).getUTCDay() === 1;

export const dateSchema = z.string().refine(isIsoDate, 'use a data no formato AAAA-MM-DD');
export const weekStartSchema = dateSchema.refine(isMonday, 'weekStart deve ser uma segunda-feira');

const id = z.string().min(1).max(64);

export const allocationsBody = z
  .object({
    allocations: z
      .array(z.object({ projectId: id, hours: z.number().finite().min(0).max(60) }).strict())
      .max(50),
  })
  .strict();

export const oneOnOneCreateBody = z
  .object({
    memberId: id,
    date: dateSchema,
    notes: z.string().max(4000).optional(),
  })
  .strict();

export const oneOnOnePatchBody = z
  .object({
    notes: z.string().max(4000).optional(),
    actionItems: z
      .array(z.object({ id: id.optional(), text: z.string().min(1).max(500), done: z.boolean() }).strict())
      .max(50)
      .optional(),
  })
  .strict()
  .refine((o) => o.notes !== undefined || o.actionItems !== undefined, 'envie ao menos um campo');

// Converte erros do zod no bloco `errors` do problem+json, agrupado por campo.
export function parseOr422<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const errors: Record<string, string[]> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join('.') || 'body';
    (errors[key] ??= []).push(issue.message);
  }
  throw unprocessable('validation_failed', 'Há campos inválidos na requisição.', errors);
}

export function parseWeeks(raw: unknown): number {
  if (raw === undefined) return 12;
  const n = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < 4 || n > 26) {
    throw unprocessable('invalid_weeks', 'weeks deve ser um inteiro entre 4 e 26.', { weeks: ['intervalo 4..26'] });
  }
  return n;
}

// Parâmetros de query chegam como string ou lista; listas e objetos são recusados antes do banco.
export function queryString(raw: unknown, name: string): string | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 64) {
    throw unprocessable('invalid_query', `${name} inválido.`, { [name]: ['informe um único valor de texto'] });
  }
  return raw;
}

export function requireWeek(raw: unknown): string {
  const s = queryString(raw, 'weekStart');
  if (s === undefined) throw unprocessable('invalid_query', 'weekStart é obrigatório.', { weekStart: ['obrigatório'] });
  const r = weekStartSchema.safeParse(s);
  if (!r.success) throw unprocessable('invalid_week', 'weekStart inválido.', { weekStart: r.error.issues.map((i) => i.message) });
  return s;
}

export function assertNoDuplicateProjects(allocations: { projectId: string }[]): void {
  const seen = new Set<string>();
  for (const a of allocations) {
    if (seen.has(a.projectId)) {
      throw unprocessable('duplicate_project', 'Cada projeto pode aparecer uma vez por semana.', {
        allocations: [`projeto repetido: ${a.projectId}`],
      });
    }
    seen.add(a.projectId);
  }
}

export function assertUniqueActionIds(items: { id?: string | undefined }[]): void {
  const seen = new Set<string>();
  for (const i of items) {
    if (i.id === undefined) continue;
    if (seen.has(i.id)) throw unprocessable('duplicate_action_item', 'ids de itens repetidos.', { actionItems: [`id repetido: ${i.id}`] });
    seen.add(i.id);
  }
}
