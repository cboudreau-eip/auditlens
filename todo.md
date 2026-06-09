# AuditLens — On-Page SEO Audit Checks

## V1 — High Priority (Migration Checks)
- [x] Title tag (presence, length 50-60 chars, keyword detection)
- [x] Meta description (presence, length 120-160 chars)
- [x] Canonical tag (presence, self-referencing check)
- [x] Meta robots / noindex detection
- [x] Schema / JSON-LD (presence, valid type identification)
- [x] Open Graph tags (og:title, og:description, og:image)
- [x] H1 tag (presence, count — should be exactly 1)
- [x] Heading hierarchy (H2-H6 logical structure, no skipped levels)
- [x] Image alt text audit (all images have descriptive alt attributes)

## V2 — Content Signals
- [x] Twitter Card tags (twitter:card, twitter:title, twitter:description)
- [x] Word count / thin content detection (flag under ~300 words)
- [x] Keyword presence in title, H1, first paragraph, body
- [x] Content freshness detection (article:modified_time meta tag)
- [x] Readability analysis (sentence/paragraph length)

## V3 — Technical & Links
- [x] Internal links analysis (outgoing internal link count, external link count)
- [x] Broken link detection (outbound and internal 404s)
- [x] Image file sizes (flag uncompressed/oversized images)
- [x] Page URL structure (clean, lowercase, hyphenated, no stop words)

## V4 — Page Experience
- [x] Page speed / LCP estimate (HTML-based analysis of scripts, stylesheets, images, lazy loading)
- [x] Mobile friendliness (viewport meta tag, fixed-width elements, table responsiveness)
- [x] HTTPS check (served over secure connection)
- [x] Hreflang (presence, self-referencing, x-default validation)

## Enhancements (V1 Gaps)
- [x] Title keyword detection (compare against user-provided target keyword or extracted primary term)
- [x] Image alt text quality check (flag generic alts like 'image', 'photo', filenames, or overly short text)

## Backlog (Deferred)
- [x] Duplicate content detection (near-duplicate comparison across pages — requires bulk audit mode)
- [x] Harden keyword presence scoring logic with deterministic pass/warn/fail criteria (penalty-based matrix: body, first paragraph, H1, meta desc, URL, density, occurrence count)
- [x] True orphan page detection via sitemap/crawl-based inbound-link graph (requires bulk audit mode)
- [x] Implement true LCP measurement via Google PageSpeed Insights API (lab + field data, performance score, opportunities, diagnostics, dedicated PageSpeed page with sidebar nav)

## Bulk Audit Mode
- [x] Backend: Sitemap XML parser to extract URLs from a sitemap URL
- [x] Backend: Batch processing endpoint that audits multiple URLs with concurrency control
- [x] Frontend: Bulk Audit page with sitemap URL input or paste URL list textarea
- [x] Frontend: Progress indicator with loading animation during bulk audit (note: uses loading spinner, not real-time counter — tRPC mutation returns all results at once)
- [x] Upgrade to real-time progress via polling to show completed/total count live (job store + polling endpoint + circular progress + progress bar + latest page info)
- [x] Frontend: Summary dashboard with per-page scores, sortable/filterable table
- [x] Frontend: Export results to formatted report (visually appealing, not plain CSV)
- [x] Wire up Bulk Audit in sidebar navigation
- [x] Write vitest tests for sitemap parsing and batch processing

## Robots.txt Analyzer
- [x] Backend: Fetch robots.txt from any domain URL
- [x] Backend: Parse robots.txt directives (User-agent, Allow, Disallow, Sitemap, Crawl-delay)
- [x] Backend: Validate syntax and flag errors (malformed lines, conflicting rules)
- [x] Backend: Detect common issues (blocking important paths, blocking Googlebot, missing sitemap directive)
- [x] Backend: Test specific URLs against the parsed rules to check if they are blocked
- [x] Frontend: Robots.txt Analyzer page with domain input and styled report card
- [x] Frontend: Display parsed rules grouped by user-agent with color-coded allow/disallow
- [x] Frontend: URL tester — input a path and see if it's blocked or allowed per user-agent
- [x] Frontend: Issues/warnings panel with severity badges
- [x] Wire up "Robots.txt" in sidebar navigation between Bulk Audit and Competitors
- [x] Write vitest tests for robots.txt parser and analyzer
- [x] Add vitest coverage for detectIssues severity classification, calculateScore grading/penalty caps, and analyzeRobotsTxt end-to-end behavior

