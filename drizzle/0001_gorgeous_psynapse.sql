CREATE TABLE `sitemapProjects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`type` enum('sitemap_url','url_list') NOT NULL,
	`content` text NOT NULL,
	`lastScannedAt` timestamp,
	`lastOrphanCount` int,
	`lastWeakCount` int,
	`lastTotalPages` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sitemapProjects_id` PRIMARY KEY(`id`)
);
