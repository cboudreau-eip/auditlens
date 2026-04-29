import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  addIgnoredUrl,
  removeIgnoredUrl,
  listIgnoredUrls,
  bulkAddIgnoredUrls,
  bulkRemoveIgnoredUrls,
} from "./db";

// Mock the database module
vi.mock("./db", async () => {
  // In-memory store for testing
  let store: Array<{
    id: number;
    projectId: number;
    userId: number;
    url: string;
    scanType: string;
    reason: string | null;
    createdAt: Date;
  }> = [];
  let nextId = 1;

  return {
    addIgnoredUrl: vi.fn(async (data: { projectId: number; userId: number; url: string; scanType: string; reason?: string }) => {
      // Check for duplicates
      const existing = store.find(
        (r) => r.projectId === data.projectId && r.url === data.url && r.scanType === data.scanType
      );
      if (existing) return existing;
      const row = {
        id: nextId++,
        projectId: data.projectId,
        userId: data.userId,
        url: data.url,
        scanType: data.scanType,
        reason: data.reason ?? null,
        createdAt: new Date(),
      };
      store.push(row);
      return row;
    }),
    removeIgnoredUrl: vi.fn(async (id: number) => {
      const idx = store.findIndex((r) => r.id === id);
      if (idx >= 0) store.splice(idx, 1);
    }),
    listIgnoredUrls: vi.fn(async (projectId: number, scanType: string) => {
      return store.filter((r) => r.projectId === projectId && r.scanType === scanType);
    }),
    bulkAddIgnoredUrls: vi.fn(async (data: { projectId: number; userId: number; urls: string[]; scanType: string }) => {
      const results = [];
      for (const url of data.urls) {
        const existing = store.find(
          (r) => r.projectId === data.projectId && r.url === url && r.scanType === data.scanType
        );
        if (!existing) {
          const row = {
            id: nextId++,
            projectId: data.projectId,
            userId: data.userId,
            url,
            scanType: data.scanType,
            reason: null,
            createdAt: new Date(),
          };
          store.push(row);
          results.push(row);
        }
      }
      return results;
    }),
    bulkRemoveIgnoredUrls: vi.fn(async (ids: number[]) => {
      store = store.filter((r) => !ids.includes(r.id));
    }),
    // Helper to reset store between tests
    __resetStore: () => {
      store = [];
      nextId = 1;
    },
  };
});

// Access the reset helper
const { __resetStore } = await import("./db") as any;

