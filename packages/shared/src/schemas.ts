import { z } from "zod";

export const SourcePlatformSchema = z.enum(["linkedin", "upwork", "other"]);
export type SourcePlatform = z.infer<typeof SourcePlatformSchema>;

export const ApplicationStatusSchema = z.enum([
  "applied",
  "response",
  "shortlisted",
  "interview",
  "offer",
  "rejected",
  "no_reply",
  "withdrawn",
  "dead",
]);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: "Applied",
  response: "Next step received",
  shortlisted: "Shortlisted",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  no_reply: "No reply",
  withdrawn: "Withdrawn",
  dead: "Dead / closed",
};

export const CompanyFlagSchema = z.enum([
  "fraud",
  "scam",
  "blacklist",
  "caution",
  "good",
]);
export type CompanyFlag = z.infer<typeof CompanyFlagSchema>;

export const CompanyNoteInputSchema = z.object({
  company: z.string().min(1),
  flag: CompanyFlagSchema.nullable().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().nullable().optional(),
});

export type CompanyNoteInput = z.infer<typeof CompanyNoteInputSchema>;

export const CompanyNoteSchema = z.object({
  id: z.string(),
  company: z.string(),
  flag: CompanyFlagSchema.nullable(),
  rating: z.number().nullable(),
  notes: z.string().nullable(),
  updatedAt: z.string(),
});

export type CompanyNote = z.infer<typeof CompanyNoteSchema>;

export const PriorApplicationSchema = z.object({
  applicationId: z.string(),
  jobId: z.string(),
  jobTitle: z.string(),
  status: ApplicationStatusSchema,
  appliedAt: z.string(),
  resumeLabel: z.string().nullable(),
});

export type PriorApplication = z.infer<typeof PriorApplicationSchema>;

export const JobIntelSchema = z.object({
  thisJobApplication: PriorApplicationSchema.nullable(),
  companyApplications: z.array(PriorApplicationSchema),
  companyNote: CompanyNoteSchema.nullable(),
});

export type JobIntel = z.infer<typeof JobIntelSchema>;

export const AppliedViaSchema = z.enum(["linkedin", "upwork", "email", "other"]);
export type AppliedVia = z.infer<typeof AppliedViaSchema>;

export const LlmProviderSchema = z.enum([
  "anthropic",
  "openai",
  "groq",
  "ollama",
]);
export type LlmProvider = z.infer<typeof LlmProviderSchema>;

export const SkillYearsSchema = z.object({
  skill: z.string().describe('Skill name, e.g. "Python", "React"'),
  years: z
    .number()
    .nullable()
    .describe(
      "Years of experience with this skill. Null only when the resume gives no signal.",
    ),
});

export type SkillYears = z.infer<typeof SkillYearsSchema>;

export const JobSkillRequirementSchema = z.object({
  skill: z.string().describe('Atomic skill name, e.g. "Python"'),
  minYears: z
    .number()
    .nullable()
    .describe(
      "Minimum years required for this skill. Null when the posting mentions the skill but not a duration.",
    ),
});

export type JobSkillRequirement = z.infer<typeof JobSkillRequirementSchema>;

export const ExperienceGapSchema = z.object({
  skill: z.string(),
  requiredYears: z.number(),
  resumeYears: z.number().nullable(),
});

export type ExperienceGap = z.infer<typeof ExperienceGapSchema>;

export const ExperienceEntrySchema = z.object({
  title: z.string().describe("Job title"),
  company: z.string().describe("Company name"),
  duration: z
    .string()
    .nullable()
    .describe("Duration or date range; null if not stated"),
  highlights: z
    .array(z.string())
    .describe("Key accomplishments or responsibilities"),
});