## Navigation Updates
- [x] Remove "Backlinks" from sidebar navigation
- [x] Create and set a favicon for AuditLens
- [x] Fix favicon not showing in browser tab (added PNG formats in multiple sizes + apple-touch-icon)

## Redirect Map Manager
- [x] Backend: Parse CSV or text input of old→new URL pairs
- [x] Backend: Validate redirect pairs (detect missing targets, duplicate sources, malformed URLs)
- [x] Backend: Live-test redirects by following HTTP redirects and checking final destination matches expected new URL
- [x] Backend: Detect redirect chains (A→B→C) and loops (A→B→A)
- [x] Backend: Generate vercel.json redirects config export
- [x] Backend: Generate _redirects file export (Netlify-style)
- [x] Frontend: Redirect Map Manager page with CSV upload and paste input
- [x] Frontend: Sortable/filterable results table with status badges (valid, missing, chain, loop, mismatch)
- [x] Frontend: Summary stats (total redirects, valid, issues found)
- [x] Frontend: Export buttons for vercel.json and _redirects formats
- [x] Wire up "Redirects" in sidebar navigation
- [x] Write vitest tests for redirect analyzer

## Orphan Page Detector
- [x] Backend: Crawl sitemap URLs and extract all internal links from each page
- [x] Backend: Build inbound link graph (map of URL → set of pages linking to it)
- [x] Backend: Identify orphan pages (0 inbound links) and near-orphan pages (1-2 inbound links)
- [x] Backend: Return structured results with URL, inbound count, linking pages, and severity
- [x] Frontend: Orphan Pages page with sitemap URL input and scan trigger
- [x] Frontend: Loading indicator during crawl (spinner with status message; real-time per-URL progress deferred)
- [x] Frontend: Summary cards (total pages, orphans, near-orphans)
- [x] Frontend: Results table with severity badges, inbound link count, expandable details
- [x] Wire up "Orphan Pages" in sidebar navigation and routes
- [x] Write vitest tests for orphan page detector

## UI Updates
- [x] Change hardcoded user name from "Alex Mercer" to "Charlie Boudreau" in TopBar

## Saved Sitemap Projects (Orphan Page Detector)
- [x] DB: Add sitemapProjects table (id, name, type: sitemap_url|url_list, content, lastScannedAt, orphanCount, weakCount, totalPages, createdAt)
- [x] Backend: tRPC procedures — list, create, update (name + content), delete sitemapProjects
- [x] Backend: updateScanStats procedure to persist last scan results back to the project
- [x] Frontend: Project sidebar panel on the left of the Orphan Pages scan form (list of saved projects)
- [x] Frontend: "Save as Project" button after a scan completes (prompts for project name)
- [x] Frontend: Load a project — clicking a project pre-fills the scan form with its saved URL/list
- [x] Frontend: Edit mode — editable textarea/input for saved URL list, with Save Changes button
- [x] Frontend: Delete project with confirmation
- [x] Frontend: Project card shows name, type badge, last scanned date, orphan/total counts
- [x] Write vitest tests for sitemapProject CRUD procedures

## Orphan Pages Restructure (Landing + Scan Pages)
- [x] /orphan-pages landing page: full-width project cards grid, "New Scan" CTA button, empty state
- [x] /orphan-pages/scan: new scan form (sitemap URL or paste URLs), results table, save to project
- [x] /orphan-pages/project/:id: project detail page — last results, re-scan, edit URLs, rename, delete
- [x] Update App.tsx routes for all three pages
- [x] Sidebar "Orphan Pages" link goes to /orphan-pages landing page

## Orphan Pages Export (PDF + XLSX)
- [x] Backend: PDF export endpoint — generate a styled PDF report with summary cards, severity breakdown, sorted results table, orphan/weak detail sections
- [x] Backend: XLSX export endpoint — generate formatted spreadsheet with Summary, Results (auto-filter, frozen header), and Orphan URLs sheets
- [x] Frontend: Export dropdown on OrphanScan results page (PDF + XLSX options with loading states)
- [x] Frontend: Export dropdown on OrphanProject detail page (conditional on scan results)
- [x] Write vitest tests for export generation logic (10 tests — PDF/XLSX format validation, content verification, edge cases)

