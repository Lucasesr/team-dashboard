import { MongoClient, type Db, type Document } from 'mongodb';

// Validação no próprio banco ($jsonSchema): mesmo que outro cliente grave direto, o formato se mantém.
const ENUM_ROLE = ['backend', 'frontend', 'mobile', 'qa', 'design'];
const ENUM_LEVEL = ['junior', 'mid', 'senior'];
const ENUM_STATUS = ['on_track', 'at_risk', 'late'];
const DATE_PATTERN = '^\\d{4}-\\d{2}-\\d{2}$';

interface Spec { name: string; schema: Document; indexes: { key: Document; unique?: boolean; name: string }[] }

const collections: Spec[] = [
  {
    name: 'members',
    schema: {
      bsonType: 'object',
      required: ['_id', 'name', 'role', 'level', 'weeklyHours'],
      properties: {
        _id: { bsonType: 'string' },
        name: { bsonType: 'string', minLength: 1 },
        role: { enum: ENUM_ROLE },
        level: { enum: ENUM_LEVEL },
        weeklyHours: { bsonType: 'number', minimum: 0, maximum: 80 },
      },
    },
    indexes: [],
  },
  {
    name: 'projects',
    schema: {
      bsonType: 'object',
      required: ['_id', 'name', 'status'],
      properties: { _id: { bsonType: 'string' }, name: { bsonType: 'string' }, status: { enum: ENUM_STATUS } },
    },
    indexes: [],
  },
  {
    name: 'delivery',
    schema: {
      bsonType: 'object',
      required: ['_id', 'weekStart', 'itemsDone', 'leadTimeDaysMedian', 'deployments', 'changeFailureRate'],
      properties: {
        _id: { bsonType: 'string' },
        weekStart: { bsonType: 'string', pattern: DATE_PATTERN },
        itemsDone: { bsonType: 'number', minimum: 0 },
        leadTimeDaysMedian: { bsonType: 'number', minimum: 0 },
        deployments: { bsonType: 'number', minimum: 0 },
        changeFailureRate: { bsonType: 'number', minimum: 0, maximum: 1 },
      },
    },
    indexes: [{ key: { weekStart: 1 }, unique: true, name: 'delivery_week' }],
  },
  {
    name: 'capacity',
    schema: {
      bsonType: 'object',
      required: ['_id', 'memberId', 'weekStart', 'availableHours', 'allocations'],
      properties: {
        _id: { bsonType: 'string' },
        memberId: { bsonType: 'string' },
        weekStart: { bsonType: 'string', pattern: DATE_PATTERN },
        availableHours: { bsonType: 'number', minimum: 0, maximum: 80 },
        allocations: {
          bsonType: 'array',
          maxItems: 50,
          items: {
            bsonType: 'object',
            required: ['projectId', 'hours'],
            properties: { projectId: { bsonType: 'string' }, hours: { bsonType: 'number', minimum: 0, maximum: 60 } },
          },
        },
      },
    },
    indexes: [
      { key: { memberId: 1, weekStart: 1 }, unique: true, name: 'capacity_member_week' },
      { key: { weekStart: 1 }, name: 'capacity_week' },
    ],
  },
  {
    name: 'oneOnOnes',
    schema: {
      bsonType: 'object',
      required: ['_id', 'memberId', 'date', 'notes', 'actionItems'],
      properties: {
        _id: { bsonType: 'string' },
        memberId: { bsonType: 'string' },
        date: { bsonType: 'string', pattern: DATE_PATTERN },
        notes: { bsonType: 'string', maxLength: 4000 },
        actionItems: {
          bsonType: 'array',
          maxItems: 50,
          items: {
            bsonType: 'object',
            required: ['id', 'text', 'done'],
            properties: {
              id: { bsonType: 'string' },
              text: { bsonType: 'string', minLength: 1, maxLength: 500 },
              done: { bsonType: 'bool' },
            },
          },
        },
      },
    },
    indexes: [{ key: { memberId: 1, date: -1 }, name: 'one_on_ones_member_date' }],
  },
];

export async function connect(url: string, dbName: string): Promise<{ client: MongoClient; db: Db }> {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(dbName);
  await ensureSchema(db);
  return { client, db };
}

// Idempotente: cria coleções e índices que faltam e atualiza o validador das existentes.
export async function ensureSchema(db: Db): Promise<void> {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const c of collections) {
    const validator = { validator: { $jsonSchema: c.schema }, validationLevel: 'strict', validationAction: 'error' };
    if (existing.has(c.name)) await db.command({ collMod: c.name, ...validator });
    else await db.createCollection(c.name, validator);
    for (const idx of c.indexes) await db.collection(c.name).createIndex(idx.key, { name: idx.name, unique: idx.unique ?? false });
  }
}