export const ResumeParseSchema = z.object({
  skills: z
    .array(z.string())
    .describe("Technical and professional skills extracted from the resume"),
  skillYears: z
    .array(SkillYearsSchema)
    .describe(
      "Years of experience per skill when explicitly stated or clearly inferable from work history. " +
        'E.g. "5 years Python" or a role listing Python for 2020-2024. Omit skills with no duration signal.',
    ),
  experience: z
    .array(ExperienceEntrySchema)
    .describe("Work experience entries"),
  summary: z
    .string()
    .nullable()
    .describe("Brief professional summary; null if not present"),
});

export type ResumeParse = z.infer<typeof ResumeParseSchema>;

export const JobExtractionSchema = z.object({
  title: z.string().describe("Job title"),
  company: z
    .string()
    .nullable()
    .describe("Company name; null if not explicitly stated"),
  location: z
    .string()
    .nullable()
    .describe("Job location; null if not stated"),
  isRemote: z
    .boolean()
    .nullable()
    .describe("True if remote work is mentioned; null if not stated"),
  isUsBased: z
    .boolean()
    .nullable()
    .describe("True if US-based; null if not stated"),
  seniority: z
    .string()
    .nullable()
    .describe("Seniority level (e.g. senior, mid, junior); null if not stated"),
  requiredSkills: z
    .array(z.string())
    .describe(
      'Required skills as short atomic names only, e.g. "Python", "PostgreSQL", "Kubernetes". ' +
        'Split compound requirements into separate entries: "5+ years with Python and FastAPI" ' +
        'becomes ["Python", "FastAPI"]. Never include sentences, years of experience, or "experience with" phrasing.',
    ),
  preferredSkills: z
    .array(z.string())
    .describe(
      "Preferred/nice-to-have skills, same atomic-name rule as requiredSkills. Empty array if none stated.",
    ),
  requiredSkillYears: z
    .array(JobSkillRequirementSchema)
    .describe(
      "Required skills with minimum years when the posting states them, e.g. " +
        '"5+ years Python" → {skill:"Python",minYears:5}. Empty when no per-skill durations are stated.',
    ),
  preferredSkillYears: z
    .array(JobSkillRequirementSchema)
    .describe(
      "Preferred skills with minimum years, same rules as requiredSkillYears. Empty if none stated.",
    ),
  opportunityType: z
    .string()
    .nullable()
    .describe("e.g. full-time, contract, freelance; null if not stated"),
  salaryMin: z
    .number()
    .nullable()
    .describe(
      'Lower bound of any stated salary range, as a plain number without currency symbols or commas ' +
        '(e.g. "$150,000 - $180,000 per year" gives 150000). Null only if no salary is stated; never infer one.',
    ),
  salaryMax: z
    .number()
    .nullable()
    .describe(
      'Upper bound of any stated salary range, as a plain number without currency symbols or commas ' +
        '(e.g. "$150,000 - $180,000 per year" gives 180000). Null only if no salary is stated; never infer one.',
    ),
  descriptionSummary: z
    .string()
    .describe("2-3 sentence summary of the job description"),
});

export type JobExtraction = z.infer<typeof JobExtractionSchema>;

export const ResumeScoreSchema = z.object({
  resumeId: z.string(),
  resumeLabel: z.string(),
  score: z.number().min(0).max(100),
  matchedSkills: z.array(z.string()),
  missingSkills: z.array(z.string()),
  experienceGaps: z
    .array(ExperienceGapSchema)
    .describe("Required skills where resume years fall short of the posting minimum"),
  scorable: z
    .boolean()
    .describe("False when the posting listed no skills to score against"),
});

export type ResumeScore = z.infer<typeof ResumeScoreSchema>;

export const ScoreResultSchema = z.object({
  cacheId: z.string(),
  bestMatch: ResumeScoreSchema,
  allScores: z.array(ResumeScoreSchema),
  intel: JobIntelSchema.optional(),
});

export type ScoreResult = z.infer<typeof ScoreResultSchema>;

