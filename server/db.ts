import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { desc, sql, count } from "drizzle-orm";
import {
  InsertUser, InsertSitemapProject, SitemapProject, users, sitemapProjects,
  projects, projectSitemaps,
  auditHistory,
  scanSnapshots,
  type Project, type InsertProject,
  type ProjectSitemap, type InsertProjectSitemap,
  type AuditHistory, type InsertAuditHistory,
  type ScanSnapshot, type InsertScanSnapshot,
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// TODO: add feature queries here as your schema grows.

/* ------------------------------------------------------------------ */
/*  Sitemap Projects                                                   */
/* ------------------------------------------------------------------ */

export async function listSitemapProjects(): Promise<SitemapProject[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(sitemapProjects).orderBy(sitemapProjects.updatedAt);
}

export async function getSitemapProject(id: number): Promise<SitemapProject | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(sitemapProjects).where(eq(sitemapProjects.id, id)).limit(1);
  return rows[0];
}

export async function createSitemapProject(data: Omit<InsertSitemapProject, 'id' | 'createdAt' | 'updatedAt'>): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  const result = await db.insert(sitemapProjects).values(data);
  return (result as any)[0]?.insertId ?? 0;
}

export async function updateSitemapProject(
  id: number,
  data: Partial<Pick<SitemapProject, 'name' | 'content' | 'type' | 'lastScannedAt' | 'lastOrphanCount' | 'lastWeakCount' | 'lastTotalPages'>>
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.update(sitemapProjects).set(data).where(eq(sitemapProjects.id, id));
}

export async function deleteSitemapProject(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.delete(sitemapProjects).where(eq(sitemapProjects.id, id));
}

/* ------------------------------------------------------------------ */
/*  Projects Hub                                                       */
/* ------------------------------------------------------------------ */

export async function listProjects(): Promise<Project[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projects).orderBy(projects.updatedAt);
}

export async function getProject(id: number): Promise<Project | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return rows[0];
}

export async function createProject(data: { name: string; description?: string | null }): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  const result = await db.insert(projects).values(data);
  return (result as any)[0]?.insertId ?? 0;
}

export async function updateProject(
  id: number,
  data: Partial<Pick<Project, 'name' | 'description'>>
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.update(projects).set(data).where(eq(projects.id, id));
}

export async function deleteProject(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  // Delete all sitemaps belonging to this project first
  await db.delete(projectSitemaps).where(eq(projectSitemaps.projectId, id));
  await db.delete(projects).where(eq(projects.id, id));
}

/* ------------------------------------------------------------------ */
/*  Project Sitemaps                                                   */
/* ------------------------------------------------------------------ */

export async function listProjectSitemaps(projectId: number): Promise<ProjectSitemap[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectSitemaps).where(eq(projectSitemaps.projectId, projectId)).orderBy(projectSitemaps.updatedAt);
}

export async function listAllProjectSitemaps(): Promise<(ProjectSitemap & { projectName: string })[]> {
  const db = await getDb();
  if (!db) return [];
  const allProjects = await db.select().from(projects);
  const allSitemaps = await db.select().from(projectSitemaps);
  const projectMap = new Map(allProjects.map(p => [p.id, p.name]));
  return allSitemaps.map(s => ({ ...s, projectName: projectMap.get(s.projectId) ?? 'Unknown' }));
}

export async function getProjectSitemap(id: number): Promise<ProjectSitemap | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(projectSitemaps).where(eq(projectSitemaps.id, id)).limit(1);
  return rows[0];
}

export async function createProjectSitemap(data: { projectId: number; name: string; type: 'sitemap_url' | 'url_list'; content: string }): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  const result = await db.insert(projectSitemaps).values(data);
  return (result as any)[0]?.insertId ?? 0;
}

export async function updateProjectSitemap(
  id: number,
  data: Partial<Pick<ProjectSitemap, 'name' | 'content' | 'type'>>
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.update(projectSitemaps).set(data).where(eq(projectSitemaps.id, id));
}

export async function deleteProjectSitemap(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.delete(projectSitemaps).where(eq(projectSitemaps.id, id));
}

/* ------------------------------------------------------------------ */
/*  Audit History                                                      */
/* ------------------------------------------------------------------ */

