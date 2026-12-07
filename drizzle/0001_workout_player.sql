DROP INDEX `workout_sets_exercise_idx`;--> statement-breakpoint
DROP INDEX `workout_sets_session_idx`;--> statement-breakpoint
ALTER TABLE `workout_sets` ADD `exercise_order` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `workout_sets_exercise_session_idx` ON `workout_sets` (`exercise_id`,`session_id`);--> statement-breakpoint
CREATE INDEX `workout_sets_session_idx` ON `workout_sets` (`session_id`,`exercise_order`,`set_number`);--> statement-breakpoint
CREATE INDEX `workout_sessions_ended_at_idx` ON `workout_sessions` (`ended_at`);