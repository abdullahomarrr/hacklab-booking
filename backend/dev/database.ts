import { execSync } from 'child_process';
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'fs';

/** Starts a real Postgres server from node_modules, so nobody needs Docker to work on the project. */
const startDatabase = async (folder: string, port: number) => {
  const postgres = new EmbeddedPostgres({
    databaseDir: folder,
    port,
    user: 'postgres',
    password: 'postgres',
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => undefined,
    onError: () => undefined,
  });
  if (!existsSync(folder)) {
    await postgres.initialise();
  }
  await postgres.start();

  const url = `postgres://postgres:postgres@localhost:${port}/postgres`;
  process.env.DATABASE_URL = url;
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  return postgres;
};

export default startDatabase;
