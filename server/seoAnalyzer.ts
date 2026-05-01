/**
 * AuditLens -- SEO Analyzer
 * Fetches a URL server-side, parses the HTML with Cheerio,
 * and runs V1 + V2 + V3 on-page SEO checks.
 *
 * V1 Checks (9): Title, Meta Desc, Canonical, Robots, Schema, OG, H1, Heading Hierarchy, Image Alt
 * V1 Enhancements (2): Title Keyword Detection, Image Alt Quality
 * V2 Content Signals (5): Twitter Cards, Word Count, Keyword Presence, Readability, Content Freshness
 * V3 Technical & Links (4): Internal Links, Broken Links, Image File Sizes, URL Structure
 * V4 Page Experience (4): HTTPS, Mobile Friendliness, Hreflang, Page Speed Estimate
 */
import * as cheerio from "cheerio";
import axios from "axios";

export type CheckStatus = "pass" | "warning" | "fail";

/**
 * Audit type presets — each maps to a set of allowed check categories.
 * "full" runs all checks.
 */
export type AuditType =
  | "full"
  | "metadata"
  | "content"
  | "links"
  | "images"
  | "technical";

export const AUDIT_TYPE_LABELS: Record<AuditType, string> = {
  full: "Full Audit",
  metadata: "Metadata Only",
  content: "Content Only",
  links: "Links Only",
  images: "Images Only",
  technical: "Technical Only",
};

/** Categories included for each audit type preset */
const AUDIT_TYPE_CATEGORIES: Record<AuditType, string[] | null> = {
  full: null, // null = all categories
  metadata: ["Meta Tags"],
  content: ["Content", "Headings", "Keywords", "Social"],
  links: ["Links"],
  images: ["Images"],
  technical: ["Technical", "Security", "Mobile", "Performance", "Structured Data", "International"],
};

export interface CheckResult {
  id: string;
  category: string;
  name: string;
  status: CheckStatus;
  score: number;       // 0-100 per check
  message: string;
  details?: string;
}

export interface AuditResult {
  url: string;
  fetchedAt: string;
  overallScore: number;
  grade: string;
  totalChecks: number;
  passed: number;
  warnings: number;
  failed: number;
  checks: CheckResult[];
}

function getGrade(score: number): string {
  if (score >= 90) return "A+";
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  if (score >= 50) return "D";
  return "F";
}

/**
 * Extract visible body text from the page (strips scripts, styles, nav, footer, etc.)
 */
function getBodyText($: cheerio.CheerioAPI): string {
  const clone = $.root().clone();
  clone.find("script, style, noscript, nav, footer, header, iframe, svg").remove();
  return clone.find("body").text().replace(/\s+/g, " ").trim();
}

/**
 * Extract a likely primary keyword from the page by analyzing the H1 and title.
 * Returns the longest meaningful phrase from the H1, or falls back to the title.
 */
function extractPrimaryKeyword(title: string, h1Text: string): string {
  // Prefer H1 as the primary keyword source, fall back to title
  const source = h1Text || title;
  if (!source) return "";

  // Clean up: remove brand suffixes like "| Brand" or "- Brand"
  const cleaned = source.split(/\s*[|\-]\s*/)[0].trim().toLowerCase();
  return cleaned;
}

/**
 * Check if a string is a generic/non-descriptive alt text
 */
function isGenericAlt(alt: string): boolean {
  const normalized = alt.trim().toLowerCase();
  if (normalized.length < 4) return true;

  const genericPatterns = [
    /^image$/i,
    /^img$/i,
    /^photo$/i,
    /^picture$/i,
    /^icon$/i,
    /^logo$/i,
    /^banner$/i,
    /^thumbnail$/i,
    /^untitled$/i,
    /^placeholder$/i,
    /^screenshot$/i,
    /^image\s*\d+$/i,
    /^img\s*\d+$/i,
    /^photo\s*\d+$/i,
    /^dsc[_\s]?\d+/i,
    /^img[_\s]?\d+/i,
    /^screen\s*shot/i,
    /\.(jpg|jpeg|png|gif|webp|svg|bmp|avif)$/i,
  ];

  return genericPatterns.some((p) => p.test(normalized));
}

/**
 * Calculate average sentence length and determine readability level
 */
function analyzeReadability(text: string): {
  avgSentenceLength: number;
  avgWordLength: number;
  longSentences: number;
  totalSentences: number;
  score: number;
  level: string;
} {
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 5);
  const totalSentences = sentences.length;
  if (totalSentences === 0) {
    return { avgSentenceLength: 0, avgWordLength: 0, longSentences: 0, totalSentences: 0, score: 0, level: "N/A" };
  }

  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const totalWords = words.length;
  const avgSentenceLength = totalWords / totalSentences;
  const avgWordLength = words.reduce((sum, w) => sum + w.length, 0) / totalWords;
  const longSentences = sentences.filter((s) => s.trim().split(/\s+/).length > 30).length;

  // Simplified readability scoring
  let score = 100;
  let level = "Easy";

  if (avgSentenceLength > 25) {
    score -= 30;
    level = "Difficult";
  } else if (avgSentenceLength > 20) {
    score -= 15;
    level = "Moderate";
  }

  if (avgWordLength > 6) {
    score -= 20;
  } else if (avgWordLength > 5) {
    score -= 10;
  }

  if (longSentences > totalSentences * 0.3) {
    score -= 20;
  }

  score = Math.max(0, Math.min(100, score));
  if (score >= 70) level = "Easy";
  else if (score >= 50) level = "Moderate";
  else level = "Difficult";

  return { avgSentenceLength, avgWordLength, longSentences, totalSentences, score, level };
}

