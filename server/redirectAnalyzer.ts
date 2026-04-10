/**
 * Redirect Map Analyzer
 * =====================
 * Parses old→new URL pairs, validates them, live-tests redirects,
 * detects chains/loops, and generates export configs.
 */

import axios from "axios";

// ── Types ──────────────────────────────────────────────────────────

export interface RedirectPair {
  source: string;      // old URL
  destination: string; // new URL
  statusCode?: number; // 301, 302, etc. (default 301)
}

export type RedirectStatus =
  | "valid"       // live test confirmed redirect works correctly
  | "mismatch"    // redirects, but to a different URL than expected
  | "missing"     // no redirect found (404 or no redirect)
  | "chain"       // redirect chain detected (A→B→C)
  | "loop"        // redirect loop detected
  | "error"       // could not test (timeout, DNS failure, etc.)
  | "untested";   // not yet live-tested

export interface RedirectResult {
  source: string;
  destination: string;
  status: RedirectStatus;
  actualDestination?: string;
  redirectChain?: string[];
  statusCode?: number;
  message: string;
}

export interface RedirectAnalysis {
  results: RedirectResult[];
  summary: {
    total: number;
    valid: number;
    mismatch: number;
    missing: number;
    chain: number;
    loop: number;
    error: number;
    untested: number;
  };
}

// ── Parsing ────────────────────────────────────────────────────────

/**
 * Parse CSV or text input into redirect pairs.
 * Supports formats:
 *   - CSV: old_url,new_url  or  old_url,new_url,status_code
 *   - TSV: old_url\tnew_url
 *   - Space-separated: old_url new_url
 * First line is treated as header if it contains "source", "from", "old", or "url" (case-insensitive).
 */
