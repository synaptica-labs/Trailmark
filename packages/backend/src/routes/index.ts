import { desc } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config.js";
import type { Db } from "../db/index.js";
import { coverLetters, resumes } from "../db/schema.js";
import { registerApplicationRoutes } from "./applications.js";
import { registerExtractRoutes } from "./extract.js";
import { registerJobRoutes } from "./jobs.js";
import { registerScoreRoutes } from "./score.js";

export async function registerRoutes(
  app: FastifyInstance,
  db: Db,
  config: AppConfig,
) {
  app.get("/health", async () => ({ status: "ok" }));

  app.get("/api/resumes", async () => {
    const rows = await db.select().from(resumes).orderBy(desc(resumes.createdAt));
    return rows;
  });

  app.get("/api/cover-letters", async () => {
    const rows = await db
      .select()
      .from(coverLetters)
      .orderBy(desc(coverLetters.createdAt));
    return rows;
  });

  await registerExtractRoutes(app, db, config);
  await registerScoreRoutes(app, db);
  await registerJobRoutes(app, db);
  await registerApplicationRoutes(app, db);
}
