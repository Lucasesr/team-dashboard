// Erros no formato application/problem+json (RFC 9457). Uma única classe, para que
// o handler de erros do Fastify saiba o que é esperado e o que é falha interna.
export class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
    readonly errors?: Record<string, string[]>,
  ) {
    super(title);
  }
}

export const notFound = (code: string, detail: string) => new ProblemError(404, code, 'Não encontrado', detail);
export const unprocessable = (code: string, detail: string, errors?: Record<string, string[]>) =>
  new ProblemError(422, code, 'Dados inválidos', detail, errors);
