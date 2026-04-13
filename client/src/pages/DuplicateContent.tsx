import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import {
  Search, Loader2, Copy, ChevronDown, ChevronRight,
  AlertTriangle, CheckCircle2, FileWarning, Globe,
  ArrowLeftRight, ExternalLink,
} from "lucide-react";
import LoadFromProject from "@/components/LoadFromProject";

/* ─── Types (mirror backend) ──────────────────────────────── */
type DuplicateSeverity = "exact" | "near-duplicate" | "similar" | "unique";

interface PagePair {
  urlA: string;
  urlB: string;
  titleA: string;
  titleB: string;
  similarity: number;
  severity: DuplicateSeverity;
  sharedShingles: number;
  totalShingles: number;
}

interface DuplicateGroup {
  id: number;
  severity: DuplicateSeverity;
  highestSimilarity: number;
  pages: { url: string; title: string; wordCount: number }[];
  pairs: PagePair[];
}

interface DuplicateAnalysis {
  totalPages: number;
  crawledPages: number;
  failedCrawls: number;
  duplicateGroups: number;
  exactDuplicates: number;
  nearDuplicates: number;
  similarPages: number;
  uniquePages: number;
  groups: DuplicateGroup[];
  failedUrls: { url: string; error: string }[];
  startedAt: string;
  completedAt: string;
}

/* ─── Severity config ─────────────────────────────────────── */
const SEV = {
  exact:            { label: "Exact Duplicate", color: "#FF6B6B", bg: "rgba(255,107,107,0.12)", icon: Copy },
  "near-duplicate": { label: "Near Duplicate",  color: "#FFB84D", bg: "rgba(255,184,77,0.12)",  icon: FileWarning },
  similar:          { label: "Similar",          color: "#00F0FF", bg: "rgba(0,240,255,0.12)",   icon: ArrowLeftRight },
  unique:           { label: "Unique",           color: "#00E5A0", bg: "rgba(0,229,160,0.12)",   icon: CheckCircle2 },
};

