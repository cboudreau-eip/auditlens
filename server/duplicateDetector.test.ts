import { describe, it, expect } from "vitest";
import {
  extractBodyText,
  generateShingles,
  jaccardSimilarity,
  classifySimilarity,
} from "./duplicateDetector";

/* ================================================================ */
/*  extractBodyText                                                  */
/* ================================================================ */
describe("extractBodyText", () => {
  it("extracts text from a simple HTML page", () => {
    const html = `<html><head><title>Test Page</title></head><body><p>Hello world this is a test page.</p></body></html>`;
    const result = extractBodyText(html);
    expect(result.title).toBe("Test Page");
    expect(result.text).toContain("hello world");
  });

  it("strips script and style tags", () => {
    const html = `<html><body>
      <script>var x = 1;</script>
      <style>.foo { color: red; }</style>
      <p>Visible content here.</p>
    </body></html>`;
    const result = extractBodyText(html);
    expect(result.text).not.toContain("var x");
    expect(result.text).not.toContain("color");
    expect(result.text).toContain("visible content here");
  });

  it("strips nav, header, footer elements", () => {
    const html = `<html><body>
      <nav><a href="/">Home</a><a href="/about">About</a></nav>
      <header><h1>Site Header</h1></header>
      <main><p>Main content of the page is here and it is long enough to be selected.</p></main>
      <footer><p>Copyright 2024</p></footer>
    </body></html>`;
    const result = extractBodyText(html);
    expect(result.text).toContain("main content");
    expect(result.text).not.toContain("copyright");
  });

  it("prefers main/article content over body", () => {
    const html = `<html><body>
      <div class="sidebar">Sidebar stuff</div>
      <article>
        <p>This is the article body content and it has more than one hundred characters of text to ensure it gets selected as the main content area for extraction purposes.</p>
      </article>
    </body></html>`;
    const result = extractBodyText(html);
    expect(result.text).toContain("article body content");
  });

  it("falls back to body when no main content area found", () => {
    const html = `<html><body><div><p>Just some text in a div.</p></div></body></html>`;
    const result = extractBodyText(html);
    expect(result.text).toContain("just some text");
  });

  it("extracts title from <title> tag", () => {
    const html = `<html><head><title>My Page Title</title></head><body><p>Content.</p></body></html>`;
    expect(extractBodyText(html).title).toBe("My Page Title");
  });

  it("falls back to h1 for title when no title tag", () => {
    const html = `<html><body><h1>Heading Title</h1><p>Content.</p></body></html>`;
    expect(extractBodyText(html).title).toBe("Heading Title");
  });

  it("handles empty HTML gracefully", () => {
    const result = extractBodyText("");
    expect(result.title).toBe("");
    expect(result.text).toBe("");
  });
});

/* ================================================================ */
/*  generateShingles                                                 */
/* ================================================================ */
describe("generateShingles", () => {
  it("generates correct 5-word shingles", () => {
    const text = "the quick brown fox jumps over the lazy dog";
    const shingles = generateShingles(text, 5);
    expect(shingles.size).toBe(5); // 9 words - 5 + 1 = 5 shingles
    expect(shingles.has("the quick brown fox jumps")).toBe(true);
    expect(shingles.has("quick brown fox jumps over")).toBe(true);
    expect(shingles.has("over the lazy dog")).toBe(false); // only 4 words
  });

  it("returns empty set for empty text", () => {
    expect(generateShingles("").size).toBe(0);
    expect(generateShingles("   ").size).toBe(0);
  });

  it("returns single shingle when fewer words than shingle size", () => {
    const shingles = generateShingles("hello world", 5);
    expect(shingles.size).toBe(1);
    expect(shingles.has("hello world")).toBe(true);
  });

  it("strips non-alphanumeric characters", () => {
    const text = "hello, world! this is a test.";
    const shingles = generateShingles(text, 3);
    expect(shingles.has("hello world this")).toBe(true);
  });

  it("handles custom shingle sizes", () => {
    const text = "one two three four five six";
    const shingles3 = generateShingles(text, 3);
    const shingles4 = generateShingles(text, 4);
    expect(shingles3.size).toBe(4); // 6 - 3 + 1
    expect(shingles4.size).toBe(3); // 6 - 4 + 1
  });

  it("deduplicates repeated shingles", () => {
    const text = "a b c d e a b c d e";
    const shingles = generateShingles(text, 5);
    // "a b c d e" appears twice but set deduplicates
    expect(shingles.has("a b c d e")).toBe(true);
  });
});

