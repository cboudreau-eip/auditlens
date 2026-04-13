CREATE TABLE `auditHistory` (
	`id` int AUTO_INCREMENT NOT NULL,
	`toolType` enum('site_audit','bulk_audit','orphan_scan','redirect_check','duplicate_scan') NOT NULL,
	`projectId` int,
	`targetUrl` text,
	`score` int,
	`totalPages` int,
	`errorCount` int,
	`warningCount` int,
	`passedCount` int,
	`metadata` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `auditHistory_id` PRIMARY KEY(`id`)
);
