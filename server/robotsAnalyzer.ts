/**
 * AuditLens — Robots.txt Analyzer
 * Fetches, parses, validates, and analyzes robots.txt files.
 * Checks for syntax errors, common issues, and allows URL testing against rules.
 */
import axios from "axios";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface RobotsDirective {
  lineNumber: number;
  type: "user-agent" | "allow" | "disallow" | "sitemap" | "crawl-delay" | "host" | "unknown";
  value: string;
  raw: string;
}

export interface UserAgentBlock {
  userAgent: string;
  rules: Array<{
    type: "allow" | "disallow";
    path: string;
    lineNumber: number;
  }>;
  crawlDelay?: number;
}

export interface RobotsIssue {
  severity: "error" | "warning" | "info";
  message: string;
  lineNumber?: number;
  category: string;
}

export interface UrlTestResult {
  url: string;
  userAgent: string;
  allowed: boolean;
  matchedRule?: string;
  matchedLine?: number;
}

export interface RobotsAnalysis {
  url: string;
  fetchedAt: string;
  found: boolean;
  statusCode: number;
  rawContent: string;
  totalLines: number;
  directives: RobotsDirective[];
  userAgentBlocks: UserAgentBlock[];
  sitemaps: string[];
  issues: RobotsIssue[];
  overallScore: number;
  grade: string;
}

/* ------------------------------------------------------------------ */
/*  Parser                                                             */
/* ------------------------------------------------------------------ */

export function parseRobotsTxt(content: string): {
  directives: RobotsDirective[];
  userAgentBlocks: UserAgentBlock[];
  sitemaps: string[];
} {
  const lines = content.split("\n");
  const directives: RobotsDirective[] = [];
  const userAgentBlocks: UserAgentBlock[] = [];
  const sitemaps: string[] = [];

  let currentBlock: UserAgentBlock | null = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const lineNumber = i + 1;

    // Skip empty lines and comments
    if (!trimmed || trimmed.startsWith("#")) continue;

    // Remove inline comments
    const commentIdx = trimmed.indexOf("#");
    const effective = commentIdx > 0 ? trimmed.substring(0, commentIdx).trim() : trimmed;

    // Parse directive
    const colonIdx = effective.indexOf(":");
    if (colonIdx === -1) {
      directives.push({ lineNumber, type: "unknown", value: effective, raw });
      continue;
    }

    const key = effective.substring(0, colonIdx).trim().toLowerCase();
    const value = effective.substring(colonIdx + 1).trim();

    let type: RobotsDirective["type"];
    switch (key) {
      case "user-agent":
        type = "user-agent";
        // Start a new block or extend current
        if (!currentBlock || currentBlock.rules.length > 0) {
          currentBlock = { userAgent: value, rules: [], crawlDelay: undefined };
          userAgentBlocks.push(currentBlock);
        } else {
          // Multiple user-agents before any rules — create separate block
          currentBlock = { userAgent: value, rules: [], crawlDelay: undefined };
          userAgentBlocks.push(currentBlock);
        }
        break;
      case "allow":
        type = "allow";
        if (currentBlock) {
          currentBlock.rules.push({ type: "allow", path: value, lineNumber });
        }
        break;
      case "disallow":
        type = "disallow";
        if (currentBlock) {
          currentBlock.rules.push({ type: "disallow", path: value, lineNumber });
        }
        break;
      case "sitemap":
        type = "sitemap";
        if (value) sitemaps.push(value);
        break;
      case "crawl-delay":
        type = "crawl-delay";
        if (currentBlock) {
          const delay = parseFloat(value);
          if (!isNaN(delay)) currentBlock.crawlDelay = delay;
        }
        break;
      case "host":
        type = "host";
        break;
      default:
        type = "unknown";
        break;
    }

    directives.push({ lineNumber, type, value, raw });
  }

  return { directives, userAgentBlocks, sitemaps };
}

