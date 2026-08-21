import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getDb } from "./index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function runMigrations(databasePath: string) {
  const db = getDb(databasePath);
  const migrationsFolder = join(__dirname, "../../drizzle");
  migrate(db, { migrationsFolder });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const databasePath =
    process.env.DATABASE_PATH ?? join(process.cwd(), "../../data/job-intel.db");
  runMigrations(databasePath);
  console.log("Migrations applied");
}
