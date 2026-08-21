import Fastify from "fastify";
import { loadConfig } from "./config.js";
import { getDb } from "./db/index.js";
import { runMigrations } from "./db/migrate.js";
import authPlugin, { registerCors } from "./plugins/auth.js";
import { registerRoutes } from "./routes/index.js";
import { registerCompanyNoteRoutes } from "./routes/company-notes.js";
import { registerResumeRoutes } from "./routes/resumes.js";

async function main() {
  const config = loadConfig();

  runMigrations(config.databasePath);
  const db = getDb(config.databasePath);

  const app = Fastify({ logger: true });

  await registerCors(app, config);
  await app.register(import("@fastify/multipart"), {
    limits: { fileSize: 10 * 1024 * 1024 },
  });
  await app.register(authPlugin, { apiToken: config.apiToken });

  await registerRoutes(app, db, config);
  await registerResumeRoutes(app, db, config);
  await registerCompanyNoteRoutes(app, db);

  await app.listen({ host: config.host, port: config.port });
  console.log(`Job Intel backend running at http://${config.host}:${config.port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
