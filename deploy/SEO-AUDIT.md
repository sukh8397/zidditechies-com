# Public SEO audit

Node.js 20+; does not require Search Console credentials.

- `node deploy/audit-public-seo.mjs` checks the two public sitemaps, robots.txt, HTTP status, redirects, canonicals, titles, descriptions, H1 and noindex.
- Add `--domain=zidditechies.com` or `--domain=zidditechies.in` to audit only one site.
- Add `--pagespeed` to measure mobile and desktop lab performance of priority published service pages with Google's PageSpeed Insights API. Optionally provide `PAGESPEED_API_KEY` as an environment variable; never commit a key.
- Redirect stdout to a local JSON report for comparison after each deployment. Exit code 1 indicates an issue or measurement failure. A regex-based HTML scan is a screening check, not a browser render or a Google index decision.
- PageSpeed lab LCP/CLS/TBT/FCP are not Search Console field data. TBT is not INP. Check the Core Web Vitals report and indexing, queries and impressions in Search Console independently.
- Add `--verify-release` to check that the latest commercial service copy is actually served on the expected public sitemap URLs. A failed check may mean stale or incomplete deployment, not deindexing. The expected text is a release checklist and should be updated when the copy changes. Duplicate descriptions are reported for review.
- To verify an exact static release, run `node deploy/build-cloudflare.mjs`, read `.cloudflare-dist/site-version.json`, and pass its `contentHash` as `--expected-hash=...` to `node deploy/check-live.mjs`. This compares the live release marker; it does not prove Google indexing.
