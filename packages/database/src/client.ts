import dns from "node:dns";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { databaseEnvironment } from "./env.js";

dns.setDefaultResultOrder("ipv4first");

const globalForPrisma = globalThis as typeof globalThis & {
  syncodePrisma?: PrismaClient;
};

let realPrisma: PrismaClient | null = null;

if (databaseEnvironment.DATABASE_URL) {
  try {
    const dbUrl = databaseEnvironment.DATABASE_URL;
    const ssl = dbUrl.includes("sslmode=verify-full")
      ? { rejectUnauthorized: true }
      : dbUrl.includes("sslmode=require") || dbUrl.includes("ssl=true")
        ? { rejectUnauthorized: false }
        : undefined;
    const adapter = new PrismaPg({
      connectionString: dbUrl,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
      ...(ssl ? { ssl } : {}),
    });
    realPrisma =
      globalForPrisma.syncodePrisma ?? new PrismaClient({ adapter });

    if (process.env.NODE_ENV !== "production") {
      globalForPrisma.syncodePrisma = realPrisma;
    }
  } catch (error) {
    console.warn(
      "[AI Studio] Database initialization skipped — using mock/in-memory fallback:",
      error instanceof Error ? error.message : String(error),
    );
    realPrisma = null;
  }
}

export const isDatabaseConfigured = Boolean(realPrisma);

const noOpDelegate = {
  findMany: async () => [],
  findFirst: async () => null,
  findUnique: async () => null,
  create: async (data?: { data?: unknown }) => data?.data ?? {},
  update: async (data?: { data?: unknown }) => data?.data ?? {},
  updateMany: async () => ({ count: 0 }),
  upsert: async (data?: { create?: unknown }) => data?.create ?? {},
  delete: async () => ({}),
};

export const prisma: PrismaClient =
  realPrisma ??
  (new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === "$queryRaw") return async () => [];
        if (prop === "$disconnect") return async () => undefined;
        if (prop === "$transaction") {
          return async (arg: unknown) => {
            if (typeof arg === "function") {
              return (arg as (tx: PrismaClient) => Promise<unknown>)(prisma);
            }
            return [];
          };
        }
        return noOpDelegate;
      },
    },
  ) as PrismaClient);
