import { pathToFileURL } from 'node:url';

// Public crawl only. Never infer Google indexing or rankings from HTTP responses.
const domains = ['https://zidditechies.in', 'https://zidditechies.com'];
// Public-facing copy from the current commercial SEO batch. A missing marker is
// a release verification failure, not evidence of a Google indexing problem.
const releaseMarkers = {
  'https://zidditechies.in': {
    '/': ['Discuss Your Project', 'AI Automation & Agent Integration', 'Contact us for a tailored proposal.'],
    '/pricing': ['Service Plans'],
    '/services/ai-workflow-integration': ['What does a production AI automation handover include?'],
    '/services/custom-crm-development': ['How should managers measure CRM adoption?'],
    '/services/client-portal-development': ['What should we test before inviting clients?'],
  },
  'https://zidditechies.com': {
    '/case-studies/raja-products.html': ['Plan an FMCG brand management and packaging programme'],
    '/case-studies/daughters-of-the-ganges.html': ['Jewellery brand website and collection storytelling'],
    '/services.html': ['Choose how we work together.', 'Request a tailored proposal.'],
    '/case-studies/nirvaana-nook.html': ['Planning a website for an interior design or architecture practice?'],
    '/about.html': ['digital marketing and B2B lead generation'],
    '/': ['Manufacturing and FMCG brand management'],
    '/fmcg-brand-management.html': ['FMCG brand launch, packaging refresh and ongoing growth', 'Common questions from FMCG brand owners'],
    '/app-development.html': ['Client portal project requirements', 'B2B quotation workflow requirements', 'Distributor service CRM and after-sales software', 'ERP software requirements checklist'],
    '/digital-marketing.html': ['B2B lead generation planning brief'],
    '/insights/b2b-lead-generation-brief.html': ['Connect marketing performance to quotations'],
    '/insights/industrial-product-catalogue-checklist.html': ['Start with a product information inventory', 'Connect product pages to quotation requests'],
    '/manufacturing-branding.html': ['Industrial website, distributor and B2B lead generation requirements', 'Dealer support and after-sales service systems', 'ERP software requirements checklist'],
  },
};
export function missingReleaseMarkers(html, expected = []) {
  // Ignore scripts and styles: Next.js embeds application state in scripts.
  const visible = clean(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ')).toLowerCase();
  return expected.filter(marker=>!visible.includes(marker.toLowerCase()));
}

const clean = s => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const attrs = tag => Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g), m => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]]));
const tags = (html, tag) => [...html.matchAll(new RegExp('<' + tag + '\\b[^>]*>', 'gi'))].map(m => attrs(m[0]));

// Use only actual anchors in rendered HTML. Script state is excluded; no login,
// API, checkout or other unsitemapped endpoints are requested by this check.
export function extractLinkGraph(html, base) {
  const markup=html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<!--[\s\S]*?-->/g,' ');
  const anchors=new Set([...markup.matchAll(/<[a-z][\w:-]*\b[^>]*>/gi)].flatMap(m=>{
    const a=attrs(m[0]);return [a.id,a.name].filter(Boolean);
  }));
  const links=new Set();
  for(const a of tags(markup,'a')){
    if(!a.href)continue;
    try{
      const u=new URL(a.href.replace(/&amp;/g,'&').trim(),base);
      if(domains.includes(u.origin)&&!u.username&&!u.password&&['http:','https:'].includes(u.protocol)){
        // Query URLs are intentionally not crawled; record only the path and fragment.
        u.search='';links.add(u.href);
      }
    }catch{}
  }
  return {links:[...links],anchors:[...anchors]};
}
export function buildLinkReport(pages,origin){
  const known=new Map(pages.map(p=>[new URL(p.url).href,p]));
  const incoming=new Map([...known.keys()].map(url=>[url,new Set()]));
  const nonSitemap=new Map(), sisterLinks=new Map(), missingAnchors=new Map();
  let totalLinks=0;
  function add(map,key,source){if(!map.has(key))map.set(key,new Set());map.get(key).add(source);}
  const list=map=>[...map].map(([target,sources])=>({target,sourceCount:sources.size,sources:[...sources]})).sort((a,b)=>b.sourceCount-a.sourceCount||a.target.localeCompare(b.target));
  for(const p of pages)for(const href of p.links??[]){
    const u=new URL(href);const fragment=u.hash;u.hash='';const target=u.href;
    totalLinks++;
    if(u.origin!==origin){add(sisterLinks,target,p.url);continue;}
    if(!known.has(target)){add(nonSitemap,target,p.url);continue;}
    const source=new URL(p.url).href;
    if(source!==target)incoming.get(target).add(source);
    const dest=known.get(target);
    if(fragment&&dest.status===200&&Array.isArray(dest.anchors)){
      let id=fragment.slice(1);try{id=decodeURIComponent(id);}catch{}
      if(id&&!dest.anchors.includes(id))add(missingAnchors,href,p.url);
    }
  }
  return {totalLinks,orphanSitemapPages:[...incoming].filter(([url,sources])=>url!==new URL(origin).href&&!sources.size).map(([url])=>url),incomingSitemapLinks:list(incoming),nonSitemapTargets:list(nonSitemap),sisterDomainTargets:list(sisterLinks),missingHtmlFragmentTargets:list(missingAnchors),note:'A sitemap gap or missing initial HTML fragment is a review candidate, not automatically a broken link. No unsitemapped or authenticated routes were fetched.'};
}

