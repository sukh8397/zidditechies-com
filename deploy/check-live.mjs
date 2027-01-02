// Run after a deployment: node deploy/check-live.mjs
// This is an independent public HTTP smoke test; it does not need credentials.
const primary = "https://zidditechies.com";
const expected = ["/","/services.html","/ai-automation.html","/brand-management-retainer.html","/app-development.html","/insights/ai-automation-business-case.html","/insights/brand-management-retainer-brief.html"];
const failures=[];
const expectedHash = process.argv.slice(2).find(arg=>arg.startsWith("--expected-hash="))?.slice("--expected-hash=".length);
if(expectedHash!==undefined&&!/^[a-f0-9]{64}$/.test(expectedHash))throw Error("Expected a 64-character SHA-256 hash");
async function get(url, options={}) {
  return fetch(url,{...options,signal:AbortSignal.timeout(15000)});
}
async function checkPage(url) {
  try {
    const response=await get(url,{redirect:"manual"});
    if(response.status!==200) throw Error("HTTP "+response.status);
    const html=await response.text();
    const canonical=html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
    if(canonical!==url) throw Error("canonical "+canonical);
    if(/\bnoindex\b/i.test(response.headers.get("x-robots-tag")||"")||/<meta\s+name="robots"[^>]*content="[^"]*noindex/i.test(html)) throw Error("noindex");
    console.log("PASS",url);
  }catch(error){failures.push(url+": "+error.message);}
}
let locations=[];
try {
  const response=await get(primary+"/sitemap.xml");
  if(!response.ok) throw Error("HTTP "+response.status);
  locations=Array.from((await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1].trim());
  if(!locations.length||new Set(locations).size!==locations.length) throw Error("empty or duplicate sitemap");
  for(const p of expected) if(!locations.includes(primary+p)) failures.push("Missing priority page: "+p);
  if(locations.some(url=>new URL(url).origin!==primary)) throw Error("unexpected sitemap origin");
  for(let i=0;i<locations.length;i+=4) await Promise.all(locations.slice(i,i+4).map(checkPage));
}catch(error){failures.push("Sitemap: "+error.message);}
try {
  const response=await get(primary+"/site-version.json");
  if(!response.ok) throw Error("HTTP "+response.status);
  const version=await response.json();
  if(version.sitemapCount!==locations.length||!(/^[a-f0-9]{64}$/.test(version.contentHash))) throw Error("invalid or inconsistent release marker");
  if(expectedHash&&version.contentHash!==expectedHash)throw Error("Live release does not match expected build hash");
  console.log("Live release:",version,expectedHash?"(expected hash verified)":"(hash not compared to repository build)");
}catch(error){failures.push("Release marker: "+error.message);}
for(const [from,to] of [["/ai-lab","/ai-lab.html"],["/ai-lab/","/ai-lab.html"],["/index.html","/"],["/insights/index.html","/insights/"],["/ai-automation","/ai-automation.html"],["/brand-management-retainer/","/brand-management-retainer.html"]]){
  try {const response=await get(primary+from,{redirect:"manual"});if(response.status!==301||new URL(response.headers.get("location")||"",primary).href!==primary+to) throw Error("unexpected redirect "+response.status);console.log("PASS",from,"->",to);}catch(error){failures.push(from+": "+error.message);}
}
if(failures.length){console.error(failures.join("\n"));process.exitCode=1;}else console.log("PASS: live sitemap, canonical URLs, release marker and redirects.");