/* ------------------------------------------------------------------ */
/*  Issue Detection                                                    */
/* ------------------------------------------------------------------ */

/** Paths that should generally not be blocked */
const IMPORTANT_PATHS = [
  { path: "/", label: "root path" },
  { path: "/css", label: "CSS assets" },
  { path: "/js", label: "JavaScript assets" },
  { path: "/images", label: "image assets" },
  { path: "/wp-content/uploads", label: "WordPress uploads" },
  { path: "/wp-includes", label: "WordPress includes" },
];

/** User agents that should generally not be fully blocked */
const IMPORTANT_BOTS = ["googlebot", "bingbot", "google", "*"];

export function detectIssues(
  directives: RobotsDirective[],
  userAgentBlocks: UserAgentBlock[],
  sitemaps: string[],
  rawContent: string
): RobotsIssue[] {
  const issues: RobotsIssue[] = [];

  // 1. Syntax errors — unknown directives
  for (const d of directives) {
    if (d.type === "unknown") {
      issues.push({
        severity: "error",
        message: `Unrecognized directive: "${d.raw.trim()}"`,
        lineNumber: d.lineNumber,
        category: "Syntax",
      });
    }
  }

  // 2. Empty disallow values (allows everything — intentional but worth noting)
  for (const block of userAgentBlocks) {
    for (const rule of block.rules) {
      if (rule.type === "disallow" && rule.path === "") {
        issues.push({
          severity: "info",
          message: `Empty Disallow for "${block.userAgent}" — this allows all crawling (which may be intentional).`,
          lineNumber: rule.lineNumber,
          category: "Rules",
        });
      }
    }
  }

  // 3. Blocking entire site
  for (const block of userAgentBlocks) {
    const blocksAll = block.rules.some(
      (r) => r.type === "disallow" && r.path === "/"
    );
    const hasAllow = block.rules.some((r) => r.type === "allow");
    if (blocksAll && !hasAllow) {
      const isImportantBot = IMPORTANT_BOTS.some(
        (b) => block.userAgent.toLowerCase() === b
      );
      issues.push({
        severity: isImportantBot ? "error" : "info",
        message: `"${block.userAgent}" is blocked from crawling the entire site (Disallow: /).${isImportantBot ? " This will prevent indexing!" : ""}`,
        lineNumber: block.rules.find((r) => r.type === "disallow" && r.path === "/")?.lineNumber,
        category: "Blocking",
      });
    }
  }

  // 4. Blocking important paths for Googlebot or wildcard
  for (const block of userAgentBlocks) {
    const ua = block.userAgent.toLowerCase();
    if (ua !== "*" && ua !== "googlebot") continue;

    for (const important of IMPORTANT_PATHS) {
      const isBlocked = block.rules.some(
        (r) =>
          r.type === "disallow" &&
          r.path !== "" &&
          (important.path.startsWith(r.path) || r.path.startsWith(important.path))
      );
      const isAllowed = block.rules.some(
        (r) =>
          r.type === "allow" &&
          (important.path.startsWith(r.path) || r.path.startsWith(important.path))
      );
      if (isBlocked && !isAllowed && important.path !== "/") {
        issues.push({
          severity: "warning",
          message: `"${block.userAgent}" blocks ${important.label} (${important.path}). This may prevent proper rendering and indexing.`,
          lineNumber: block.rules.find(
            (r) =>
              r.type === "disallow" &&
              (important.path.startsWith(r.path) || r.path.startsWith(important.path))
          )?.lineNumber,
          category: "Blocking",
        });
      }
    }
  }

  // 5. No sitemap directive
  if (sitemaps.length === 0) {
    issues.push({
      severity: "warning",
      message: "No Sitemap directive found. Adding a Sitemap reference helps search engines discover your content.",
      category: "Sitemap",
    });
  }

  // 6. Invalid sitemap URLs
  for (const sitemap of sitemaps) {
    try {
      new URL(sitemap);
    } catch {
      issues.push({
        severity: "error",
        message: `Invalid sitemap URL: "${sitemap}"`,
        category: "Sitemap",
      });
    }
  }

  // 7. Crawl-delay for Googlebot (Google ignores it)
  for (const block of userAgentBlocks) {
    if (
      block.userAgent.toLowerCase() === "googlebot" &&
      block.crawlDelay !== undefined
    ) {
      issues.push({
        severity: "info",
        message: `Crawl-delay set for Googlebot, but Google does not honor this directive. Use Google Search Console to control crawl rate instead.`,
        category: "Rules",
      });
    }
  }

  // 8. Very large crawl-delay
  for (const block of userAgentBlocks) {
    if (block.crawlDelay !== undefined && block.crawlDelay > 10) {
      issues.push({
        severity: "warning",
        message: `High crawl-delay (${block.crawlDelay}s) for "${block.userAgent}". This significantly slows crawling and may hurt indexing.`,
        category: "Rules",
      });
    }
  }

  // 9. No user-agent blocks at all
  if (userAgentBlocks.length === 0 && directives.length > 0) {
    issues.push({
      severity: "error",
      message: "Directives found but no User-agent specified. Rules without a User-agent are invalid.",
      category: "Syntax",
    });
  }

  // 10. Wildcard patterns that may be too broad
  for (const block of userAgentBlocks) {
    for (const rule of block.rules) {
      if (rule.type === "disallow" && rule.path.includes("*") && rule.path.length <= 3) {
        issues.push({
          severity: "warning",
          message: `Broad wildcard pattern "${rule.path}" for "${block.userAgent}" may block more than intended.`,
          lineNumber: rule.lineNumber,
          category: "Rules",
        });
      }
    }
  }

  return issues;
}

