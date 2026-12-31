CREATE TABLE `app_setting` (
	`app_id` text PRIMARY KEY NOT NULL,
	`enabled` integer NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "app_setting_enabled_check" CHECK(enabled IN (0, 1))
);
