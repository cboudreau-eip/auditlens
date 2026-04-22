import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the db module
const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockFrom = vi.fn();
const mockWhere = vi.fn();
const mockValues = vi.fn();

vi.mock("./db", () => ({
  getDb: vi.fn(),
}));

vi.mock("../drizzle/schema", () => ({
  sitemapProjects: { id: "id", name: "name" },
  projects: { id: "id", name: "name" },
  projectSitemaps: { id: "id", projectId: "projectId" },
}));

vi.mock("drizzle-orm", () => ({
  eq: vi.fn((a, b) => ({ field: a, value: b })),
}));

import { getDb } from "./db";
import { migrateSitemapProjects } from "./migrateSitemapProjects";

const mockedGetDb = vi.mocked(getDb);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("migrateSitemapProjects", () => {
  it("throws when database is not available", async () => {
    mockedGetDb.mockResolvedValue(null);
    await expect(migrateSitemapProjects()).rejects.toThrow("Database not available");
  });

  it("returns zero counts when no legacy projects exist", async () => {
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockResolvedValue([]),
      }),
      insert: vi.fn(),
    };
    mockedGetDb.mockResolvedValue(db as any);

    const result = await migrateSitemapProjects();

    expect(result.totalLegacy).toBe(0);
    expect(result.migrated).toBe(0);
    expect(result.skipped).toBe(0);
    expect(result.errors).toHaveLength(0);
  });

  it("migrates a legacy project when no duplicates exist", async () => {
    const legacyProjects = [
      { id: 1, name: "Test Site", type: "sitemap_url", content: "https://example.com/sitemap.xml" },
    ];
    const existingProjects: any[] = [];

    let selectCallCount = 0;
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockImplementation(() => {
          selectCallCount++;
          if (selectCallCount === 1) return Promise.resolve(legacyProjects); // sitemapProjects
          if (selectCallCount === 2) return Promise.resolve(existingProjects); // projects
          return Promise.resolve([]);
        }),
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockResolvedValue([{ insertId: 10 }]),
      }),
    };
    mockedGetDb.mockResolvedValue(db as any);

    const result = await migrateSitemapProjects();

    expect(result.totalLegacy).toBe(1);
    expect(result.migrated).toBe(1);
    expect(result.skipped).toBe(0);
    expect(db.insert).toHaveBeenCalledTimes(2); // project + sitemap
  });

  it("skips already-migrated projects", async () => {
    const legacyProjects = [
      { id: 1, name: "Test Site", type: "sitemap_url", content: "https://example.com/sitemap.xml" },
    ];
    const existingProjects = [
      { id: 10, name: "Test Site" },
    ];
    const existingSitemaps = [
      { content: "https://example.com/sitemap.xml", type: "sitemap_url" },
    ];

    let selectCallCount = 0;
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockImplementation(() => {
          selectCallCount++;
          if (selectCallCount === 1) return Promise.resolve(legacyProjects);
          if (selectCallCount === 2) return Promise.resolve(existingProjects);
          return {
            where: vi.fn().mockResolvedValue(existingSitemaps),
          };
        }),
      }),
      insert: vi.fn(),
    };
    mockedGetDb.mockResolvedValue(db as any);

    const result = await migrateSitemapProjects();

    expect(result.totalLegacy).toBe(1);
    expect(result.migrated).toBe(0);
    expect(result.skipped).toBe(1);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("dry run does not insert anything", async () => {
    const legacyProjects = [
      { id: 1, name: "Test Site", type: "sitemap_url", content: "https://example.com/sitemap.xml" },
    ];

    let selectCallCount = 0;
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockImplementation(() => {
          selectCallCount++;
          if (selectCallCount === 1) return Promise.resolve(legacyProjects);
          if (selectCallCount === 2) return Promise.resolve([]);
          return Promise.resolve([]);
        }),
      }),
      insert: vi.fn(),
    };
    mockedGetDb.mockResolvedValue(db as any);

    const result = await migrateSitemapProjects(true);

    expect(result.totalLegacy).toBe(1);
    expect(result.migrated).toBe(1);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("adds sitemap to existing project when content differs", async () => {
    const legacyProjects = [
      { id: 1, name: "Test Site", type: "sitemap_url", content: "https://example.com/sitemap2.xml" },
    ];
    const existingProjects = [
      { id: 10, name: "Test Site" },
    ];
    const existingSitemaps = [
      { content: "https://example.com/sitemap1.xml", type: "sitemap_url" },
    ];

    let selectCallCount = 0;
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockImplementation(() => {
          selectCallCount++;
          if (selectCallCount === 1) return Promise.resolve(legacyProjects);
          if (selectCallCount === 2) return Promise.resolve(existingProjects);
          return {
            where: vi.fn().mockResolvedValue(existingSitemaps),
          };
        }),
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockResolvedValue([{ insertId: 20 }]),
      }),
    };
    mockedGetDb.mockResolvedValue(db as any);

    const result = await migrateSitemapProjects();

    expect(result.totalLegacy).toBe(1);
    expect(result.migrated).toBe(1);
    expect(result.skipped).toBe(0);
    expect(db.insert).toHaveBeenCalledTimes(1); // Only sitemap, not project
  });

  it("records errors for failed migrations", async () => {
    const legacyProjects = [
      { id: 1, name: "Broken Site", type: "sitemap_url", content: "https://example.com/sitemap.xml" },
    ];

    let selectCallCount = 0;
    const db = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockImplementation(() => {
          selectCallCount++;
          if (selectCallCount === 1) return Promise.resolve(legacyProjects);
          if (selectCallCount === 2) return Promise.resolve([]);
          return Promise.resolve([]);
        }),
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockRejectedValue(new Error("DB constraint violation")),
      }),
    };
    mockedGetDb.mockResolvedValue(db as any);

    const result = await migrateSitemapProjects();

    expect(result.totalLegacy).toBe(1);
    expect(result.migrated).toBe(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].name).toBe("Broken Site");
    expect(result.errors[0].error).toContain("DB constraint violation");
  });
});