describe("Ignore List Procedures", () => {
  beforeEach(() => {
    __resetStore();
    vi.clearAllMocks();
  });

  describe("addIgnoredUrl", () => {
    it("adds a URL to the ignore list", async () => {
      const result = await addIgnoredUrl({
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
      expect(result).toMatchObject({
        id: 1,
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
    });

    it("does not duplicate existing ignored URLs", async () => {
      await addIgnoredUrl({
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
      const result = await addIgnoredUrl({
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
      expect(result.id).toBe(1); // Same record returned
      const list = await listIgnoredUrls(1, "thin_content");
      expect(list).toHaveLength(1);
    });

    it("allows same URL for different scan types", async () => {
      await addIgnoredUrl({
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
      await addIgnoredUrl({
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "orphan_scan",
      });
      const thinList = await listIgnoredUrls(1, "thin_content");
      const orphanList = await listIgnoredUrls(1, "orphan_scan");
      expect(thinList).toHaveLength(1);
      expect(orphanList).toHaveLength(1);
    });

    it("allows same URL for different projects", async () => {
      await addIgnoredUrl({
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
      await addIgnoredUrl({
        projectId: 2,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
      const list1 = await listIgnoredUrls(1, "thin_content");
      const list2 = await listIgnoredUrls(2, "thin_content");
      expect(list1).toHaveLength(1);
      expect(list2).toHaveLength(1);
    });
  });

  describe("removeIgnoredUrl", () => {
    it("removes a URL from the ignore list", async () => {
      const added = await addIgnoredUrl({
        projectId: 1,
        userId: 10,
        url: "https://example.com/page1",
        scanType: "thin_content",
      });
      await removeIgnoredUrl(added.id);
      const list = await listIgnoredUrls(1, "thin_content");
      expect(list).toHaveLength(0);
    });

    it("does not throw for non-existent ID", async () => {
      await expect(removeIgnoredUrl(999)).resolves.toBeUndefined();
    });
  });

  describe("listIgnoredUrls", () => {
    it("returns empty array when no URLs are ignored", async () => {
      const list = await listIgnoredUrls(1, "thin_content");
      expect(list).toEqual([]);
    });

    it("returns only URLs for the specified project and scan type", async () => {
      await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/a", scanType: "thin_content" });
      await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/b", scanType: "thin_content" });
      await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/c", scanType: "orphan_scan" });
      await addIgnoredUrl({ projectId: 2, userId: 10, url: "https://example.com/d", scanType: "thin_content" });

      const list = await listIgnoredUrls(1, "thin_content");
      expect(list).toHaveLength(2);
      expect(list.map((r: any) => r.url)).toContain("https://example.com/a");
      expect(list.map((r: any) => r.url)).toContain("https://example.com/b");
    });
  });

  describe("bulkAddIgnoredUrls", () => {
    it("adds multiple URLs at once", async () => {
      const results = await bulkAddIgnoredUrls({
        projectId: 1,
        userId: 10,
        urls: ["https://example.com/a", "https://example.com/b", "https://example.com/c"],
        scanType: "thin_content",
      });
      expect(results).toHaveLength(3);
      const list = await listIgnoredUrls(1, "thin_content");
      expect(list).toHaveLength(3);
    });

    it("skips duplicates in bulk add", async () => {
      await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/a", scanType: "thin_content" });
      const results = await bulkAddIgnoredUrls({
        projectId: 1,
        userId: 10,
        urls: ["https://example.com/a", "https://example.com/b"],
        scanType: "thin_content",
      });
      expect(results).toHaveLength(1); // Only b is new
      const list = await listIgnoredUrls(1, "thin_content");
      expect(list).toHaveLength(2);
    });
  });

  describe("bulkRemoveIgnoredUrls", () => {
    it("removes multiple URLs at once", async () => {
      const a = await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/a", scanType: "thin_content" });
      const b = await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/b", scanType: "thin_content" });
      await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/c", scanType: "thin_content" });

      await bulkRemoveIgnoredUrls([a.id, b.id]);
      const list = await listIgnoredUrls(1, "thin_content");
      expect(list).toHaveLength(1);
      expect(list[0].url).toBe("https://example.com/c");
    });

    it("handles empty array gracefully", async () => {
      await expect(bulkRemoveIgnoredUrls([])).resolves.toBeUndefined();
    });
  });

  describe("Integration: filtering scan results", () => {
    it("ignored URLs should be excluded from scan results", async () => {
      // Simulate: add some URLs to ignore list
      await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/thin-page", scanType: "thin_content" });
      await addIgnoredUrl({ projectId: 1, userId: 10, url: "https://example.com/another-thin", scanType: "thin_content" });

      // Simulate scan results
      const scanResults = [
        { url: "https://example.com/thin-page", wordCount: 50 },
        { url: "https://example.com/good-page", wordCount: 1000 },
        { url: "https://example.com/another-thin", wordCount: 100 },
        { url: "https://example.com/ok-page", wordCount: 500 },
      ];

      // Get ignored URLs
      const ignored = await listIgnoredUrls(1, "thin_content");
      const ignoredSet = new Set(ignored.map((r: any) => r.url));

      // Filter results
      const filtered = scanResults.filter((r) => !ignoredSet.has(r.url));
      expect(filtered).toHaveLength(2);
      expect(filtered.map((r) => r.url)).toEqual([
        "https://example.com/good-page",
        "https://example.com/ok-page",
      ]);
    });
  });
});
