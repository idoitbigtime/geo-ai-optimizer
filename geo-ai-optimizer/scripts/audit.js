/*
 * geo-ai-optimizer :: audit.js  (v2)
 * Read-only GEO audit. Run it in the browser tab of the audited site (home page open),
 * through the browser's JavaScript tool. It only sends GET requests to the same origin.
 * It returns one JSON string. Nothing on the site is changed.
 *
 * Options: edit CFG below before running.
 *   maxPages   - how many sampled pages to audit besides the home page (keep <= 8)
 *   extraUrls  - same-origin URLs that must be audited (key pages from the site profile)
 *   part       - 'all' | 'base' (robots, llms, sitemap, home only) | 'pages' (sampled pages only)
 */
(async () => {
  const CFG = { timeoutMs: 8000, maxPages: 8, extraUrls: [], part: 'all' };

  const origin = location.origin;
  const abs = (p) => (/^https?:\/\//i.test(p) ? p : origin + p);

  const get = async (p) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), CFG.timeoutMs);
    try {
      const r = await fetch(abs(p), { redirect: 'follow', signal: ctl.signal, credentials: 'omit' });
      const text = await r.text();
      return {
        status: r.status, ok: r.ok, url: r.url, redirected: r.redirected, text,
        contentType: r.headers.get('content-type') || '',
        xRobotsTag: r.headers.get('x-robots-tag') || ''
      };
    } catch (e) {
      return { status: 0, ok: false, url: abs(p), text: '', contentType: '', xRobotsTag: '', error: String(e) };
    } finally { clearTimeout(timer); }
  };

  /* GEO-HELPERS-START (pure functions, tested separately) */
  const parseRobots = (text) => {
    const groups = []; const sitemaps = []; let cur = null; let lastWasAgent = false;
    String(text || '').split(/\r?\n/).forEach((raw) => {
      const line = raw.split('#')[0].trim(); if (!line) return;
      const i = line.indexOf(':'); if (i < 0) return;
      const key = line.slice(0, i).trim().toLowerCase(); const val = line.slice(i + 1).trim();
      if (key === 'sitemap') { sitemaps.push(val); return; }
      if (key === 'user-agent') {
        if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
        cur.agents.push(val.toLowerCase()); lastWasAgent = true; return;
      }
      if ((key === 'allow' || key === 'disallow') && cur) { cur.rules.push({ key, val }); }
      lastWasAgent = false;
    });
    return { groups, sitemaps };
  };
  const ruleMatches = (pattern, path) => {
    if (!pattern) return false; // empty Disallow means "allow everything"
    const anchored = pattern.endsWith('$');
    const body = (anchored ? pattern.slice(0, -1) : pattern)
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp('^' + body + (anchored ? '$' : '')).test(path);
  };
  // Verdict for one bot and one path: longest matching rule wins, Allow wins a tie.
  const robotsVerdict = (parsed, bot, path) => {
    const name = bot.toLowerCase();
    let scope = 'specific';
    let gs = parsed.groups.filter((g) => g.agents.includes(name));
    if (!gs.length) { gs = parsed.groups.filter((g) => g.agents.includes('*')); scope = gs.length ? '*' : 'none'; }
    const rules = gs.flatMap((g) => g.rules).filter((r) => ruleMatches(r.val, path));
    if (!rules.length) return { verdict: 'allowed', matchedGroup: scope, rule: null };
    rules.sort((a, b) => b.val.length - a.val.length || (a.key === 'allow' ? -1 : 1));
    const top = rules[0];
    return { verdict: top.key === 'disallow' ? 'BLOCKED' : 'allowed', matchedGroup: scope, rule: top.key + ': ' + top.val };
  };
  const words = (t) => (String(t || '').trim().match(/\S+/g) || []).length;
  const normUrl = (u) => { try { const x = new URL(u, origin); return (x.origin + x.pathname).replace(/\/+$/, '').toLowerCase(); } catch (e) { return String(u || ''); } };
  /* GEO-HELPERS-END */

  const BOTS = {
    search: ['Googlebot', 'bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User', 'Claude-SearchBot', 'Claude-User', 'Applebot'],
    training: ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Meta-ExternalAgent']
  };
  const qRe = /\?|^(איך|מה|למה|מדוע|כמה|מתי|האם|מי|איפה|היכן|איזה|איזו|אילו|how|what|why|when|which|who|where|can|does|do|is|are|should)(\s|$)/i;
  const NOISE = 'script,style,noscript,template,svg,nav,header,footer,aside,form,[class*="cookie" i],[id*="cookie" i],[class*="consent" i],[id*="consent" i],[class*="popup" i],[role="dialog"]';

  const detectStack = (html) => ({
    wordpress: /wp-content|wp-includes/i.test(html),
    shopify: /cdn\.shopify\.com/i.test(html),
    wix: /static\.wixstatic\.com|wix-code/i.test(html),
    seoPlugins: [
      /<!--[^>]*Yoast SEO/i.test(html) && 'yoast',
      (/<!--[^>]*Rank Math/i.test(html) || /rank-math-schema/i.test(html)) && 'rank-math',
      /<!--[^>]*All in One SEO/i.test(html) && 'aioseo',
      /<!--[^>]*SEOPress/i.test(html) && 'seopress'
    ].filter(Boolean),
    pageBuilder: [
      /elementor-/i.test(html) && 'elementor',
      /et_pb_/i.test(html) && 'divi',
      /vc_row|wpb_/i.test(html) && 'wpbakery',
      /fl-builder/i.test(html) && 'beaver',
      /brxe-|bricks-/i.test(html) && 'bricks'
    ].filter(Boolean),
    analytics: {
      ga4: (html.match(/G-[A-Z0-9]{6,12}/) || [null])[0],
      gtm: (html.match(/GTM-[A-Z0-9]{4,10}/) || [null])[0]
    }
  });

  const summarizeJsonLd = (doc) => {
    const scripts = [...doc.querySelectorAll('script[type="application/ld+json"]')];
    let parseErrors = 0; const entities = [];
    const visit = (o) => {
      if (Array.isArray(o)) { o.forEach(visit); return; }
      if (!o || typeof o !== 'object') return;
      if (o['@type']) {
        const author = o.author ? [].concat(o.author)[0] : null;
        entities.push({
          type: [].concat(o['@type']).join('/'),
          id: typeof o['@id'] === 'string' ? o['@id'].slice(0, 120) : null,
          name: typeof o.name === 'string' ? o.name.slice(0, 80) : null,
          alternateName: !!o.alternateName, logo: !!o.logo, url: !!o.url,
          telephone: !!o.telephone, address: !!o.address, geo: !!o.geo,
          openingHours: !!(o.openingHours || o.openingHoursSpecification),
          sameAs: o.sameAs ? [].concat(o.sameAs).slice(0, 12) : [],
          author: author ? (typeof author === 'object' ? ([].concat(author['@type'] || 'ref').join('/')) : 'string') : null,
          datePublished: o.datePublished || null, dateModified: o.dateModified || null,
          offers: !!o.offers, aggregateRating: !!o.aggregateRating,
          faqItems: Array.isArray(o.mainEntity) ? o.mainEntity.length : 0
        });
      }
      Object.values(o).forEach(visit);
    };
    scripts.forEach((s) => { try { visit(JSON.parse(s.textContent)); } catch (e) { parseErrors++; } });
    // keep only the fields that carry information, to keep the output small
    const compact = entities.map((e) => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== null && v !== false && v !== 0 && !(Array.isArray(v) && !v.length))));
    return { blocks: scripts.length, parseErrors, types: [...new Set(entities.map((e) => e.type))], entities: compact.slice(0, 25) };
  };

  const pageAudit = async (url) => {
    const r = await get(url);
    if (!r.text) return { url, status: r.status, error: r.error || 'empty response' };
    const doc = new DOMParser().parseFromString(r.text, 'text/html');
    const metaRobots = (doc.querySelector('meta[name="robots" i]')?.getAttribute('content') || '').toLowerCase();
    const canonical = doc.querySelector('link[rel="canonical" i]')?.getAttribute('href') || null;
    const jsonld = summarizeJsonLd(doc);
    const body = doc.body ? doc.body.cloneNode(true) : doc.createElement('body');
    body.querySelectorAll(NOISE).forEach((n) => n.remove());
    const main = body.querySelector('main article, article, main, .entry-content, [role="main"]') || body;
    const paras = [...main.querySelectorAll('p')].map((p) => p.textContent.replace(/\s+/g, ' ').trim()).filter((t) => words(t) > 8);
    const heads = [...main.querySelectorAll('h2,h3')].map((h) => h.textContent.trim()).filter(Boolean);
    const timeEl = doc.querySelector('time[datetime]');
    return {
      url, status: r.status, finalUrl: r.url !== abs(url) ? r.url : undefined,
      index: {
        metaRobots: metaRobots || null, xRobotsTag: r.xRobotsTag || null,
        noindex: /noindex|none/.test(metaRobots) || /noindex|none/i.test(r.xRobotsTag),
        canonical, canonicalIsSelf: canonical ? normUrl(canonical) === normUrl(r.url) : null
      },
      lang: { htmlLang: doc.documentElement.getAttribute('lang'), dir: doc.documentElement.getAttribute('dir') || doc.body?.getAttribute('dir') || null,
        hreflang: [...doc.querySelectorAll('link[rel="alternate" i][hreflang]')].map((l) => l.getAttribute('hreflang')).slice(0, 12) },
      title: (doc.title || '').slice(0, 120), h1: doc.querySelector('h1')?.textContent.trim().slice(0, 120) || null,
      jsonld,
      content: {
        rawWords: words(main.textContent),
        firstParagraph: (paras[0] || '').slice(0, 350), firstParagraphWords: words(paras[0]),
        headings: heads.length, questionHeadings: heads.filter((h) => qRe.test(h)).length,
        lists: main.querySelectorAll('ul,ol').length, tables: main.querySelectorAll('table').length
      },
      eeat: {
        authorLink: !!doc.querySelector('a[rel~="author"], .author a, .byline a, [class*="author" i] a'),
        visibleDate: timeEl ? timeEl.getAttribute('datetime') : null
      },
      stack: detectStack(r.text),
      msvalidate: !!doc.querySelector('meta[name="msvalidate.01" i]'),
      _doc: doc
    };
  };
  const strip = (p) => { if (p) delete p._doc; return p; };

  const out = { tool: 'geo-ai-optimizer audit v2', auditedAt: new Date().toISOString(), origin, part: CFG.part };

  /* ---------- base: robots, llms, sitemap, home, live-DOM comparison ---------- */
  let sampleUrls = [];
  const robots = await get('/robots.txt');
  const robotsIsText = robots.status === 200 && !/^\s*<(!doctype|html)/i.test(robots.text);
  const parsed = parseRobots(robotsIsText ? robots.text : '');

  let sm = { status: 0, text: '' }; let smUrl = null;
  for (const cand of ['/sitemap_index.xml', '/sitemap.xml', '/wp-sitemap.xml', ...parsed.sitemaps]) {
    const r = await get(cand);
    if (r.status === 200 && /<(urlset|sitemapindex)/i.test(r.text)) { sm = r; smUrl = r.url; break; }
  }
  const locs = [...sm.text.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/g)].map((m) => m[1].trim());
  const isIndex = /<sitemapindex/i.test(sm.text);
  if (isIndex) {
    const preferred = locs.filter((u) => /(page|post|product|service)/i.test(u));
    const children = (preferred.length ? preferred : locs).slice(0, 4);
    const fetched = await Promise.all(children.map((c) => get(c)));
    fetched.forEach((c) => {
      const urls = [...c.text.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/g)].map((m) => m[1].trim()).filter((u) => !/\.(jpe?g|png|webp|gif|svg|xml|pdf)(\?|$)/i.test(u));
      sampleUrls.push(...urls.slice(0, 3));
    });
  } else { sampleUrls = locs.filter((u) => !/\.(jpe?g|png|webp|gif|svg|pdf)(\?|$)/i.test(u)).slice(0, CFG.maxPages); }

  const home = await pageAudit(origin + '/');
  const homeLinks = home._doc ? [...home._doc.querySelectorAll('a[href]')].map((a) => {
    let h = ''; try { h = new URL(a.getAttribute('href'), origin).href; } catch (e) { /* skip */ }
    return { t: a.textContent.trim(), h };
  }).filter((l) => l.h.startsWith(origin)) : [];
  const find = (re) => homeLinks.find((l) => re.test(l.t + ' ' + decodeURIComponent(l.h)))?.h || null;
  const aboutUrl = find(/אודות|עלינו|מי אנחנו|הסיפור שלנו|about/i);
  const contactUrl = find(/צור קשר|צרו קשר|יצירת קשר|contact/i);

  if (CFG.part !== 'pages') {
    const botStatus = {};
    [...BOTS.search, ...BOTS.training].forEach((b) => { botStatus[b] = robotsVerdict(parsed, b, '/'); });
    out.robots = {
      status: robots.status,
      state: robots.status === 200 ? (robotsIsText ? 'parsed' : 'not-a-robots-file (HTML returned)') : robots.status === 404 ? 'missing (everything allowed)' : 'unknown (could not fetch - do not conclude)',
      searchBots: Object.fromEntries(BOTS.search.map((b) => [b, botStatus[b]])),
      trainingBots: Object.fromEntries(BOTS.training.map((b) => [b, botStatus[b]])),
      sitemapsInRobots: parsed.sitemaps
    };
    const llms = await get('/llms.txt');
    const llmsReal = llms.status === 200 && !/^\s*<(!doctype|html)/i.test(llms.text);
    out.llms = { status: llms.status, valid: llmsReal, length: llmsReal ? llms.text.length : 0,
      hasH1: llmsReal && /^#\s/m.test(llms.text), links: llmsReal ? (llms.text.match(/\]\(https?:\/\//g) || []).length : 0,
      preview: llmsReal ? llms.text.slice(0, 400) : '' };
    out.sitemap = { found: !!smUrl, url: smUrl, isIndex, entries: locs.length, listedInRobots: parsed.sitemaps.length > 0 };
    const bingAuth = await get('/BingSiteAuth.xml');
    out.bing = { msvalidateMeta: !!home.msvalidate, bingSiteAuthXml: bingAuth.status === 200 && /<users>/i.test(bingAuth.text) };
    out.platform = home.stack || null;
    out.aboutUrl = aboutUrl; out.contactUrl = contactUrl;

    // Raw HTML vs rendered DOM, for the page that is open in this tab.
    const here = await pageAudit(location.href);
    const live = document.body ? document.body.cloneNode(true) : null;
    if (live) live.querySelectorAll(NOISE).forEach((n) => n.remove());
    const liveMain = live ? (live.querySelector('main article, article, main, .entry-content, [role="main"]') || live) : null;
    const renderedWords = liveMain ? words(liveMain.textContent) : 0;
    const rawWords = here.content ? here.content.rawWords : 0;
    const liveJsonLd = document.querySelectorAll('script[type="application/ld+json"]').length;
    out.rendering = {
      page: location.href, rawWords, renderedWords,
      rawToRenderedRatio: renderedWords ? Math.round((rawWords / renderedWords) * 100) / 100 : null,
      jsonldInRawHtml: here.jsonld ? here.jsonld.blocks : 0, jsonldInLiveDom: liveJsonLd,
      jsonldInjectedByJs: liveJsonLd > (here.jsonld ? here.jsonld.blocks : 0),
      note: 'ratio < 0.5 or jsonldInjectedByJs=true means crawlers that do not run JavaScript miss content. Repeat on one page per template.'
    };
    out.home = strip(home);
  }

  /* ---------- sampled pages ---------- */
  if (CFG.part !== 'base') {
    const sameOrigin = (u) => { try { return new URL(u, origin).origin === origin; } catch (e) { return false; } };
    const targets = [...new Set([aboutUrl, contactUrl, ...CFG.extraUrls, ...sampleUrls].filter(Boolean).filter(sameOrigin))]
      .filter((u) => normUrl(u) !== normUrl(origin + '/')).slice(0, CFG.maxPages + 2);
    const pages = await Promise.all(targets.map((u) => pageAudit(u)));
    out.pages = pages.map(strip);
    out.sample = { pagesAudited: pages.length, note: 'Scores for schema, E-E-A-T and direct-answer are based on this sample only.' };
  }

  return JSON.stringify(out, null, 1);
})();
