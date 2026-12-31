import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { MongoClient } from 'mongodb';
import { buildApp } from '../src/app.js';
import { connect } from '../src/db.js';
import { MongoRepo } from '../src/repo.js';
import { loadFixture, seedIfEmpty } from '../src/seed.js';

export const FIXTURE = process.env['FIXTURE_FILE'] ?? new URL('../../contracts/fixtures/team-dashboard.json', import.meta.url).pathname;
const URL_ = process.env['MONGO_URL'] ?? 'mongodb://root:root-demo-only@127.0.0.1:4732';

// Um banco próprio por arquivo de teste: arquivos em paralelo não se atrapalham.
export async function setup(): Promise<{ app: FastifyInstance; client: MongoClient; dbName: string }> {
  const dbName = `team_test_${randomUUID().slice(0, 8)}`;
  const { client, db } = await connect(URL_, dbName);
  await seedIfEmpty(db, loadFixture(FIXTURE));
  const app = buildApp(new MongoRepo(db));
  await app.ready();
  return { app, client, dbName };
}

export async function teardown(ctx: { app: FastifyInstance; client: MongoClient; dbName: string }): Promise<void> {
  await ctx.app.close();
  await ctx.client.db(ctx.dbName).dropDatabase();
  await ctx.client.close();
}
