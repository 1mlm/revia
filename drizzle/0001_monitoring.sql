CREATE TABLE `eval_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`batch_id` text NOT NULL,
	`eval_name` text NOT NULL,
	`run` integer NOT NULL,
	`passed` integer NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`commit` text DEFAULT '' NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `eval_batch` ON `eval_runs` (`batch_id`);--> statement-breakpoint
CREATE TABLE `request_metrics` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`method` text NOT NULL,
	`path` text NOT NULL,
	`status` integer NOT NULL,
	`ms` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `req_at` ON `request_metrics` (`at`);