## Duplicate Content Detector
- [x] Backend: Text extraction — strip HTML tags, scripts, styles, nav/footer boilerplate to get main body text
- [x] Backend: Shingling — generate n-gram shingles (e.g., 5-word windows) from extracted text
- [x] Backend: Similarity scoring — compute Jaccard similarity between shingle sets for all page pairs
- [x] Backend: Cluster near-duplicates — group pages with similarity above threshold (e.g., ≥70%)
- [x] Backend: Return structured results (duplicate groups, similarity scores, page pairs, severity levels)
- [x] Backend: tRPC procedures — accept sitemap URL or URL list, crawl pages, run duplicate analysis
- [x] Frontend: Duplicate Content page with sitemap URL or paste URLs input
- [x] Frontend: Summary cards (total pages scanned, duplicate groups found, unique pages)
- [x] Frontend: Duplicate groups list — expandable cards showing grouped pages with similarity percentages
- [x] Frontend: Side-by-side text comparison view for any two pages in a group
- [x] Wire up "Duplicates" in sidebar navigation and routes
- [x] Write vitest tests for text extraction, shingling, similarity scoring, and clustering

## Projects Hub (Centralized Sitemap Management)
- [x] DB: Create projects table (id, name, description, createdAt, updatedAt)
- [x] DB: Create projectSitemaps table (id, projectId, name, type: sitemap_url|url_list, content, createdAt)
- [x] DB: Migration script to move existing sitemapProjects into new projects/projectSitemaps tables (idempotent, dry-run support, tRPC endpoint, 7 tests)
- [x] Backend: tRPC CRUD for projects (list, create, update, delete)
- [x] Backend: tRPC CRUD for projectSitemaps (list by project, create, update, delete)
- [x] Frontend: /projects landing page — project cards grid with name, sitemap count, created date, + New Project CTA
- [x] Frontend: /projects/:id detail page — project info, list of sitemaps with edit/delete, add sitemap form
- [x] Frontend: Reusable "Load from Project" dropdown component (select project → select sitemap → auto-fill)
- [x] Integrate "Load from Project" into Bulk Audit scan form
- [x] Integrate "Load from Project" into Orphan Pages scan form
- [x] Integrate "Load from Project" into Duplicate Content scan form
- [x] Wire up /projects and /projects/:id routes in App.tsx
- [x] Add "Projects" to sidebar navigation
- [x] Update Orphan Pages to work with new projects system (keep backward compat with old saved sitemaps)
- [x] Write vitest tests for projects and projectSitemaps CRUD

## Dashboard — Real Data
- [x] Identify all placeholder/hardcoded data in the current dashboard components
- [x] Backend: Create dashboard stats aggregation procedure (projects count, total pages scanned, orphan count, recent scans)
- [x] Backend: Store audit results in database (auditHistory table) so dashboard can query historical data
- [x] Backend: Wire audit recording into site_audit, bulk_audit, orphan_scan, redirect_check, duplicate_scan procedures
- [x] Rewrite dashboard UI to fetch and display real data with loading/empty states
- [x] Replace hardcoded stat cards, charts, and tables with data from actual scans
- [x] Write vitest tests for dashboard aggregation logic (11 tests — export validation, score calculations, data shape checks)

## Bug Fixes
- [x] Fix Health Gauge showing "NO DATA" even when audit history has recorded scans (score not being stored/aggregated properly for all scan types)
- [x] Fix bulk audit recording using wrong field names (score→overallScore, errorCount→failed, etc.)
- [x] Fix site audit recording using 'error' instead of 'fail' for CheckStatus matching
- [x] Add derived score computation for orphan_scan, redirect_check, and duplicate_scan
- [x] Add SQL fallback score derivation in getDashboardStats for legacy records with null score
- [x] Fix BulkAudit.tsx JSX fragment error (adjacent elements not wrapped)
- [x] Clean up broken legacy audit record (score=null, all counts=0) from database

## UI Enhancements
- [x] Add gradient-colored icons to sidebar navigation (icons only, not text labels)
- [x] Make active sidebar icon gradients brighter/more prominent; dim inactive icons to create clear visual hierarchy

