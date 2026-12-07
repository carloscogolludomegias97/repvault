PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_routine_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`routine_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`order_index` integer NOT NULL,
	`target_sets` integer DEFAULT 3 NOT NULL,
	`target_reps` text DEFAULT '10' NOT NULL,
	`rest_seconds` integer DEFAULT 90 NOT NULL,
	`notes` text,
	FOREIGN KEY (`routine_id`) REFERENCES `routines`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_routine_exercises`("id", "routine_id", "exercise_id", "order_index", "target_sets", "target_reps", "rest_seconds", "notes") SELECT "id", "routine_id", "exercise_id", "order_index", "target_sets", "target_reps", "rest_seconds", "notes" FROM `routine_exercises`;--> statement-breakpoint
DROP TABLE `routine_exercises`;--> statement-breakpoint
ALTER TABLE `__new_routine_exercises` RENAME TO `routine_exercises`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `routine_exercises_routine_order_idx` ON `routine_exercises` (`routine_id`,`order_index`);--> statement-breakpoint
CREATE INDEX `routine_exercises_exercise_idx` ON `routine_exercises` (`exercise_id`);