/* ─── Compare Modal ───────────────────────────────────────── */
function CompareModal({
  urlA, urlB, onClose,
}: {
  urlA: string; urlB: string; onClose: () => void;
}) {
  const compareMut = trpc.seo.comparePageTexts.useMutation();
  const [fetched, setFetched] = useState(false);

  const handleFetch = () => {
    setFetched(true);
    compareMut.mutate({ urlA, urlB });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[85vh] rounded-2xl overflow-hidden flex flex-col"
        style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.15)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: "1px solid rgba(0,240,255,0.08)" }}>
          <h3 className="text-lg font-semibold" style={{ color: "#E0E6ED" }}>Side-by-Side Comparison</h3>
          <button onClick={onClose} className="text-sm px-3 py-1 rounded-lg" style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}>
            Close
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          {!fetched ? (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <p className="text-sm" style={{ color: "#8B95A5" }}>
                This will fetch both pages and show their extracted text side by side.
              </p>
              <button
                onClick={handleFetch}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                <ArrowLeftRight size={15} />
                Compare Pages
              </button>
            </div>
          ) : compareMut.isPending ? (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <Loader2 size={32} className="animate-spin" style={{ color: "#00F0FF" }} />
              <p className="text-sm" style={{ color: "#8B95A5" }}>Fetching and comparing pages…</p>
            </div>
          ) : compareMut.error ? (
            <div className="text-center py-16">
              <p className="text-sm" style={{ color: "#FF6B6B" }}>Error: {compareMut.error.message}</p>
            </div>
          ) : compareMut.data ? (
            <>
              {/* Similarity badge */}
              <div className="flex items-center justify-center gap-3 mb-6">
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold"
                  style={{
                    background: SEV[compareMut.data.severity as DuplicateSeverity]?.bg || SEV.unique.bg,
                    color: SEV[compareMut.data.severity as DuplicateSeverity]?.color || SEV.unique.color,
                  }}
                >
                  {compareMut.data.similarity}% similar — {SEV[compareMut.data.severity as DuplicateSeverity]?.label || "Unique"}
                </span>
              </div>

              {/* Side by side */}
              <div className="grid grid-cols-2 gap-4">
                {[compareMut.data.a, compareMut.data.b].map((page: any, idx: number) => (
                  <div key={idx} className="rounded-xl overflow-hidden" style={{ background: "#0B1120", border: "1px solid rgba(0,240,255,0.08)" }}>
                    <div className="px-4 py-3" style={{ borderBottom: "1px solid rgba(0,240,255,0.06)" }}>
                      <p className="text-xs font-mono truncate" style={{ color: "#00F0FF" }}>{page.url}</p>
                      <p className="text-xs mt-1" style={{ color: "#8B95A5" }}>
                        {page.title || "No title"} · {page.wordCount} words
                      </p>
                    </div>
                    <div className="p-4 max-h-96 overflow-y-auto">
                      <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: "#C8CED6" }}>
                        {page.text ? page.text.slice(0, 3000) + (page.text.length > 3000 ? "…" : "") : (
                          <span style={{ color: "#FF6B6B" }}>{page.error || "No text extracted"}</span>
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/*  DuplicateContent Page                                              */
/* ================================================================== */
export default function DuplicateContent() {
  /* ── Input state ────────────────────────────────────────────── */
  const [inputMode, setInputMode] = useState<"sitemap" | "urls">("sitemap");
  const [sitemapUrl, setSitemapUrl] = useState("");
  const [urlText, setUrlText] = useState("");

  /* ── Results ────────────────────────────────────────────────── */
  const [analysis, setAnalysis] = useState<DuplicateAnalysis | null>(null);

  /* ── UI state ───────────────────────────────────────────────── */
  const [filterSeverity, setFilterSeverity] = useState<DuplicateSeverity | "all">("all");
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set());
  const [compareUrls, setCompareUrls] = useState<{ a: string; b: string } | null>(null);

  /* ── Mutations ──────────────────────────────────────────────── */
  const sitemapMut = trpc.seo.detectDuplicatesFromSitemap.useMutation({
    onSuccess: (data: unknown) => {
      setAnalysis(data as DuplicateAnalysis);
      toast.success("Duplicate analysis complete");
    },
    onError: (e) => toast.error(`Scan failed: ${e.message}`),
  });

  const listMut = trpc.seo.detectDuplicatesFromList.useMutation({
    onSuccess: (data: unknown) => {
      setAnalysis(data as DuplicateAnalysis);
      toast.success("Duplicate analysis complete");
    },
    onError: (e) => toast.error(`Scan failed: ${e.message}`),
  });

  const isScanning = sitemapMut.isPending || listMut.isPending;

  const handleScan = () => {
    setAnalysis(null);
    setExpandedGroups(new Set());
    if (inputMode === "sitemap") {
      if (!sitemapUrl.trim()) return toast.error("Enter a sitemap URL");
      sitemapMut.mutate({ sitemapUrl: sitemapUrl.trim() });
    } else {
      if (!urlText.trim()) return toast.error("Enter at least 2 URLs");
      listMut.mutate({ urls: urlText.trim() });
    }
  };

  /* ── Filtered groups ────────────────────────────────────────── */
  const filteredGroups = useMemo(() => {
    if (!analysis) return [];
    if (filterSeverity === "all") return analysis.groups;
    return analysis.groups.filter((g) => g.severity === filterSeverity);
  }, [analysis, filterSeverity]);

  const toggleGroup = (id: number) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /* ================================================================ */
  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
      {/* Page header */}
      <div className="flex items-center gap-3 mb-6">
        <Copy size={22} style={{ color: "#00F0FF" }} />
        <h1 className="text-xl font-bold" style={{ color: "#E0E6ED" }}>Duplicate Content Detector</h1>
      </div>

      {/* Input card */}
      <div
        className="rounded-2xl p-6 mb-6"
        style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
      >
        {/* Tabs + Load from Project */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex gap-2">
            {(["sitemap", "urls"] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setInputMode(mode)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                style={{
                  background: inputMode === mode ? "rgba(0,240,255,0.1)" : "rgba(139,149,165,0.06)",
                  color: inputMode === mode ? "#00F0FF" : "#6B7280",
                  border: `1px solid ${inputMode === mode ? "rgba(0,240,255,0.2)" : "transparent"}`,
                }}
              >
                {mode === "sitemap" ? <><Globe size={14} /> Sitemap URL</> : <><Search size={14} /> Paste URLs</>}
              </button>
            ))}
          </div>
          <LoadFromProject
            onSelect={(sitemap) => {
              if (sitemap.type === "sitemap_url") {
                setInputMode("sitemap");
                setSitemapUrl(sitemap.content);
              } else {
                setInputMode("urls");
                setUrlText(sitemap.content);
              }
            }}
          />
        </div>

        {/* Input */}
        {inputMode === "sitemap" ? (
          <div className="flex gap-3">
            <input
              type="text"
              value={sitemapUrl}
              onChange={(e) => setSitemapUrl(e.target.value)}
              placeholder="https://example.com/sitemap.xml"
              className="flex-1 rounded-xl px-4 py-3 text-sm font-mono focus:outline-none"
              style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.12)" }}
              onKeyDown={(e) => e.key === "Enter" && handleScan()}
            />
            <button
              onClick={handleScan}
              disabled={isScanning}
              className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-all hover:brightness-110"
              style={{ background: "#00F0FF", color: "#0B1120" }}
            >
              {isScanning ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
              Scan for Duplicates
            </button>
          </div>
        ) : (
          <>
            <textarea
              value={urlText}
              onChange={(e) => setUrlText(e.target.value)}
              placeholder={"https://example.com/page-1\nhttps://example.com/page-2\nhttps://example.com/page-3"}
              rows={6}
              className="w-full rounded-xl px-4 py-3 text-sm font-mono focus:outline-none resize-y mb-3"
              style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.12)" }}
            />
            <button
              onClick={handleScan}
              disabled={isScanning}
              className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-all hover:brightness-110"
              style={{ background: "#00F0FF", color: "#0B1120" }}
            >
              {isScanning ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
              Scan for Duplicates
            </button>
          </>
        )}

        <p className="text-xs mt-3" style={{ color: "#374151" }}>
          Compares all pages pairwise using 5-word shingle Jaccard similarity. Large sites may take several minutes.
        </p>
      </div>

      {/* Scanning indicator */}
      {isScanning && (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <Loader2 size={36} className="animate-spin" style={{ color: "#00F0FF" }} />
          <p className="text-sm font-medium" style={{ color: "#8B95A5" }}>
            Crawling pages and comparing content…
          </p>
          <p className="text-xs" style={{ color: "#374151" }}>
            Each page is fetched, text extracted, and compared pairwise.
          </p>
        </div>
      )}

      {/* Results */}
      {analysis && !isScanning && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-6">
            {[
              { label: "Pages Scanned", value: analysis.crawledPages, color: "#00F0FF", bg: "rgba(0,240,255,0.08)" },
              { label: "Exact Dupes",   value: analysis.exactDuplicates, color: "#FF6B6B", bg: "rgba(255,107,107,0.08)" },
              { label: "Near Dupes",    value: analysis.nearDuplicates,  color: "#FFB84D", bg: "rgba(255,184,77,0.08)" },
              { label: "Similar",       value: analysis.similarPages,    color: "#00F0FF", bg: "rgba(0,240,255,0.06)" },
              { label: "Unique",        value: analysis.uniquePages,     color: "#00E5A0", bg: "rgba(0,229,160,0.08)" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl p-4" style={{ background: s.bg, border: `1px solid ${s.color}22` }}>
                <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: s.color }}>{s.label}</p>
                <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
              </div>
            ))}
          </div>

          {/* Failed crawls */}
          {analysis.failedCrawls > 0 && (
            <div className="flex items-center gap-2 mb-4 px-1">
              <AlertTriangle size={13} style={{ color: "#FFB84D" }} />
              <p className="text-xs" style={{ color: "#6B7280" }}>
                {analysis.failedCrawls} page(s) could not be fetched and were excluded from comparison.
              </p>
            </div>
          )}

          {/* Filter tabs */}
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            {(["all", "exact", "near-duplicate", "similar"] as const).map((f) => {
              const count = f === "all" ? analysis.groups.length
                : analysis.groups.filter((g) => g.severity === f).length;
              return (
                <button
                  key={f}
                  onClick={() => setFilterSeverity(f)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                  style={{
                    background: filterSeverity === f ? "rgba(0,240,255,0.12)" : "rgba(139,149,165,0.06)",
                    color: filterSeverity === f ? "#00F0FF" : "#6B7280",
                    border: `1px solid ${filterSeverity === f ? "rgba(0,240,255,0.2)" : "transparent"}`,
                  }}
                >
                  {f === "all" ? "All Groups" : SEV[f]?.label || f} ({count})
                </button>
              );
            })}
          </div>

          {/* Groups */}
          {filteredGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 rounded-2xl" style={{ border: "1px dashed rgba(0,229,160,0.15)", background: "rgba(0,229,160,0.02)" }}>
              <CheckCircle2 size={32} style={{ color: "#00E5A0" }} className="mb-3" />
              <p className="text-sm font-medium" style={{ color: "#00E5A0" }}>No duplicate content found</p>
              <p className="text-xs mt-1" style={{ color: "#4B5563" }}>All pages have unique content.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredGroups.map((group) => {
                const isExpanded = expandedGroups.has(group.id);
                const sev = SEV[group.severity] || SEV.unique;
                const SevIcon = sev.icon;

                return (
                  <div
                    key={group.id}
                    className="rounded-2xl overflow-hidden"
                    style={{ background: "#111A2E", border: `1px solid ${sev.color}22` }}
                  >
                    {/* Group header */}
                    <button
                      onClick={() => toggleGroup(group.id)}
                      className="w-full flex items-center gap-4 px-5 py-4 text-left transition-colors hover:brightness-110"
                      style={{ background: sev.bg }}
                    >
                      {isExpanded ? <ChevronDown size={16} style={{ color: sev.color }} /> : <ChevronRight size={16} style={{ color: sev.color }} />}
                      <SevIcon size={16} style={{ color: sev.color }} />
                      <div className="flex-1">
                        <span className="text-sm font-semibold" style={{ color: "#E0E6ED" }}>
                          Group {group.id}
                        </span>
                        <span className="text-xs ml-3" style={{ color: "#8B95A5" }}>
                          {group.pages.length} pages · highest {group.highestSimilarity}% similarity
                        </span>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-full text-xs font-bold"
                        style={{ background: sev.bg, color: sev.color, border: `1px solid ${sev.color}33` }}
                      >
                        {sev.label}
                      </span>
                    </button>

                    {/* Expanded content */}
                    {isExpanded && (
                      <div className="px-5 pb-5 pt-3">
                        {/* Pages in group */}
                        <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: "#8B95A5" }}>
                          Pages in this group
                        </p>
                        <div className="space-y-2 mb-5">
                          {group.pages.map((page) => (
                            <div
                              key={page.url}
                              className="flex items-center gap-3 px-4 py-2.5 rounded-xl"
                              style={{ background: "#0B1120", border: "1px solid rgba(0,240,255,0.06)" }}
                            >
                              <Globe size={13} style={{ color: "#00F0FF" }} />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-mono truncate" style={{ color: "#E0E6ED" }}>{page.url}</p>
                                <p className="text-xs truncate" style={{ color: "#6B7280" }}>
                                  {page.title || "No title"} · {page.wordCount} words
                                </p>
                              </div>
                              <a
                                href={page.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded hover:bg-white/5"
                              >
                                <ExternalLink size={12} style={{ color: "#8B95A5" }} />
                              </a>
                            </div>
                          ))}
                        </div>

                        {/* Pairs */}
                        <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: "#8B95A5" }}>
                          Similarity Pairs
                        </p>
                        <div className="space-y-2">
                          {group.pairs.map((pair, idx) => {
                            const pairSev = SEV[pair.severity] || SEV.unique;
                            return (
                              <div
                                key={idx}
                                className="flex items-center gap-3 px-4 py-3 rounded-xl"
                                style={{ background: "#0B1120", border: "1px solid rgba(0,240,255,0.06)" }}
                              >
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <p className="text-xs font-mono truncate" style={{ color: "#E0E6ED" }}>{pair.urlA}</p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <ArrowLeftRight size={10} style={{ color: "#374151" }} />
                                    <p className="text-xs font-mono truncate" style={{ color: "#E0E6ED" }}>{pair.urlB}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <span
                                    className="px-2 py-0.5 rounded text-xs font-bold"
                                    style={{ background: pairSev.bg, color: pairSev.color }}
                                  >
                                    {pair.similarity}%
                                  </span>
                                  <button
                                    onClick={() => setCompareUrls({ a: pair.urlA, b: pair.urlB })}
                                    className="text-xs px-2.5 py-1 rounded-lg transition-colors hover:brightness-110"
                                    style={{ background: "rgba(0,240,255,0.08)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.15)" }}
                                  >
                                    Compare
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Compare modal */}
      {compareUrls && (
        <CompareModal
          urlA={compareUrls.a}
          urlB={compareUrls.b}
          onClose={() => setCompareUrls(null)}
        />
      )}
        </main>
      </div>
    </div>
  );
}
