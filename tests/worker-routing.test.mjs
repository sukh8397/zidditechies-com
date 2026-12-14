/**
 * Guards the lead-form routing in deploy/worker.js.
 *
 * Two lead-loss bugs already happened on this path: a contact form that 405'd
 * after the host move, and this worker hardcoding form-name=brand-enquiry for
 * every POST it forwarded. Both were invisible from the site itself, so they get
 * a test that runs with no dependencies at all.
 *
 * Run: node --test tests/
 */

import test from "node:test";
import assert from "node:assert/strict";
import worker from "../deploy/worker.js";

const ASSETS = { fetch: async () => new Response("asset", { status: 200 }) };
const ENV = { ASSETS, LEAD_INGEST_TOKEN: "test-token" };
const INTAKE = "https://zidditechies.in/api/lead";

function withStubbedFetch(fn) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response("ok", { status: 200 });
  };
  return Promise.resolve(fn(calls)).finally(() => {
    globalThis.fetch = original;
  });
}

const post = (path, fields) =>
  worker.fetch(
    new Request("https://zidditechies.com" + path, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
    }),
    ENV
  );

test("tool-exit-capture POST is forwarded under its own form name", async () => {
  await withStubbedFetch(async (calls) => {
    const res = await post("/tool-exit-capture.html", {
      email: "founder@example.com",
      whatsapp: "+919888458818",
      tool: "shopify-seo-audit",
      "form-name": "tool-exit-capture",
    });

    assert.equal(calls.length, 1, "exactly one upstream call");
    assert.equal(calls[0].url, INTAKE, "leads go to the .IN intake API, not Netlify");
    assert.equal(calls[0].init.headers["x-lead-token"], "test-token", "shared secret travels in the header");
    assert.match(calls[0].init.body, /form-name=tool-exit-capture/);
    assert.match(calls[0].init.body, /email=founder%40example\.com/);
    assert.match(calls[0].init.body, /tool=shopify-seo-audit/);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "https://zidditechies.com/tool-exit-thanks.html");
  });
});

test("the existing brand-enquiry forms still forward unchanged", async () => {
  for (const path of ["/contact.html", "/thanks.html", "/free-store-audit.html"]) {
    await withStubbedFetch(async (calls) => {
      const res = await post(path, { email: "lead@example.com", name: "Lead" });
      assert.equal(calls.length, 1, `${path} should forward once`);
      assert.equal(calls[0].url, INTAKE, path);
      assert.match(calls[0].init.body, /form-name=brand-enquiry/, path);
      assert.equal(res.headers.get("location"), "https://zidditechies.com/thanks.html", path);
    });
  }
});

test("a honeypot hit is answered but never forwarded", async () => {
  for (const path of ["/contact.html", "/tool-exit-capture.html"]) {
    await withStubbedFetch(async (calls) => {
      const res = await post(path, { email: "bot@example.com", "bot-field": "i am a bot" });
      assert.equal(calls.length, 0, `${path} must not forward a honeypot hit`);
      assert.equal(res.status, 303);
    });
  }
});

test("GET requests and unknown paths fall through to the static assets", async () => {
  await withStubbedFetch(async (calls) => {
    for (const path of ["/services.html", "/tool-exit-capture.html"]) {
      const res = await worker.fetch(new Request("https://zidditechies.com" + path), ENV);
      assert.equal(await res.text(), "asset", path);
    }
    assert.equal(calls.length, 0, "no upstream form call on a GET");
  });
});

test("http and www are redirected to https apex in one hop", async () => {
  const res = await worker.fetch(
    new Request("http://www.zidditechies.com/tool-exit-capture.html"),
    ENV
  );
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("location"), "https://zidditechies.com/tool-exit-capture.html");
});

test("failed delivery returns 502 instead of pretending to succeed", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("nope", { status: 500 });
  try {
    const res = await post("/tool-exit-capture.html", { email: "x@y.com" });
    assert.equal(res.status, 502);
  } finally {
    globalThis.fetch = original;
  }
});

test("an intake rejection is a 502, never a redirect that claims success", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("unauthorized", { status: 401 });
  try {
    const res = await post("/contact.html", { email: "lead@example.com" });
    assert.equal(res.status, 502);
    assert.equal(res.headers.get("location"), null);
  } finally {
    globalThis.fetch = original;
  }
});

test("attribution fields posted by the capture card survive the hop", async () => {
  await withStubbedFetch(async (calls) => {
    await post("/tool-exit-capture.html", {
      email: "founder@example.com",
      tool: "feed-validator",
      source_page: "/tools/feed-validator?utm_source=newsletter",
      referrer: "https://www.google.com/",
    });
    const body = calls[0].init.body;
    assert.match(body, /tool=feed-validator/);
    assert.match(body, /source_page=%2Ftools%2Ffeed-validator%3Futm_source%3Dnewsletter/);
    assert.match(body, /referrer=https%3A%2F%2Fwww\.google\.com%2F/);
  });
});