/* ------------------------------------------------------------------ */
/*  URL Tester                                                         */
/* ------------------------------------------------------------------ */

function pathMatchesPattern(path: string, pattern: string): boolean {
  if (!pattern) return false;

  // Convert robots.txt pattern to regex
  // * matches any sequence of characters
  // $ anchors to end of URL
  let regexStr = pattern
    .replace(/[.+?^{}()|[\]\\]/g, "\\$&") // Escape special regex chars (except * and $)
    .replace(/\*/g, ".*"); // Convert * to .*

  if (regexStr.endsWith("\\$")) {
    regexStr = regexStr.slice(0, -2) + "$";
  } else {
    // Pattern matches as prefix
    regexStr = "^" + regexStr;
  }

  if (!regexStr.startsWith("^")) {
    regexStr = "^" + regexStr;
  }

  try {
    return new RegExp(regexStr).test(path);
  } catch {
    // Fallback to simple prefix matching
    return path.startsWith(pattern.replace(/\*/g, ""));
  }
}

export function testUrl(
  path: string,
  userAgent: string,
  blocks: UserAgentBlock[]
): UrlTestResult {
  // Find the most specific matching block
  const ua = userAgent.toLowerCase();
  let matchingBlock = blocks.find((b) => b.userAgent.toLowerCase() === ua);
  if (!matchingBlock) {
    matchingBlock = blocks.find((b) => b.userAgent === "*");
  }

  if (!matchingBlock) {
    return { url: path, userAgent, allowed: true };
  }

  // Find the most specific matching rule (longest path wins)
  let bestMatch: { type: "allow" | "disallow"; path: string; lineNumber: number } | null = null;
  let bestLength = -1;

  for (const rule of matchingBlock.rules) {
    if (pathMatchesPattern(path, rule.path)) {
      const effectiveLength = rule.path.replace(/\*/g, "").length;
      if (effectiveLength > bestLength) {
        bestLength = effectiveLength;
        bestMatch = rule;
      }
    }
  }

  if (!bestMatch || bestMatch.path === "") {
    return { url: path, userAgent, allowed: true };
  }

  return {
    url: path,
    userAgent,
    allowed: bestMatch.type === "allow",
    matchedRule: `${bestMatch.type}: ${bestMatch.path}`,
    matchedLine: bestMatch.lineNumber,
  };
}