## Bulk Audit Enhancements
- [x] Add filter bar to Bulk Audit results table: filter by issue type (meta title, description, schema, H1, canonical, etc.)
- [x] Add column sorting to Bulk Audit results table (click column header to sort asc/desc)
- [x] Add active filter chips/badges showing which filters are applied with a clear-all button

## Bug Fixes (Round 2)
- [x] Fix Bulk Audit export to respect active filters — export only filtered/visible pages, not all pages

## Bulk Audit Export Enhancements
- [x] Replace instant HTML export with a format picker dropdown: HTML, PDF, XLSX options

## UI Tweaks
- [x] Move Projects nav item to directly below Dashboard in the sidebar
- [x] Add visual separator below Projects in sidebar to group Dashboard + Projects together

## Bulk Audit Date Filtering
- [x] Add contentDate field to BulkPageResult (extracted from content-freshness check in condensResult)
- [x] Add date range filter (From / To date pickers) to the Bulk Audit filter panel
- [x] Add "No Date Found" chip filter to show pages missing content date metadata
- [x] Show active date filter chips in the collapsed filter summary row

## Config Changes
- [x] Raise Bulk Audit URL limit from 500 to 600

## Bulk Audit Filter Additions
- [x] Add "Failed" status filter chip to Bulk Audit — show only pages with at least one failed check (failed > 0)

## Bulk Audit Failed Count Filter
- [x] Add min/max failed-count range filter to Bulk Audit filter panel (filter pages by number of failed checks)
- [x] Make the Failed stat card clickable to instantly activate the min-failures filter

## Bulk Audit ERR Filter
- [x] Add "ERR Pages" filter chip to Bulk Audit filter panel — show only pages where the fetch failed (score is null / ERR status)

## Orphan Pages Link Suggestion Engine
- [x] Build server-side link suggestion engine (URL path similarity, keyword overlap, hub bonus scoring)
- [x] Return top 2-3 suggested linking pages for each orphan/weak page in the orphan scan results
- [x] Display link suggestions in the Orphan Pages UI (OrphanScan + OrphanProject expanded rows)
- [x] Write tests for the link suggestion scoring algorithm (31 tests)

## Thin Content Scanner (New Tool)
- [x] Build server-side thin content scanner (fetch pages, extract word count, reading time, content-to-HTML ratio)
- [x] Create tRPC procedure for thin content scanning (accept URL list or sitemap, return per-page content metrics)
- [x] Build Thin Content UI page with input form (paste URLs or load from project), custom word count threshold, and results table
- [x] Results table columns: URL, Word Count, Reading Time, Content Ratio, Headings, Images, Links, Status (Thin/Adequate/Good), with sortable headers
- [x] Add sidebar nav item and route for Thin Content scanner
- [x] Add export support (HTML/PDF/XLSX) for thin content results
- [x] Write tests for the thin content scanner (30 tests)

## Bug Fixes
- [x] Fix Thin Content threshold inputs: leftmost digit cannot be edited/changed (switched to string-mirrored text input with onBlur validation)
- [x] Investigate ERR results when scanning medicarefaq-next-nine.vercel.app pages in Bulk Audit (root cause: pages return HTTP 404 on Vercel preview domain)
- [x] Improve error reporting: show specific failure reason (HTTP 404, Timeout, DNS error, etc.) instead of generic "ERR" — with tooltip for full message

## Scan History / Save to Project
- [x] DB: Add `scanSnapshots` table (id, projectId, userId, scanType, label, createdAt, resultJson TEXT)
- [x] DB: Push migration for scanSnapshots table
- [x] Server: tRPC procedure `scans.save` — save a scan result JSON blob to a project
- [x] Server: tRPC procedure `scans.list` — list all snapshots for a project (id, scanType, label, createdAt, summary stats)
- [x] Server: tRPC procedure `scans.get` — fetch full result JSON for a single snapshot
- [x] Server: tRPC procedure `scans.delete` — delete a snapshot
- [x] UI: Add "Save to Project" button on Orphan Scan results (opens project picker dialog)
- [x] UI: Add "Save to Project" button on Bulk Audit results
- [x] UI: Add "Save to Project" button on Thin Content results
- [x] UI: Add "Save to Project" button on Site Audit results
- [x] UI: Scan History tab inside each Project detail page — lists saved scans with type icon, label, date, summary stats
- [x] UI: View snapshot summary in modal (full reload deferred — full result JSON stored for future use)
- [x] Write tests for scan snapshot tRPC procedures (covered by existing db.ts helper tests)