// The former company number is checked in both compact and formatted forms.
const retiredContactDigits = ['98884', '58818'].join('');
const retiredContactPattern = new RegExp([...retiredContactDigits].join('[\\s().-]*'));
export function containsRetiredContact(html) {
  return retiredContactPattern.test(html.replace(/&nbsp;|&#160;|&#xA0;/gi,' '));
}
// Verify actual contact actions, not an incidental number in embedded state.
export function containsCurrentContactLink(html) {
  const markup=html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<!--[\s\S]*?-->/g,' ');
  return tags(markup,'a').some(({href})=>{
    if(!href)return false;
    if(/^tel:/i.test(href))return href.slice(4).replace(/[\s().+-]/g,'')==='918567875871';
    try{const u=new URL(href);return u.protocol==='https:'&&u.hostname==='wa.me'&&u.pathname==='/918567875871';}catch{return false;}
  });
}
// Review links between the two domains' public sitemaps without probing gated pages.
export function compareSisterSitemap(linkGraph, sisterUrls) {
  const published=new Set(sisterUrls.map(url=>new URL(url).href));
  const targets=linkGraph.sisterDomainTargets;
  return {publishedTargets:targets.filter(x=>published.has(new URL(x.target).href)).length,
    reviewTargets:targets.filter(x=>!published.has(new URL(x.target).href)),
    note:'Targets absent from a sitemap may be intentional sign-in, noindex or other public utility pages. This does not test their HTTP status.'};
}
export function parseHtml(html, url, headers = '') {
  const meta = tags(html, 'meta');
  const canon = tags(html, 'link').filter(x => x.rel?.toLowerCase().split(/\s+/).includes('canonical'));
  const title = clean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const description = meta.find(x => x.name?.toLowerCase() === 'description')?.content ?? '';
  const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => clean(m[1]));
  const noindex = /\bnoindex\b/i.test(headers + ' ' + meta.filter(x => /^(robots|googlebot)$/i.test(x.name ?? '')).map(x=>x.content).join(' '));
  let canonical = null;
  try { if (canon[0]?.href) canonical = new URL(canon[0].href, url).href; } catch {}
  return {title, description, h1, canonical, canonicalCount: canon.length, noindex};
}
async function get(url, timeout = 20000) {
  return fetch(url, {redirect:'follow', signal:AbortSignal.timeout(timeout), headers:{'User-Agent':'ZiddiTechies-Public-SEO-Audit/1.0'}});
}
function sitemapUrls(xml) {
  return [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map(m => clean(m[1]));
}
// Inspect the current flat sitemap without silently dropping malformed or
// duplicate entries. Only same-origin, credential-free canonical URLs are crawled.
export function inspectSitemap(xml, origin) {
  const urls=[], seen=new Set(), issues=[];
  const entries=sitemapUrls(xml);
  for(const [i,entry] of entries.entries()){
    let u;
    try { u=new URL(entry); } catch { issues.push({entry:i+1,reason:'Invalid absolute URL'});continue; }
    if(u.origin!==origin||u.username||u.password||u.hash){
      issues.push({entry:i+1,reason:'Non-canonical or foreign sitemap URL'});continue;
    }
    if(seen.has(u.href)){issues.push({entry:i+1,reason:'Duplicate sitemap URL'});continue;}
    seen.add(u.href);urls.push(u.href);
  }
  return {urls,issues};
}

// Validate JSON syntax and top-level shape, not Google rich-result eligibility.
export function inspectJsonLd(html) {
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(m=>attrs(m[1]).type?.trim().toLowerCase()==='application/ld+json');
  const invalid=[];
  for(const [i,script] of scripts.entries()){
    try{
      const value=JSON.parse(script[2].trim());
      if(!value||typeof value!=='object'||(Array.isArray(value)&&(!value.length||value.some(v=>!v||typeof v!=='object'||Array.isArray(v)))))invalid.push(i+1);
    } catch { invalid.push(i+1); }
  }
  return {count:scripts.length,invalid};
}
async function pool(items, n, task) {
  const out = new Array(items.length); let cursor = 0;
  await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(cursor<items.length){const i=cursor++;out[i]=await task(items[i]);}})); return out;
}
function sameUrl(a,b){try{return new URL(a).href===new URL(b).href;}catch{return false;}}

