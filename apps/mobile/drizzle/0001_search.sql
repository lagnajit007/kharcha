-- Full-text search over each payment's shop name, item names and note (PRD v2 §8).
-- FTS4 (available in Expo's SQLite and in the test engine); docid = payment.id.
-- Rows are written by the repository whenever a payment, its shop or its items change.
CREATE VIRTUAL TABLE `payment_fts` USING fts4(`body`, tokenize=unicode61);
