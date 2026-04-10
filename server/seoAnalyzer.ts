/**
 * AuditLens — SEO Analyzer
 * Fetches a URL server-side, parses the HTML with Cheerio,
 * and runs V1 high-priority on-page SEO checks.
 */
import * as cheerio from "cheerio";
import axios from "axios";

export type CheckStatus = "pass" | "warning" | "fail";

export interface CheckResult {
  id: string;
  category: string;
  name: string;
  status: CheckStatus;
  score: number;       // 0–100 per check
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

  // ─── 1. Title Tag ───
  const title = $("title").first().text().trim();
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
      titleMsg = `Title tag is too short (${titleLen} chars). Aim for 50–60 characters.`;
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

  // ─── 2. Meta Description ───
  const metaDesc = $('meta[name="description"]').attr("content")?.trim() || "";
  if (!metaDesc) {
    checks.push({
      id: "meta-description",
      category: "Meta Tags",
      name: "Meta Description",
      status: "fail",
      score: 0,
      message: "No meta description found.",
      details: "Add a <meta name=\"description\"> tag with compelling copy (120–160 characters).",
    });
  } else {
    const descLen = metaDesc.length;
    let descStatus: CheckStatus = "pass";
    let descScore = 100;
    let descMsg = `Meta description found (${descLen} characters)`;
    let descDetails: string | undefined = `"${metaDesc.substring(0, 160)}${metaDesc.length > 160 ? '...' : ''}"`;

    if (descLen < 70) {
      descStatus = "warning";
      descScore = 60;
      descMsg = `Meta description is too short (${descLen} chars). Aim for 120–160 characters.`;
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

  // ─── 3. Canonical Tag ───
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || "";
  if (!canonical) {
    checks.push({
      id: "canonical-tag",
      category: "Meta Tags",
      name: "Canonical Tag",
      status: "fail",
      score: 0,
      message: "No canonical tag found.",
      details: "Add a <link rel=\"canonical\"> tag to prevent duplicate content issues.",
    });
  } else {
    // Check if self-referencing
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

  // ─── 4. Meta Robots / Noindex ───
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
      message: "Page is set to NOINDEX — it will not appear in search results.",
      details: `Meta robots content: "${metaRobots}"`,
    });
  } else if (hasNofollow) {
    checks.push({
      id: "meta-robots",
      category: "Meta Tags",
      name: "Meta Robots",
      status: "warning",
      score: 60,
      message: "Page has NOFOLLOW set — search engines won't follow links on this page.",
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
        ? `Meta robots is set to "${metaRobots}" — page is indexable.`
        : "No restrictive meta robots tag found — page is indexable by default.",
    });
  }

  // ─── 5. Schema / JSON-LD ───
  const jsonLdScripts = $('script[type="application/ld+json"]');
  if (jsonLdScripts.length === 0) {
    checks.push({
      id: "schema-jsonld",
      category: "Structured Data",
      name: "Schema / JSON-LD",
      status: "fail",
      score: 0,
      message: "No JSON-LD structured data found.",
      details: "Add structured data (JSON-LD) to help search engines understand your content. Common types: Article, Product, FAQ, BreadcrumbList, Organization.",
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
      message: types.length > 0
        ? `Found ${jsonLdScripts.length} JSON-LD block(s) with types: ${types.join(", ")}`
        : `Found ${jsonLdScripts.length} JSON-LD block(s) but could not parse schema types.`,
      details: types.length > 0 ? `Schema types detected: ${types.join(", ")}` : undefined,
    });
  }

  // ─── 6. Open Graph Tags ───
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
    details: ogPresent > 0
      ? [
          ogTitle ? `og:title: "${ogTitle}"` : null,
          ogDesc ? `og:description: "${ogDesc.substring(0, 100)}${ogDesc.length > 100 ? '...' : ''}"` : null,
          ogImage ? `og:image: ${ogImage}` : null,
        ].filter(Boolean).join("\n")
      : undefined,
  });

  // ─── 7. H1 Tag ───
  const h1Tags = $("h1");
  const h1Count = h1Tags.length;
  const h1Text = h1Tags.first().text().trim();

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
      details: h1Tags.map((_, el) => `"${$(el).text().trim()}"`).get().join(", "),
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

  // ─── 8. Heading Hierarchy ───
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
      details: "Use H1–H6 tags to create a logical content structure.",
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

  // ─── 9. Image Alt Text ───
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
      details: missingAltSrcs.length > 0
        ? `Missing alt on: ${missingAltSrcs.slice(0, 5).join(", ")}${missingAltSrcs.length > 5 ? ` and ${missingAltSrcs.length - 5} more...` : ""}`
        : undefined,
    });
  }

  // ─── Calculate Overall Score ───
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
