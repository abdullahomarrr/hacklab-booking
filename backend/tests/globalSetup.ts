import { PrismaClient } from '@prisma/client';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import startDatabase from '../dev/database';

const WORKERS = [1, 2, 3, 4];

/** Starts an empty server and gives every test worker a database of its own, so files can run side by side. */
const setup = async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'hacklab-tests-'));
  const server = await startDatabase(path.join(folder, 'data'), 5466);

  const admin = new PrismaClient({
    datasources: { db: { url: 'postgres://postgres:postgres@localhost:5466/template1' } },
  });
  for (const worker of WORKERS) {
    await admin.$executeRawUnsafe(`CREATE DATABASE worker${worker} TEMPLATE postgres`);
  }
  await admin.$disconnect();

  return async () => {
    await server.stop();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  };
};

export default setup;
