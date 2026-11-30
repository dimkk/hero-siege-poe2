CREATE TABLE `banners` (
	`territory` text PRIMARY KEY NOT NULL,
	`iron` integer DEFAULT 0 NOT NULL,
	`cinder` integer DEFAULT 0 NOT NULL,
	`hollow` integer DEFAULT 0 NOT NULL,
	`victories` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `enlistments` (
	`account` text NOT NULL,
	`id` text NOT NULL,
	`applied` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`account`, `id`)
);
--> statement-breakpoint
CREATE TABLE `equipment` (
	`account` text NOT NULL,
	`item` text NOT NULL,
	PRIMARY KEY(`account`, `item`)
);
--> statement-breakpoint
CREATE TABLE `heroes` (
	`account` text PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`name` text DEFAULT 'Varek' NOT NULL,
	`faction` text DEFAULT 'iron' NOT NULL,
	`gold` integer DEFAULT 320 NOT NULL,
	`experience` integer DEFAULT 0 NOT NULL,
	`troops` integer DEFAULT 2 NOT NULL,
	`equipped` text DEFAULT 'watchblade' NOT NULL,
	`wins` integer DEFAULT 0 NOT NULL,
	`seen` integer NOT NULL,
	`x` real DEFAULT 0.5 NOT NULL,
	`y` real DEFAULT 0.62 NOT NULL,
	`run_id` text,
	`territory` text,
	`tier` integer DEFAULT 1 NOT NULL,
	`started` integer DEFAULT 0 NOT NULL,
	`pulse` integer DEFAULT 0 NOT NULL,
	`pulses` integer DEFAULT 0 NOT NULL,
	`strikes` integer DEFAULT 0 NOT NULL,
	`skill` text DEFAULT 'idle' NOT NULL,
	`skill_at` integer DEFAULT 0 NOT NULL,
	`seq` integer DEFAULT -1 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `heroes_public_id_unique` ON `heroes` (`public_id`);--> statement-breakpoint
CREATE INDEX `heroes_presence_idx` ON `heroes` (`seen`);--> statement-breakpoint
CREATE INDEX `heroes_territory_idx` ON `heroes` (`territory`,`tier`,`seen`);--> statement-breakpoint
CREATE TABLE `victories` (
	`id` text PRIMARY KEY NOT NULL,
	`account` text NOT NULL,
	`territory` text NOT NULL,
	`faction` text NOT NULL,
	`gold` integer NOT NULL,
	`xp` integer NOT NULL,
	`influence` integer NOT NULL,
	`item` text NOT NULL
);
