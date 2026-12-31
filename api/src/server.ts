import { connect } from './db.js';
import { buildApp } from './app.js';
import { MongoRepo } from './repo.js';
import { loadFixture, seedIfEmpty } from './seed.js';

// Configuração só por variáveis de ambiente; os padrões batem com o docker-compose.yml.
const env = process.env;
const mongoUrl = env['MONGO_URL'] ?? 'mongodb://team:team-demo-only@127.0.0.1:4732/team_dashboard';
const dbName = env['MONGO_DB'] ?? 'team_dashboard';
const port = Number(env['PORT'] ?? 4730);
const host = env['HOST'] ?? '127.0.0.1';
const fixturePath = env['FIXTURE_FILE'] ?? new URL('../../contracts/fixtures/team-dashboard.json', import.meta.url).pathname;

const { client, db } = await connect(mongoUrl, dbName);
// Semeia só banco vazio: reiniciar o serviço não apaga edições. Reset é o seed-cli --reset.
if (env['SEED_ON_START'] !== 'false') await seedIfEmpty(db, loadFixture(fixturePath));

const app = buildApp(new MongoRepo(db), { logger: true });
await app.listen({ port, host });

// Desligamento gracioso: para de aceitar conexões, espera as em andamento, fecha o banco.
let closing = false;
const shutdown = async (signal: string) => {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'desligando');
  const timer = setTimeout(() => process.exit(1), 10_000).unref();
  try {
    await app.close();
    await client.close();
    clearTimeout(timer);
    process.exit(0);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