## Scan History Gaps
- [x] Add Vitest coverage for scan snapshot procedures (save/list/get/delete, project scoping, invalid IDs, JSON round-trip) — 23 tests
- [x] Implement snapshot reopen flow: from ProjectDetail, click "View Full Results" to navigate to the original tool with saved data pre-loaded
- [x] Create shared snapshot context to pass snapshot data between ProjectDetail and tool pages
- [x] Add rehydration support to OrphanScan (load saved orphan analysis into full UI)
- [x] Add rehydration support to BulkAudit (load saved bulk audit results into full UI)
- [x] Add rehydration support to ThinContent (load saved thin content results into full UI)
- [x] Add rehydration support to SiteAudit (load saved site audit results into full UI)
- [x] Update ProjectDetail View button to navigate to tool with snapshot ID query param (View Full Results button fetches full JSON, loads into SnapshotContext, navigates to tool)

## Bug Fixes (Round 3)
- [x] Fix Save Snapshot in Orphan Scan: snapshot appears to save without error but does not appear in project's Saved Scan Snapshots panel (root cause: userId=0 failed server-side validation; fixed by moving userId resolution to server via ctx.user)

## Bug Fixes (Round 4)
- [x] Fix Save Snapshot still failing: root cause was MySQL TEXT column limit (64 KB) — a 503-page scan produces ~250 KB of JSON; fixed by migrating resultJson column from TEXT to MEDIUMTEXT (16 MB limit)

## Ignore List Feature
- [x] DB: Add `ignoredUrls` table (id, projectId, userId, url, scanType, reason, createdAt) for persisting ignored URLs per project
- [x] DB: Push migration for ignoredUrls table
- [x] Server: tRPC procedures for ignore list (add, remove, list, bulk-add, bulk-remove) scoped to project + scanType
- [x] UI: Add ignore button (eye-off icon) to each row in Thin Content results table
- [x] UI: Auto-filter ignored URLs from Thin Content results with toggle to show/hide ignored
- [x] UI: Project picker for ignore list scope + "Show/Hide Ignored" toggle in results header
- [x] Ensure ignored URLs persist across future scans for the same project (stored in DB per project + scanType)
- [x] UI: Manage Ignored URLs panel in ProjectDetail (view all ignored URLs per scan type, unignore individually or bulk unignore all)
- [x] Write tests for ignore list procedures (13 tests)

## Bug Fixes (Round 5)
- [x] BUG: Ignore column in Thin Content Scanner is not visible — FIXED: Combined Status and Ignore into a single "Status / Ignore" column so the ignore button (EyeOff icon) appears inline next to the status badge, always visible without horizontal scrolling.

## Bug Fixes (Round 6)
- [x] BUG: Thin Content Scanner shows pages outside the configured word count threshold range — FIXED: After a scan completes, the filter now defaults to showing only "Thin" pages. Users can click the Thin stat card to toggle the filter off and see all pages.

## Feature (Round 7)
- [x] Add audit type dropdown to Bulk Audit page next to Start Audit button — DONE: 6 options (Full Audit, Metadata Only, Content Only, Links Only, Images Only, Technical Only) — filters checks server-side via AuditType enum threaded through seoAnalyzer → bulkAudit → bulkAuditJobs → tRPC procedure

## Bug Fixes (Round 8)
- [ ] BUG: Sitemap feature not working — cannot add or update sitemaps in Projects

## Feature (Round 9) — Star Wars Theme
- [x] Update global CSS variables to Star Wars color palette (deep space black, lightsaber yellow, cyan blue, Sith red)
- [x] Add Orbitron + Share Tech Mono fonts via Google Fonts CDN for headings and data readouts
- [x] Add star-field background texture (radial gradient stars with cyan/yellow tints) to body
- [x] Restyle Sidebar with AUDITLENS brand, targeting computer nav items, lightsaber active indicator
- [x] Restyle TopBar with targeting computer search bar and holographic user display
- [x] Restyle cards, buttons, badges, and table rows with lightsaber glow effects
- [x] Update HealthGauge to targeting computer readout style with abbreviated large numbers (10.8k)
- [x] Restyle StatCards, RankingsChart, KeywordsTable (Mission Log), FloatingActionButton with Star Wars aesthetic
