CREATE TABLE `wards` (
	`id` text PRIMARY KEY NOT NULL,
	`hp` integer NOT NULL,
	`max_hp` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `heroes` ADD `ward_id` text;