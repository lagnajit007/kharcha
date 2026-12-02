CREATE TABLE `merchant_alias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`shop_id` integer NOT NULL,
	`alias_value` text NOT NULL,
	`alias_norm` text NOT NULL,
	`kind` text NOT NULL,
	`source` text DEFAULT 'auto' NOT NULL,
	`confidence` real DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shop`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merchant_alias_norm_kind_key` ON `merchant_alias` (`alias_norm`,`kind`);--> statement-breakpoint
CREATE INDEX `merchant_alias_shop_idx` ON `merchant_alias` (`shop_id`);--> statement-breakpoint
CREATE TABLE `merchant_logo` (
	`shop_id` integer PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`provider` text,
	`bundled_key` text,
	`domain` text,
	`remote_url` text,
	`cache_key` text,
	`local_path` text,
	`mime_type` text,
	`width` integer,
	`height` integer,
	`confidence` real DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_checked_at` integer,
	`next_retry_at` integer,
	`negative_until` integer,
	`error_reason` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shop`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `merchant_logo_status_retry_idx` ON `merchant_logo` (`status`,`next_retry_at`);--> statement-breakpoint
ALTER TABLE `payment` ADD `raw_payee` text;--> statement-breakpoint
ALTER TABLE `payment` ADD `raw_upi_id` text;--> statement-breakpoint
ALTER TABLE `shop` ADD `canonical_key` text;--> statement-breakpoint
ALTER TABLE `shop` ADD `merchant_kind` text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop` ADD `verified_domain` text;--> statement-breakpoint
ALTER TABLE `shop` ADD `resolution_confidence` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop` ADD `resolution_source` text;--> statement-breakpoint
ALTER TABLE `shop` ADD `user_confirmed` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `shop_canonical_key_idx` ON `shop` (`canonical_key`);