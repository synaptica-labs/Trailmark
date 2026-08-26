CREATE TABLE `job_extract_cache` (
	`id` text PRIMARY KEY NOT NULL,
	`source_platform` text NOT NULL,
	`source_url` text,
	`content_hash` text NOT NULL,
	`company` text,
	`title` text NOT NULL,
	`extraction` text NOT NULL,
	`raw_extracted_text` text NOT NULL,
	`fetched_at` integer NOT NULL
);
