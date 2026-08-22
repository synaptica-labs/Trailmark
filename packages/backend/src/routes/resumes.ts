import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ResumeLabelUpdateSchema } from "@job-intel/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { v4 as uuidv4 } from "uuid";
import type { AppConfig } from "../config.js";
import type { Db } from "../db/index.js";
import { resumes } from "../db/schema.js";
import { LlmError, parseResume } from "../services/llm.js";

async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

async function textFromUpload(
  buffer: Buffer,
  filename: string | undefined,
): Promise<string> {
  const ext = filename?.split(".").pop()?.toLowerCase() ?? "pdf";
  if (ext === "pdf") {
    return extractTextFromPdf(buffer);
  }
  return buffer.toString("utf8");
}

function removeStoredFile(filePath: string | null | undefined) {
  if (!filePath) return;
  try {
    unlinkSync(filePath);
  } catch {
    // File may already be gone; the DB row is the source of truth.
  }
}

export async function registerResumeRoutes(
  app: FastifyInstance,
  db: Db,
  config: AppConfig,
) {
  const dataDir = join(config.dataDir, "resumes");
  mkdirSync(dataDir, { recursive: true });

  async function parseAndPersist(
    id: string,
    label: string,
    buffer: Buffer,
    filename: string | undefined,
    previousPath?: string,
  ) {
    let resumeText: string;
    try {
      resumeText = await textFromUpload(buffer, filename);
    } catch {
      throw { status: 400, message: "Could not extract text from file" };
    }

    if (resumeText.trim().length < 50) {
      throw { status: 400, message: "Resume text too short to parse" };
    }

    const parsed = await parseResume(config.llm, resumeText);
    const ext = filename?.split(".").pop() ?? "pdf";
    const filePath = join(dataDir, `${id}.${ext}`);
    writeFileSync(filePath, buffer);
    removeStoredFile(previousPath);

    await db
      .update(resumes)
      .set({
        label,
        filePath,
        parsedSkills: parsed.skills,
        parsedSkillYears: parsed.skillYears,
        parsedExperience: parsed.experience,
      })
      .where(eq(resumes.id, id));

    return {
      id,
      label,
      parsedSkills: parsed.skills,
      parsedSkillYears: parsed.skillYears,
      parsedExperience: parsed.experience,
      summary: parsed.summary,
    };
  }

  async function reparseFromDisk(row: typeof resumes.$inferSelect) {
    let buffer: Buffer;
    try {
      buffer = readFileSync(row.filePath);
    } catch {
      throw { status: 404, message: "Resume file not found on disk" };
    }

    const filename = basename(row.filePath);
    let resumeText: string;
    try {
      resumeText = await textFromUpload(buffer, filename);
    } catch {
      throw { status: 400, message: "Could not extract text from file" };
    }

    if (resumeText.trim().length < 50) {
      throw { status: 400, message: "Resume text too short to parse" };
    }

    const parsed = await parseResume(config.llm, resumeText);

    await db
      .update(resumes)
      .set({
        parsedSkills: parsed.skills,
        parsedSkillYears: parsed.skillYears,
        parsedExperience: parsed.experience,
      })
      .where(eq(resumes.id, row.id));

    return {
      id: row.id,
      label: row.label,
      parsedSkills: parsed.skills,
      parsedSkillYears: parsed.skillYears,
      parsedExperience: parsed.experience,
      summary: parsed.summary,
    };
  }

  function handleRouteError(error: unknown, reply: { status: (code: number) => { send: (body: unknown) => unknown } }) {
    if (
      error &&
      typeof error === "object" &&
      "status" in error &&
      "message" in error
    ) {
      return reply
        .status((error as { status: number }).status)
        .send({ error: (error as { message: string }).message });
    }
    if (error instanceof LlmError) {
      return reply.status(502).send({ error: error.message, code: error.code });
    }
    throw error;
  }

  app.post("/api/resumes/reparse-all", async (_request, reply) => {
    const rows = await db.select().from(resumes);
    const results: Array<{ id: string; label: string; ok: boolean; error?: string }> = [];

    for (const row of rows) {
      try {
        await reparseFromDisk(row);
        results.push({ id: row.id, label: row.label, ok: true });
      } catch (error) {
        const message =
          error &&
          typeof error === "object" &&
          "message" in error &&
          typeof (error as { message: unknown }).message === "string"
            ? (error as { message: string }).message
            : error instanceof LlmError
              ? error.message
              : "Re-parse failed";
        results.push({ id: row.id, label: row.label, ok: false, error: message });
      }
    }

    const failed = results.filter((r) => !r.ok).length;
    return { total: results.length, failed, results };
  });

  app.post("/api/resumes", async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: "No file uploaded" });
    }

    const labelField = data.fields.label;
    const label =
      labelField && "value" in labelField
        ? String(labelField.value)
        : data.filename;

    const buffer = await data.toBuffer();
    const id = uuidv4();
    const ext = data.filename?.split(".").pop() ?? "pdf";
    const filePath = join(dataDir, `${id}.${ext}`);
    writeFileSync(filePath, buffer);

    let resumeText: string;
    try {
      resumeText = await textFromUpload(buffer, data.filename);
    } catch {
      return reply.status(400).send({ error: "Could not extract text from file" });
    }

    if (resumeText.trim().length < 50) {
      return reply.status(400).send({ error: "Resume text too short to parse" });
    }

    try {
      const parsed = await parseResume(config.llm, resumeText);

      await db.insert(resumes).values({
        id,
        label,
        filePath,
        parsedSkills: parsed.skills,
        parsedSkillYears: parsed.skillYears,
        parsedExperience: parsed.experience,
      });

      return {
        id,
        label,
        parsedSkills: parsed.skills,
        parsedSkillYears: parsed.skillYears,
        parsedExperience: parsed.experience,
        summary: parsed.summary,
      };
    } catch (error) {
      removeStoredFile(filePath);
      if (error instanceof LlmError) {
        return reply.status(502).send({ error: error.message, code: error.code });
      }
      throw error;
    }
  });

  app.put("/api/resumes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await db
      .select()
      .from(resumes)
      .where(eq(resumes.id, id))
      .limit(1);

    if (existing.length === 0) {
      return reply.status(404).send({ error: "Resume not found" });
    }

    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: "No file uploaded" });
    }

    const labelField = data.fields.label;
    const label =
      labelField && "value" in labelField
        ? String(labelField.value)
        : existing[0].label;

    const buffer = await data.toBuffer();

    try {
      return await parseAndPersist(
        id,
        label,
        buffer,
        data.filename,
        existing[0].filePath,
      );
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        "message" in error
      ) {
        return reply
          .status((error as { status: number }).status)
          .send({ error: (error as { message: string }).message });
      }
      if (error instanceof LlmError) {
        return reply.status(502).send({ error: error.message, code: error.code });
      }
      throw error;
    }
  });

  app.post("/api/resumes/:id/reparse", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await db
      .select()
      .from(resumes)
      .where(eq(resumes.id, id))
      .limit(1);

    if (existing.length === 0) {
      return reply.status(404).send({ error: "Resume not found" });
    }

    try {
      return await reparseFromDisk(existing[0]);
    } catch (error) {
      return handleRouteError(error, reply);
    }
  });

  app.patch("/api/resumes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = ResumeLabelUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const existing = await db
      .select()
      .from(resumes)
      .where(eq(resumes.id, id))
      .limit(1);

    if (existing.length === 0) {
      return reply.status(404).send({ error: "Resume not found" });
    }

    await db
      .update(resumes)
      .set({ label: parsed.data.label })
      .where(eq(resumes.id, id));

    return { id, label: parsed.data.label };
  });

  app.delete("/api/resumes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await db
      .select()
      .from(resumes)
      .where(eq(resumes.id, id))
      .limit(1);

    if (existing.length === 0) {
      return reply.status(404).send({ error: "Resume not found" });
    }

    removeStoredFile(existing[0].filePath);
    await db.delete(resumes).where(eq(resumes.id, id));
    return { deleted: true };
  });
}
