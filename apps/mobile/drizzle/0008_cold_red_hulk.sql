ALTER TABLE `payment` ADD `idempotency_key` text;--> statement-breakpoint
CREATE UNIQUE INDEX `payment_idempotency_key_key` ON `payment` (`idempotency_key`);