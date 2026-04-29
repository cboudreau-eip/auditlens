import { int, mediumtext, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// TODO: Add your tables here

export const sitemapProjects = mysqlTable("sitemapProjects", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  /** 'sitemap_url' = single sitemap URL, 'url_list' = newline-separated URL list */
  type: mysqlEnum("type", ["sitemap_url", "url_list"]).notNull(),
  /** The sitemap URL or newline-separated URL list content */
  content: text("content").notNull(),
  /** Stats from the most recent scan — nullable until first scan */
  lastScannedAt: timestamp("lastScannedAt"),
  lastOrphanCount: int("lastOrphanCount"),
  lastWeakCount: int("lastWeakCount"),
  lastTotalPages: int("lastTotalPages"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type SitemapProject = typeof sitemapProjects.$inferSelect;
export type InsertSitemapProject = typeof sitemapProjects.$inferInsert;

/* ------------------------------------------------------------------ */
/*  Projects Hub                                                       */
/* ------------------------------------------------------------------ */

export const projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Project = typeof projects.$inferSelect;
export type InsertProject = typeof projects.$inferInsert;

export const projectSitemaps = mysqlTable("projectSitemaps", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  /** 'sitemap_url' = single sitemap URL, 'url_list' = newline-separated URL list */
  type: mysqlEnum("type", ["sitemap_url", "url_list"]).notNull(),
  /** The sitemap URL or newline-separated URL list content */
  content: text("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ProjectSitemap = typeof projectSitemaps.$inferSelect;
export type InsertProjectSitemap = typeof projectSitemaps.$inferInsert;

/* ------------------------------------------------------------------ */
/*  Audit History — persists scan results for dashboard & trends       */
/* ------------------------------------------------------------------ */

export const auditHistory = mysqlTable("auditHistory", {
  id: int("id").autoincrement().primaryKey(),
  /** Which tool produced this record */
  toolType: mysqlEnum("toolType", ["site_audit", "bulk_audit", "orphan_scan", "redirect_check", "duplicate_scan"]).notNull(),
  /** Optional link to a project */
  projectId: int("projectId"),
  /** The primary URL or sitemap URL scanned */
  targetUrl: text("targetUrl"),
  /** Overall score (0-100) if applicable */
  score: int("score"),
  /** Total pages/URLs involved in the scan */
  totalPages: int("totalPages"),
  /** Count of errors/critical issues found */
  errorCount: int("errorCount"),
  /** Count of warnings found */
  warningCount: int("warningCount"),
  /** Count of passed checks */
  passedCount: int("passedCount"),
  /** JSON blob for tool-specific summary data */
  metadata: text("metadata"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AuditHistory = typeof auditHistory.$inferSelect;
export type InsertAuditHistory = typeof auditHistory.$inferInsert;

/* ------------------------------------------------------------------ */
/*  Scan Snapshots — full result blobs saved to a project              */
/* ------------------------------------------------------------------ */

export const scanSnapshots = mysqlTable("scanSnapshots", {
  id: int("id").autoincrement().primaryKey(),
  /** The project this snapshot belongs to */
  projectId: int("projectId").notNull(),
  /** User who saved the snapshot */
  userId: int("userId").notNull(),
  /** Which tool produced this snapshot */
  scanType: mysqlEnum("scanType", [
    "site_audit",
    "bulk_audit",
    "orphan_scan",
    "thin_content",
    "redirect_check",
    "duplicate_scan",
  ]).notNull(),
  /** Human-readable label (e.g. "Orphan scan — Apr 24 2026") */
  label: varchar("label", { length: 255 }).notNull(),
  /** Compact summary stats stored as JSON (score, totalPages, errorCount, etc.) */
  summary: text("summary").notNull(),
  /** Full result payload as JSON — may be large (up to 16 MB) */
  resultJson: mediumtext("resultJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ScanSnapshot = typeof scanSnapshots.$inferSelect;
export type InsertScanSnapshot = typeof scanSnapshots.$inferInsert;

/* ------------------------------------------------------------------ */
/*  Ignored URLs — per-project ignore list for scan tools              */
/* ------------------------------------------------------------------ */

export const ignoredUrls = mysqlTable("ignoredUrls", {
  id: int("id").autoincrement().primaryKey(),
  /** The project this ignore rule belongs to */
  projectId: int("projectId").notNull(),
  /** User who ignored the URL */
  userId: int("userId").notNull(),
  /** The URL to ignore */
  url: text("url").notNull(),
  /** Which scan tool this ignore applies to (null = all tools) */
  scanType: mysqlEnum("scanType", [
    "site_audit",
    "bulk_audit",
    "orphan_scan",
    "thin_content",
    "redirect_check",
    "duplicate_scan",
  ]),
  /** Optional reason for ignoring */
  reason: varchar("reason", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type IgnoredUrl = typeof ignoredUrls.$inferSelect;
export type InsertIgnoredUrl = typeof ignoredUrls.$inferInsert;