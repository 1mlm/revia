CREATE TABLE `counters` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`reset_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `request_metrics` ADD `excluded` integer DEFAULT false NOT NULL;