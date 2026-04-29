CREATE TABLE `ignoredUrls` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`userId` int NOT NULL,
	`url` text NOT NULL,
	`scanType` enum('site_audit','bulk_audit','orphan_scan','thin_content','redirect_check','duplicate_scan'),
	`reason` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ignoredUrls_id` PRIMARY KEY(`id`)
);