/* ------------------------------------------------------------------ */
/*  Scoring                                                            */
/* ------------------------------------------------------------------ */

export function calculateScore(issues: RobotsIssue[], found: boolean): { score: number; grade: string } {
  if (!found) return { score: 0, grade: "F" };

  let score = 100;

  // Group penalties by severity with caps to prevent excessive deductions
  const errorPenalty = Math.min(issues.filter(i => i.severity === "error").length * 15, 60);
  const warningPenalty = Math.min(issues.filter(i => i.severity === "warning").length * 7, 30);
  const infoPenalty = Math.min(issues.filter(i => i.severity === "info").length * 1, 10);

  score -= errorPenalty + warningPenalty + infoPenalty;
  score = Math.max(0, Math.min(100, score));

  let grade: string;
  if (score >= 95) grade = "A+";
  else if (score >= 85) grade = "A";
  else if (score >= 75) grade = "B";
  else if (score >= 65) grade = "C";
  else if (score >= 50) grade = "D";
  else grade = "F";

  return { score, grade };
}

/* ------------------------------------------------------------------ */
/*  Main Analyzer                                                      */
/* ------------------------------------------------------------------ */

export async function analyzeRobotsTxt(domain: string): Promise<RobotsAnalysis> {
  // Normalize domain to robots.txt URL
  let robotsUrl: string;
  try {
    const url = new URL(domain.startsWith("http") ? domain : `https://${domain}`);
    robotsUrl = `${url.protocol}//${url.host}/robots.txt`;
  } catch {
    robotsUrl = `https://${domain}/robots.txt`;
  }

  const fetchedAt = new Date().toISOString();
  let rawContent = "";
  let statusCode = 0;
  let found = false;

  try {
    const response = await axios.get(robotsUrl, {
      timeout: 15000,
      maxRedirects: 5,
      validateStatus: () => true, // Accept all status codes
      responseType: "text",
    });
    statusCode = response.status;
    found = statusCode === 200;
    rawContent = typeof response.data === "string" ? response.data : String(response.data);
  } catch (err: any) {
    return {
      url: robotsUrl,
      fetchedAt,
      found: false,
      statusCode: 0,
      rawContent: "",
      totalLines: 0,
      directives: [],
      userAgentBlocks: [],
      sitemaps: [],
      issues: [
        {
          severity: "error",
          message: `Failed to fetch robots.txt: ${err.message || "Connection error"}`,
          category: "Fetch",
        },
      ],
      overallScore: 0,
      grade: "F",
    };
  }

  if (!found) {
    const issues: RobotsIssue[] = [
      {
        severity: "warning",
        message: `robots.txt returned HTTP ${statusCode}. ${statusCode === 404 ? "No robots.txt found — all crawlers are allowed by default, but you should create one to control crawling and declare your sitemap." : "Unexpected status code."}`,
        category: "Fetch",
      },
    ];
    const { score, grade } = calculateScore(issues, false);
    return {
      url: robotsUrl,
      fetchedAt,
      found: false,
      statusCode,
      rawContent,
      totalLines: rawContent.split("\n").length,
      directives: [],
      userAgentBlocks: [],
      sitemaps: [],
      issues,
      overallScore: statusCode === 404 ? 50 : score,
      grade: statusCode === 404 ? "D" : grade,
    };
  }

  // Parse
  const { directives, userAgentBlocks, sitemaps } = parseRobotsTxt(rawContent);

  // Detect issues
  const issues = detectIssues(directives, userAgentBlocks, sitemaps, rawContent);

  // Score
  const { score, grade } = calculateScore(issues, found);

  return {
    url: robotsUrl,
    fetchedAt,
    found,
    statusCode,
    rawContent,
    totalLines: rawContent.split("\n").length,
    directives,
    userAgentBlocks,
    sitemaps,
    issues,
    overallScore: score,
    grade,
  };
}