export const ExtractRequestSchema = z.object({
  rawText: z.string().min(50, "Job text must be at least 50 characters"),
  sourcePlatform: SourcePlatformSchema,
  sourceUrl: z.string().url().optional(),
  company: z
    .string()
    .min(1)
    .optional()
    .describe("User-provided company when the posting omits it"),
  title: z
    .string()
    .min(1)
    .optional()
    .describe("User-provided title when the posting omits it"),
  forceRescore: z
    .boolean()
    .optional()
    .describe("Bypass the per-URL cache and pay for a fresh LLM extraction"),
});

export type ExtractRequest = z.infer<typeof ExtractRequestSchema>;

export const JobMetadataUpdateSchema = z.object({
  company: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  sourcePlatform: SourcePlatformSchema.optional(),
  sourceUrl: z.union([z.string().url(), z.literal("")]).optional(),
});

export type JobMetadataUpdate = z.infer<typeof JobMetadataUpdateSchema>;

export const DuplicateJobSchema = z.object({
  jobId: z.string(),
  title: z.string(),
  company: z.string().nullable(),
  sourceUrl: z.string().nullable(),
});

export const ExtractResponseSchema = z.object({
  cacheId: z.string(),
  cached: z.boolean(),
  staleContent: z
    .boolean()
    .describe("Cached result served, but the page text has changed since"),
  possibleDuplicateOf: DuplicateJobSchema.nullable(),
  extraction: JobExtractionSchema,
  needsCompany: z
    .boolean()
    .optional()
    .describe("True when company is still unknown and should be collected from the user"),
});

export type ExtractResponse = z.infer<typeof ExtractResponseSchema>;

export const ExtractCacheUpdateSchema = JobMetadataUpdateSchema;

export type ExtractCacheUpdate = z.infer<typeof ExtractCacheUpdateSchema>;

export const ScoreRequestSchema = z.object({
  cacheId: z.string(),
  resumeIds: z.array(z.string()).optional(),
});

export type ScoreRequest = z.infer<typeof ScoreRequestSchema>;

export const ApplicationInputSchema = z
  .object({
    cacheId: z.string().optional(),
    jobId: z.string().optional(),
    resumeId: z.string(),
    coverLetterId: z.string().optional(),
    appliedVia: AppliedViaSchema,
    applyUrl: z.string().url().optional(),
    notes: z.string().optional(),
    forceDuplicate: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.cacheId) !== Boolean(data.jobId), {
    message: "Provide exactly one of cacheId or jobId",
  });

export type ApplicationInput = z.infer<typeof ApplicationInputSchema>;

export const RejectionReasonSchema = z.enum([
  "skills",
  "experience",
  "culture",
  "compensation",
  "timeline",
  "ghosted",
  "other",
]);
export type RejectionReason = z.infer<typeof RejectionReasonSchema>;

export const REJECTION_REASON_LABELS: Record<RejectionReason, string> = {
  skills: "Skills mismatch",
  experience: "Experience level",
  culture: "Culture fit",
  compensation: "Compensation",
  timeline: "Timeline / role filled",
  ghosted: "Ghosted",
  other: "Other",
};

export const ApplicationUpdateSchema = z.object({
  status: ApplicationStatusSchema.optional(),
  notes: z.string().optional(),
  rejectionReason: RejectionReasonSchema.nullable().optional(),
  oneLiner: z.string().max(500).nullable().optional(),
  nextActionAt: z.string().datetime().nullable().optional(),
});

export type ApplicationUpdate = z.infer<typeof ApplicationUpdateSchema>;

export const ApplicationStepTypeSchema = z.enum([
  "recruiter_screen",
  "ai_interview",
  "phone_screen",
  "hiring_manager",
  "technical",
  "system_design",
  "coding_assessment",
  "take_home",
  "test_project",
  "panel",
  "cto",
  "ceo",
  "culture",
  "offer_discussion",
  "other",
]);
export type ApplicationStepType = z.infer<typeof ApplicationStepTypeSchema>;

