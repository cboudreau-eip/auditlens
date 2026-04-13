import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser, InsertSitemapProject, SitemapProject, users, sitemapProjects,
  projects, projectSitemaps,
  type Project, type InsertProject,
  type ProjectSitemap, type InsertProjectSitemap,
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
