CREATE TABLE `category` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`icon` text,
	`colour` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_name_key` ON `category` (lower("name"));--> statement-breakpoint
CREATE TABLE `item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`category_id` integer,
	`unit` text,
	`archived` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_name_key` ON `item` (lower("name"));--> statement-breakpoint
CREATE TABLE `item_line` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`payment_id` integer NOT NULL,
	`item_id` integer,
	`qty` real DEFAULT 1 NOT NULL,
	`amount_paise` integer NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "item_line_amount_positive" CHECK("item_line"."amount_paise" > 0),
	CONSTRAINT "item_line_qty_positive" CHECK("item_line"."qty" > 0)
);
--> statement-breakpoint
CREATE INDEX `item_line_item_idx` ON `item_line` (`item_id`);--> statement-breakpoint
CREATE INDEX `item_line_payment_idx` ON `item_line` (`payment_id`);--> statement-breakpoint
CREATE TABLE `payment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`amount_paise` integer NOT NULL,
	`direction` text DEFAULT 'debit' NOT NULL,
	`occurred_at` integer NOT NULL,
	`shop_id` integer,
	`upi_app` text,
	`account_id` integer,
	`upi_ref` text,
	`status` text DEFAULT 'untagged' NOT NULL,
	`kind` text DEFAULT 'spend' NOT NULL,
	`paid_for_name` text,
	`settled_at` integer,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shop`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "payment_amount_positive" CHECK("payment"."amount_paise" > 0)
);
--> statement-breakpoint
CREATE INDEX `payment_occurred_at_idx` ON `payment` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `payment_shop_idx` ON `payment` (`shop_id`);--> statement-breakpoint
CREATE INDEX `payment_upi_ref_idx` ON `payment` (`upi_ref`);--> statement-breakpoint
CREATE TABLE `setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shop` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`display_name` text NOT NULL,
	`aliases` text DEFAULT '[]' NOT NULL,
	`upi_ids` text DEFAULT '[]' NOT NULL,
	`default_category_id` integer,
	FOREIGN KEY (`default_category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_name_key` ON `shop` (lower("display_name"));--> statement-breakpoint
CREATE TABLE `shop_item_stat` (
	`shop_id` integer NOT NULL,
	`item_id` integer NOT NULL,
	`amount_bucket` integer NOT NULL,
	`times_chosen` integer DEFAULT 0 NOT NULL,
	`last_chosen_at` integer NOT NULL,
	PRIMARY KEY(`shop_id`, `item_id`, `amount_bucket`),
	FOREIGN KEY (`shop_id`) REFERENCES `shop`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE cascade
);
