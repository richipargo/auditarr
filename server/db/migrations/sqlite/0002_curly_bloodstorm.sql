ALTER TABLE `messages` ADD `acknowledgedAt` integer;--> statement-breakpoint
CREATE INDEX `messages_acknowledged_at_idx` ON `messages` (`acknowledgedAt`);