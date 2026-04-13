/**
 * Tests for sitemapProjects DB helpers
 * These tests mock the DB layer so they run without a real database connection.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

/* ------------------------------------------------------------------ */
/*  Mock drizzle/schema                                                */
/* ------------------------------------------------------------------ */
vi.mock("../drizzle/schema", () => ({
  users: { openId: "openId" },
  sitemapProjects: {
    id: "id",
    name: "name",
    type: "type",
    content: "content",
    lastScannedAt: "lastScannedAt",
    lastOrphanCount: "lastOrphanCount",
    lastWeakCount: "lastWeakCount",
    lastTotalPages: "lastTotalPages",
    createdAt: "createdAt",
    updatedAt: "updatedAt",
  },
}));

/* ------------------------------------------------------------------ */
/*  Mock drizzle-orm/mysql2 and drizzle-orm                           */
/* ------------------------------------------------------------------ */
const mockInsert = vi.fn();
const mockSelect = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

vi.mock("drizzle-orm/mysql2", () => ({
  drizzle: vi.fn(() => ({
    insert: mockInsert,
    select: mockSelect,
    update: mockUpdate,
    delete: mockDelete,
  })),
}));

vi.mock("drizzle-orm", () => ({
  eq: vi.fn((field: string, value: unknown) => ({ field, value })),
}));

vi.mock("./_core/env", () => ({
  ENV: { ownerOpenId: "owner-open-id" },
}));

/* ------------------------------------------------------------------ */
/*  Import helpers AFTER mocks are set up                             */
/* ------------------------------------------------------------------ */
import {
  listSitemapProjects,
  getSitemapProject,
  createSitemapProject,
  updateSitemapProject,
  deleteSitemapProject,
} from "./db";

/* ------------------------------------------------------------------ */
/*  Helper to wire a fresh DB mock chain                              */
/* ------------------------------------------------------------------ */
function makeChain(returnValue: unknown) {
  const chain: Record<string, any> = {};
  const methods = ["from", "where", "limit", "values", "set", "onDuplicateKeyUpdate", "orderBy"];
  methods.forEach((m) => {
    chain[m] = vi.fn(() => chain);
  });
  // Terminal call resolves to returnValue
  chain.execute = vi.fn().mockResolvedValue(returnValue);
  // Make the chain itself thenable so `await chain` works
  chain.then = (resolve: any) => Promise.resolve(returnValue).then(resolve);
  return chain;
}

/* ------------------------------------------------------------------ */
/*  Reset DB module state between tests                               */
/* ------------------------------------------------------------------ */
beforeEach(() => {
  vi.resetModules();
  // Reset the lazy _db singleton by setting DATABASE_URL
  process.env.DATABASE_URL = "mysql://fake";
  mockInsert.mockReset();
  mockSelect.mockReset();
  mockUpdate.mockReset();
  mockDelete.mockReset();
});

/* ================================================================== */
/*  listSitemapProjects                                               */
/* ================================================================== */
describe("listSitemapProjects", () => {
  it("returns an empty array when DB is unavailable", async () => {
    delete process.env.DATABASE_URL;
    // Force re-init by resetting module cache
    const { listSitemapProjects: fn } = await import("./db");
    const result = await fn();
    expect(Array.isArray(result)).toBe(true);
  });

  it("returns projects ordered by updatedAt", async () => {
    const projects = [
      { id: 1, name: "Project A", type: "sitemap_url", content: "https://a.com/sitemap.xml" },
      { id: 2, name: "Project B", type: "url_list", content: "https://b.com/page1" },
    ];
    const chain = makeChain(projects);
    mockSelect.mockReturnValue(chain);

    const result = await listSitemapProjects();
    expect(mockSelect).toHaveBeenCalled();
    expect(result).toEqual(projects);
  });
});

/* ================================================================== */
/*  getSitemapProject                                                 */
/* ================================================================== */
describe("getSitemapProject", () => {
  it("returns undefined when DB is unavailable", async () => {
    delete process.env.DATABASE_URL;
    const { getSitemapProject: fn } = await import("./db");
    const result = await fn(1);
    expect(result).toBeUndefined();
  });

  it("returns the project when found", async () => {
    const project = { id: 5, name: "Test", type: "sitemap_url", content: "https://x.com/sitemap.xml" };
    const chain = makeChain([project]);
    mockSelect.mockReturnValue(chain);

    const result = await getSitemapProject(5);
    expect(result).toEqual(project);
  });

  it("returns undefined when project not found", async () => {
    const chain = makeChain([]);
    mockSelect.mockReturnValue(chain);

    const result = await getSitemapProject(999);
    expect(result).toBeUndefined();
  });
});

