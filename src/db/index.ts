import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Na Vercel a instância é suspensa entre requests e o Neon desliga o banco
// ocioso: conexão parada é fechada logo, em vez de ficar morta no pool.
const client = postgres(
  process.env.DATABASE_URL!,
  process.env.VERCEL ? { idle_timeout: 20 } : {},
);

export const db = drizzle({ client, schema });