export const APPLICATION_STEP_TYPE_LABELS: Record<ApplicationStepType, string> = {
  recruiter_screen: "Recruiter screen",
  ai_interview: "AI interview",
  phone_screen: "Phone screen",
  hiring_manager: "Hiring manager",
  technical: "Technical interview",
  system_design: "System design",
  coding_assessment: "Coding assessment",
  take_home: "Take-home assignment",
  test_project: "Test project",
  panel: "Panel interview",
  cto: "CTO interview",
  ceo: "CEO interview",
  culture: "Culture fit",
  offer_discussion: "Offer discussion",
  other: "Other",
};

export const ApplicationStepStatusSchema = z.enum([
  "upcoming",
  "scheduled",
  "waiting",
  "passed",
  "failed",
  "cancelled",
]);
export type ApplicationStepStatus = z.infer<typeof ApplicationStepStatusSchema>;

export const APPLICATION_STEP_STATUS_LABELS: Record<
  ApplicationStepStatus,
  string
> = {
  upcoming: "Upcoming",
  scheduled: "Scheduled",
  waiting: "Waiting for response",
  passed: "Passed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const StepOutcomeReasonSchema = z.enum([
  "skills",
  "culture",
  "compensation",
  "communication",
  "ghosted",
  "other",
]);
export type StepOutcomeReason = z.infer<typeof StepOutcomeReasonSchema>;

export const ApplicationStepInputSchema = z.object({
  type: ApplicationStepTypeSchema,
  customLabel: z.string().max(120).nullable().optional(),
  stepStatus: ApplicationStepStatusSchema.default("upcoming"),
  scheduledAt: z.string().datetime().nullable().optional(),
  hearBackBy: z.string().datetime().nullable().optional(),
  completedAt: z.string().datetime().nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  outcomeReason: StepOutcomeReasonSchema.nullable().optional(),
  sortOrder: z.number().int().min(1).optional(),
});

export type ApplicationStepInput = z.infer<typeof ApplicationStepInputSchema>;

export const ApplicationStepUpdateSchema = ApplicationStepInputSchema.partial();

export type ApplicationStepUpdate = z.infer<typeof ApplicationStepUpdateSchema>;

export const ApplicationStepSchema = z.object({
  id: z.string(),
  applicationId: z.string(),
  sortOrder: z.number(),
  type: ApplicationStepTypeSchema,
  customLabel: z.string().nullable(),
  stepStatus: ApplicationStepStatusSchema,
  scheduledAt: z.string().nullable(),
  hearBackBy: z.string().nullable(),
  completedAt: z.string().nullable(),
  notes: z.string().nullable(),
  outcomeReason: StepOutcomeReasonSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ApplicationStep = z.infer<typeof ApplicationStepSchema>;

export const ApplicationStatusEventSchema = z.object({
  id: z.string(),
  applicationId: z.string(),
  fromStatus: ApplicationStatusSchema.nullable(),
  toStatus: ApplicationStatusSchema,
  changedAt: z.string(),
  note: z.string().nullable(),
});

export type ApplicationStatusEvent = z.infer<typeof ApplicationStatusEventSchema>;

export const OPEN_APPLICATION_STATUSES = [
  "applied",
  "response",
  "shortlisted",
  "interview",
] as const satisfies readonly ApplicationStatus[];

export const CLOSED_APPLICATION_STATUSES = [
  "rejected",
  "offer",
  "no_reply",
  "withdrawn",
  "dead",
] as const satisfies readonly ApplicationStatus[];

export const ResumeLabelUpdateSchema = z.object({
  label: z.string().min(1).max(120),
});

export type ResumeLabelUpdate = z.infer<typeof ResumeLabelUpdateSchema>;

export const DuplicateWarningSchema = z.object({
  duplicate: z.literal(true),
  existingApplicationId: z.string(),
  appliedAt: z.string(),
  message: z.string(),
});

export type DuplicateWarning = z.infer<typeof DuplicateWarningSchema>;