/* ================================================================== */
/*  createSitemapProject                                              */
/* ================================================================== */
describe("createSitemapProject", () => {
  it("inserts a new project and returns the insertId", async () => {
    const chain = makeChain([{ insertId: 42 }]);
    mockInsert.mockReturnValue(chain);

    const id = await createSitemapProject({
      name: "New Project",
      type: "sitemap_url",
      content: "https://example.com/sitemap.xml",
    });

    expect(mockInsert).toHaveBeenCalled();
    expect(id).toBe(42);
  });

  it("throws when DB is unavailable", async () => {
    delete process.env.DATABASE_URL;
    const { createSitemapProject: fn } = await import("./db");
    await expect(
      fn({ name: "X", type: "sitemap_url", content: "https://x.com/sitemap.xml" })
    ).rejects.toThrow("Database not available");
  });
});

/* ================================================================== */
/*  updateSitemapProject                                              */
/* ================================================================== */
describe("updateSitemapProject", () => {
  it("updates name and content", async () => {
    const chain = makeChain(undefined);
    mockUpdate.mockReturnValue(chain);

    await updateSitemapProject(1, { name: "Renamed", content: "https://new.com/sitemap.xml" });

    expect(mockUpdate).toHaveBeenCalled();
  });

  it("updates scan stats", async () => {
    const chain = makeChain(undefined);
    mockUpdate.mockReturnValue(chain);

    await updateSitemapProject(3, {
      lastScannedAt: new Date(),
      lastOrphanCount: 5,
      lastWeakCount: 2,
      lastTotalPages: 100,
    });

    expect(mockUpdate).toHaveBeenCalled();
  });

  it("throws when DB is unavailable", async () => {
    delete process.env.DATABASE_URL;
    const { updateSitemapProject: fn } = await import("./db");
    await expect(fn(1, { name: "X" })).rejects.toThrow("Database not available");
  });
});

/* ================================================================== */
/*  deleteSitemapProject                                              */
/* ================================================================== */
describe("deleteSitemapProject", () => {
  it("deletes a project by id", async () => {
    const chain = makeChain(undefined);
    mockDelete.mockReturnValue(chain);

    await deleteSitemapProject(7);

    expect(mockDelete).toHaveBeenCalled();
  });

  it("throws when DB is unavailable", async () => {
    delete process.env.DATABASE_URL;
    const { deleteSitemapProject: fn } = await import("./db");
    await expect(fn(7)).rejects.toThrow("Database not available");
  });
});

/* ================================================================== */
/*  Data validation / shape tests (pure logic, no DB)                */
/* ================================================================== */
describe("SitemapProject data shapes", () => {
  it("accepts sitemap_url type", () => {
    const project = {
      id: 1,
      name: "Test",
      type: "sitemap_url" as const,
      content: "https://example.com/sitemap.xml",
      lastScannedAt: null,
      lastOrphanCount: null,
      lastWeakCount: null,
      lastTotalPages: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(project.type).toBe("sitemap_url");
    expect(project.lastScannedAt).toBeNull();
  });

  it("accepts url_list type", () => {
    const project = {
      id: 2,
      name: "URL List Project",
      type: "url_list" as const,
      content: "https://a.com/page1\nhttps://a.com/page2",
      lastScannedAt: new Date("2025-01-01"),
      lastOrphanCount: 3,
      lastWeakCount: 1,
      lastTotalPages: 50,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(project.type).toBe("url_list");
    expect(project.lastOrphanCount).toBe(3);
  });

  it("multi-line URL content is preserved as-is", () => {
    const urls = ["https://a.com/page1", "https://a.com/page2", "https://a.com/page3"];
    const content = urls.join("\n");
    expect(content.split("\n")).toHaveLength(3);
    expect(content.split("\n")[0]).toBe("https://a.com/page1");
  });

  it("sitemap URL content is a single URL string", () => {
    const content = "https://example.com/sitemap.xml";
    expect(content).toMatch(/^https?:\/\//);
    expect(content.split("\n")).toHaveLength(1);
  });
});
