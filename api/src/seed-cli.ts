import { connect } from './db.js';
import { loadFixture, resetAndSeed, seedIfEmpty } from './seed.js';

// Uso:
//   node dist/seed-cli.js          semeia só se o banco estiver vazio
//   node dist/seed-cli.js --reset  apaga os dados e recarrega a fixture (explícito, destrutivo)
const mongoUrl = process.env['MONGO_URL'] ?? 'mongodb://127.0.0.1:4732';
const dbName = process.env['MONGO_DB'] ?? 'team_dashboard';
const fixturePath = process.env['FIXTURE_FILE'] ?? new URL('../../contracts/fixtures/team-dashboard.json', import.meta.url).pathname;
const reset = process.argv.includes('--reset');

const { client, db } = await connect(mongoUrl, dbName);
try {
  const fx = loadFixture(fixturePath);
  if (reset) {
    await resetAndSeed(db, fx);
    console.log('dados redefinidos a partir da fixture');
  } else {
    console.log((await seedIfEmpty(db, fx)) ? 'banco vazio: fixture aplicada' : 'banco já tem dados: nada alterado');
  }
} finally {
  await client.close();
}
