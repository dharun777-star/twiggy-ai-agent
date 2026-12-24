import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');
const DATA_DIR = path.join(ROOT_DIR, '.pgdata');

async function startDevPostgres() {
  const port = Number(process.env.PG_PORT ?? 5432);
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: (msg) => {
      if (process.env.PG_VERBOSE === 'true') {
        console.log('[postgres]', msg);
      }
    },
  });

  if (!fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    await pg.initialise();
  }
  await pg.start();

  const client = pg.getPgClient('postgres');
  await client.connect();
  try {
    const existing = await client.query(
      `SELECT pg_encoding_to_char(encoding) AS enc FROM pg_database WHERE datname = 'twiggy_genie'`,
    );
    if (existing.rows.length === 0) {
      await client.query(
        `CREATE DATABASE twiggy_genie ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`,
      );
      console.log('Created UTF8 database twiggy_genie');
    } else if (existing.rows[0]?.enc !== 'UTF8') {
      await client.query(`DROP DATABASE twiggy_genie`);
      await client.query(
        `CREATE DATABASE twiggy_genie ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`,
      );
      console.log('Recreated database twiggy_genie with UTF8 encoding');
    }
  } finally {
    await client.end();
  }

  console.log(`Embedded PostgreSQL (UTF8) running at postgresql://postgres:postgres@localhost:${port}/twiggy_genie`);

  const shutdown = async () => {
    console.log('\nStopping Embedded PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startDevPostgres().catch((err) => {
  console.error('Failed to start Embedded PostgreSQL:', err);
  process.exit(1);
});