export async function createAuditRecord(data: Omit<InsertAuditHistory, 'id' | 'createdAt'>): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  const result = await db.insert(auditHistory).values(data);
  return (result as any)[0]?.insertId ?? 0;
}

export async function listRecentAudits(limit = 20): Promise<AuditHistory[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(auditHistory).orderBy(desc(auditHistory.createdAt)).limit(limit);
}

export async function getDashboardStats() {
  const db = await getDb();
  if (!db) return {
    totalScans: 0,
    totalPagesScanned: 0,
    totalErrors: 0,
    totalWarnings: 0,
    totalPassed: 0,
    avgScore: 0,
    projectCount: 0,
    sitemapCount: 0,
    recentAudits: [] as AuditHistory[],
    scansByTool: [] as { toolType: string; count: number }[],
    scoreTimeline: [] as { date: string; avgScore: number; scanCount: number }[],
  };

  // Aggregate audit stats
  // Use COALESCE(score, derived_score) so tools that don't store a direct score
  // still contribute to the average via their error/warning/passed counts.
  const [aggResult] = await db.select({
    totalScans: count(),
    totalPagesScanned: sql<number>`COALESCE(SUM(totalPages), 0)`,
    totalErrors: sql<number>`COALESCE(SUM(errorCount), 0)`,
    totalWarnings: sql<number>`COALESCE(SUM(warningCount), 0)`,
    totalPassed: sql<number>`COALESCE(SUM(passedCount), 0)`,
    avgScore: sql<number>`COALESCE(AVG(
      COALESCE(score,
        CASE WHEN (COALESCE(errorCount,0) + COALESCE(warningCount,0) + COALESCE(passedCount,0)) > 0
          THEN ROUND(((COALESCE(passedCount,0) + COALESCE(warningCount,0) * 0.5) / (COALESCE(errorCount,0) + COALESCE(warningCount,0) + COALESCE(passedCount,0))) * 100)
          ELSE NULL
        END
      )
    ), 0)`,
  }).from(auditHistory);

  // Project count
  const [projectResult] = await db.select({ count: count() }).from(projects);
  // Sitemap count
  const [sitemapResult] = await db.select({ count: count() }).from(projectSitemaps);

  // Recent audits
  const recentAudits = await db.select().from(auditHistory).orderBy(desc(auditHistory.createdAt)).limit(10);

  // Scans by tool type
  const scansByTool = await db.select({
    toolType: auditHistory.toolType,
    count: count(),
  }).from(auditHistory).groupBy(auditHistory.toolType);

  // Score timeline (last 30 days, grouped by date)
  // Use the same COALESCE(score, derived_score) logic for the timeline
  const scoreTimeline = await db.select({
    date: sql<string>`DATE(createdAt)`,
    avgScore: sql<number>`ROUND(AVG(
      COALESCE(score,
        CASE WHEN (COALESCE(errorCount,0) + COALESCE(warningCount,0) + COALESCE(passedCount,0)) > 0
          THEN ROUND(((COALESCE(passedCount,0) + COALESCE(warningCount,0) * 0.5) / (COALESCE(errorCount,0) + COALESCE(warningCount,0) + COALESCE(passedCount,0))) * 100)
          ELSE NULL
        END
      )
    ), 1)`,
    scanCount: count(),
  }).from(auditHistory)
    .where(sql`createdAt >= DATE_SUB(NOW(), INTERVAL 30 DAY)`)
    .groupBy(sql`DATE(createdAt)`)
    .orderBy(sql`DATE(createdAt)`);

  return {
    totalScans: Number(aggResult.totalScans) || 0,
    totalPagesScanned: Number(aggResult.totalPagesScanned) || 0,
    totalErrors: Number(aggResult.totalErrors) || 0,
    totalWarnings: Number(aggResult.totalWarnings) || 0,
    totalPassed: Number(aggResult.totalPassed) || 0,
    avgScore: Math.round(Number(aggResult.avgScore) || 0),
    projectCount: Number(projectResult.count) || 0,
    sitemapCount: Number(sitemapResult.count) || 0,
    recentAudits,
    scansByTool: scansByTool.map(s => ({ toolType: s.toolType, count: Number(s.count) })),
    scoreTimeline: scoreTimeline.map(s => ({ date: String(s.date), avgScore: Number(s.avgScore), scanCount: Number(s.scanCount) })),
  };
}