export async function analyzePage(url: string, auditType: AuditType = "full"): Promise<AuditResult> {
  // Fetch the page
  let response;
  try {
    response = await axios.get(url, {
      timeout: 15000,
      headers: {
        "User-Agent": "AuditLens SEO Analyzer/1.0",
        "Accept": "text/html,application/xhtml+xml",
      },
      maxRedirects: 5,
      validateStatus: () => true, // Accept all statuses so we can report them
    });
  } catch (err: any) {
    if (err.code === "ECONNABORTED" || err.message?.includes("timeout")) {
      throw new Error(`Timeout (15s) — server did not respond`);
    }
    if (err.code === "ENOTFOUND") {
      throw new Error(`DNS error — domain not found`);
    }
    if (err.code === "ECONNREFUSED") {
      throw new Error(`Connection refused — server is down`);
    }
    if (err.code === "ECONNRESET") {
      throw new Error(`Connection reset — server closed the connection`);
    }
    if (err.code === "ERR_TLS_CERT_ALTNAME_INVALID" || err.code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE") {
      throw new Error(`SSL/TLS certificate error`);
    }
    throw new Error(err.message || "Network error");
  }

  if (response.status >= 400) {
    const statusText = response.statusText || "";
    throw new Error(`HTTP ${response.status}${statusText ? " " + statusText : ""}`);
  }

  const html = response.data as string;
  const $ = cheerio.load(html);
  const checks: CheckResult[] = [];

  // Pre-extract common values
  const title = $("title").first().text().trim();
  const h1Tags = $("h1");
  const h1Text = h1Tags.first().text().trim();
  const bodyText = getBodyText($);
  const primaryKeyword = extractPrimaryKeyword(title, h1Text);
  const parsedPageUrl = new URL(url);

  // =============================================
  // V1 CHECKS
  // =============================================

  // --- 1. Title Tag ---
  if (!title) {
    checks.push({
      id: "title-presence",
      category: "Meta Tags",
      name: "Title Tag",
      status: "fail",
      score: 0,
      message: "No title tag found on the page.",
      details: "Every page must have a unique <title> tag for search engines and browser tabs.",
    });
  } else {
    const titleLen = title.length;
    let titleStatus: CheckStatus = "pass";
    let titleScore = 100;
    let titleMsg = `Title tag found: "${title}" (${titleLen} characters)`;
    let titleDetails: string | undefined;

    if (titleLen < 30) {
      titleStatus = "warning";
      titleScore = 60;
      titleMsg = `Title tag is too short (${titleLen} chars). Aim for 50-60 characters.`;
      titleDetails = `Current title: "${title}"`;
    } else if (titleLen > 60) {
      titleStatus = "warning";
      titleScore = 70;
      titleMsg = `Title tag is too long (${titleLen} chars). It may be truncated in search results.`;
      titleDetails = `Current title: "${title}"`;
    }

    checks.push({
      id: "title-presence",
      category: "Meta Tags",
      name: "Title Tag",
      status: titleStatus,
      score: titleScore,
      message: titleMsg,
      details: titleDetails,
    });
  }

  // --- 2. Meta Description ---
  const metaDesc = $('meta[name="description"]').attr("content")?.trim() || "";
  if (!metaDesc) {
    checks.push({
      id: "meta-description",
      category: "Meta Tags",
      name: "Meta Description",
      status: "fail",
      score: 0,
      message: "No meta description found.",
      details: 'Add a <meta name="description"> tag with compelling copy (120-160 characters).',
    });
  } else {
    const descLen = metaDesc.length;
    let descStatus: CheckStatus = "pass";
    let descScore = 100;
    let descMsg = `Meta description found (${descLen} characters)`;
    let descDetails: string | undefined = `"${metaDesc.substring(0, 160)}${metaDesc.length > 160 ? "..." : ""}"`;

    if (descLen < 70) {
      descStatus = "warning";
      descScore = 60;
      descMsg = `Meta description is too short (${descLen} chars). Aim for 120-160 characters.`;
    } else if (descLen > 160) {
      descStatus = "warning";
      descScore = 70;
      descMsg = `Meta description is too long (${descLen} chars). It may be truncated in search results.`;
    }

    checks.push({
      id: "meta-description",
      category: "Meta Tags",
      name: "Meta Description",
      status: descStatus,
      score: descScore,
      message: descMsg,
      details: descDetails,
    });
  }

  // --- 3. Canonical Tag ---
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || "";
  if (!canonical) {
    checks.push({
      id: "canonical-tag",
      category: "Meta Tags",
      name: "Canonical Tag",
      status: "fail",
      score: 0,
      message: "No canonical tag found.",
      details: 'Add a <link rel="canonical"> tag to prevent duplicate content issues.',
    });
  } else {
    const parsedUrl = new URL(url);
    const parsedCanonical = canonical.startsWith("http") ? new URL(canonical) : null;
    const isSelfRef = parsedCanonical
      ? parsedCanonical.pathname === parsedUrl.pathname && parsedCanonical.hostname === parsedUrl.hostname
      : canonical === url;

    checks.push({
      id: "canonical-tag",
      category: "Meta Tags",
      name: "Canonical Tag",
      status: isSelfRef ? "pass" : "warning",
      score: isSelfRef ? 100 : 70,
      message: isSelfRef
        ? "Canonical tag is self-referencing (correct)."
        : `Canonical points to a different URL: ${canonical}`,
      details: `Canonical value: ${canonical}`,
    });
  }

  // --- 4. Meta Robots / Noindex ---
  const metaRobots = $('meta[name="robots"]').attr("content")?.toLowerCase() || "";
  const hasNoindex = metaRobots.includes("noindex");
  const hasNofollow = metaRobots.includes("nofollow");

  if (hasNoindex) {
    checks.push({
      id: "meta-robots",
      category: "Meta Tags",
      name: "Meta Robots",
      status: "fail",
      score: 0,
      message: "Page is set to NOINDEX -- it will not appear in search results.",
      details: `Meta robots content: "${metaRobots}"`,
    });
  } else if (hasNofollow) {
    checks.push({
      id: "meta-robots",
      category: "Meta Tags",
      name: "Meta Robots",
      status: "warning",
      score: 60,
      message: "Page has NOFOLLOW set -- search engines won't follow links on this page.",
      details: `Meta robots content: "${metaRobots}"`,
    });
  } else {
    checks.push({
      id: "meta-robots",
      category: "Meta Tags",
      name: "Meta Robots",
      status: "pass",
      score: 100,
      message: metaRobots
        ? `Meta robots is set to "${metaRobots}" -- page is indexable.`
        : "No restrictive meta robots tag found -- page is indexable by default.",
    });
  }

  // --- 5. Schema / JSON-LD ---
  const jsonLdScripts = $('script[type="application/ld+json"]');
  if (jsonLdScripts.length === 0) {
    checks.push({
      id: "schema-jsonld",
      category: "Structured Data",
      name: "Schema / JSON-LD",
      status: "fail",
      score: 0,
      message: "No JSON-LD structured data found.",
      details:
        "Add structured data (JSON-LD) to help search engines understand your content. Common types: Article, Product, FAQ, BreadcrumbList, Organization.",
    });
  } else {
    const types: string[] = [];
    jsonLdScripts.each((_, el) => {
      try {
        const data = JSON.parse($(el).html() || "{}");
        if (data["@type"]) types.push(data["@type"]);
        if (Array.isArray(data["@graph"])) {
          data["@graph"].forEach((item: { "@type"?: string }) => {
            if (item["@type"]) types.push(item["@type"]);
          });
        }
      } catch {
        // Invalid JSON-LD
      }
    });

    checks.push({
      id: "schema-jsonld",
      category: "Structured Data",
      name: "Schema / JSON-LD",
      status: types.length > 0 ? "pass" : "warning",
      score: types.length > 0 ? 100 : 50,
      message:
        types.length > 0
          ? `Found ${jsonLdScripts.length} JSON-LD block(s) with types: ${types.join(", ")}`
          : `Found ${jsonLdScripts.length} JSON-LD block(s) but could not parse schema types.`,
      details: types.length > 0 ? `Schema types detected: ${types.join(", ")}` : undefined,
    });
  }

  // --- 6. Open Graph Tags ---
  const ogTitle = $('meta[property="og:title"]').attr("content")?.trim() || "";
  const ogDesc = $('meta[property="og:description"]').attr("content")?.trim() || "";
  const ogImage = $('meta[property="og:image"]').attr("content")?.trim() || "";

  const ogPresent = [ogTitle, ogDesc, ogImage].filter(Boolean).length;
  let ogStatus: CheckStatus = "pass";
  let ogScore = 100;
  let ogMsg = "All Open Graph tags present (og:title, og:description, og:image).";

  if (ogPresent === 0) {
    ogStatus = "fail";
    ogScore = 0;
    ogMsg = "No Open Graph tags found. Social sharing will use fallback content.";
  } else if (ogPresent < 3) {
    ogStatus = "warning";
    ogScore = 50;
    const missing = [];
    if (!ogTitle) missing.push("og:title");
    if (!ogDesc) missing.push("og:description");
    if (!ogImage) missing.push("og:image");
    ogMsg = `Missing Open Graph tags: ${missing.join(", ")}`;
  }

  checks.push({
    id: "open-graph",
    category: "Social",
    name: "Open Graph Tags",
    status: ogStatus,
    score: ogScore,
    message: ogMsg,
    details:
      ogPresent > 0
        ? [
            ogTitle ? `og:title: "${ogTitle}"` : null,
            ogDesc ? `og:description: "${ogDesc.substring(0, 100)}${ogDesc.length > 100 ? "..." : ""}"` : null,
            ogImage ? `og:image: ${ogImage}` : null,
          ]
            .filter(Boolean)
            .join("\n")
        : undefined,
  });

  // --- 7. H1 Tag ---
  const h1Count = h1Tags.length;

  if (h1Count === 0) {
    checks.push({
      id: "h1-tag",
      category: "Headings",
      name: "H1 Tag",
      status: "fail",
      score: 0,
      message: "No H1 tag found on the page.",
      details: "Every page should have exactly one H1 tag that describes the main topic.",
    });
  } else if (h1Count > 1) {
    checks.push({
      id: "h1-tag",
      category: "Headings",
      name: "H1 Tag",
      status: "warning",
      score: 60,
      message: `Multiple H1 tags found (${h1Count}). Use only one H1 per page.`,
      details: h1Tags
        .map((_, el) => `"${$(el).text().trim()}"`)
        .get()
        .join(", "),
    });
  } else {
    checks.push({
      id: "h1-tag",
      category: "Headings",
      name: "H1 Tag",
      status: "pass",
      score: 100,
      message: `H1 tag found: "${h1Text}"`,
    });
  }

  // --- 8. Heading Hierarchy ---
  const headings: { level: number; text: string }[] = [];
  $("h1, h2, h3, h4, h5, h6").each((_, el) => {
    const tag = $(el).prop("tagName")?.toLowerCase() || "";
    const level = parseInt(tag.replace("h", ""), 10);
    headings.push({ level, text: $(el).text().trim().substring(0, 80) });
  });

  let hierarchyOk = true;
  let skipMsg = "";
  for (let i = 1; i < headings.length; i++) {
    const diff = headings[i].level - headings[i - 1].level;
    if (diff > 1) {
      hierarchyOk = false;
      skipMsg = `Skipped from H${headings[i - 1].level} to H${headings[i].level}`;
      break;
    }
  }

  if (headings.length === 0) {
    checks.push({
      id: "heading-hierarchy",
      category: "Headings",
      name: "Heading Hierarchy",
      status: "fail",
      score: 0,
      message: "No headings found on the page.",
      details: "Use H1-H6 tags to create a logical content structure.",
    });
  } else {
    checks.push({
      id: "heading-hierarchy",
      category: "Headings",
      name: "Heading Hierarchy",
      status: hierarchyOk ? "pass" : "warning",
      score: hierarchyOk ? 100 : 60,
      message: hierarchyOk
        ? `Heading hierarchy is logical (${headings.length} headings found).`
        : `Heading hierarchy has issues: ${skipMsg}`,
      details: headings.map((h) => `H${h.level}: ${h.text}`).join("\n"),
    });
  }

  // --- 9. Image Alt Text (Presence) ---
  const images = $("img");
  const totalImages = images.length;
  let missingAlt = 0;
  const missingAltSrcs: string[] = [];

  images.each((_, el) => {
    const alt = $(el).attr("alt");
    if (!alt || alt.trim() === "") {
      missingAlt++;
      const src = $(el).attr("src") || "unknown";
      missingAltSrcs.push(src.substring(0, 80));
    }
  });

  if (totalImages === 0) {
    checks.push({
      id: "image-alt",
      category: "Images",
      name: "Image Alt Text",
      status: "pass",
      score: 100,
      message: "No images found on the page (nothing to check).",
    });
  } else if (missingAlt === 0) {
    checks.push({
      id: "image-alt",
      category: "Images",
      name: "Image Alt Text",
      status: "pass",
      score: 100,
      message: `All ${totalImages} images have alt text.`,
    });
  } else {
    const pct = Math.round(((totalImages - missingAlt) / totalImages) * 100);
    checks.push({
      id: "image-alt",
      category: "Images",
      name: "Image Alt Text",
      status: missingAlt > totalImages / 2 ? "fail" : "warning",
      score: pct,
      message: `${missingAlt} of ${totalImages} images are missing alt text.`,
      details:
        missingAltSrcs.length > 0
          ? `Missing alt on: ${missingAltSrcs.slice(0, 5).join(", ")}${missingAltSrcs.length > 5 ? ` and ${missingAltSrcs.length - 5} more...` : ""}`
          : undefined,
    });
  }

  // =============================================
  // V1 ENHANCEMENTS
  // =============================================

  // --- 10. Title Keyword Detection ---
  if (primaryKeyword && title) {
    const titleLower = title.toLowerCase();
    const keywordInTitle = titleLower.includes(primaryKeyword);
    const keywordAtStart = titleLower.startsWith(primaryKeyword);

    let kwStatus: CheckStatus = "pass";
    let kwScore = 100;
    let kwMsg = "";

    if (keywordAtStart) {
      kwMsg = `Primary keyword "${primaryKeyword}" appears at the beginning of the title (ideal placement).`;
    } else if (keywordInTitle) {
      kwStatus = "pass";
      kwScore = 90;
      kwMsg = `Primary keyword "${primaryKeyword}" found in title, but not at the beginning.`;
    } else {
      kwStatus = "warning";
      kwScore = 50;
      kwMsg = `Primary keyword "${primaryKeyword}" (derived from H1) was not found in the title tag.`;
    }

    checks.push({
      id: "title-keyword",
      category: "Keywords",
      name: "Title Keyword Detection",
      status: kwStatus,
      score: kwScore,
      message: kwMsg,
      details: `Extracted keyword: "${primaryKeyword}"\nTitle: "${title}"`,
    });
  } else {
    checks.push({
      id: "title-keyword",
      category: "Keywords",
      name: "Title Keyword Detection",
      status: "warning",
      score: 50,
      message: "Could not extract a primary keyword (no H1 or title found).",
      details: "Ensure the page has an H1 and title tag so keyword alignment can be evaluated.",
    });
  }

  // --- 11. Image Alt Quality ---
  let genericAltCount = 0;
  const genericAltExamples: string[] = [];

  images.each((_, el) => {
    const alt = $(el).attr("alt");
    if (alt && alt.trim() !== "" && isGenericAlt(alt)) {
      genericAltCount++;
      if (genericAltExamples.length < 5) {
        genericAltExamples.push(`"${alt.trim()}"`);
      }
    }
  });

  const imagesWithAlt = totalImages - missingAlt;
  if (totalImages === 0) {
    checks.push({
      id: "image-alt-quality",
      category: "Images",
      name: "Image Alt Quality",
      status: "pass",
      score: 100,
      message: "No images found on the page (nothing to check).",
    });
  } else if (imagesWithAlt === 0) {
    checks.push({
      id: "image-alt-quality",
      category: "Images",
      name: "Image Alt Quality",
      status: "fail",
      score: 0,
      message: "No images have alt text, so quality cannot be assessed.",
      details: "Add descriptive alt text to all images first.",
    });
  } else if (genericAltCount === 0) {
    checks.push({
      id: "image-alt-quality",
      category: "Images",
      name: "Image Alt Quality",
      status: "pass",
      score: 100,
      message: `All ${imagesWithAlt} images with alt text appear to have descriptive values.`,
    });
  } else {
    const qualityPct = Math.round(((imagesWithAlt - genericAltCount) / imagesWithAlt) * 100);
    checks.push({
      id: "image-alt-quality",
      category: "Images",
      name: "Image Alt Quality",
      status: genericAltCount > imagesWithAlt / 2 ? "fail" : "warning",
      score: qualityPct,
      message: `${genericAltCount} of ${imagesWithAlt} images have generic or non-descriptive alt text.`,
      details: `Generic alts found: ${genericAltExamples.join(", ")}${genericAltCount > 5 ? ` and ${genericAltCount - 5} more...` : ""}\n\nAvoid alt text like "image", "photo", filenames, or very short text. Use descriptive phrases that explain the image content.`,
    });
  }

  // =============================================
  // V2 CONTENT SIGNALS
  // =============================================

  // --- 12. Twitter Card Tags ---
  const twitterCard = $('meta[name="twitter:card"]').attr("content")?.trim() || "";
  const twitterTitle = $('meta[name="twitter:title"]').attr("content")?.trim() || "";
  const twitterDesc = $('meta[name="twitter:description"]').attr("content")?.trim() || "";

  const twitterPresent = [twitterCard, twitterTitle, twitterDesc].filter(Boolean).length;

  if (twitterPresent === 3) {
    checks.push({
      id: "twitter-cards",
      category: "Social",
      name: "Twitter Card Tags",
      status: "pass",
      score: 100,
      message: `All Twitter Card tags present (card type: "${twitterCard}").`,
      details: [
        `twitter:card: "${twitterCard}"`,
        `twitter:title: "${twitterTitle}"`,
        `twitter:description: "${twitterDesc.substring(0, 100)}${twitterDesc.length > 100 ? "..." : ""}"`,
      ].join("\n"),
    });
  } else if (twitterPresent === 0) {
    checks.push({
      id: "twitter-cards",
      category: "Social",
      name: "Twitter Card Tags",
      status: "warning",
      score: 40,
      message: "No Twitter Card tags found. Twitter/X sharing will use fallback Open Graph or generic data.",
      details: "Add twitter:card, twitter:title, and twitter:description meta tags for better social sharing on Twitter/X.",
    });
  } else {
    const missingTwitter = [];
    if (!twitterCard) missingTwitter.push("twitter:card");
    if (!twitterTitle) missingTwitter.push("twitter:title");
    if (!twitterDesc) missingTwitter.push("twitter:description");
    checks.push({
      id: "twitter-cards",
      category: "Social",
      name: "Twitter Card Tags",
      status: "warning",
      score: 60,
      message: `Partial Twitter Card tags found. Missing: ${missingTwitter.join(", ")}`,
      details: [
        twitterCard ? `twitter:card: "${twitterCard}"` : "twitter:card: MISSING",
        twitterTitle ? `twitter:title: "${twitterTitle}"` : "twitter:title: MISSING",
        twitterDesc ? `twitter:description: "${twitterDesc.substring(0, 100)}"` : "twitter:description: MISSING",
      ].join("\n"),
    });
  }

  // --- 13. Word Count / Thin Content ---
  const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;

  if (wordCount === 0) {
    checks.push({
      id: "word-count",
      category: "Content",
      name: "Word Count",
      status: "fail",
      score: 0,
      message: "No visible body text found on the page.",
      details: "The page appears to have no readable content. This could indicate a JavaScript-rendered page that requires client-side execution.",
    });
  } else if (wordCount < 300) {
    checks.push({
      id: "word-count",
      category: "Content",
      name: "Word Count",
      status: "warning",
      score: 50,
      message: `Thin content detected: only ${wordCount} words found. Aim for at least 300 words.`,
      details: `Pages with fewer than 300 words may struggle to rank for competitive keywords. Consider expanding the content with more detail, examples, or supporting information.`,
    });
  } else if (wordCount < 600) {
    checks.push({
      id: "word-count",
      category: "Content",
      name: "Word Count",
      status: "pass",
      score: 80,
      message: `${wordCount} words found. Adequate content length, but longer content often ranks better.`,
    });
  } else {
    checks.push({
      id: "word-count",
      category: "Content",
      name: "Word Count",
      status: "pass",
      score: 100,
      message: `${wordCount} words found. Good content depth.`,
    });
  }

  // --- 14. Keyword Presence in Content (Hardened scoring) ---
  if (primaryKeyword && bodyText) {
    const bodyLower = bodyText.toLowerCase();
    const keywordLower = primaryKeyword.toLowerCase();
    const metaDescLower = metaDesc.toLowerCase();
    const urlPathLower = parsedPageUrl.pathname.toLowerCase();
    const h1Lower = h1Text.toLowerCase();

    const inBody = bodyLower.includes(keywordLower);
    const firstParagraph = bodyText.substring(0, 500).toLowerCase();
    const inFirstParagraph = firstParagraph.includes(keywordLower);
    const inMetaDesc = metaDescLower.includes(keywordLower);
    const inH1 = h1Lower.includes(keywordLower);
    // Check keyword tokens in URL path (e.g. "best-cyberdeck" → ["best","cyberdeck"])
    const kwTokens = keywordLower.split(/\s+/).filter((t) => t.length > 2);
    const urlSlug = urlPathLower.replace(/[^a-z0-9]/g, " ");
    const kwTokensInUrl = kwTokens.filter((t) => urlSlug.includes(t));
    const inUrl = kwTokens.length > 0 && kwTokensInUrl.length >= Math.ceil(kwTokens.length / 2);

    // Count occurrences
    let occurrences = 0;
    let searchPos = 0;
    while (true) {
      const idx = bodyLower.indexOf(keywordLower, searchPos);
      if (idx === -1) break;
      occurrences++;
      searchPos = idx + 1;
    }

    // Calculate keyword density
    const kwWordCount = keywordLower.split(/\s+/).length;
    const density = wordCount > 0 ? ((occurrences * kwWordCount) / wordCount) * 100 : 0;

    // ── Deterministic scoring matrix ──
    // Start at 100 and apply penalties
    let kwpScore = 100;
    const penalties: string[] = [];

    // FAIL: keyword not in body at all
    if (!inBody) {
      kwpScore = 0;
      penalties.push("Keyword not found in body content (score: 0)");
    } else {
      // Penalty: not in first paragraph (-25)
      if (!inFirstParagraph) {
        kwpScore -= 25;
        penalties.push("Not in first paragraph (-25)");
      }
      // Penalty: not in H1 (-10)
      if (!inH1) {
        kwpScore -= 10;
        penalties.push("Not in H1 tag (-10)");
      }
      // Penalty: not in meta description (-10)
      if (!inMetaDesc) {
        kwpScore -= 10;
        penalties.push("Not in meta description (-10)");
      }
      // Penalty: not in URL (-5)
      if (!inUrl) {
        kwpScore -= 5;
        penalties.push("Not in URL path (-5)");
      }
      // Penalty: low occurrence count (only 1 time in 600+ word content) (-10)
      if (occurrences === 1 && wordCount >= 600) {
        kwpScore -= 10;
        penalties.push("Only 1 occurrence in 600+ word content (-10)");
      }
      // Penalty: keyword stuffing (density > 3%) (-20)
      if (density > 3) {
        kwpScore -= 20;
        penalties.push(`High density ${density.toFixed(1)}% > 3% (-20)`);
      }
      // Penalty: extreme stuffing (density > 5%) — additional (-20)
      if (density > 5) {
        kwpScore -= 20;
        penalties.push(`Extreme density ${density.toFixed(1)}% > 5% (-20)`);
      }
    }

    // Clamp to 0-100
    kwpScore = Math.max(0, Math.min(100, kwpScore));

    // Determine status from score
    let kwpStatus: CheckStatus;
    if (kwpScore >= 70) kwpStatus = "pass";
    else if (kwpScore >= 40) kwpStatus = "warning";
    else kwpStatus = "fail";

    // Build message
    let kwpMsg: string;
    if (!inBody) {
      kwpMsg = `Primary keyword "${primaryKeyword}" was not found anywhere in the body content.`;
    } else if (kwpScore >= 90) {
      kwpMsg = `Excellent keyword placement: "${primaryKeyword}" found ${occurrences} time(s), density ${density.toFixed(1)}%.`;
    } else if (kwpScore >= 70) {
      kwpMsg = `Good keyword usage: "${primaryKeyword}" found ${occurrences} time(s), density ${density.toFixed(1)}%. Minor improvements possible.`;
    } else if (kwpScore >= 40) {
      kwpMsg = `Keyword placement needs improvement: "${primaryKeyword}" found ${occurrences} time(s), density ${density.toFixed(1)}%.`;
    } else {
      kwpMsg = `Poor keyword placement: "${primaryKeyword}" found ${occurrences} time(s), density ${density.toFixed(1)}%. Significant improvements needed.`;
    }

    const detailParts: string[] = [
      `Primary keyword: "${primaryKeyword}"`,
      `Occurrences in body: ${occurrences}`,
      `Keyword density: ${density.toFixed(2)}%`,
      `In first 500 chars: ${inFirstParagraph ? "Yes" : "No"}`,
      `In H1: ${inH1 ? "Yes" : "No"}`,
      `In meta description: ${inMetaDesc ? "Yes" : "No"}`,
      `In URL path: ${inUrl ? "Yes" : "No"}`,
      ``,
      `Score breakdown:`,
      `  Base: 100`,
      ...penalties.map((p) => `  ${p}`),
      `  Final: ${kwpScore}`,
    ];

    checks.push({
      id: "keyword-presence",
      category: "Keywords",
      name: "Keyword in Content",
      status: kwpStatus,
      score: kwpScore,
      message: kwpMsg,
      details: detailParts.join("\n"),
    });
  } else {
    checks.push({
      id: "keyword-presence",
      category: "Keywords",
      name: "Keyword in Content",
      status: "warning",
      score: 50,
      message: "Could not evaluate keyword presence (no primary keyword or body text detected).",
    });
  }

  // --- 15. Readability ---
  if (bodyText && wordCount > 50) {
    const readability = analyzeReadability(bodyText);

    let readStatus: CheckStatus = "pass";
    if (readability.score < 50) readStatus = "fail";
    else if (readability.score < 70) readStatus = "warning";

    checks.push({
      id: "readability",
      category: "Content",
      name: "Readability",
      status: readStatus,
      score: readability.score,
      message: `Readability level: ${readability.level}. Average sentence length: ${readability.avgSentenceLength.toFixed(1)} words.`,
      details: [
        `Total sentences: ${readability.totalSentences}`,
        `Average sentence length: ${readability.avgSentenceLength.toFixed(1)} words`,
        `Average word length: ${readability.avgWordLength.toFixed(1)} characters`,
        `Long sentences (30+ words): ${readability.longSentences}`,
        `Readability score: ${readability.score}/100`,
      ].join("\n"),
    });
  } else {
    checks.push({
      id: "readability",
      category: "Content",
      name: "Readability",
      status: wordCount <= 50 ? "warning" : "fail",
      score: wordCount <= 50 ? 50 : 0,
      message: wordCount <= 50
        ? "Not enough content to assess readability (fewer than 50 words)."
        : "No body text found to analyze readability.",
    });
  }

  // --- 16. Content Freshness ---
  const lastModified = $('meta[property="article:modified_time"]').attr("content")?.trim()
    || $('meta[name="last-modified"]').attr("content")?.trim()
    || $('meta[property="article:published_time"]').attr("content")?.trim()
    || $('meta[name="date"]').attr("content")?.trim()
    || "";

  if (lastModified) {
    const modDate = new Date(lastModified);
    const now = new Date();
    const daysSince = Math.floor((now.getTime() - modDate.getTime()) / (1000 * 60 * 60 * 24));

    let freshStatus: CheckStatus = "pass";
    let freshScore = 100;
    let freshMsg = "";

    if (daysSince > 365) {
      freshStatus = "warning";
      freshScore = 40;
      freshMsg = `Content was last updated ${daysSince} days ago (over 1 year). Consider refreshing it.`;
    } else if (daysSince > 180) {
      freshStatus = "warning";
      freshScore = 60;
      freshMsg = `Content was last updated ${daysSince} days ago (over 6 months). May benefit from a refresh.`;
    } else {
      freshMsg = `Content was last updated ${daysSince} days ago. Relatively fresh.`;
    }

    checks.push({
      id: "content-freshness",
      category: "Content",
      name: "Content Freshness",
      status: freshStatus,
      score: freshScore,
      message: freshMsg,
      details: `Last modified date: ${modDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`,
    });
  } else {
    checks.push({
      id: "content-freshness",
      category: "Content",
      name: "Content Freshness",
      status: "warning",
      score: 50,
      message: "No last-modified or published date found in meta tags.",
      details: "Add article:modified_time or article:published_time meta tags so search engines and tools can assess content freshness.",
    });
  }

  // =============================================
  // V3 TECHNICAL & LINKS
  // =============================================

  // --- 17. Internal Links Analysis ---
  const allLinks = $("a[href]");
  const internalLinks: string[] = [];
  const externalLinks: string[] = [];

  allLinks.each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (!href || href.startsWith("#") || href.startsWith("javascript:") || href.startsWith("mailto:") || href.startsWith("tel:")) return;

    try {
      const resolved = new URL(href, url);
      if (resolved.hostname === parsedPageUrl.hostname) {
        internalLinks.push(resolved.href);
      } else {
        externalLinks.push(resolved.href);
      }
    } catch {
      // Relative URLs that can't be parsed — treat as internal
      internalLinks.push(href);
    }
  });

  const uniqueInternalLinks = Array.from(new Set(internalLinks));
  const uniqueExternalLinks = Array.from(new Set(externalLinks));

  if (uniqueInternalLinks.length === 0) {
    checks.push({
      id: "internal-links",
      category: "Links",
      name: "Internal Links",
      status: "fail",
      score: 0,
      message: "No internal links found. This page may be an orphan or poorly connected.",
      details: `Total links on page: ${allLinks.length}\nExternal links: ${uniqueExternalLinks.length}\n\nAdd internal links to help search engines discover and crawl related pages on your site.`,
    });
  } else if (uniqueInternalLinks.length < 3) {
    checks.push({
      id: "internal-links",
      category: "Links",
      name: "Internal Links",
      status: "warning",
      score: 50,
      message: `Only ${uniqueInternalLinks.length} internal link(s) found. Consider adding more for better crawlability.`,
      details: `Internal links: ${uniqueInternalLinks.length}\nExternal links: ${uniqueExternalLinks.length}\n\nLinks found:\n${uniqueInternalLinks.slice(0, 10).join("\n")}`,
    });
  } else {
    checks.push({
      id: "internal-links",
      category: "Links",
      name: "Internal Links",
      status: "pass",
      score: 100,
      message: `${uniqueInternalLinks.length} internal links found. Good internal linking structure.`,
      details: `Internal links: ${uniqueInternalLinks.length}\nExternal links: ${uniqueExternalLinks.length}\n\nSample internal links:\n${uniqueInternalLinks.slice(0, 10).join("\n")}${uniqueInternalLinks.length > 10 ? `\n... and ${uniqueInternalLinks.length - 10} more` : ""}`,
    });
  }

  // --- 18. Broken Links Detection ---
  // Check a sample of links (up to 20) for broken responses
  const linksToCheck = [...uniqueInternalLinks.slice(0, 10), ...uniqueExternalLinks.slice(0, 10)];
  const brokenLinks: { url: string; status: number | string }[] = [];
  const redirectedLinks: { url: string; status: number }[] = [];

  const linkCheckPromises = linksToCheck.map(async (linkUrl) => {
    try {
      const linkResp = await axios.head(linkUrl, {
        timeout: 8000,
        maxRedirects: 5,
        validateStatus: () => true,
        headers: { "User-Agent": "AuditLens SEO Analyzer/1.0" },
      });
      if (linkResp.status >= 400) {
        brokenLinks.push({ url: linkUrl, status: linkResp.status });
      } else if (linkResp.status >= 300 && linkResp.status < 400) {
        redirectedLinks.push({ url: linkUrl, status: linkResp.status });
      }
    } catch (err: any) {
      brokenLinks.push({ url: linkUrl, status: err.code || "TIMEOUT" });
    }
  });

  await Promise.all(linkCheckPromises);

  if (brokenLinks.length === 0 && redirectedLinks.length === 0) {
    checks.push({
      id: "broken-links",
      category: "Links",
      name: "Broken Links",
      status: "pass",
      score: 100,
      message: `All ${linksToCheck.length} sampled links are valid (no 4xx/5xx responses).`,
      details: `Checked ${linksToCheck.length} of ${uniqueInternalLinks.length + uniqueExternalLinks.length} total links.`,
    });
  } else if (brokenLinks.length === 0 && redirectedLinks.length > 0) {
    checks.push({
      id: "broken-links",
      category: "Links",
      name: "Broken Links",
      status: "warning",
      score: 70,
      message: `No broken links found, but ${redirectedLinks.length} link(s) are redirected (3xx).`,
      details: `Checked ${linksToCheck.length} links.\n\nRedirected links:\n${redirectedLinks.map((l) => `${l.url} → ${l.status}`).join("\n")}`,
    });
  } else {
    const brokenPct = Math.round(((linksToCheck.length - brokenLinks.length) / linksToCheck.length) * 100);
    checks.push({
      id: "broken-links",
      category: "Links",
      name: "Broken Links",
      status: brokenLinks.length > 3 ? "fail" : "warning",
      score: Math.max(0, brokenPct),
      message: `${brokenLinks.length} broken link(s) found out of ${linksToCheck.length} checked.`,
      details: `Broken links:\n${brokenLinks.map((l) => `${l.url} → ${l.status}`).join("\n")}${redirectedLinks.length > 0 ? `\n\nRedirected links:\n${redirectedLinks.map((l) => `${l.url} → ${l.status}`).join("\n")}` : ""}`,
    });
  }

  // --- 19. Image File Sizes ---
  const imageSrcs: string[] = [];
  images.each((_, el) => {
    const src = $(el).attr("src");
    if (src) {
      try {
        const resolved = new URL(src, url);
        imageSrcs.push(resolved.href);
      } catch {
        // skip invalid URLs
      }
    }
  });

  const largeImages: { url: string; size: number }[] = [];
  const checkedImages: { url: string; size: number }[] = [];

  // Check up to 15 images
  const imagesToCheck = imageSrcs.slice(0, 15);
  const imageCheckPromises = imagesToCheck.map(async (imgUrl) => {
    try {
      const imgResp = await axios.head(imgUrl, {
        timeout: 5000,
        headers: { "User-Agent": "AuditLens SEO Analyzer/1.0" },
        validateStatus: () => true,
      });
      const contentLength = parseInt(imgResp.headers["content-length"] || "0", 10);
      if (contentLength > 0) {
        checkedImages.push({ url: imgUrl, size: contentLength });
        if (contentLength > 200 * 1024) { // > 200KB
          largeImages.push({ url: imgUrl, size: contentLength });
        }
      }
    } catch {
      // skip unreachable images
    }
  });

  await Promise.all(imageCheckPromises);

  if (totalImages === 0) {
    checks.push({
      id: "image-file-sizes",
      category: "Performance",
      name: "Image File Sizes",
      status: "pass",
      score: 100,
      message: "No images found on the page (nothing to check).",
    });
  } else if (checkedImages.length === 0) {
    checks.push({
      id: "image-file-sizes",
      category: "Performance",
      name: "Image File Sizes",
      status: "warning",
      score: 50,
      message: "Could not determine image file sizes (no Content-Length headers available).",
      details: "The server may not return Content-Length headers for images. Consider checking image sizes manually.",
    });
  } else if (largeImages.length === 0) {
    checks.push({
      id: "image-file-sizes",
      category: "Performance",
      name: "Image File Sizes",
      status: "pass",
      score: 100,
      message: `All ${checkedImages.length} checked images are under 200KB. Good optimization.`,
      details: `Checked ${checkedImages.length} of ${totalImages} images.\nLargest: ${(Math.max(...checkedImages.map((i) => i.size)) / 1024).toFixed(0)}KB`,
    });
  } else {
    const pct = Math.round(((checkedImages.length - largeImages.length) / checkedImages.length) * 100);
    checks.push({
      id: "image-file-sizes",
      category: "Performance",
      name: "Image File Sizes",
      status: largeImages.length > checkedImages.length / 2 ? "fail" : "warning",
      score: pct,
      message: `${largeImages.length} of ${checkedImages.length} checked images are over 200KB.`,
      details: `Large images (>200KB):\n${largeImages.map((i) => `${i.url.substring(0, 80)} — ${(i.size / 1024).toFixed(0)}KB`).join("\n")}\n\nConsider compressing these images or using modern formats like WebP or AVIF.`,
    });
  }

  // --- 20. URL Structure ---
  const urlPath = parsedPageUrl.pathname;
  const urlIssues: string[] = [];

  // Check for uppercase letters
  if (urlPath !== urlPath.toLowerCase()) {
    urlIssues.push("URL contains uppercase letters. Use lowercase for consistency.");
  }

  // Check for underscores (should use hyphens)
  if (urlPath.includes("_")) {
    urlIssues.push("URL contains underscores. Use hyphens (-) instead for better SEO.");
  }

  // Check for multiple consecutive slashes
  if (/\/\//.test(urlPath.replace(/^https?:\/\//, ""))) {
    urlIssues.push("URL contains consecutive slashes.");
  }

  // Check for file extensions in URL (except common ones)
  if (/\.(php|asp|aspx|jsp|cgi|html?)$/i.test(urlPath)) {
    urlIssues.push("URL contains a file extension. Clean URLs without extensions are preferred.");
  }

  // Check for query parameters (not ideal for SEO)
  if (parsedPageUrl.search && parsedPageUrl.search.length > 1) {
    urlIssues.push(`URL contains query parameters (${parsedPageUrl.search}). Clean URLs are preferred for SEO.`);
  }

  // Check URL length
  if (urlPath.length > 75) {
    urlIssues.push(`URL path is long (${urlPath.length} chars). Shorter URLs tend to perform better.`);
  }

  // Check for stop words (common ones)
  const stopWords = ["and", "the", "for", "with", "from", "that", "this", "are", "was", "were"];
  const urlSegments = urlPath.split(/[-/]/).filter(Boolean);
  const foundStopWords = urlSegments.filter((seg) => stopWords.includes(seg.toLowerCase()));

  if (foundStopWords.length > 2) {
    urlIssues.push(`URL contains multiple stop words: ${foundStopWords.join(", ")}. Consider removing them.`);
  }

  if (urlIssues.length === 0) {
    checks.push({
      id: "url-structure",
      category: "Technical",
      name: "URL Structure",
      status: "pass",
      score: 100,
      message: "URL structure is clean and SEO-friendly.",
      details: `URL: ${url}\nPath: ${urlPath}\n\nURL is lowercase, uses hyphens, has no unnecessary parameters, and is a reasonable length.`,
    });
  } else if (urlIssues.length <= 2) {
    checks.push({
      id: "url-structure",
      category: "Technical",
      name: "URL Structure",
      status: "warning",
      score: 60,
      message: `${urlIssues.length} URL structure issue(s) found.`,
      details: `URL: ${url}\n\nIssues:\n${urlIssues.map((i) => `• ${i}`).join("\n")}`,
    });
  } else {
    checks.push({
      id: "url-structure",
      category: "Technical",
      name: "URL Structure",
      status: "fail",
      score: 30,
      message: `${urlIssues.length} URL structure issues found. URL needs improvement.`,
      details: `URL: ${url}\n\nIssues:\n${urlIssues.map((i) => `• ${i}`).join("\n")}`,
    });
  }

  // =============================================
  // V4 PAGE EXPERIENCE
  // =============================================

  // --- 21. HTTPS Check ---
  const isHttps = url.startsWith("https://");
  checks.push({
    id: "https-check",
    category: "Security",
    name: "HTTPS",
    status: isHttps ? "pass" : "fail",
    score: isHttps ? 100 : 0,
    message: isHttps
      ? "Page is served over HTTPS. Secure connection confirmed."
      : "Page is NOT served over HTTPS. This is a ranking signal and a security concern.",
    details: isHttps
      ? `URL: ${url}\n\nHTTPS is a confirmed Google ranking factor and essential for user trust.`
      : `URL: ${url}\n\nMigrate to HTTPS as soon as possible. HTTPS is a confirmed Google ranking factor, required for HTTP/2, and essential for user trust. Most hosting providers (including Vercel) provide free SSL certificates.`,
  });

  // --- 22. Mobile Friendliness ---
  const viewportMeta = $('meta[name="viewport"]').attr("content") || "";
  const hasViewport = viewportMeta.length > 0;
  const hasWidthDevice = viewportMeta.includes("width=device-width");
  const hasInitialScale = viewportMeta.includes("initial-scale=1");

  // Check for fixed-width elements that might cause horizontal scroll
  const fixedWidthElements: string[] = [];
  $("[style]").each((_, el) => {
    const style = $(el).attr("style") || "";
    const widthMatch = style.match(/width\s*:\s*(\d+)px/);
    if (widthMatch && parseInt(widthMatch[1]) > 500) {
      const tag = (el as any).tagName || "element";
      fixedWidthElements.push(`<${tag}> with width: ${widthMatch[1]}px`);
    }
  });

  // Check for tables without responsive wrappers
  const nonResponsiveTables = $("table").length;

  if (!hasViewport) {
    checks.push({
      id: "mobile-friendly",
      category: "Mobile",
      name: "Mobile Friendliness",
      status: "fail",
      score: 0,
      message: "No viewport meta tag found. The page is not optimized for mobile devices.",
      details: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the <head> section.\n\nWithout a viewport meta tag, mobile browsers will render the page at desktop width and scale it down, resulting in a poor mobile experience.',
    });
  } else {
    let mobileScore = 100;
    let mobileStatus: CheckStatus = "pass";
    const mobileIssues: string[] = [];

    if (!hasWidthDevice) {
      mobileScore -= 30;
      mobileIssues.push('Viewport meta tag is missing "width=device-width".');
    }
    if (!hasInitialScale) {
      mobileScore -= 10;
      mobileIssues.push('Viewport meta tag is missing "initial-scale=1".');
    }
    if (fixedWidthElements.length > 0) {
      mobileScore -= 20;
      mobileIssues.push(`${fixedWidthElements.length} element(s) with fixed pixel widths >500px found, which may cause horizontal scrolling.`);
    }
    if (nonResponsiveTables > 3) {
      mobileScore -= 10;
      mobileIssues.push(`${nonResponsiveTables} tables found. Consider making them responsive with overflow-x: auto wrappers.`);
    }

    mobileScore = Math.max(0, mobileScore);
    if (mobileScore < 50) mobileStatus = "fail";
    else if (mobileScore < 80) mobileStatus = "warning";

    checks.push({
      id: "mobile-friendly",
      category: "Mobile",
      name: "Mobile Friendliness",
      status: mobileStatus,
      score: mobileScore,
      message: mobileIssues.length === 0
        ? "Viewport meta tag is properly configured for mobile devices."
        : `${mobileIssues.length} mobile-friendliness issue(s) detected.`,
      details: mobileIssues.length === 0
        ? `Viewport: ${viewportMeta}\n\nThe page has a properly configured viewport meta tag for responsive rendering on mobile devices.`
        : `Viewport: ${viewportMeta}\n\nIssues:\n${mobileIssues.map((i) => `• ${i}`).join("\n")}${fixedWidthElements.length > 0 ? `\n\nFixed-width elements:\n${fixedWidthElements.slice(0, 5).join("\n")}` : ""}`,
    });
  }

  // --- 23. Hreflang ---
  const hreflangTags = $('link[rel="alternate"][hreflang]');
  const hreflangCount = hreflangTags.length;
  const hreflangValues: string[] = [];
  hreflangTags.each((_, el) => {
    const lang = $(el).attr("hreflang");
    if (lang) hreflangValues.push(lang);
  });

  // Check if the page has any indicators of being multi-language
  const htmlLang = $("html").attr("lang") || "";
  const hasLangAttr = htmlLang.length > 0;

  if (hreflangCount > 0) {
    // Has hreflang tags — validate them
    const hasSelfRef = hreflangValues.some((v) => {
      const href = $(`link[rel="alternate"][hreflang="${v}"]`).attr("href") || "";
      try {
        const hrefUrl = new URL(href, url);
        return hrefUrl.pathname === parsedPageUrl.pathname && hrefUrl.hostname === parsedPageUrl.hostname;
      } catch {
        return false;
      }
    });

    const hasXDefault = hreflangValues.includes("x-default");

    let hreflangScore = 100;
    let hreflangStatus: CheckStatus = "pass";
    const hreflangIssues: string[] = [];

    if (!hasSelfRef) {
      hreflangScore -= 20;
      hreflangIssues.push("No self-referencing hreflang tag found. Each page should reference itself.");
    }
    if (!hasXDefault) {
      hreflangScore -= 10;
      hreflangIssues.push('No x-default hreflang found. Consider adding one for users outside targeted regions.');
    }

    if (hreflangScore < 70) hreflangStatus = "fail";
    else if (hreflangScore < 90) hreflangStatus = "warning";

    checks.push({
      id: "hreflang",
      category: "International",
      name: "Hreflang Tags",
      status: hreflangStatus,
      score: hreflangScore,
      message: hreflangIssues.length === 0
        ? `${hreflangCount} hreflang tag(s) found. Multi-language setup looks correct.`
        : `${hreflangCount} hreflang tag(s) found with ${hreflangIssues.length} issue(s).`,
      details: `Languages: ${hreflangValues.join(", ")}\nHTML lang attribute: ${htmlLang || "not set"}${hreflangIssues.length > 0 ? `\n\nIssues:\n${hreflangIssues.map((i) => `• ${i}`).join("\n")}` : ""}`,
    });
  } else {
    // No hreflang tags — this is fine for single-language sites
    checks.push({
      id: "hreflang",
      category: "International",
      name: "Hreflang Tags",
      status: "pass",
      score: 100,
      message: hasLangAttr
        ? `No hreflang tags found. Page language is set to "${htmlLang}". This is fine for single-language sites.`
        : "No hreflang tags found. This is fine for single-language sites.",
      details: `HTML lang attribute: ${htmlLang || "not set"}\n\nHreflang tags are only needed for sites that serve content in multiple languages or target different regions. If your site is single-language, no action is needed.`,
    });
  }

  // --- 24. Page Speed Estimate ---
  // We can't run Lighthouse from here, but we can estimate based on observable factors
  let speedScore = 100;
  const speedIssues: string[] = [];

  // Factor 1: Number of external scripts
  const externalScripts = $("script[src]").length;
  if (externalScripts > 15) {
    speedScore -= 25;
    speedIssues.push(`${externalScripts} external scripts found. Too many scripts slow down page load.`);
  } else if (externalScripts > 8) {
    speedScore -= 10;
    speedIssues.push(`${externalScripts} external scripts found. Consider reducing or deferring non-critical scripts.`);
  }

  // Factor 2: Render-blocking scripts (no async/defer)
  let renderBlockingScripts = 0;
  $("script[src]").each((_, el) => {
    const hasAsync = $(el).attr("async") !== undefined;
    const hasDefer = $(el).attr("defer") !== undefined;
    const scriptType = $(el).attr("type") || "";
    if (!hasAsync && !hasDefer && scriptType !== "module") {
      renderBlockingScripts++;
    }
  });
  if (renderBlockingScripts > 3) {
    speedScore -= 20;
    speedIssues.push(`${renderBlockingScripts} render-blocking scripts without async/defer. These delay page rendering.`);
  } else if (renderBlockingScripts > 0) {
    speedScore -= 10;
    speedIssues.push(`${renderBlockingScripts} render-blocking script(s) without async/defer.`);
  }

  // Factor 3: External stylesheets
  const externalStylesheets = $('link[rel="stylesheet"]').length;
  if (externalStylesheets > 8) {
    speedScore -= 15;
    speedIssues.push(`${externalStylesheets} external stylesheets found. Consider combining or inlining critical CSS.`);
  } else if (externalStylesheets > 4) {
    speedScore -= 5;
    speedIssues.push(`${externalStylesheets} external stylesheets found.`);
  }

  // Factor 4: Large images (from earlier check)
  if (largeImages.length > 3) {
    speedScore -= 15;
    speedIssues.push(`${largeImages.length} oversized images (>200KB) will slow page load.`);
  } else if (largeImages.length > 0) {
    speedScore -= 5;
    speedIssues.push(`${largeImages.length} image(s) over 200KB.`);
  }

  // Factor 5: Inline styles (large amounts suggest poor CSS architecture)
  let inlineStyleChars = 0;
  $("style").each((_, el) => {
    inlineStyleChars += $(el).text().length;
  });
  if (inlineStyleChars > 50000) {
    speedScore -= 10;
    speedIssues.push(`${(inlineStyleChars / 1024).toFixed(0)}KB of inline CSS found. Consider moving to external stylesheets.`);
  }

  // Factor 6: Lazy loading on images
  let lazyLoadedImages = 0;
  images.each((_, el) => {
    if ($(el).attr("loading") === "lazy") lazyLoadedImages++;
  });
  if (totalImages > 5 && lazyLoadedImages === 0) {
    speedScore -= 10;
    speedIssues.push(`${totalImages} images found but none use lazy loading. Add loading="lazy" to below-the-fold images.`);
  }

  speedScore = Math.max(0, Math.min(100, speedScore));
  let speedStatus: CheckStatus = "pass";
  if (speedScore < 50) speedStatus = "fail";
  else if (speedScore < 75) speedStatus = "warning";

  checks.push({
    id: "page-speed-estimate",
    category: "Performance",
    name: "Page Speed Estimate",
    status: speedStatus,
    score: speedScore,
    message: speedIssues.length === 0
      ? "No major speed issues detected from HTML analysis."
      : `${speedIssues.length} potential speed issue(s) detected.`,
    details: speedIssues.length === 0
      ? `Scripts: ${externalScripts}\nStylesheets: ${externalStylesheets}\nImages: ${totalImages} (${lazyLoadedImages} lazy-loaded)\n\nNote: This is an estimate based on HTML analysis. For accurate metrics, use Google PageSpeed Insights or Lighthouse.`
      : `Issues:\n${speedIssues.map((i) => `• ${i}`).join("\n")}\n\nStats:\nScripts: ${externalScripts} (${renderBlockingScripts} render-blocking)\nStylesheets: ${externalStylesheets}\nImages: ${totalImages} (${lazyLoadedImages} lazy-loaded)\nInline CSS: ${(inlineStyleChars / 1024).toFixed(0)}KB\n\nNote: This is an estimate based on HTML analysis. For accurate Core Web Vitals, use Google PageSpeed Insights or Lighthouse.`,
  });

  // =============================================
  // FILTER CHECKS BY AUDIT TYPE
  // =============================================
  const allowedCategories = AUDIT_TYPE_CATEGORIES[auditType];
  const filteredChecks = allowedCategories
    ? checks.filter((c) => allowedCategories.includes(c.category))
    : checks;

  // =============================================
  // CALCULATE OVERALL SCORE
  // =============================================
  const totalScore = filteredChecks.reduce((sum, c) => sum + c.score, 0);
  const overallScore = filteredChecks.length > 0 ? Math.round(totalScore / filteredChecks.length) : 0;
  const passed = filteredChecks.filter((c) => c.status === "pass").length;
  const warnings = filteredChecks.filter((c) => c.status === "warning").length;
  const failed = filteredChecks.filter((c) => c.status === "fail").length;
  return {
    url,
    fetchedAt: new Date().toISOString(),
    overallScore,
    grade: getGrade(overallScore),
    totalChecks: filteredChecks.length,
    passed,
    warnings,
    failed,
    checks: filteredChecks,
  };
}
