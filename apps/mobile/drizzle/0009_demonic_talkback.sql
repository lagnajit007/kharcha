CREATE TABLE `shop_item_stat_credit` (
	`payment_id` integer NOT NULL,
	`shop_id` integer NOT NULL,
	`item_id` integer NOT NULL,
	`amount_bucket` integer NOT NULL,
	`credits` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`payment_id`, `shop_id`, `item_id`, `amount_bucket`),
	FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`shop_id`) REFERENCES `shop`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "shop_item_stat_credit_positive" CHECK("shop_item_stat_credit"."credits" > 0)
);
--> statement-breakpoint
CREATE INDEX `shop_item_stat_credit_shop_idx` ON `shop_item_stat_credit` (`shop_id`);--> statement-breakpoint
CREATE INDEX `shop_item_stat_credit_item_idx` ON `shop_item_stat_credit` (`item_id`);