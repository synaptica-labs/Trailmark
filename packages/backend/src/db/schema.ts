import { relations } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const resumes = sqliteTable("resumes", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  filePath: text("file_path").notNull(),
  parsedSkills: text("parsed_skills", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  parsedSkillYears: text("parsed_skill_years", { mode: "json" })
    .$type<Array<{ skill: string; years: number | null }>>()
    .notNull()
    .default([]),
  parsedExperience: text("parsed_experience", { mode: "json" })
    .$type<
      Array<{
        title: string;
        company: string;
        duration: string | null;
        highlights: string[];
      }>
    >()
    .notNull()
    .default([]),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const coverLetters = sqliteTable("cover_letters", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  filePath: text("file_path").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey(),
  sourcePlatform: text("source_platform").notNull(),
  sourceUrl: text("source_url"),
  company: text("company"),
  title: text("title").notNull(),
  location: text("location"),
  isUsBased: integer("is_us_based", { mode: "boolean" }),
  isRemote: integer("is_remote", { mode: "boolean" }),
  seniority: text("seniority"),
  requiredSkills: text("required_skills", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  preferredSkills: text("preferred_skills", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  requiredSkillYears: text("required_skill_years", { mode: "json" })
    .$type<Array<{ skill: string; minYears: number | null }>>()
    .notNull()
    .default([]),
  preferredSkillYears: text("preferred_skill_years", { mode: "json" })
    .$type<Array<{ skill: string; minYears: number | null }>>()
    .notNull()
    .default([]),
  opportunityType: text("opportunity_type"),
  salaryMin: real("salary_min"),
  salaryMax: real("salary_max"),
  descriptionSummary: text("description_summary"),
  rawExtractedText: text("raw_extracted_text").notNull(),
  contentHash: text("content_hash").notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const jobExtractCache = sqliteTable("job_extract_cache", {
  id: text("id").primaryKey(),
  sourcePlatform: text("source_platform").notNull(),
  sourceUrl: text("source_url"),
  contentHash: text("content_hash").notNull(),
  company: text("company"),
  title: text("title").notNull(),
  extraction: text("extraction", { mode: "json" })
    .$type<{
      title: string;
      company: string | null;
      location: string | null;
      isRemote: boolean | null;
      isUsBased: boolean | null;
      seniority: string | null;
      requiredSkills: string[];
      preferredSkills: string[];
      requiredSkillYears: Array<{ skill: string; minYears: number | null }>;
      preferredSkillYears: Array<{ skill: string; minYears: number | null }>;
      opportunityType: string | null;
      salaryMin: number | null;
      salaryMax: number | null;
      descriptionSummary: string;
    }>()
    .notNull(),
  rawExtractedText: text("raw_extracted_text").notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const jobScores = sqliteTable("job_scores", {
  id: text("id").primaryKey(),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  resumeId: text("resume_id")
    .notNull()
    .references(() => resumes.id, { onDelete: "cascade" }),
  score: real("score").notNull(),
  matchedSkills: text("matched_skills", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  missingSkills: text("missing_skills", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  experienceGaps: text("experience_gaps", { mode: "json" })
    .$type<Array<{ skill: string; requiredYears: number; resumeYears: number | null }>>()
    .notNull()
    .default([]),
  scoredAt: integer("scored_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const applications = sqliteTable("applications", {
  id: text("id").primaryKey(),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  resumeId: text("resume_id")
    .notNull()
    .references(() => resumes.id, { onDelete: "cascade" }),
  coverLetterId: text("cover_letter_id").references(() => coverLetters.id, {
    onDelete: "set null",
  }),
  appliedVia: text("applied_via").notNull(),
  /** Where to actually apply: LinkedIn Easy Apply page, external ATS, or job URL. */
  applyUrl: text("apply_url"),
  status: text("status").notNull().default("applied"),
  appliedAt: integer("applied_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  statusUpdatedAt: integer("status_updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  notes: text("notes"),
  rejectionReason: text("rejection_reason"),
  nextActionAt: integer("next_action_at", { mode: "timestamp" }),
  oneLiner: text("one_liner"),
});

export const applicationSteps = sqliteTable("application_steps", {
  id: text("id").primaryKey(),
  applicationId: text("application_id")
    .notNull()
    .references(() => applications.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull(),
  type: text("type").notNull(),
  customLabel: text("custom_label"),
  stepStatus: text("step_status").notNull().default("upcoming"),
  scheduledAt: integer("scheduled_at", { mode: "timestamp" }),
  hearBackBy: integer("hear_back_by", { mode: "timestamp" }),
  completedAt: integer("completed_at", { mode: "timestamp" }),
  notes: text("notes"),
  outcomeReason: text("outcome_reason"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const applicationStatusEvents = sqliteTable(
  "application_status_events",
  {
    id: text("id").primaryKey(),
    applicationId: text("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    changedAt: integer("changed_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    note: text("note"),
  },
);

export const companyNotes = sqliteTable("company_notes", {
  id: text("id").primaryKey(),
  company: text("company").notNull(),
  rating: integer("rating"),
  flag: text("flag"),
  notes: text("notes"),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const jobsRelations = relations(jobs, ({ many }) => ({
  scores: many(jobScores),
  applications: many(applications),
}));

export const resumesRelations = relations(resumes, ({ many }) => ({
  scores: many(jobScores),
  applications: many(applications),
}));

export const jobScoresRelations = relations(jobScores, ({ one }) => ({
  job: one(jobs, { fields: [jobScores.jobId], references: [jobs.id] }),
  resume: one(resumes, {
    fields: [jobScores.resumeId],
    references: [resumes.id],
  }),
}));

export const applicationsRelations = relations(applications, ({ one, many }) => ({
  job: one(jobs, { fields: [applications.jobId], references: [jobs.id] }),
  resume: one(resumes, {
    fields: [applications.resumeId],
    references: [resumes.id],
  }),
  coverLetter: one(coverLetters, {
    fields: [applications.coverLetterId],
    references: [coverLetters.id],
  }),
  steps: many(applicationSteps),
  statusEvents: many(applicationStatusEvents),
}));

export const applicationStepsRelations = relations(
  applicationSteps,
  ({ one }) => ({
    application: one(applications, {
      fields: [applicationSteps.applicationId],
      references: [applications.id],
    }),
  }),
);

export const applicationStatusEventsRelations = relations(
  applicationStatusEvents,
  ({ one }) => ({
    application: one(applications, {
      fields: [applicationStatusEvents.applicationId],
      references: [applications.id],
    }),
  }),
);