/* ------------------------------------------------------------------ */
/*  Scan Snapshots                                                      */
/* ------------------------------------------------------------------ */

/** Save a full scan result to a project. Returns the new snapshot id. */
export async function createScanSnapshot(
  data: Omit<InsertScanSnapshot, 'id' | 'createdAt'>
): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  const result = await db.insert(scanSnapshots).values(data);
  return (result as any)[0]?.insertId ?? 0;
}

/** List all snapshots for a project, newest first. Does NOT include resultJson (too large). */
export async function listScanSnapshots(projectId: number): Promise<Omit<ScanSnapshot, 'resultJson'>[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: scanSnapshots.id,
      projectId: scanSnapshots.projectId,
      userId: scanSnapshots.userId,
      scanType: scanSnapshots.scanType,
      label: scanSnapshots.label,
      summary: scanSnapshots.summary,
      createdAt: scanSnapshots.createdAt,
    })
    .from(scanSnapshots)
    .where(eq(scanSnapshots.projectId, projectId))
    .orderBy(desc(scanSnapshots.createdAt));
}

/** Get a single snapshot including the full result JSON. */
export async function getScanSnapshot(id: number): Promise<ScanSnapshot | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(scanSnapshots).where(eq(scanSnapshots.id, id)).limit(1);
  return rows[0];
}

/** Delete a snapshot. Caller must verify ownership before calling. */
export async function deleteScanSnapshot(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.delete(scanSnapshots).where(eq(scanSnapshots.id, id));
}

/** Delete all snapshots for a project (used when deleting a project). */
export async function deleteProjectScanSnapshots(projectId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(scanSnapshots).where(eq(scanSnapshots.projectId, projectId));
}

/* ------------------------------------------------------------------ */
/*  Ignored URLs                                                       */
/* ------------------------------------------------------------------ */

import { and, isNull, inArray } from "drizzle-orm";
import { ignoredUrls, type IgnoredUrl, type InsertIgnoredUrl } from "../drizzle/schema";

/** Add a single URL to the ignore list. Returns the new row id. */
export async function addIgnoredUrl(
  data: Omit<InsertIgnoredUrl, 'id' | 'createdAt'>
): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  const result = await db.insert(ignoredUrls).values(data);
  return (result as any)[0]?.insertId ?? 0;
}

/** Add multiple URLs to the ignore list at once. Returns the count inserted. */
export async function bulkAddIgnoredUrls(
  rows: Omit<InsertIgnoredUrl, 'id' | 'createdAt'>[]
): Promise<number> {
  if (rows.length === 0) return 0;
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.insert(ignoredUrls).values(rows);
  return rows.length;
}

/** List all ignored URLs for a project, optionally filtered by scanType. */
export async function listIgnoredUrls(
  projectId: number,
  scanType?: string | null
): Promise<IgnoredUrl[]> {
  const db = await getDb();
  if (!db) return [];
  const conditions = [eq(ignoredUrls.projectId, projectId)];
  if (scanType) {
    // Return URLs ignored for this specific tool OR for all tools (scanType = null)
    conditions.push(
      sql`(${ignoredUrls.scanType} = ${scanType} OR ${ignoredUrls.scanType} IS NULL)`
    );
  }
  return db
    .select()
    .from(ignoredUrls)
    .where(and(...conditions))
    .orderBy(desc(ignoredUrls.createdAt));
}

/** Get just the URL strings for quick filtering. */
export async function getIgnoredUrlSet(
  projectId: number,
  scanType?: string | null
): Promise<Set<string>> {
  const rows = await listIgnoredUrls(projectId, scanType);
  return new Set(rows.map(r => r.url));
}

/** Remove a single ignored URL by id. */
export async function removeIgnoredUrl(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.delete(ignoredUrls).where(eq(ignoredUrls.id, id));
}

/** Remove multiple ignored URLs by ids. */
export async function bulkRemoveIgnoredUrls(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  await db.delete(ignoredUrls).where(inArray(ignoredUrls.id, ids));
}

/** Delete all ignored URLs for a project (used when deleting a project). */
export async function deleteProjectIgnoredUrls(projectId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(ignoredUrls).where(eq(ignoredUrls.projectId, projectId));
}