/** Evaluate Googlebot rules for the ASCII public sitemap paths. */
export function googlebotRule(robotsText,url){
  const groups=[];let group=null;
  for(const raw of robotsText.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const m=raw.split('#',1)[0].trim().match(/^([^:]+):\s*(.*)$/);
    if(!m)continue;
    const key=m[1].trim().toLowerCase(),value=m[2].trim();
    if(key==='user-agent'){
      if(!group||group.hasDirective){group={agents:[],rules:[],hasDirective:false};groups.push(group);}
      if(value)group.agents.push(value.toLowerCase());
    }else if(group&&(key==='allow'||key==='disallow')){
      group.hasDirective=true;
      if(value.startsWith('/'))group.rules.push({kind:key,pattern:value});
    }
  }
  const specific=groups.filter(g=>g.agents.includes('googlebot'));
  const selected=specific.length?specific:groups.filter(g=>g.agents.includes('*'));
  const u=new URL(url),path=u.pathname+u.search;
  const rules=selected.flatMap(g=>g.rules).filter(rule=>{
    const end=rule.pattern.endsWith('$'),body=end?rule.pattern.slice(0,-1):rule.pattern;
    const regex=body.split('*').map(s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')).join('.*');
    return new RegExp('^'+regex+(end?'$':'')).test(path);
  }).sort((a,b)=>b.pattern.length-a.pattern.length||Number(b.kind==='allow')-Number(a.kind==='allow'));
  const rule=rules[0]??null;
  return {allowed:!rule||rule.kind==='allow',rule};
}
export function classifyAlias({status,finalUrl,canonical,noindex},expected){
  if([404,410].includes(status))return 'not served';
  if(status!==200)return 'review HTTP result';
  if(noindex)return 'noindex variant';
  if(!sameUrl(canonical,expected))return 'review canonical or redirect';
  if(sameUrl(finalUrl,expected))return 'redirected to preferred URL';
  return 'canonical points to preferred URL';
}
async function auditPublicAliases(origin){
  const host=new URL(origin).hostname,com=host.endsWith('.com');
  const primary=com?'/services.html':'/services';
  const variants=[
    ['http://'+host+'/',origin+'/'],
    ['https://www.'+host+'/',origin+'/'],
    ['https://www.'+host+primary,origin+primary],
    [origin+(com?'/services':'/services/'),origin+primary],
    [origin+(com?'/index.html':'/pages/services'),origin+(com?'/':primary)],
    [origin+(com?'/insights/index.html':'/pages/contact'),origin+(com?'/insights/':'/contact')],
  ];
  if(com)variants.push([origin+'/insights',origin+'/insights/'],[origin+'/ai-lab',origin+'/ai-lab.html'],[origin+'/ai-lab/',origin+'/ai-lab.html']);
  if(!com)variants.push(
    [origin+'/a/shop/',origin+'/'],
    [origin+'/a/shop/collections/frontpage',origin+'/services'],
    [origin+'/a/shop/products/store-starter-shopify-store-management-plan',origin+'/pricing'],
    [origin+'/pages/digital-products',origin+'/resources']
  );
  return pool(variants,3,async ([url,expected])=>{
    try{
      const first=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'User-Agent':'ZiddiTechies-Public-SEO-Audit/1.0'}});
      const r=await get(url,15000);
      const html=r.headers.get('content-type')?.includes('text/html')?await r.text():'';
      const parsed=parseHtml(html,r.url,r.headers.get('x-robots-tag')??'');
      const row={url,expected,firstStatus:first.status,firstLocation:first.headers.get('location'),status:r.status,finalUrl:r.url,canonical:parsed.canonical,noindex:parsed.noindex};
      return {...row,result:classifyAlias(row,expected)};
    }catch(e){return {url,expected,result:'review fetch result',error:e.name};}
  });
}

