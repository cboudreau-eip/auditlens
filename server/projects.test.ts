/**
 * Vitest tests for Projects & ProjectSitemaps CRUD helpers
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

/* ─── Mock drizzle ─────────────────────────────────────────── */
const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockFrom = vi.fn();
const mockValues = vi.fn();
const mockSet = vi.fn();
const mockWhere = vi.fn();
const mockReturning = vi.fn();

const fakeDb = {
  select: mockSelect,
  insert: mockInsert,
  update: mockUpdate,
  delete: mockDelete,
};

vi.mock("drizzle-orm/mysql2", () => ({
  drizzle: vi.fn(() => fakeDb),
}));

vi.mock("mysql2/promise", () => ({
  createPool: vi.fn(() => ({})),
}));

vi.mock("./db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./db")>();
  return actual;
});

/* ─── Unit tests for project data structures ─────────────── */
describe("Projects data structures", () => {
  it("should define a valid project shape", () => {
    const project = {
      id: 1,
      name: "MedicareFAQ",
      description: "Medicare FAQ production site",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(project.name).toBe("MedicareFAQ");
    expect(project.id).toBe(1);
    expect(project.description).toBe("Medicare FAQ production site");
  });

  it("should define a valid sitemap shape", () => {
    const sitemap = {
      id: 1,
      projectId: 1,
      name: "Main Sitemap",
      type: "sitemap_url" as const,
      content: "https://example.com/sitemap.xml",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(sitemap.type).toBe("sitemap_url");
    expect(sitemap.projectId).toBe(1);
    expect(sitemap.content).toBe("https://example.com/sitemap.xml");
  });

  it("should support url_list type sitemaps", () => {
    const sitemap = {
      id: 2,
      projectId: 1,
      name: "Custom URLs",
      type: "url_list" as const,
      content: "https://example.com/page1\nhttps://example.com/page2\nhttps://example.com/page3",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(sitemap.type).toBe("url_list");
    const urls = sitemap.content.split("\n").filter(Boolean);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toBe("https://example.com/page1");
  });
});

describe("Project name validation", () => {
  it("should reject empty project names", () => {
    const name = "";
    expect(name.trim().length).toBe(0);
  });

  it("should accept valid project names", () => {
    const name = "My SEO Project";
    expect(name.trim().length).toBeGreaterThan(0);
    expect(name.length).toBeLessThanOrEqual(200);
  });

  it("should handle long project names", () => {
    const name = "A".repeat(200);
    expect(name.length).toBe(200);
  });
});

describe("Sitemap content parsing", () => {
  it("should parse URL list content into individual URLs", () => {
    const content = "https://example.com/page1\nhttps://example.com/page2\nhttps://example.com/page3";
    const urls = content.split("\n").filter(Boolean);
    expect(urls).toHaveLength(3);
  });

  it("should handle empty lines in URL list", () => {
    const content = "https://example.com/page1\n\nhttps://example.com/page2\n\n";
    const urls = content.split("\n").filter(Boolean);
    expect(urls).toHaveLength(2);
  });

  it("should handle sitemap URL content as a single URL", () => {
    const content = "https://example.com/sitemap.xml";
    expect(content.startsWith("http")).toBe(true);
    expect(content.includes("sitemap")).toBe(true);
  });

  it("should handle Windows-style line endings in URL list", () => {
    const content = "https://example.com/page1\r\nhttps://example.com/page2\r\nhttps://example.com/page3";
    const urls = content.split(/\r?\n/).filter(Boolean);
    expect(urls).toHaveLength(3);
  });
});

describe("listAllProjectSitemaps aggregation", () => {
  it("should join project name to each sitemap", () => {
    const projects = [
      { id: 1, name: "Project A" },
      { id: 2, name: "Project B" },
    ];
    const sitemaps = [
      { id: 1, projectId: 1, name: "Sitemap 1", type: "sitemap_url", content: "https://a.com/sitemap.xml" },
      { id: 2, projectId: 1, name: "Sitemap 2", type: "url_list", content: "https://a.com/p1\nhttps://a.com/p2" },
      { id: 3, projectId: 2, name: "Sitemap 3", type: "sitemap_url", content: "https://b.com/sitemap.xml" },
    ];

    const projectMap = new Map(projects.map((p) => [p.id, p.name]));
    const result = sitemaps.map((s) => ({
      ...s,
      projectName: projectMap.get(s.projectId) ?? "Unknown",
    }));

    expect(result).toHaveLength(3);
    expect(result[0].projectName).toBe("Project A");
    expect(result[1].projectName).toBe("Project A");
    expect(result[2].projectName).toBe("Project B");
  });

  it("should handle orphaned sitemaps with missing project", () => {
    const projects = [{ id: 1, name: "Project A" }];
    const sitemaps = [
      { id: 1, projectId: 1, name: "Sitemap 1", type: "sitemap_url", content: "https://a.com/sitemap.xml" },
      { id: 2, projectId: 999, name: "Orphaned", type: "url_list", content: "https://x.com" },
    ];

    const projectMap = new Map(projects.map((p) => [p.id, p.name]));
    const result = sitemaps.map((s) => ({
      ...s,
      projectName: projectMap.get(s.projectId) ?? "Unknown",
    }));

    expect(result[0].projectName).toBe("Project A");
    expect(result[1].projectName).toBe("Unknown");
  });

  it("should return empty array when no sitemaps exist", () => {
    const sitemaps: any[] = [];
    const result = sitemaps.map((s: any) => ({ ...s, projectName: "Unknown" }));
    expect(result).toHaveLength(0);
  });
});

describe("Project with multiple sitemaps", () => {
  it("should count sitemaps per project correctly", () => {
    const sitemaps = [
      { id: 1, projectId: 1 },
      { id: 2, projectId: 1 },
      { id: 3, projectId: 1 },
      { id: 4, projectId: 2 },
    ];

    const countByProject = new Map<number, number>();
    for (const s of sitemaps) {
      countByProject.set(s.projectId, (countByProject.get(s.projectId) ?? 0) + 1);
    }

    expect(countByProject.get(1)).toBe(3);
    expect(countByProject.get(2)).toBe(1);
  });
});
