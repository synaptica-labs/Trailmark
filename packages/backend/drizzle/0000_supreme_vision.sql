CREATE TABLE `applications` (
	`id` text PRIMARY KEY NOT NULL,
	`job_id` text NOT NULL,
	`resume_id` text NOT NULL,
	`cover_letter_id` text,
	`applied_via` text NOT NULL,
	`status` text DEFAULT 'applied' NOT NULL,
	`applied_at` integer NOT NULL,
	`status_updated_at` integer NOT NULL,
	`notes` text,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_id`) REFERENCES `resumes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cover_letter_id`) REFERENCES `cover_letters`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `company_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`company` text NOT NULL,
	`rating` integer,
	`flag` text,
	`notes` text,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cover_letters` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`file_path` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `job_scores` (
	`id` text PRIMARY KEY NOT NULL,
	`job_id` text NOT NULL,
	`resume_id` text NOT NULL,
	`score` real NOT NULL,
	`matched_skills` text DEFAULT '[]' NOT NULL,
	`missing_skills` text DEFAULT '[]' NOT NULL,
	`scored_at` integer NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_id`) REFERENCES `resumes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`source_platform` text NOT NULL,
	`source_url` text,
	`company` text,
	`title` text NOT NULL,
	`location` text,
	`is_us_based` integer,
	`is_remote` integer,
	`seniority` text,
	`required_skills` text DEFAULT '[]' NOT NULL,
	`preferred_skills` text DEFAULT '[]' NOT NULL,
	`opportunity_type` text,
	`salary_min` real,
	`salary_max` real,
	`description_summary` text,
	`raw_extracted_text` text NOT NULL,
	`content_hash` text NOT NULL,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `resumes` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`file_path` text NOT NULL,
	`parsed_skills` text DEFAULT '[]' NOT NULL,
	`parsed_experience` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL
);
