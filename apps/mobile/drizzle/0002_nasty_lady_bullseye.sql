CREATE TABLE `account` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bank` text NOT NULL,
	`last4` text NOT NULL,
	`label` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_bank_last4_key` ON `account` (`bank`,`last4`);--> statement-breakpoint
CREATE TABLE `source_event` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`sender` text,
	`received_at` integer NOT NULL,
	`raw_text` text,
	`parser_version` integer NOT NULL,
	`status` text NOT NULL,
	`reason` text,
	`dedupe_hash` text NOT NULL,
	`payment_id` integer,
	FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `source_event_dedupe_key` ON `source_event` (`dedupe_hash`);--> statement-breakpoint
CREATE INDEX `source_event_status_idx` ON `source_event` (`status`,`received_at`);--> statement-breakpoint
CREATE INDEX `source_event_payment_idx` ON `source_event` (`payment_id`);--> statement-breakpoint
ALTER TABLE `payment` ADD `source` text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `payment` ADD `linked_payment_id` integer;--> statement-breakpoint
ALTER TABLE `payment` ADD `transfer_peer_id` integer;