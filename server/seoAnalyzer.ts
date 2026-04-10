/**
 * AuditLens -- SEO Analyzer
 * Fetches a URL server-side, parses the HTML with Cheerio,
 * and runs V1 + V2 on-page SEO checks.
 *
 * V1 Checks (9): Title, Meta Desc, Canonical, Robots, Schema, OG, H1, Heading Hierarchy, Image Alt
 * V1 Enhancements (2): Title Keyword Detection, Image Alt Quality
 * V2 Content Signals (5): Twitter Cards, Word Count, Keyword Presence, Readability, Content Freshness
 */
import * as cheerio from "cheerio";
import axios from "axios";

export type CheckStatus = "pass" | "warning" | "fail";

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

export async function analyzePage(url: string): Promise<AuditResult> {
  // Fetch the page
  const response = await axios.get(url, {
    timeout: 15000,
    headers: {
      "User-Agent": "AuditLens SEO Analyzer/1.0",
      "Accept": "text/html,application/xhtml+xml",
    },
    maxRedirects: 5,
    validateStatus: (status) => status < 400,
  });

  const html = response.data as string;
  const $ = cheerio.load(html);
  const checks: CheckResult[] = [];

  // Pre-extract common values
  const title = $("title").first().text().trim();
  const h1Tags = $("h1");
  const h1Text = h1Tags.first().text().trim();
  const bodyText = getBodyText($);
  const primaryKeyword = extractPrimaryKeyword(title, h1Text);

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

  // --- 14. Keyword Presence in Content ---
  if (primaryKeyword && bodyText) {
    const bodyLower = bodyText.toLowerCase();
    const keywordLower = primaryKeyword.toLowerCase();

    const inBody = bodyLower.includes(keywordLower);
    const firstParagraph = bodyText.substring(0, 500).toLowerCase();
    const inFirstParagraph = firstParagraph.includes(keywordLower);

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
    const density = wordCount > 0 ? ((occurrences * keywordLower.split(/\s+/).length) / wordCount) * 100 : 0;

    let kwpStatus: CheckStatus = "pass";
    let kwpScore = 100;
    let kwpMsg = "";
    const detailParts: string[] = [];

    detailParts.push(`Primary keyword: "${primaryKeyword}"`);
    detailParts.push(`Occurrences in body: ${occurrences}`);
    detailParts.push(`Keyword density: ${density.toFixed(2)}%`);
    detailParts.push(`In first 500 chars: ${inFirstParagraph ? "Yes" : "No"}`);

    if (!inBody) {
      kwpStatus = "fail";
      kwpScore = 0;
      kwpMsg = `Primary keyword "${primaryKeyword}" was not found anywhere in the body content.`;
    } else if (!inFirstParagraph) {
      kwpStatus = "warning";
      kwpScore = 60;
      kwpMsg = `Primary keyword "${primaryKeyword}" found ${occurrences} time(s) but not in the first paragraph.`;
    } else if (density > 3) {
      kwpStatus = "warning";
      kwpScore = 60;
      kwpMsg = `Keyword density is high (${density.toFixed(1)}%). This may appear as keyword stuffing.`;
    } else {
      kwpMsg = `Primary keyword "${primaryKeyword}" found ${occurrences} time(s) including in the first paragraph. Density: ${density.toFixed(1)}%.`;
    }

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
  // CALCULATE OVERALL SCORE
  // =============================================
  const totalScore = checks.reduce((sum, c) => sum + c.score, 0);
  const overallScore = Math.round(totalScore / checks.length);
  const passed = checks.filter((c) => c.status === "pass").length;
  const warnings = checks.filter((c) => c.status === "warning").length;
  const failed = checks.filter((c) => c.status === "fail").length;

  return {
    url,
    fetchedAt: new Date().toISOString(),
    overallScore,
    grade: getGrade(overallScore),
    totalChecks: checks.length,
    passed,
    warnings,
    failed,
    checks,
  };
}
