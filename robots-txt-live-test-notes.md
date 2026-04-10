# Robots.txt Analyzer — Live Test Notes (nytimes.com)

## Results Summary
- **Status**: Found (200)
- **Lines**: 343
- **User-Agents**: 63
- **Total Rules**: 170
- **Sitemaps**: 24 declared
- **Issues**: 49 warnings (all blocking-related for AI/scraper bots)
- **Score**: 0/F — this is incorrect, needs fixing

## Issues Found
1. **Score is 0/F** — The scoring is too aggressive. 49 warnings at -7 each = -343 points, which floors at 0. The NYT blocking AI bots is intentional and legitimate. The scoring needs adjustment so that blocking non-essential bots doesn't tank the score.
2. **Score ring is not visible** — The score ring area on the left is blank/empty, likely because score is 0.
3. **All 49 issues are warnings about blocking bots** — These are legitimate editorial decisions by NYT. The tool should distinguish between blocking important search engine bots (Googlebot, Bingbot) vs blocking AI/scraper bots.

## Fixes Needed
1. Reduce severity of blocking non-important bots from "warning" to "info"
2. Only flag as "warning" when important search bots (Googlebot, Bingbot, *) are fully blocked
3. Adjust scoring weights or cap the penalty from bot-blocking warnings
