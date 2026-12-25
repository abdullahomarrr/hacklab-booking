import { spawn } from 'child_process';
import path from 'path';
import startDatabase from './database';

/** Runs the whole backend on this machine: a local database, sample data the first time, and the server. */
const main = async () => {
  const database = await startDatabase(path.join(__dirname, '../.postgres'), 5455);
  const { default: seed } = await import('./seed');
  await seed();

  const server = spawn('npx tsx watch src/index.ts', {
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, HOST: '127.0.0.1', PORT: '3001' },
  });
  const stop = async () => {
    server.kill();
    await database.stop();
    process.exit();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
