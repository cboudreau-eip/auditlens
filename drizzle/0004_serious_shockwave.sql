CREATE TABLE `scanSnapshots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`userId` int NOT NULL,
	`scanType` enum('site_audit','bulk_audit','orphan_scan','thin_content','redirect_check','duplicate_scan') NOT NULL,
	`label` varchar(255) NOT NULL,
	`summary` text NOT NULL,
	`resultJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `scanSnapshots_id` PRIMARY KEY(`id`)
);