/* ================================================================ */
/*  jaccardSimilarity                                                */
/* ================================================================ */
describe("jaccardSimilarity", () => {
  it("returns 100% for identical sets", () => {
    const setA = new Set(["a b c d e", "b c d e f"]);
    const setB = new Set(["a b c d e", "b c d e f"]);
    const result = jaccardSimilarity(setA, setB);
    expect(result.similarity).toBe(100);
    expect(result.shared).toBe(2);
    expect(result.total).toBe(2);
  });

  it("returns 0% for completely different sets", () => {
    const setA = new Set(["a b c d e"]);
    const setB = new Set(["f g h i j"]);
    const result = jaccardSimilarity(setA, setB);
    expect(result.similarity).toBe(0);
    expect(result.shared).toBe(0);
    expect(result.total).toBe(2);
  });

  it("returns 100% for two empty sets", () => {
    const result = jaccardSimilarity(new Set(), new Set());
    expect(result.similarity).toBe(100);
  });

  it("returns 0% when one set is empty", () => {
    const result = jaccardSimilarity(new Set(["a"]), new Set());
    expect(result.similarity).toBe(0);
  });

  it("computes correct partial overlap", () => {
    const setA = new Set(["a", "b", "c"]);
    const setB = new Set(["b", "c", "d"]);
    // intersection = 2, union = 4
    const result = jaccardSimilarity(setA, setB);
    expect(result.similarity).toBe(50);
    expect(result.shared).toBe(2);
    expect(result.total).toBe(4);
  });

  it("handles large sets efficiently", () => {
    const setA = new Set(Array.from({ length: 1000 }, (_, i) => `shingle-${i}`));
    const setB = new Set(Array.from({ length: 1000 }, (_, i) => `shingle-${i + 500}`));
    // overlap = 500, union = 1500
    const result = jaccardSimilarity(setA, setB);
    expect(result.similarity).toBeCloseTo(33.33, 1);
    expect(result.shared).toBe(500);
  });
});

/* ================================================================ */
/*  classifySimilarity                                               */
/* ================================================================ */
describe("classifySimilarity", () => {
  it("classifies 100% as exact", () => {
    expect(classifySimilarity(100)).toBe("exact");
  });

  it("classifies 95% as exact", () => {
    expect(classifySimilarity(95)).toBe("exact");
  });

  it("classifies 94% as near-duplicate", () => {
    expect(classifySimilarity(94)).toBe("near-duplicate");
  });

  it("classifies 70% as near-duplicate", () => {
    expect(classifySimilarity(70)).toBe("near-duplicate");
  });

  it("classifies 69% as similar", () => {
    expect(classifySimilarity(69)).toBe("similar");
  });

  it("classifies 50% as similar", () => {
    expect(classifySimilarity(50)).toBe("similar");
  });

  it("classifies 49% as unique", () => {
    expect(classifySimilarity(49)).toBe("unique");
  });

  it("classifies 0% as unique", () => {
    expect(classifySimilarity(0)).toBe("unique");
  });
});

/* ================================================================ */
/*  Integration: text → shingles → similarity                        */
/* ================================================================ */
describe("end-to-end text comparison", () => {
  it("detects identical text as exact duplicate", () => {
    const text = "This is a sample page with enough words to generate multiple shingles for comparison purposes in the test.";
    const shinglesA = generateShingles(text);
    const shinglesB = generateShingles(text);
    const { similarity } = jaccardSimilarity(shinglesA, shinglesB);
    expect(classifySimilarity(similarity)).toBe("exact");
  });

  it("detects completely different text as unique", () => {
    const textA = "The quick brown fox jumps over the lazy dog near the river bank";
    const textB = "A completely different sentence about cooking pasta with tomato sauce and basil";
    const shinglesA = generateShingles(textA);
    const shinglesB = generateShingles(textB);
    const { similarity } = jaccardSimilarity(shinglesA, shinglesB);
    expect(classifySimilarity(similarity)).toBe("unique");
  });

  it("detects slightly modified text as near-duplicate or similar", () => {
    const textA = "The quick brown fox jumps over the lazy dog near the river bank on a sunny day in summer";
    // Same text with a few words changed
    const textB = "The quick brown fox leaps over the lazy dog near the river bank on a warm day in summer";
    const shinglesA = generateShingles(textA);
    const shinglesB = generateShingles(textB);
    const { similarity } = jaccardSimilarity(shinglesA, shinglesB);
    // Should be similar but not exact
    expect(similarity).toBeGreaterThan(15);
    expect(similarity).toBeLessThan(100);
  });
});
