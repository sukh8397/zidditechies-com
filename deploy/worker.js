// Ziddi Techies .COM - Cloudflare Worker entry.
//
// The site itself is static and is uploaded as Worker assets. This script only
// adds the two behaviours assets cannot express on their own:
//
//   1. http -> https and www -> apex, one hop, so the canonical host and scheme
//      stay https://zidditechies.com. Cloudflare's _redirects does not match a
//      "http://host/*" source rule, so the scheme upgrade is done here instead.
//   2. A POST to any lead form is forwarded server-side to the single intake API
//      on zidditechies.in (POST /api/lead) and answered with a 303 to that form's
//      own thank-you page.
//
// Why the .IN API and not Netlify: the Netlify form endpoint can no longer
// receive a new form. Netlify only registers forms when the site is deployed,
// this site's free credits are exhausted, and `tool-exit-capture` was therefore
// never registered - so every tool-exit lead was dropped (HTTP 405 here, no
// route). The .IN worker owns the write path now. The old Netlify site stays
// online and reachable as a manual fallback, but no new lead is sent to it.
//
// The shared secret lives in the worker secret LEAD_INGEST_TOKEN and is never
// in the body or the URL. Honeypot hits are answered with the thank-you
// redirect and never forwarded.

const LEAD_ENDPOINT = "https://zidditechies.in/api/lead";

// Each lead form posts to its own path (or to a cached thank-you path); the worker
// forwards it to the intake API under the right form name, then redirects.
//   brand-enquiry     <- /contact.html, /thanks.html, /free-store-audit.html
//   tool-exit-capture <- /tool-exit-capture.html (also posted cross-origin by the
//                        diagnostic tools on zidditechies.in), /tool-exit-thanks.html
const THANKYOU = "/thanks.html";
const FORM_ROUTES = {
  "/contact.html": { form: "brand-enquiry", success: THANKYOU },
  "/thanks.html": { form: "brand-enquiry", success: THANKYOU },
  "/free-store-audit.html": { form: "brand-enquiry", success: THANKYOU },
  "/tool-exit-capture.html": { form: "tool-exit-capture", success: "/tool-exit-thanks.html" },
  "/tool-exit-thanks.html": { form: "tool-exit-capture", success: "/tool-exit-thanks.html" },
};

const FAILURE = "Form delivery failed. Please email hello@zidditechies.com.";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    let moved = false;
    if (url.protocol === "http:") {
      url.protocol = "https:";
      moved = true;
    }
    if (url.hostname === "www.zidditechies.com") {
      url.hostname = "zidditechies.com";
      moved = true;
    }
    // Canonicalize direct requests for index files without changing form POST routes.
    if (request.method === "GET" || request.method === "HEAD") {
      if (url.pathname === "/ai-lab" || url.pathname === "/ai-lab/") { url.pathname = "/ai-lab.html"; moved = true; }
      if (url.pathname === "/index.html") { url.pathname = "/"; moved = true; }
      if (url.pathname === "/insights/index.html") { url.pathname = "/insights/"; moved = true; }
    }
    if (moved) {
      return Response.redirect(url.toString(), 301);
    }

    // Retired public files contained retail-price screenshots. Do not serve them directly.
    if (["/assets/img/cobb-italy/app-home-720.webp","/assets/img/cobb-italy/app-home.webp","/assets/img/cobb-italy/app-search.webp","/assets/img/cobb-italy/before-search-flow.webp","/assets/img/cobb-italy/app-results.webp","/assets/img/cobb-italy/app-search.png","/assets/img/cobb-italy/app-results.png"].includes(url.pathname)) {
      return new Response("Not available", { status: 410, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
    }

    const route = FORM_ROUTES[url.pathname];
    if (route && request.method === "POST") {
      let form;
      try {
        form = await request.formData();
      } catch {
        return new Response("Bad request", { status: 400 });
      }

      if ((form.get("bot-field") || "").toString().trim() !== "") {
        return Response.redirect(new URL(route.success, url).toString(), 303);
      }

      const body = new URLSearchParams();
      for (const [k, v] of form.entries()) {
        if (k === "bot-field") continue;
        if (typeof v === "string") body.append(k, v);
      }
      body.set("form-name", route.form);

      // The intake API rate-limits per visitor; behind this proxy every request
      // would otherwise share the worker's own address.
      const clientIp = request.headers.get("cf-connecting-ip") || "";

      let upstream;
      try {
        upstream = await fetch(LEAD_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "x-lead-token": (env && env.LEAD_INGEST_TOKEN) || "",
            ...(clientIp ? { "x-lead-source-ip": clientIp } : {}),
          },
          body: body.toString(),
        });
      } catch {
        return new Response(FAILURE, {
          status: 502,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }

      if (!upstream.ok) {
        return new Response(FAILURE, {
          status: 502,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }

      return Response.redirect(new URL(route.success, url).toString(), 303);
    }

    return env.ASSETS.fetch(request);
  },
};