CREATE TABLE `application_status_events` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`changed_at` integer NOT NULL,
	`note` text,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `application_steps` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`sort_order` integer NOT NULL,
	`type` text NOT NULL,
	`custom_label` text,
	`step_status` text DEFAULT 'upcoming' NOT NULL,
	`scheduled_at` integer,
	`hear_back_by` integer,
	`completed_at` integer,
	`notes` text,
	`outcome_reason` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `applications` ADD `rejection_reason` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `next_action_at` integer;--> statement-breakpoint
ALTER TABLE `applications` ADD `one_liner` text;