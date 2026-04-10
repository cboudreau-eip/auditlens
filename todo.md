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
- [ ] Twitter Card tags (twitter:card, twitter:title, twitter:description)
- [ ] Word count / thin content detection (flag under ~300 words)
- [ ] Keyword presence in title, H1, first paragraph, body
- [ ] Duplicate content detection
- [ ] Readability analysis (sentence/paragraph length)

## V3 — Technical & Links
- [ ] Internal links analysis (count, orphan page detection)
- [ ] Broken link detection (outbound and internal 404s)
- [ ] Image file sizes (flag uncompressed/oversized images)
- [ ] Page URL structure (clean, lowercase, hyphenated, no stop words)

## V4 — Page Experience
- [ ] Page speed / LCP (Largest Contentful Paint under 2.5s)
- [ ] Mobile friendliness (viewport meta tag, no horizontal scroll)
- [ ] HTTPS check (served over secure connection)
- [ ] Hreflang (present if multi-language site)

## Enhancements (V1 Gaps)
- [ ] Title keyword detection (compare against user-provided target keyword or extracted primary term)
- [ ] Image alt text quality check (flag generic alts like 'image', 'photo', filenames, or overly short text)
