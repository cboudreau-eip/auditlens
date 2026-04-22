/**
 * AuditLens — Migration Script
 * Migrates legacy sitemapProjects into the new projects + projectSitemaps system.
 *
 * For each legacy sitemapProject:
 *   1. Creates a new project with the same name
 *   2. Creates a projectSitemap under that project with the same type/content
 *   3. Preserves the original name, type, and content
 *
 * Note: Legacy scan stats (lastScannedAt, lastOrphanCount, lastWeakCount, lastTotalPages)
 * are NOT migrated because the new projectSitemaps table doesn't store scan summaries.
 * Those stats live in the auditHistory table going forward.
 *
 * This script is idempotent: it checks for existing projects with the same name
 * before creating duplicates.
 */
import { getDb } from "./db";
import { sitemapProjects, projects, projectSitemaps } from "../drizzle/schema";
import { eq } from "drizzle-orm";

export interface MigrationResult {
  totalLegacy: number;
  migrated: number;
  skipped: number;
  errors: { name: string; error: string }[];
}

/**
 * Run the migration from sitemapProjects to projects + projectSitemaps.
 * @param dryRun - If true, only report what would be migrated without making changes.
 */
export async function migrateSitemapProjects(dryRun = false): Promise<MigrationResult> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // Fetch all legacy sitemapProjects
  const legacyProjects = await db.select().from(sitemapProjects);

  const result: MigrationResult = {
    totalLegacy: legacyProjects.length,
    migrated: 0,
    skipped: 0,
    errors: [],
  };

  // Fetch existing projects to check for duplicates
  const existingProjects = await db.select().from(projects);
  const existingNames = new Set(existingProjects.map((p) => p.name.toLowerCase()));

  for (const legacy of legacyProjects) {
    try {
      // Check if a project with this name already exists
      if (existingNames.has(legacy.name.toLowerCase())) {
        // Check if the sitemap content already exists under that project
        const existingProject = existingProjects.find(
          (p) => p.name.toLowerCase() === legacy.name.toLowerCase()
        );
        if (existingProject) {
          const existingSitemaps = await db
            .select()
            .from(projectSitemaps)
            .where(eq(projectSitemaps.projectId, existingProject.id));

          const alreadyMigrated = existingSitemaps.some(
            (s) => s.content === legacy.content && s.type === legacy.type
          );

          if (alreadyMigrated) {
            result.skipped++;
            continue;
          }

          // Project exists but sitemap doesn't — add the sitemap
          if (!dryRun) {
            await db.insert(projectSitemaps).values({
              projectId: existingProject.id,
              name: legacy.name,
              type: legacy.type,
              content: legacy.content,
            });
          }
          result.migrated++;
          continue;
        }
      }

      if (!dryRun) {
        // Create new project
        const insertResult = await db.insert(projects).values({
          name: legacy.name,
          description: `Migrated from legacy sitemap project (ID: ${legacy.id})`,
        });
        const newProjectId = (insertResult as any)[0]?.insertId;

        if (!newProjectId) {
          result.errors.push({
            name: legacy.name,
            error: "Failed to get inserted project ID",
          });
          continue;
        }

        // Create sitemap under the new project
        await db.insert(projectSitemaps).values({
          projectId: newProjectId,
          name: legacy.name,
          type: legacy.type,
          content: legacy.content,
        });

        // Track the new name to avoid duplicates in the same batch
        existingNames.add(legacy.name.toLowerCase());
      }

      result.migrated++;
    } catch (err: any) {
      result.errors.push({
        name: legacy.name,
        error: err.message || "Unknown error",
      });
    }
  }

  return result;
}
