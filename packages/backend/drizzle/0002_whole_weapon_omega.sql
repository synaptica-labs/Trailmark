ALTER TABLE `job_scores` ADD `experience_gaps` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `jobs` ADD `required_skill_years` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `jobs` ADD `preferred_skill_years` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `resumes` ADD `parsed_skill_years` text DEFAULT '[]' NOT NULL;