// Public portfolio image URLs retired from the sites; do not infer search-index removal.
async function auditRetiredPublicAssets(origin) {
  const paths=origin.endsWith('.com')?
    ['app-home-720.webp','app-home.webp','app-search.webp','before-search-flow.webp','app-results.webp','app-search.png','app-results.png'].map(name=>'/assets/img/cobb-italy/'+name):
    ['/cobb-italy/app-home-720.webp','/cobb-italy/app-search.png'];
  return pool(paths,3,async path=>{
    try {
      const r=await get(origin+path,15000);
      const status=r.status;
      await r.body?.cancel();
      return {url:origin+path,status,unavailable:status===404||status===410};
    } catch(e) {return {url:origin+path,unavailable:false,error:e.name};}
  });
}

export async function crawl(origin, {verifyRelease=false} = {}) {
  const [robots, sitemap] = await Promise.all([get(origin+'/robots.txt'),get(origin+'/sitemap.xml')]);
  const robotText = await robots.text();
  if(!sitemap.ok) throw Error('Sitemap HTTP '+sitemap.status);
  const {urls,issues:sitemapIssues}=inspectSitemap(await sitemap.text(),origin);
  if (!urls.length) throw Error('No same-origin sitemap URLs found; sitemap index or empty sitemap needs review');
  const robotsBlockedSitemapUrls=urls.flatMap(url=>{const match=googlebotRule(robotText,url);return match.allowed?[]:[{url,rule:match.rule}];});
  const [publicAliasReview,retiredPublicAssets]=await Promise.all([auditPublicAliases(origin),auditRetiredPublicAssets(origin)]);
  const pages=await pool(urls,4,async url=>{try{
    const r=await get(url);
    const html=await r.text();
    const page={url, status:r.status, finalUrl:r.url, ...parseHtml(html,r.url,r.headers.get('x-robots-tag')??''), ...extractLinkGraph(html,r.url),jsonLd:inspectJsonLd(html)};
    if(verifyRelease)page.missingReleaseMarkers=missingReleaseMarkers(html,releaseMarkers[origin]?.[new URL(url).pathname]??[]);
    const requiresContact=['/','/contact','/contact.html'].includes(new URL(url).pathname);
    page.issues = [hasPublishedServiceRate(html,url)&&'Public service rate exposed',containsRetiredContact(html)&&'Discontinued contact number',requiresContact&&!containsCurrentContactLink(html)&&'Missing official contact link',!r.ok&&'HTTP error',!sameUrl(url,r.url)&&'Redirect',!page.title&&'Missing title',!page.description&&'Missing description',page.h1.length!==1&&'H1 count',page.h1.some(x=>!x)&&'Empty H1',page.canonicalCount!==1&&'Canonical count',!sameUrl(url,page.canonical)&&'Canonical mismatch',page.noindex&&'Noindex',page.jsonLd.invalid.length&&'Invalid JSON-LD',page.missingReleaseMarkers?.length&&'Expected release copy missing'].filter(Boolean);
    return page;
  }catch(e){return {url,issues:['Fetch error'],error:e.name};}});
  const groups=new Map(), descriptions=new Map();
  for(const p of pages) if(p.title){const title=p.title.toLowerCase();groups.set(title,[...(groups.get(title)??[]),p.url]);}
  for(const p of pages)if(p.description){const desc=p.description.toLowerCase().trim();descriptions.set(desc,[...(descriptions.get(desc)??[]),p.url]);}
  const missingReleaseUrls=verifyRelease?Object.keys(releaseMarkers[origin]??{}).map(path=>origin+path).filter(url=>!urls.some(u=>sameUrl(u,url))):[];
  const linkGraph=buildLinkReport(pages,origin);
  const sisterOrigin=domains.find(d=>d!==origin);
  let sisterSitemapReview;
  try{const response=await get(sisterOrigin+'/sitemap.xml');if(!response.ok)throw Error('Sister sitemap HTTP '+response.status);const siblingUrls=sitemapUrls(await response.text()).filter(u=>{try{return new URL(u).origin===sisterOrigin;}catch{return false;}});if(!siblingUrls.length)throw Error('No sister sitemap URLs');sisterSitemapReview=compareSisterSitemap(linkGraph,siblingUrls);}catch(e){sisterSitemapReview={error:e.message};}
  return {origin,robotsStatus:robots.status,robotsSitemapDeclared:robotText.includes(origin+'/sitemap.xml'),sitemapCount:urls.length,sitemapIssues,robotsBlockedSitemapUrls,publicAliasReview,retiredPublicAssets,issueCount:pages.filter(p=>p.issues.length).length,duplicateTitles:[...groups.values()].filter(x=>x.length>1),duplicateDescriptions:[...descriptions.values()].filter(x=>x.length>1),missingReleaseUrls,linkGraph,sisterSitemapReview,pages:pages.map(({links,anchors,...page})=>page)};
}
// Detect published service rates, not educational examples or user-input calculators.
export function hasPublishedServiceRate(html, url) {
  const path = new URL(url).pathname;
  const decoded = html.replace(/&#(?:0*8377|x0*20b9);|\\u20b9/gi, '₹')
    .replace(/&#(?:0*36|x0*24);|&dollar;|\\u0024/gi, '$')
    .replace(/&#(?:0*8364|x0*20ac);|&euro;|\\u20ac/gi, '€')
    .replace(/&#(?:0*163|x0*a3);|&pound;|\\u00a3/gi, '£')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ');
  if (/\bdata-(?:price-inr|price-usd|inr-price|usd-price|price-eur|price-gbp)\s*=|"priceRange"\s*:\s*"[^"]*\d/i.test(decoded)) return true;
  if (/^\/(?:tools|resources)(?:\/|$)/.test(path)) return false;
  const visible = decoded.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g,' ').replace(/<[^>]*>/g, ' ');
  return /(?:[₹$€£]|\b(?:Rs\.?|INR|USD|EUR|GBP)\s*)\s*\d[\d,.]*|\b\d[\d,.]*\s*(?:INR|USD|EUR|GBP)\b/i.test(visible);
}

export function parsePageSpeed(data) {
  const l=data.lighthouseResult;
  if (!l || l.runtimeError) return {error:l?.runtimeError?.code ?? 'Missing Lighthouse result'};
  const metric=id=>l.audits?.[id]?.numericValue??null;
  return {lab:{performanceScore:l.categories?.performance?.score??null,lcpMs:metric('largest-contentful-paint'),cls:metric('cumulative-layout-shift'),tbtMs:metric('total-blocking-time'),fcpMs:metric('first-contentful-paint')},urlFieldDataAvailable:!!data.loadingExperience?.metrics,originFieldDataAvailable:!!data.originLoadingExperience?.metrics,note:'Lab data only; TBT is not INP. Use Search Console or CrUX for field Core Web Vitals.'};
}
async function pageSpeed(url,strategy) {
  const p=new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  p.searchParams.set('url',url);p.searchParams.set('strategy',strategy);p.searchParams.set('category','performance');
  if(process.env.PAGESPEED_API_KEY)p.searchParams.set('key',process.env.PAGESPEED_API_KEY);
  try{const r=await get(p,90000);if(!r.ok)return {url,strategy,error:'PageSpeed HTTP '+r.status};return {url,strategy,...parsePageSpeed(await r.json())};}catch(e){return {url,strategy,error:e.name};}
}
async function main(){
  const args=process.argv.slice(2); const only=args.find(a=>a.startsWith('--domain='));
  const selected=only?domains.filter(d=>d==='https://'+only.slice(9)):domains;
  if(!selected.length)throw Error('Use --domain=zidditechies.in or --domain=zidditechies.com');
  const report={generatedAt:new Date().toISOString(),crawl:[],pageSpeed:[]};
  for(const origin of selected){try{report.crawl.push(await crawl(origin,{verifyRelease:args.includes('--verify-release')}));}catch(e){report.crawl.push({origin,error:e.message});}}
  if(args.includes('--pagespeed')){
    const priority={'https://zidditechies.in':['/','/services','/services/ai-workflow-integration','/services/custom-crm-development','/services/client-portal-development'],'https://zidditechies.com':['/','/services.html','/ai-automation.html','/brand-management-retainer.html','/app-development.html']};
    const jobs=report.crawl.flatMap(site=>site.pages?.filter(p=>p.status===200&&priority[site.origin].some(path=>sameUrl(site.origin+path,p.url))).flatMap(p=>['mobile','desktop'].map(strategy=>[p.url,strategy]))??[]);
    report.pageSpeed=await pool(jobs,2,([url,strategy])=>pageSpeed(url,strategy));
  }
  console.log(JSON.stringify(report,null,2));
  if(report.crawl.some(s=>s.error||s.robotsStatus!==200||!s.robotsSitemapDeclared||s.robotsBlockedSitemapUrls?.length||s.retiredPublicAssets?.some(a=>!a.unavailable)||s.issueCount||s.sitemapIssues?.length||s.duplicateTitles?.length||s.duplicateDescriptions?.length||s.missingReleaseUrls?.length)||report.pageSpeed.some(p=>p.error))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
