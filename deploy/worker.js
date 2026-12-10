// Ziddi Techies .COM - Cloudflare Worker entry.
//
// The site itself is static and is uploaded as Worker assets. This script only
// adds the two behaviours assets cannot express on their own:
//
//   1. http -> https and www -> apex, one hop, so the canonical host and scheme
//      stay https://zidditechies.com. Cloudflare's _redirects does not match a
//      "http://host/*" source rule, so the scheme upgrade is done here instead.
//   2. POST /contact.html (and POST /thanks.html, in case cached pages still
//      target it) is forwarded server-side to the existing Netlify form
//      endpoint, so enquiries keep arriving in the same inbox after the host move.
//      Netlify's form API is still live even though the domain no longer points
//      at Netlify.
//
// Honeypot hits are answered with the thank-you redirect and never forwarded.

const FORM_ENDPOINT = "https://luxury-pastelito-00698e.netlify.app/contact.html";
const THANKYOU = "/thanks.html";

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
    if (moved) {
      return Response.redirect(url.toString(), 301);
    }

    if ((url.pathname === "/contact.html" || url.pathname === "/thanks.html") && request.method === "POST") {
      let form;
      try {
        form = await request.formData();
      } catch {
        return new Response("Bad request", { status: 400 });
      }

      if ((form.get("bot-field") || "").toString().trim() !== "") {
        return Response.redirect(new URL(THANKYOU, url).toString(), 303);
      }

      const body = new URLSearchParams();
      for (const [k, v] of form.entries()) {
        if (k === "bot-field") continue;
        if (typeof v === "string") body.append(k, v);
      }
      body.set("form-name", "brand-enquiry");

      let upstream;
      try {
        upstream = await fetch(FORM_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        });
      } catch {
        return new Response("Form delivery failed. Please email hello@zidditechies.com.", {
          status: 502,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }

      if (!upstream.ok) {
        return new Response("Form delivery failed. Please email hello@zidditechies.com.", {
          status: 502,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }

      return Response.redirect(new URL(THANKYOU, url).toString(), 303);
    }

    return env.ASSETS.fetch(request);
  },
};
