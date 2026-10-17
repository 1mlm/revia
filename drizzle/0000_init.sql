CREATE TABLE `agent_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`report_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`internal` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`report_id`) REFERENCES `loss_reports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `cities` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`region` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `escrow_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`handover_id` text NOT NULL,
	`from_state` text NOT NULL,
	`to_state` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`handover_id`) REFERENCES `handovers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `found_items` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`point_id` text NOT NULL,
	`finder_id` text NOT NULL,
	`image_path` text NOT NULL,
	`image_mime` text NOT NULL,
	`category` text NOT NULL,
	`colour` text,
	`brand` text,
	`visible_marks` text DEFAULT '[]' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`is_document` integer DEFAULT false NOT NULL,
	`fee_tier` text NOT NULL,
	`fee_mad` integer NOT NULL,
	`status` text DEFAULT 'CUSTODY' NOT NULL,
	`reserved_report_id` text,
	`found_at` integer NOT NULL,
	`embedding` text,
	`ai_model` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`point_id`) REFERENCES `points`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`finder_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `items_point` ON `found_items` (`point_id`);--> statement-breakpoint
CREATE INDEX `items_status` ON `found_items` (`status`);--> statement-breakpoint
CREATE TABLE `handovers` (
	`id` text PRIMARY KEY NOT NULL,
	`report_id` text NOT NULL,
	`item_id` text NOT NULL,
	`mode` text NOT NULL,
	`dest_point_id` text,
	`proxy_name` text,
	`deadline` integer,
	`fee_mad` real DEFAULT 0 NOT NULL,
	`extra_mad` real DEFAULT 0 NOT NULL,
	`tip_mad` real DEFAULT 0 NOT NULL,
	`total_mad` real DEFAULT 0 NOT NULL,
	`split_finder` real DEFAULT 0 NOT NULL,
	`split_point` real DEFAULT 0 NOT NULL,
	`split_revia` real DEFAULT 0 NOT NULL,
	`escrow_state` text DEFAULT 'UNPAID' NOT NULL,
	`payment_ref` text,
	`code` text,
	`code_expires_at` integer,
	`code_attempts` integer DEFAULT 0 NOT NULL,
	`safe_spot` text,
	`window_start` integer,
	`window_end` integer,
	`delivered_at` integer,
	`released_at` integer,
	`release_reason` text,
	`verified_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`report_id`) REFERENCES `loss_reports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `found_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`dest_point_id`) REFERENCES `points`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `handover_report` ON `handovers` (`report_id`);--> statement-breakpoint
CREATE TABLE `karma_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`delta` integer NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `live_locations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`handover_id` text NOT NULL,
	`user_id` text NOT NULL,
	`side` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`expires_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`handover_id`) REFERENCES `handovers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `live_loc` ON `live_locations` (`handover_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `loss_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`owner_id` text NOT NULL,
	`input_text` text,
	`audio_path` text,
	`audio_mime` text,
	`transcript` text,
	`detected_lang` text,
	`translation_en` text,
	`translation_fr` text,
	`category` text,
	`colour` text,
	`brand` text,
	`distinctive_marks` text DEFAULT '[]' NOT NULL,
	`is_document` integer DEFAULT false NOT NULL,
	`is_stolen` integer DEFAULT false NOT NULL,
	`location_mode` text NOT NULL,
	`home_city_id` text,
	`lost_city_id` text,
	`pin_lat` real,
	`pin_lon` real,
	`radius_km` real,
	`transport` text,
	`origin_station_id` text,
	`dest_station_id` text,
	`origin_city_id` text,
	`dest_city_id` text,
	`route_stops` text DEFAULT '[]' NOT NULL,
	`route_geometry` text DEFAULT '[]' NOT NULL,
	`time_from` integer NOT NULL,
	`time_to` integer NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`follow_ups` text DEFAULT '[]' NOT NULL,
	`answers` text DEFAULT '{}' NOT NULL,
	`day_offset` integer DEFAULT 0 NOT NULL,
	`embedding` text,
	`matched_item_id` text,
	`proof_status` text DEFAULT 'NONE' NOT NULL,
	`fraud_flag` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`home_city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lost_city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `reports_owner` ON `loss_reports` (`owner_id`);--> statement-breakpoint
CREATE INDEX `reports_status` ON `loss_reports` (`status`);--> statement-breakpoint
CREATE TABLE `matches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`report_id` text NOT NULL,
	`item_id` text NOT NULL,
	`total` real NOT NULL,
	`s_category` real NOT NULL,
	`s_colour` real NOT NULL,
	`s_brand` real NOT NULL,
	`s_place` real NOT NULL,
	`s_time` real NOT NULL,
	`semantic` real,
	`level` text NOT NULL,
	`decision` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`report_id`) REFERENCES `loss_reports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `found_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `match_pair` ON `matches` (`report_id`,`item_id`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`report_id` text NOT NULL,
	`sender_id` text NOT NULL,
	`side` text NOT NULL,
	`text` text NOT NULL,
	`blocked` integer DEFAULT false NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`report_id`) REFERENCES `loss_reports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `payouts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`handover_id` text NOT NULL,
	`party` text NOT NULL,
	`party_ref` text,
	`amount_mad` real NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`handover_id`) REFERENCES `handovers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `points` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`city_id` text NOT NULL,
	`station_id` text,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`open_min` integer DEFAULT 360 NOT NULL,
	`close_min` integer DEFAULT 1320 NOT NULL,
	`is_247` integer DEFAULT false NOT NULL,
	`venue_name` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `proof_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`report_id` text NOT NULL,
	`item_id` text NOT NULL,
	`claimant_id` text NOT NULL,
	`answer` text NOT NULL,
	`passed` integer NOT NULL,
	`matched_count` integer NOT NULL,
	`feedback` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`report_id`) REFERENCES `loss_reports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`claimant_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `rail_edges` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`a` text NOT NULL,
	`b` text NOT NULL,
	`line` text NOT NULL,
	`km` real NOT NULL,
	FOREIGN KEY (`a`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`b`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sealed_details` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` text NOT NULL,
	`idx` integer NOT NULL,
	`text` text NOT NULL,
	`edited_by` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `found_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `stations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`city_id` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`name` text NOT NULL,
	`pass_hash` text NOT NULL,
	`role` text NOT NULL,
	`point_id` text,
	`venue_name` text,
	`home_city_id` text,
	`karma` integer DEFAULT 0 NOT NULL,
	`failed_proofs` integer DEFAULT 0 NOT NULL,
	`flagged` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`point_id`) REFERENCES `points`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`home_city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username` ON `users` (`username`);