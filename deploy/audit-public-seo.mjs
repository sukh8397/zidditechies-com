import { pathToFileURL } from 'node:url';

// Public crawl only. Never infer Google indexing or rankings from HTTP responses.
const domains = ['https://zidditechies.in', 'https://zidditechies.com'];
const clean = s => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const attrs = tag => Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g), m => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]]));
const tags = (html, tag) => [...html.matchAll(new RegExp('<' + tag + '\\b[^>]*>', 'gi'))].map(m => attrs(m[0]));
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
async function pool(items, n, task) {
  const out = new Array(items.length); let cursor = 0;
  await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(cursor<items.length){const i=cursor++;out[i]=await task(items[i]);}})); return out;
}
function sameUrl(a,b){try{return new URL(a).href===new URL(b).href;}catch{return false;}}
export async function crawl(origin) {
  const [robots, sitemap] = await Promise.all([get(origin+'/robots.txt'),get(origin+'/sitemap.xml')]);
  const robotText = await robots.text();
  if(!sitemap.ok) throw Error('Sitemap HTTP '+sitemap.status);
  const urls = [...new Set(sitemapUrls(await sitemap.text()))].filter(u=>{try{return new URL(u).origin === origin;}catch{return false;}});
  if (!urls.length) throw Error('No same-origin sitemap URLs found; sitemap index or empty sitemap needs review');
  const pages=await pool(urls,4,async url=>{try{
    const r=await get(url);
    const page={url, status:r.status, finalUrl:r.url, ...parseHtml(await r.text(),r.url,r.headers.get('x-robots-tag')??'')};
    page.issues = [!r.ok&&'HTTP error',!sameUrl(url,r.url)&&'Redirect',!page.title&&'Missing title',!page.description&&'Missing description',page.h1.length!==1&&'H1 count',page.h1.some(x=>!x)&&'Empty H1',page.canonicalCount!==1&&'Canonical count',!sameUrl(url,page.canonical)&&'Canonical mismatch',page.noindex&&'Noindex'].filter(Boolean);
    return page;
  }catch(e){return {url,issues:['Fetch error'],error:e.name};}});
  const groups=new Map();
  for(const p of pages) if(p.title){const title=p.title.toLowerCase();groups.set(title,[...(groups.get(title)??[]),p.url]);}
  return {origin,robotsStatus:robots.status,robotsSitemapDeclared:robotText.includes(origin+'/sitemap.xml'),sitemapCount:urls.length,issueCount:pages.filter(p=>p.issues.length).length,duplicateTitles:[...groups.values()].filter(x=>x.length>1),pages};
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
  for(const origin of selected){try{report.crawl.push(await crawl(origin));}catch(e){report.crawl.push({origin,error:e.message});}}
  if(args.includes('--pagespeed')){
    const priority={'https://zidditechies.in':['/','/services','/services/ai-workflow-integration','/services/custom-crm-development','/services/client-portal-development'],'https://zidditechies.com':['/','/services.html','/ai-automation.html','/brand-management-retainer.html','/app-development.html']};
    const jobs=report.crawl.flatMap(site=>site.pages?.filter(p=>p.status===200&&priority[site.origin].some(path=>sameUrl(site.origin+path,p.url))).flatMap(p=>['mobile','desktop'].map(strategy=>[p.url,strategy]))??[]);
    report.pageSpeed=await pool(jobs,2,([url,strategy])=>pageSpeed(url,strategy));
  }
  console.log(JSON.stringify(report,null,2));
  if(report.crawl.some(s=>s.error||s.robotsStatus!==200||!s.robotsSitemapDeclared||s.issueCount||s.duplicateTitles?.length)||report.pageSpeed.some(p=>p.error))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
