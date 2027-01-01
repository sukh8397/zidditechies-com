import test from 'node:test';
import assert from 'node:assert/strict';
import {googlebotRule, classifyAlias, buildLinkReport, compareSisterSitemap, containsCurrentContactLink, containsRetiredContact} from './audit-public-seo.mjs';

test('normalize the homepage URL, preserving link counts and self-link exclusion',()=>{
  const origin='https://zidditechies.in';
  const graph=buildLinkReport([
    {url:origin,links:[origin+'/',origin+'/services'],status:200,anchors:[]},
    {url:origin+'/services',links:[origin+'/',origin+'/services'],status:200,anchors:[]}
  ],origin);
  assert.deepEqual(graph.orphanSitemapPages,[]);
  assert.deepEqual(graph.nonSitemapTargets,[]);
  assert.deepEqual(graph.incomingSitemapLinks.find(x=>x.target===origin+'/').sources,[origin+'/services']);
  assert.deepEqual(graph.incomingSitemapLinks.find(x=>x.target===origin+'/services').sources,[origin+'/']);
});
test('distinguish sister-domain sitemap URLs from unsitemapped review candidates',()=>{
  const graph={sisterDomainTargets:[
    {target:'https://zidditechies.com/',sources:['https://zidditechies.in/']},
    {target:'https://zidditechies.com/services.html',sources:['https://zidditechies.in/services']},
    {target:'https://zidditechies.com/sign-in',sources:['https://zidditechies.in/']}
  ]};
  const result=compareSisterSitemap(graph,['https://zidditechies.com','https://zidditechies.com/services.html']);
  assert.equal(result.publishedTargets,2);
  assert.equal(result.reviewTargets[0].target,'https://zidditechies.com/sign-in');
});
test('require a genuine official phone or WhatsApp contact link',()=>{
  assert(containsCurrentContactLink('<a href="tel:+91 85678 75871">Call</a>'));
  assert(containsCurrentContactLink('<a href="https://wa.me/918567875871?text=hi">WhatsApp</a>'));
  assert(!containsCurrentContactLink('<a href="https://example.com/918567875871">Not a contact</a>'));
  assert(!containsCurrentContactLink('<script>const s=\'<a href="tel:+918567875871">Call</a>\'</script>'));
  assert(!containsCurrentContactLink('<!-- <a href="tel:+918567875871">Call</a> -->'));
});
test('flag the Ziddi Ladki-only number if it reappears on the Techies sites',()=>{
  const old=['98884','58818'];
  assert(containsRetiredContact(old.join('')));
  assert(containsRetiredContact(old.join('&nbsp;')));
  assert(containsRetiredContact(old.join('-')));
  assert(!containsRetiredContact('85678 75871'));
});

test('Googlebot crawl rules honor groups, comments, wildcards, anchors and allow ties',()=>{
  const origin='https://zidditechies.in';
  const robots='User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nDisallow: /private\nAllow: /private/public\nDisallow: /*.pdf$\nDisallow: /tie\nAllow: /tie\n\nUser-agent: Googlebot\nDisallow: /hidden # note\n';
  assert.equal(googlebotRule(robots,origin+'/services').allowed,true);
  assert.equal(googlebotRule(robots,origin+'/private/data').allowed,false);
  assert.equal(googlebotRule(robots,origin+'/private/public').allowed,true);
  assert.equal(googlebotRule(robots,origin+'/docs/a.pdf').allowed,false);
  assert.equal(googlebotRule(robots,origin+'/docs/a.pdf?view=1').allowed,true);
  assert.equal(googlebotRule(robots,origin+'/tie').allowed,true);
  assert.equal(googlebotRule(robots,origin+'/hidden').allowed,false);
  assert.equal(googlebotRule('User-agent: *\nDisallow: /',origin+'/').allowed,false);
  assert.equal(googlebotRule('User-agent: *\nDisallow:',origin+'/').allowed,true);
});
test('alias findings distinguish redirects, canonicals, missing aliases and conflicts',()=>{
  const expected='https://zidditechies.com/services.html', alternate='https://www.zidditechies.com/services.html';
  assert.equal(classifyAlias({status:200,finalUrl:expected,canonical:expected},expected),'redirected to preferred URL');
  assert.equal(classifyAlias({status:200,finalUrl:alternate,canonical:expected},expected),'canonical points to preferred URL');
  assert.equal(classifyAlias({status:404,finalUrl:alternate},expected),'not served');
  assert.equal(classifyAlias({status:200,finalUrl:alternate,canonical:alternate},expected),'review canonical or redirect');
});
