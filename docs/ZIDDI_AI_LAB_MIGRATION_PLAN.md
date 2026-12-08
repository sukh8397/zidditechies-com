# Ziddi AI Lab — Migration & Foundation Plan

**Status:** Audit in progress  
**Target portal:** https://zidditechies.com/ziddilab  
**Working branch:** feat/ziddi-ai-lab-foundation  
**Production changes:** None made by this plan

## 1. Separation rule

- `zidditechies.in` remains the agency, services and existing free-tools platform.
- `zidditechies.com/ziddilab` becomes the independent public home for selected AI products, experiments and research.
- Do not make the AI Lab depend on pages, APIs, databases, authentication, DNS or runtime infrastructure hosted on `zidditechies.in`.
- Do not migrate the full free-tools directory. Only explicitly selected products move into the AI Lab.
- Keep each product's source repository and data isolated unless a later architecture review approves a specific shared service.

## 2. Confirmed repositories and current shape

| Product / platform | Repository | Confirmed shape | Migration note |
|---|---|---|---|
| Ziddi Techies .COM website | `sukh8397/zidditechies-com` | Static HTML/CSS/JS; Netlify publish directory is repository root | Add the AI Lab as a static route/folder without replacing the corporate website |
| Ziddi Client OS / .IN application | `sukh8397/ziddi-client-os` | Next.js application with Cloudflare Workers configuration; includes the existing tools hub and product detail pages | Keep the existing .IN production app intact during migration |
| Commerce Bridge | `sukh8397/wa-shopify` | Node.js ES modules; local server on port 4555; WhatsApp Baileys connection; local data/session storage | Not a static website. Productise its install/onboarding and secure runtime before exposing it publicly |
| SocioSphere OS | `sukh8397/sociosphere-android-os` | Vite/React PWA with static build output; Wrangler currently names the .IN custom domain | Can be built/deployed independently; establish a new .COM-owned runtime address before changing any old route |
| Ziddi Tools foundation | `sukh8397/ziddi-tools` | Next.js 15 + Supabase authentication foundation and tool-directory code | Separate project; do not merge it into AI Lab by assumption |

## 3. Existing .COM hosting constraints

The current `zidditechies-com` repository is deployed on Netlify with `publish = "."`. Its README records `zidditechies.com` as the primary domain and `www.zidditechies.com` as a redirect.

The current `netlify.toml` contains legacy `/bridge` and `/tools/commerce-bridge` redirects to a temporary Cloudflare Tunnel hostname. Treat these as stale/unsafe until the destination is verified. Replace them only after the new AI Lab routes are tested.

Do not change IONOS MX, SPF, DKIM, DMARC or mailbox records. Do not change the existing .COM DNS or Netlify production deployment as part of the audit.

## 4. Product migration approach

### Commerce Bridge
- Preserve the existing `wa-shopify` repository and local working copy.
- Keep WhatsApp pairing/session data and merchant tokens out of Git and out of the public static site.
- The public AI Lab page should initially describe the product and provide a controlled install/onboarding path.
- Do not expose the local control panel or local API directly to the internet.
- Review the use of the unofficial Baileys WhatsApp Web client and clearly document account/number risk before customer onboarding.

### SocioSphere
- Preserve the existing `sociosphere-android-os` repository and current .IN deployment.
- Build and test a separate .COM-owned deployment.
- Confirm app base paths, auth callbacks, allowed origins, analytics, PWA manifest/service-worker scope and any API endpoints before selecting a path-based or subdomain runtime.
- Only update the product's public launch link after the new deployment is verified.

### New Unit Economics & RTO Wargaming Simulator
- Do not start feature development until the existing product inventory and AI Lab foundation are stable.
- Reserve the product route: `/ziddilab/rto-simulator`.
- Treat it as a new product with its own code, data model and test suite.

## 5. Proposed public information architecture

- `/ziddilab` — AI Lab home
- `/ziddilab/products` — product catalogue
- `/ziddilab/commerce-bridge` — Commerce Bridge product page
- `/ziddilab/sociosphere` — SocioSphere product page
- `/ziddilab/rto-simulator` — future simulator
- `/ziddilab/research` — research and experiments

These are portal routes. Product runtime hosting may use separate .COM-owned infrastructure behind branded links or a verified reverse proxy; do not assume a local Node app can run as a static subpath.

## 6. Safe execution order

1. Finish the inventory: repositories, branches, deployments, domains, data stores, auth, secrets and live product URLs.
2. Create and review the AI Lab portal shell on a feature branch.
3. Prepare a separate SocioSphere .COM deployment and test it without touching the .IN route.
4. Design a secure Commerce Bridge distribution/runtime model; test with a dedicated WhatsApp number and non-production store first.
5. Verify every new .COM route, app install, login, data flow, analytics event and mobile experience.
6. Only after verification, update .IN product listings/links according to the approved separation plan.
7. Start the RTO simulator after the first two products have clear ownership, routes and status.

## 7. Security hold

The Commerce Bridge repository contains a handover document with credential-like live Shopify and Razorpay values. Do not copy that document or its values into the AI Lab repository, documentation, issues or frontend. Treat any real credential committed to Git history as exposed: rotate affected credentials, move secrets to the correct server-side secret store, and audit the repository history and deployment logs before customer launch.

## 8. Non-goals for this migration

- Do not rebuild or redesign `zidditechies.in`.
- Do not move the full free online tools directory.
- Do not combine the Commerce Bridge and SocioSphere source repositories.
- Do not change existing production DNS, email records, billing, Shopify app settings or customer data during the inventory phase.
- Do not publish a product as "live" until its actual runtime and onboarding are verified.
