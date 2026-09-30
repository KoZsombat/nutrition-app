import dotenv from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { resolve } from "node:path";

dotenv.config();
dotenv.config({ path: resolve(process.cwd(), "../..", ".env") });

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to initialize the database");
}

export const db = drizzle(databaseUrl);
