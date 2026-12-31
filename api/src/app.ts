import Fastify, { type FastifyInstance } from 'fastify';
import { ProblemError } from './errors.js';
import type { Repo } from './repo.js';
import {
  allocationsBody,
  oneOnOneCreateBody,
  oneOnOnePatchBody,
  parseOr422,
  parseWeeks,
  queryString,
  requireWeek,
} from './validation.js';

const PROBLEM = 'application/problem+json';

// Monta a API sem abrir porta: os testes usam app.inject() contra um repositório real.
export function buildApp(repo: Repo, opts: { logger?: boolean } = {}): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 64 * 1024 });

  const send = (reply: import('fastify').FastifyReply, p: { status: number; code: string; title: string; detail?: string; errors?: Record<string, string[]> }) =>
    reply
      .code(p.status)
      .type(PROBLEM)
      .send({
        type: `https://portfolio.local/problems/${p.code}`,
        title: p.title,
        status: p.status,
        code: p.code,
        ...(p.detail ? { detail: p.detail } : {}),
        ...(p.errors ? { errors: p.errors } : {}),
      });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ProblemError) return send(reply, err);
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      return send(reply, { status, code: 'bad_request', title: 'Requisição inválida', detail: 'Corpo ou cabeçalhos não aceitos.' });
    }
    req.log.error(err);
    return send(reply, { status: 500, code: 'internal', title: 'Erro interno' });
  });

  app.setNotFoundHandler((_req, reply) =>
    send(reply, { status: 404, code: 'route_not_found', title: 'Não encontrado', detail: 'Rota inexistente.' }),
  );

  // A interface roda em outra porta na demo; só a origem configurada pode ler a API do navegador.
  const corsOrigin = process.env['CORS_ORIGIN'] ?? 'http://127.0.0.1:4731';
  app.addHook('onRequest', async (req, reply) => {
    if (req.headers.origin === corsOrigin) {
      reply.header('access-control-allow-origin', corsOrigin);
      reply.header('vary', 'origin');
    }
    if (req.method === 'OPTIONS') {
      reply.header('access-control-allow-methods', 'GET,PUT,POST,PATCH');
      reply.header('access-control-allow-headers', 'content-type');
      return reply.code(204).send();
    }
    if (req.method !== 'GET' && req.headers.origin && req.headers.origin !== corsOrigin) {
      return send(reply, { status: 403, code: 'origin_not_allowed', title: 'Origem não permitida' });
    }
  });

  app.get('/api/health', async (_req, reply) => {
    try {
      await repo.ping();
      return { status: 'ok' };
    } catch {
      return reply.code(503).type(PROBLEM).send({
        type: 'https://portfolio.local/problems/unavailable', title: 'Banco indisponível', status: 503, code: 'unavailable',
      });
    }
  });

  // A semana atual vem do servidor: a interface não usa a data do navegador.
  app.get('/api/context', () => repo.context());
  app.get('/api/members', () => repo.listMembers());
  app.get('/api/projects', () => repo.listProjects());

  app.get('/api/metrics/delivery', (req) => {
    const q = req.query as Record<string, unknown>;
    return repo.getDelivery(parseWeeks(q['weeks']));
  });

  app.get('/api/capacity', (req) => {
    const q = req.query as Record<string, unknown>;
    return repo.listCapacity(requireWeek(q['weekStart']));
  });

  app.put<{ Params: { memberId: string; weekStart: string } }>('/api/capacity/:memberId/:weekStart', async (req, reply) => {
    const memberId = queryString(req.params.memberId, 'memberId');
    if (memberId === undefined) return send(reply, { status: 422, code: 'invalid_path', title: 'Dados inválidos', detail: 'memberId ausente.' });
    const weekStart = requireWeek(req.params.weekStart);
    const body = parseOr422(allocationsBody, req.body);
    return repo.setAllocations(memberId, weekStart, body.allocations);
  });

  app.get('/api/one-on-ones', (req) => {
    const q = req.query as Record<string, unknown>;
    return repo.listOneOnOnes(queryString(q['memberId'], 'memberId'));
  });

  app.post('/api/one-on-ones', async (req, reply) => {
    const body = parseOr422(oneOnOneCreateBody, req.body);
    const created = await repo.createOneOnOne(body);
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { id: string } }>('/api/one-on-ones/:id', async (req) => {
    const id = queryString(req.params.id, 'id');
    if (id === undefined) throw new ProblemError(422, 'invalid_path', 'Dados inválidos', 'id ausente.');
    const body = parseOr422(oneOnOnePatchBody, req.body);
    return repo.updateOneOnOne(id, body);
  });

  return app;
}
