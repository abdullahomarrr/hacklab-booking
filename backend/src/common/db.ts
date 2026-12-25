import { Prisma, PrismaClient } from '@prisma/client';

const client = new PrismaClient();

/** Either the client itself or an open transaction. */
export type Db = PrismaClient | Prisma.TransactionClient;

/** Changes that wait for the same room queue up behind each other, for longer than Prisma allows on its own. */
export const inTransaction = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> =>
  client.$transaction(work, { maxWait: 10_000, timeout: 10_000 });

/** Prisma passes `%` and `_` in a search on as wildcards, so they need a backslash to be found as typed. */
export const escapeWildcards = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

const hasCode = (error: unknown, ...codes: string[]): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && codes.includes(error.code);

/** Whether the database refused something because it already exists. */
export const isDuplicate = (error: unknown): boolean => hasCode(error, 'P2002');

/** Whether the database had no time for something, because too much was going on at once. */
export const isOverloaded = (error: unknown): boolean => hasCode(error, 'P2024', 'P2028');

export default client;