export function parseRedirectInput(input: string): RedirectPair[] {
  const lines = input.trim().split("\n").map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return [];

  const pairs: RedirectPair[] = [];

  // Check if first line is a header
  const firstLine = lines[0].toLowerCase();
  // Only treat as header if it looks like column names, not actual URLs
  const looksLikeUrl = /^(https?:\/\/|\/)/.test(firstLine.split(/[,\t\s]/)[0].trim().replace(/^["']|["']$/g, ""));
  const isHeader = !looksLikeUrl && (
    /^(source|from|old_url|old url|url|origin)\b/.test(firstLine) ||
    (firstLine.includes("source") && firstLine.includes("destination")) ||
    (firstLine.includes("from") && firstLine.includes("to")) ||
    (firstLine.includes("old_url") && firstLine.includes("new_url")) ||
    (firstLine.includes("old url") && firstLine.includes("new url"))
  );

  const startIndex = isHeader ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];

    // Skip comments
    if (line.startsWith("#")) continue;

    // Try CSV first, then TSV, then space
    let parts: string[];
    if (line.includes(",")) {
      parts = line.split(",").map(p => p.trim().replace(/^["']|["']$/g, ""));
    } else if (line.includes("\t")) {
      parts = line.split("\t").map(p => p.trim());
    } else {
      parts = line.split(/\s+/).map(p => p.trim());
    }

    if (parts.length >= 2 && parts[0] && parts[1]) {
      const source = normalizeUrl(parts[0]);
      const destination = normalizeUrl(parts[1]);
      const statusCode = parts[2] ? parseInt(parts[2], 10) : 301;

      if (source && destination) {
        pairs.push({
          source,
          destination,
          statusCode: isNaN(statusCode) ? 301 : statusCode,
        });
      }
    }
  }

  return pairs;
}

/**
 * Normalize a URL — ensure it has a protocol, trim trailing slashes.
 */
function normalizeUrl(url: string): string {
  let normalized = url.trim();

  // If it's just a path (starts with /), return as-is
  if (normalized.startsWith("/")) return normalized;

  // Add https:// if no protocol
  if (!normalized.startsWith("http://") && !normalized.startsWith("https://")) {
    normalized = "https://" + normalized;
  }

  // Remove trailing slash (except for root)
  try {
    const parsed = new URL(normalized);
    if (parsed.pathname !== "/" && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return normalized;
  }
}

// ── Validation ─────────────────────────────────────────────────────

export interface ValidationIssue {
  type: "duplicate_source" | "malformed_url" | "same_url" | "missing_destination";
  index: number;
  message: string;
}

/**
 * Validate redirect pairs without making network requests.
 */
export function validatePairs(pairs: RedirectPair[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seenSources = new Map<string, number>();

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];

    // Check for malformed URLs
    if (!pair.source || pair.source.trim() === "") {
      issues.push({ type: "malformed_url", index: i, message: `Row ${i + 1}: Empty source URL` });
    }
    if (!pair.destination || pair.destination.trim() === "") {
      issues.push({ type: "missing_destination", index: i, message: `Row ${i + 1}: Empty destination URL` });
    }

    // Check for same source and destination
    if (pair.source === pair.destination) {
      issues.push({ type: "same_url", index: i, message: `Row ${i + 1}: Source and destination are the same URL` });
    }

    // Check for duplicate sources
    const sourceKey = pair.source.toLowerCase();
    if (seenSources.has(sourceKey)) {
      const prevRow = seenSources.get(sourceKey)!;
      issues.push({
        type: "duplicate_source",
        index: i,
        message: `Row ${i + 1}: Duplicate source URL (also in row ${prevRow + 1})`,
      });
    } else {
      seenSources.set(sourceKey, i);
    }
  }

  return issues;
}

// ── Chain & Loop Detection ─────────────────────────────────────────

/**
 * Detect redirect chains and loops within the redirect map.
 * A chain is when A→B and B→C exist in the map.
 * A loop is when following the chain leads back to a previously seen URL.
 */
export function detectChainsAndLoops(pairs: RedirectPair[]): Map<string, { type: "chain" | "loop"; path: string[] }> {
  const redirectMap = new Map<string, string>();
  for (const pair of pairs) {
    redirectMap.set(pair.source.toLowerCase(), pair.destination);
  }

  const results = new Map<string, { type: "chain" | "loop"; path: string[] }>();

  for (const pair of pairs) {
    const path: string[] = [pair.source];
    let current = pair.destination;
    const visited = new Set<string>([pair.source.toLowerCase()]);

    while (redirectMap.has(current.toLowerCase())) {
      if (visited.has(current.toLowerCase())) {
        // Loop detected
        path.push(current);
        results.set(pair.source.toLowerCase(), { type: "loop", path });
        break;
      }

      visited.add(current.toLowerCase());
      path.push(current);
      current = redirectMap.get(current.toLowerCase())!;
    }

    if (!results.has(pair.source.toLowerCase()) && path.length > 1) {
      path.push(current);
      if (path.length > 2) {
        // Chain: A→B→C (3+ nodes)
        results.set(pair.source.toLowerCase(), { type: "chain", path });
      }
    }
  }

  return results;
}

// ── Live Testing ───────────────────────────────────────────────────

/**
 * Live-test a single redirect by following the HTTP redirect chain.
 */
async function liveTestRedirect(source: string): Promise<{
  finalUrl: string;
  chain: string[];
  statusCode: number;
  error?: string;
}> {
  const chain: string[] = [source];

  try {
    // Follow redirects manually to capture the chain
    let currentUrl = source;
    let statusCode = 0;
    const maxRedirects = 10;

    for (let i = 0; i < maxRedirects; i++) {
      const response = await axios.get(currentUrl, {
        maxRedirects: 0,
        validateStatus: (status) => status >= 200 && status < 400,
        timeout: 10000,
        headers: {
          "User-Agent": "AuditLens-RedirectChecker/1.0",
        },
      });

      statusCode = response.status;

      if (statusCode >= 300 && statusCode < 400 && response.headers.location) {
        const nextUrl = new URL(response.headers.location, currentUrl).toString();
        chain.push(nextUrl);
        currentUrl = nextUrl;
      } else {
        // Final destination reached
        return { finalUrl: currentUrl, chain, statusCode };
      }
    }

    return { finalUrl: currentUrl, chain, statusCode, error: "Too many redirects" };
  } catch (err: any) {
    // If we get a non-redirect response (like 404), that's useful info
    if (err.response) {
      return {
        finalUrl: source,
        chain,
        statusCode: err.response.status,
        error: `HTTP ${err.response.status}`,
      };
    }
    return {
      finalUrl: source,
      chain,
      statusCode: 0,
      error: err.message || "Request failed",
    };
  }
}

// ── Main Analysis ──────────────────────────────────────────────────

/**
 * Analyze redirect pairs — validate, detect chains/loops, and optionally live-test.
 */
export async function analyzeRedirects(
  pairs: RedirectPair[],
  liveTest: boolean = false,
  concurrency: number = 5
): Promise<RedirectAnalysis> {
  const results: RedirectResult[] = [];
  const chainLoopMap = detectChainsAndLoops(pairs);

  if (!liveTest) {
    // Offline analysis only
    for (const pair of pairs) {
      const chainLoop = chainLoopMap.get(pair.source.toLowerCase());

      if (chainLoop?.type === "loop") {
        results.push({
          source: pair.source,
          destination: pair.destination,
          status: "loop",
          redirectChain: chainLoop.path,
          message: `Redirect loop detected: ${chainLoop.path.join(" → ")}`,
        });
      } else if (chainLoop?.type === "chain") {
        results.push({
          source: pair.source,
          destination: pair.destination,
          status: "chain",
          redirectChain: chainLoop.path,
          message: `Redirect chain detected: ${chainLoop.path.join(" → ")}`,
        });
      } else {
        results.push({
          source: pair.source,
          destination: pair.destination,
          status: "untested",
          message: "Not yet live-tested. Click 'Test Redirects' to verify.",
        });
      }
    }
  } else {
    // Live testing with concurrency control
    const chunks: RedirectPair[][] = [];
    for (let i = 0; i < pairs.length; i += concurrency) {
      chunks.push(pairs.slice(i, i + concurrency));
    }

    for (const chunk of chunks) {
      const chunkResults = await Promise.all(
        chunk.map(async (pair) => {
          const chainLoop = chainLoopMap.get(pair.source.toLowerCase());

          if (chainLoop?.type === "loop") {
            return {
              source: pair.source,
              destination: pair.destination,
              status: "loop" as RedirectStatus,
              redirectChain: chainLoop.path,
              message: `Redirect loop detected: ${chainLoop.path.join(" → ")}`,
            };
          }

          try {
            const testResult = await liveTestRedirect(pair.source);

            if (testResult.error && testResult.statusCode === 0) {
              return {
                source: pair.source,
                destination: pair.destination,
                status: "error" as RedirectStatus,
                statusCode: testResult.statusCode,
                message: `Error testing redirect: ${testResult.error}`,
              };
            }

            if (testResult.statusCode === 404 || testResult.statusCode >= 500) {
              return {
                source: pair.source,
                destination: pair.destination,
                status: "missing" as RedirectStatus,
                statusCode: testResult.statusCode,
                actualDestination: testResult.finalUrl,
                redirectChain: testResult.chain,
                message: `No redirect found — returned HTTP ${testResult.statusCode}`,
              };
            }

            // Compare final destination with expected
            const finalNormalized = testResult.finalUrl.replace(/\/$/, "");
            const expectedNormalized = pair.destination.replace(/\/$/, "");

            if (finalNormalized.toLowerCase() === expectedNormalized.toLowerCase()) {
              const hasChain = chainLoop?.type === "chain";
              return {
                source: pair.source,
                destination: pair.destination,
                status: hasChain ? ("chain" as RedirectStatus) : ("valid" as RedirectStatus),
                statusCode: testResult.statusCode,
                actualDestination: testResult.finalUrl,
                redirectChain: testResult.chain.length > 2 ? testResult.chain : undefined,
                message: hasChain
                  ? `Redirect works but has a chain: ${(chainLoop?.path || testResult.chain).join(" → ")}`
                  : "Redirect is working correctly",
              };
            } else {
              return {
                source: pair.source,
                destination: pair.destination,
                status: "mismatch" as RedirectStatus,
                statusCode: testResult.statusCode,
                actualDestination: testResult.finalUrl,
                redirectChain: testResult.chain,
                message: `Redirect goes to ${testResult.finalUrl} instead of expected ${pair.destination}`,
              };
            }
          } catch (err: any) {
            return {
              source: pair.source,
              destination: pair.destination,
              status: "error" as RedirectStatus,
              message: `Error: ${err.message || "Unknown error"}`,
            };
          }
        })
      );

      results.push(...chunkResults);
    }
  }

  // Build summary
  const summary = {
    total: results.length,
    valid: results.filter(r => r.status === "valid").length,
    mismatch: results.filter(r => r.status === "mismatch").length,
    missing: results.filter(r => r.status === "missing").length,
    chain: results.filter(r => r.status === "chain").length,
    loop: results.filter(r => r.status === "loop").length,
    error: results.filter(r => r.status === "error").length,
    untested: results.filter(r => r.status === "untested").length,
  };

  return { results, summary };
}

// ── Export Generators ──────────────────────────────────────────────

/**
 * Generate a vercel.json redirects config from redirect pairs.
 */
export function generateVercelConfig(pairs: RedirectPair[]): string {
  const redirects = pairs.map(pair => {
    // Extract path from full URL for Vercel config
    let sourcePath: string;
    let destPath: string;

    try {
      sourcePath = new URL(pair.source).pathname;
    } catch {
      sourcePath = pair.source;
    }

    // Destination can be a full URL (cross-domain) or path
    try {
      const destUrl = new URL(pair.destination);
      const sourceUrl = new URL(pair.source);
      // If same domain, use path only
      if (destUrl.hostname === sourceUrl.hostname) {
        destPath = destUrl.pathname;
      } else {
        destPath = pair.destination;
      }
    } catch {
      destPath = pair.destination;
    }

    return {
      source: sourcePath,
      destination: destPath,
      statusCode: pair.statusCode || 301,
    };
  });

  return JSON.stringify({ redirects }, null, 2);
}

/**
 * Generate a _redirects file (Netlify-style) from redirect pairs.
 */
export function generateNetlifyRedirects(pairs: RedirectPair[]): string {
  const lines = pairs.map(pair => {
    let sourcePath: string;
    let destPath: string;

    try {
      sourcePath = new URL(pair.source).pathname;
    } catch {
      sourcePath = pair.source;
    }

    try {
      const destUrl = new URL(pair.destination);
      const sourceUrl = new URL(pair.source);
      if (destUrl.hostname === sourceUrl.hostname) {
        destPath = destUrl.pathname;
      } else {
        destPath = pair.destination;
      }
    } catch {
      destPath = pair.destination;
    }

    const code = pair.statusCode || 301;
    return `${sourcePath}  ${destPath}  ${code}`;
  });

  return `# Redirect rules generated by AuditLens\n# Format: from  to  status_code\n\n${lines.join("\n")}\n`;
}
