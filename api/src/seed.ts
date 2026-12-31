import { readFileSync } from 'node:fs';
import type { Db, Document } from 'mongodb';

// Forma do arquivo contracts/fixtures/team-dashboard.json (só o que a API usa).
export interface Fixture {
  currentWeek: string;
  members: Document[];
  projects: Document[];
  delivery: Document[];
  capacity: { memberId: string; weekStart: string; availableHours: number; allocations: Document[] }[];
  oneOnOnes: Document[];
}

export const COLLECTIONS = ['members', 'projects', 'delivery', 'capacity', 'oneOnOnes', 'meta'] as const;

export const loadFixture = (path: string): Fixture => JSON.parse(readFileSync(path, 'utf8')) as Fixture;

// Semeia só banco vazio. Edições feitas pela API sobrevivem a reinícios.
// Devolve false sem tocar em nada quando já existem membros.
export async function seedIfEmpty(db: Db, fx: Fixture): Promise<boolean> {
  if ((await db.collection('members').estimatedDocumentCount()) > 0) {
    // Bancos semeados antes da coleção meta ganham só o contexto ausente; dados do usuário não são tocados.
    await db.collection('meta').updateOne({ _id: 'context' } as Document, { $setOnInsert: { currentWeek: fx.currentWeek } }, { upsert: true });
    return false;
  }
  await insertFixture(db, fx);
  return true;
}

// Reset explícito: apaga os dados das coleções e recarrega a fixture. Só o comando seed-cli --reset usa isto.
export async function resetAndSeed(db: Db, fx: Fixture): Promise<void> {
  for (const name of COLLECTIONS) await db.collection(name).deleteMany({});
  await insertFixture(db, fx);
}

async function insertFixture(db: Db, fx: Fixture): Promise<void> {
  const put = async (name: string, docs: Document[]) => {
    if (docs.length === 0) return;
    await db.collection(name).bulkWrite(
      docs.map((d) => ({ replaceOne: { filter: { _id: d['_id'] }, replacement: d, upsert: true } })),
      { ordered: true },
    );
  };
  // Fixtures usam `id`; o banco guarda o mesmo valor em `_id`.
  const keyed = (rows: Document[]) => rows.map(({ id, ...rest }) => ({ ...rest, _id: id }));

  await put('members', keyed(fx.members));
  await put('projects', keyed(fx.projects));
  await put('delivery', fx.delivery.map((d) => ({ ...d, _id: d['weekStart'] })));
  await put('capacity', fx.capacity.map((c) => ({ ...c, _id: `${c.memberId}:${c.weekStart}` })));
  await put('oneOnOnes', keyed(fx.oneOnOnes));
  await put('meta', [{ _id: 'context', currentWeek: fx.currentWeek }]);
}
