/* ONE+ Events — shared site behavior (lang toggle, reveal, hero canvas, portfolio, form) */

/* ---------- MEDIA PROTECTION (deter casual saving of project photos/videos) ---------- */
// Not a real DRM barrier -- nothing client-side can fully stop a determined visitor
// (devtools, screenshots, view-source). This just removes the one-click paths (right-click
// save, drag-to-desktop, the video player's native "Download" menu item) so casual
// copying/misattribution takes real effort instead of one click. Delegated on `document`
// so it also covers the homepage's #work-grid cards, which are injected by JS after this
// script runs (loadProjects() below), not present in the initial DOM.
const MEDIA_PROTECT_SELECTOR = '.project-gallery, .project-hero-img, .jarir-hero img, .case-hero img, .work-media, .work-grid';
document.addEventListener('contextmenu', e => {
  if (e.target.closest(MEDIA_PROTECT_SELECTOR)) e.preventDefault();
});
document.addEventListener('dragstart', e => {
  if (e.target.closest(MEDIA_PROTECT_SELECTOR)) e.preventDefault();
});
document.querySelectorAll('.project-gallery video, .project-hero video').forEach(v => {
  v.setAttribute('controlsList', 'nodownload noremoteplayback');
  v.disablePictureInPicture = true;
});

/* ---------- LANGUAGE TOGGLE ---------- */
let isAR = document.documentElement.getAttribute('lang') === 'ar';
function applyLang(){
  const root = document.documentElement, body = document.body;
  root.setAttribute('dir', isAR ? 'rtl' : 'ltr');
  root.setAttribute('lang', isAR ? 'ar' : 'en');
  body.classList.toggle('rtl', isAR);
  const btn = document.getElementById('lang');
  if (btn) btn.textContent = isAR ? 'EN' : 'ع';
  document.querySelectorAll('[data-en]').forEach(el => {
    const val = isAR ? el.getAttribute('data-ar') : el.getAttribute('data-en');
    if (val != null) el.innerHTML = val;
  });
  document.querySelectorAll('[data-en-ph]').forEach(el => {
    const v = isAR ? el.getAttribute('data-ar-ph') : el.getAttribute('data-en-ph');
    if (v != null) el.setAttribute('placeholder', v);
  });
}
function toggleLang(){
  isAR = !isAR;
  // Filter labels are re-translated below, so a filter selected in the old language
  // (e.g. "Conference") can never match any item's newly-rendered dataset.evtype
  // (e.g. "مؤتمر") -- every project silently got marked filtered-out (display:none),
  // which read as "switching to Arabic makes the project images disappear."
  activeFilter = 'all';
  applyLang(); renderFilters(); renderProjects(); renderArticles(); renderArticlesArchive(); renderNews(); renderNewsTicker(); renderNewsPage(); if (window.updateAssistantLang) window.updateAssistantLang();
}
applyLang();

/* ---------- MOBILE NAV ---------- */
(function(){
  const toggle = document.getElementById('nav-toggle');
  const menu = document.getElementById('mobile-menu');
  if (!toggle || !menu) return;
  function close(){ menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
  toggle.addEventListener('click', () => {
    const open = menu.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  menu.querySelectorAll('.mobile-link').forEach(a => a.addEventListener('click', close));
})();

/* On narrow homepages, keep both fixed controls clear of the hero cards.
   The inline WhatsApp link stays available while the hero is visible. */
(function(){
  const paths = document.querySelector('.hero-paths');
  if (!paths || !window.IntersectionObserver) return;
  const root = document.documentElement;
  const sync = () => root.classList.toggle('hero-actions-passed', paths.getBoundingClientRect().bottom <= 0);
  sync();
  new IntersectionObserver(sync).observe(paths);
  addEventListener('pageshow', sync);
  // Reconcile scroll jumps that can move the cards from below to above the viewport
  // between observer deliveries, without reading geometry on every desktop scroll.
  let pending = false;
  const narrow = matchMedia('(max-width:460px)');
  addEventListener('scroll', () => {
    if (!narrow.matches || pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; sync(); });
  }, {passive:true});
  narrow.addEventListener && narrow.addEventListener('change', sync);
})();

/* ---------- NAV SCROLL STATE (transparent-over-hero -> glass bar once scrolled) ---------- */
(function(){
  const nav = document.querySelector('.nav');
  if (!nav) return;
  function update(){ nav.classList.toggle('scrolled', window.scrollY > 40); }
  update();
  addEventListener('scroll', update, { passive: true });
})();

/* ---------- RIYADH CLOCK ---------- */
function tick(){
  const el = document.getElementById('clock');
  if (!el) return;
  const t = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' });
  el.textContent = 'RUH ' + t;
}
tick(); setInterval(tick, 10000);

/* ---------- SCROLL REVEAL ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { threshold: 0.12 });
function observeReveals(root){ (root || document).querySelectorAll('.reveal:not(.in)').forEach(el => io.observe(el)); }
observeReveals();

/* ---------- PORTFOLIO GRID (data/projects.json → work-grid) ---------- */
let PROJECTS = [];
let activeFilter = 'all';
// event_type is a bilingual {en, ar} object for the launch projects, or a single
// inferred string for synced projects (folder-name inference has no language split yet).
function projectEvType(p){
  return p.event_type ? (typeof p.event_type === 'object' ? (isAR ? p.event_type.ar : p.event_type.en) : p.event_type) : '';
}
async function loadProjects(){
  const grid = document.getElementById('work-grid');
  if (!grid) return;
  try {
    const res = await fetch('/data/projects.json', { cache: 'no-store' });
    PROJECTS = await res.json();
    renderFilters();
    renderProjects();
  } catch (e) {
    grid.innerHTML = '';
  }
}
function renderFilters(){
  const bar = document.getElementById('work-filters');
  if (!bar || !PROJECTS.length) return;
  const types = [...new Set(PROJECTS.map(projectEvType).filter(Boolean))];
  if (types.length < 2) { bar.innerHTML = ''; return; }
  const allLabel = isAR ? 'الكل' : 'All';
  bar.innerHTML = [allLabel === allLabel ? `<button class="work-filter${activeFilter==='all'?' active':''}" data-filter="all">${allLabel}</button>` : '']
    .concat(types.map(t => `<button class="work-filter${activeFilter===t?' active':''}" data-filter="${t.replace(/"/g,'&quot;')}">${t}</button>`))
    .join('');
  bar.querySelectorAll('.work-filter').forEach(btn => btn.addEventListener('click', () => {
    activeFilter = btn.dataset.filter;
    renderFilters();
    applyFilter();
  }));
}
function applyFilter(){
  document.querySelectorAll('#work-grid .work-item').forEach(item => {
    const match = activeFilter === 'all' || item.dataset.evtype === activeFilter;
    item.classList.toggle('filtered-out', !match);
  });
}
/* ---------- HOMEPAGE CURATION (owner-approved) ----------
   Order/covers/visibility are enforced here, not in data/projects.json, so a
   WEB_Project_Sync regeneration cannot overwrite the curation. Hidden projects
   keep their /work/ pages; they only leave the homepage grid. */
const CURATED_ORDER = ['saif-samra-1-ss15','sela-1oedd4','arma-booth-1-kvzf','hublot-1-fb8b','giftedness-and-creativity-1-eqwv','ittihad-1-wual','modon-1-qqso','race-track-1-vr87','ministry-of-sport-101dfo'];
const HOME_HIDDEN = new Set(['freshly-10uqea']);
const HOME_COVERS = {
  "race-track-1-vr87": "https://media.oneplusevents.com/projects/1-Vr87X6S6-2I1iuoAS7xkBrukRoNywHI/1TVtrbgJvypvMPXohv2a-azwGTj5E6Z67.webp",
  "hublot-1-fb8b": "https://media.oneplusevents.com/projects/1-FB8B4ZLpP52Z2Szs9Wv6SrnQLL6ZXnv/1EYeX2uNeuAgi-Bx3VpE8kC8FGN_uh7It.webp",
  "ministry-of-sport-101dfo": "https://media.oneplusevents.com/projects/101DfOXzCfnUARHGrLmTnd4NfWv9zdXvB/1bKGamjeSF0Z8G93v03jWabMvti8POSKA.webp",
  "arma-booth-1-kvzf": "https://media.oneplusevents.com/projects/1-KVZfE-ZYf_VXOKv0ufLID_aMXdkLrK-/1ujGiYoKes1FobdpqBl4S63HQIID7TCOI.webp",
  "giftedness-and-creativity-1-eqwv": "https://media.oneplusevents.com/projects/1-EqWvn9hZTTNaye1DaLwZIKHcnwZRkm5/1XlmGoRSksf7-JxkPiVb9PHn_F2CKMy1-.webp",
  "modon-1-qqso": "https://media.oneplusevents.com/projects/1-qQsOSdBBZhub1vA4eq81UJkoNDc_cYU/1NbAcezp9YcvNHQKgvB1tCkZcFN5i-iVN.webp",
  "freshly-10uqea": "https://media.oneplusevents.com/projects/10uQeAFTqWrZ0p0kf76N-PP60Jmt1ArTW/1qiGwyaSY-vV9Ffov5JOhVLQPhWtBcGDT.webp",
  "ittihad-1-wual": "https://media.oneplusevents.com/projects/1-WuAL5KjFLkCaLPzzEXz-uM7nw2JZuug/1jepDA7B5UTXV-Jtjd-9m9-AT-68URnca.webp",
  "sela-1oedd4": "https://media.oneplusevents.com/projects/1OEdd437wQCneJdBnxauX_K4fVvTdhZ28/1HqbI5dRh9qvee-8He6fB-n3Jy-FY-odB.webp"
};
const HOME_FEATURED = new Set(['saif-samra-1-ss15']);
function curatedProjects(){
  return PROJECTS
    .filter(p => !HOME_HIDDEN.has(p.slug))
    .map((p, i) => [CURATED_ORDER.indexOf(p.slug), i, p])
    .sort((a, b) => ((a[0]<0?999:a[0])-(b[0]<0?999:b[0])) || a[1]-b[1])
    .map(x => x[2]);
}
function renderProjects(){
  const grid = document.getElementById('work-grid');
  if (!grid || !PROJECTS.length) return;
  grid.innerHTML = curatedProjects().map((p, i) => {
    const wide = (p.featured || HOME_FEATURED.has(p.slug)) ? ' wide' : '';
    // media[0] is a plain URL string for the 9 hand-built launch projects, or a richer
    // {type, role, url, poster_url} object for anything synced later by WEB_Project_Sync.
    const first = p.media && p.media[0];
    let img = typeof first === 'string' ? first : (first ? (first.poster_url || first.url || '') : '');
    if (HOME_COVERS[p.slug]) img = HOME_COVERS[p.slug];
    const evType = projectEvType(p);
    return `<a class="work-item${wide} reveal" href="/work/${p.slug}/" data-evtype="${evType.replace(/"/g,'&quot;')}">
      <img class="work-media" alt="${p.client}" src="${img}" loading="${i < 2 ? 'eager' : 'lazy'}" width="800" height="550"/>
      <div class="work-grad"></div>
      <svg class="work-wire" viewBox="0 0 400 300" fill="none" stroke="currentColor" stroke-width="0.75" aria-hidden="true">
        <path d="M40 240 L200 160 L360 240 L200 300 Z"/><path d="M40 240 L40 80 L200 20 L200 160"/><path d="M360 240 L360 80 L200 20"/><path d="M200 160 L200 300"/><path d="M40 80 L200 140 L360 80"/><path d="M200 140 L200 20"/>
      </svg>
      ${p.featured ? `<div class="work-tag" data-en="Featured" data-ar="مميّز">${isAR ? 'مميّز' : 'Featured'}</div>` : ''}
      <div class="work-meta">
        <div class="work-client">${p.client}</div>
        <div class="work-line"><span>${evType}</span></div>
      </div>
    </a>`;
  }).join('');
  observeReveals(grid);
  applyFilter();
}
loadProjects();

/* ---------- INSIGHTS (data/articles.json → insights-list / articles-archive-list, P4 + P4-B) ---------- */
// title/meta_description are a plain string for articles published before P4-B (Arabic-only,
// no /en/ page exists yet) or a bilingual {ar,en} object for anything published since.
let ARTICLES = [];
function articleCardHtml(a){
  const bilingual = a.title && typeof a.title === 'object';
  const title = bilingual ? ((isAR ? a.title.ar : a.title.en) || a.title.ar || a.title.en) : a.title;
  const desc = bilingual ? ((isAR ? a.meta_description.ar : a.meta_description.en) || '') : (a.meta_description || '');
  const href = '/articles/' + a.slug + '/' + (bilingual && !isAR ? 'en/' : '');
  return `<a class="insight-item reveal" href="${href}">
    <div class="insight-title">${title}</div>
    <div class="insight-desc">${desc}</div>
  </a>`;
}
// English view must never list an article that has no real English version (its EN title falls back to the Arabic text
// and the /en/ page does not exist). Arabic view lists everything.
function visibleArticles(){
  if (!Array.isArray(ARTICLES)) return [];
  if (isAR) return ARTICLES;
  return ARTICLES.filter(function(a){
    if (!a || !a.title) return false;
    var en = (typeof a.title === 'object') ? (a.title.en || '') : a.title;   // legacy plain-string title = Arabic-only
    return !!en && !/[\u0600-\u06ff]/.test(en);
  });
}
async function loadArticles(){
  try {
    const res = await fetch('/data/articles.json', { cache: 'no-store' });
    ARTICLES = await res.json();
  } catch (e) {
    ARTICLES = [];
  }
  renderArticles();
  renderArticlesArchive();
}
function renderArticles(){
  const section = document.getElementById('insights');
  const list = document.getElementById('insights-list');
  if (!section || !list) return;
  const VA = visibleArticles();
  if (VA.length === 0) { section.style.display = 'none'; return; }
  section.style.display = '';
  list.innerHTML = VA.slice(0, 6).map(articleCardHtml).join('');
  observeReveals(list);
}
// Full archive at /articles/ -- only that page has #articles-archive-list, so this is a
// no-op everywhere else.
function renderArticlesArchive(){
  const list = document.getElementById('articles-archive-list');
  if (!list) return;
  const count = document.getElementById('articles-archive-count');
  if (count) count.textContent = String(visibleArticles().length);
  list.innerHTML = visibleArticles().map(articleCardHtml).join('');
  observeReveals(list);
}
loadArticles();

/* ---------- NEWS (data/news.json — Exhibition & Events News Intelligence, S84) ---------- */
let NEWS_ITEMS = [];
let NEWS_FILTER = 'all';
async function loadNews(){
  try {
    const res = await fetch('/data/news.json', { cache: 'no-store' });
    const j = await res.json();
    NEWS_ITEMS = Array.isArray(j) ? j : [];
  } catch (e) { NEWS_ITEMS = []; }
  renderNews();
  renderNewsTicker();
  renderNewsPage();
  wireNewsFilters();
}
function newsFields(n){
  const t = n.title || {}, s = n.summary || {};
  return {
    title: (isAR ? t.ar : t.en) || t.en || t.ar || (typeof n.title === 'string' ? n.title : ''),
    summary: (isAR ? s.ar : s.en) || s.en || s.ar || '',
    url: n.url || '#', source: n.source || '', date: n.date && n.date !== 'null' ? n.date : '',
    geo: n.geo || '', topic: n.topic || '', priority: n.priority || '', image: n.image || ''
  };
}
function newsMatches(n, f){
  if (f === 'all') return true;
  if (f === 'saudi')  return ['saudi','riyadh','jeddah'].indexOf(n.geo) >= 0;
  if (f === 'riyadh') return n.geo === 'riyadh';
  if (f === 'global') return ['global','mena'].indexOf(n.geo) >= 0;
  return n.topic === f; // exhibition | conference | industry
}
/* homepage: compact section, top 5 (hidden when empty) */
function renderNews(){
  const section = document.getElementById('news');
  const list = document.getElementById('news-list');
  if (!section || !list) return;
  if (!NEWS_ITEMS.length) { section.style.display = 'none'; return; }
  section.style.display = '';
  // homepage news links go to /news/ first — the source link lives on the /news/ page cards.
  list.innerHTML = NEWS_ITEMS.slice(0, 5).map(raw => {
    const n = newsFields(raw);
    return `<a class="insight-item reveal" href="/news/">
    <div class="insight-title">${n.title}</div>
    <div class="insight-desc">${n.summary}</div>
    <div class="insight-desc" style="opacity:.6;margin-top:8px">${n.source}${n.date ? ' &middot; ' + n.date : ''}</div>
  </a>`;
  }).join('') + `<a class="insights-more-link reveal" href="/news/" data-en="All exhibition news &rarr;" data-ar="&larr; كل أخبار المعارض">${isAR ? '← كل أخبار المعارض' : 'All exhibition news →'}</a>`;
  observeReveals(list);
}
/* homepage: scrolling industry-wire ticker (same data, sits above #work) */
function renderNewsTicker(){
  const bar = document.getElementById('newsbar');
  const track = document.getElementById('newsbar-track');
  if (!bar || !track) return;
  if (!NEWS_ITEMS.length) { bar.hidden = true; return; }
  bar.hidden = false;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const items = NEWS_ITEMS.slice(0, 10).map(newsFields).filter(n => n.title);
  if (!items.length) { bar.hidden = true; return; }
  const chip = n => {
    const src = (n.source.split('—')[0].split('·')[0]).trim() || n.source;
    // ticker headlines go to /news/ (not the source) — the source link is on the /news/ page.
    return `<a class="newsbar-item" href="/news/">`
      + `<span class="newsbar-src">${esc(src)}</span>`
      + `<span class="newsbar-headline">${esc(n.title)}</span></a>`
      + `<span class="newsbar-sep" aria-hidden="true">&#9670;</span>`;
  };
  const seq = items.map(chip).join('');
  track.innerHTML = `<div class="newsbar-seq">${seq}</div><div class="newsbar-seq" aria-hidden="true">${seq}</div>`;
  // keep scroll speed consistent (~60px/s) regardless of how many headlines there are.
  // read synchronously (forces one cheap reflow) — rAF is throttled in background tabs.
  const first = track.firstElementChild;
  const w = first && first.scrollWidth;
  if (w) track.style.setProperty('--newsbar-dur', Math.max(28, Math.round(w / 60)) + 's');
}
/* /news/ page: filterable grid with images */
function renderNewsPage(){
  const grid = document.getElementById('news-page-list');
  if (!grid) return;
  const empty = document.getElementById('news-page-empty');
  const count = document.getElementById('news-page-count');
  const items = NEWS_ITEMS.map(newsFields).filter(n => newsMatches(n, NEWS_FILTER));
  if (count) count.textContent = String(items.length);
  if (!items.length) { grid.innerHTML = ''; if (empty) empty.style.display = ''; return; }
  if (empty) empty.style.display = 'none';
  grid.innerHTML = items.map(n => `<a class="news-card reveal" href="${n.url}" target="_blank" rel="noopener noreferrer">
    ${n.image
      ? `<div class="news-card-img" style="background-image:url('${n.image.replace(/'/g, "%27")}')"></div>`
      : `<div class="news-card-img news-card-img--none" data-topic="${(n.topic || 'industry').replace(/[^a-z]/gi, '')}"><span class="news-card-imgsrc">${(n.source || '').split(/[—·|]/)[0].trim().replace(/[<>&"]/g, '')}</span></div>`}
    <div class="news-card-body">
      ${n.priority === 'P1' ? '<span class="news-tag" data-en="Key" data-ar="مهم">' + (isAR ? 'مهم' : 'Key') + '</span>' : ''}
      <div class="news-card-title">${n.title}</div>
      <div class="news-card-summary">${n.summary}</div>
      <div class="news-card-meta">${n.source}${n.date ? ' &middot; ' + n.date : ''}<span class="news-card-more" data-en="Read more &rarr;" data-ar="&larr; اقرأ المزيد">${isAR ? '← اقرأ المزيد' : 'Read more →'}</span></div>
    </div>
  </a>`).join('');
  observeReveals(grid);
}
function wireNewsFilters(){
  const bar = document.getElementById('news-filters');
  if (!bar || bar.dataset.wired) return;
  bar.dataset.wired = '1';
  bar.querySelectorAll('.news-chip').forEach(chip => chip.addEventListener('click', () => {
    NEWS_FILTER = chip.dataset.filter || 'all';
    bar.querySelectorAll('.news-chip').forEach(c => c.classList.toggle('is-active', c === chip));
    renderNewsPage();
  }));
}
loadNews();

/* ---------- PAGEVIEW + ENGAGEMENT BEACON (P4/S77, enriched S82 — anonymous, no PII) ----------
   Sends: a "view" on load, then an "engage" (time-on-page + max scroll depth) on the way out.
   No IP, no raw User-Agent, no cookie — session id is an ephemeral sessionStorage value shared
   with the assistant widget so a visit's pages+chat can be tied together (anonymously). */
(function(){
  try {
    /* Team opt-out (Dec 15, 2026 — owner-approved): ONE+ team work visits are not counted.
       One-time setup per browser: open any page with ?team=1 — this stores a localStorage flag
       and strips the parameter from the address bar. While the flag is set, this browser sends
       no view/engage/conv beacons, so agent/team work never pollutes the daily site report. */
    try {
      if (new URLSearchParams(location.search).get('team') === '1') {
        localStorage.setItem('oneplus_team', '1');
        document.cookie = 'oneplus_team=1; max-age=31536000; path=/; SameSite=Lax';
        history.replaceState(null, '', location.pathname + (location.hash || ''));
      }
    } catch (e) {}
    if (localStorage.getItem('oneplus_team') === '1' || /(?:^|; )oneplus_team=1(?:;|$)/.test(document.cookie)) return;
    var EP = 'https://n8n.oneplusevents.com/webhook/web-pageview';
    var sid = sessionStorage.getItem('op_sid');
    if (!sid) {
      sid = 'sid-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('op_sid', sid);
    }
    var pvid = 'pv-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    var t0 = Date.now(), maxScroll = 0, engageSent = false;

    function trackScroll(){
      var el = document.documentElement, b = document.body;
      var st = window.pageYOffset || el.scrollTop || b.scrollTop || 0;
      var h = (el.scrollHeight || b.scrollHeight || 0) - window.innerHeight;
      var pct = h > 0 ? Math.round((st / h) * 100) : 100;
      if (pct < 0) pct = 0; if (pct > 100) pct = 100;
      if (pct > maxScroll) maxScroll = pct;
    }
    window.addEventListener('scroll', trackScroll, { passive: true });
    trackScroll();

    /* ---- A/B experiments v2 (P8/S88) — data/experiments.json is n8n-published (running + shipped
       winners). [] most of the time = pure no-op. Deterministic bucket per (session, experiment).
       ops: text | html | attr | style | addClass | removeClass | remove | inject.
       `value` is a plain string OR {ar,en}. Injected nodes that carry data-en/data-ar stay
       language-synced through applyLang(). shipped rows always get variant B (split ignored). ---- */
    var assignedExp = null, assignedVariant = null;   // legacy "primary" pair (first assignment)
    var expAssignments = {};                          // { slug: 'A'|'B' } — every running experiment on this page
    function hashStr(s){ var h = 0; for (var i = 0; i < s.length; i++){ h = ((h << 5) - h + s.charCodeAt(i)) | 0; } return Math.abs(h); }
    function expVal(v){ return (v && typeof v === 'object') ? (isAR ? (v.ar != null ? v.ar : v.en) : (v.en != null ? v.en : v.ar)) : v; }
    function expBiAttrs(el, v){ if (v && typeof v === 'object'){ if (v.en != null) el.setAttribute('data-en', v.en); if (v.ar != null) el.setAttribute('data-ar', v.ar); } }
    function applyChange(ch){
      if (ch.op === 'inject'){
        var host = ch.selector ? document.querySelector(ch.selector) : document.body;
        if (!host) return;
        var pos = ch.position || 'beforeend';
        var html = (typeof ch.value === 'string') ? ch.value : (ch.html || '');
        if (pos === 'replace') host.outerHTML = html; else host.insertAdjacentHTML(pos, html);
        return;
      }
      var els = ch.selector ? document.querySelectorAll(ch.selector) : [];
      els.forEach(function(el){
        if (ch.op === 'text'){ expBiAttrs(el, ch.value); el.textContent = expVal(ch.value); }
        else if (ch.op === 'html'){ expBiAttrs(el, ch.value); el.innerHTML = expVal(ch.value); }
        else if (ch.op === 'attr' && ch.attr){ var av = expVal(ch.value); if (av == null || av === false) el.removeAttribute(ch.attr); else el.setAttribute(ch.attr, av); }
        else if (ch.op === 'style' && ch.prop){ el.style.setProperty(ch.prop, expVal(ch.value)); }
        else if (ch.op === 'addClass'){ el.classList.add(ch.value); }
        else if (ch.op === 'removeClass'){ el.classList.remove(ch.value); }
        else if (ch.op === 'remove'){ el.remove(); }
      });
    }
    /* Owner directives 2026-12-15: hero-value-prop-direct and hero-cta-label are stopped
       site-side and stay stopped even if the n8n-published experiments.json still lists
       them as running. */
    var EXP_STOPPED = { 'hero-value-prop-direct': true, 'hero-cta-label': true };
    function applyExperiments(list){
      if (!Array.isArray(list)) return;
      document.querySelectorAll('.exp-value-prop, style[data-exp="hero-value-prop-direct"]').forEach(function(n){ n.remove(); });
      var injected = false;
      var here = location.pathname.replace(/index\.html$/, '') || '/';
      for (var i = 0; i < list.length; i++){
        var e = list[i]; if (!e || !e.slug) continue;
        if (EXP_STOPPED[e.slug]) continue;
        var scope = e.scope || '/';
        var match = scope === '/' ? (here === '/') : (here === scope || here.indexOf(scope) === 0);
        if (!match) continue;
        var shipped = e.shipped === true || e.status === 'shipped';
        if (!shipped && e.status && e.status !== 'running') continue; // honor paused/draft experiments
        var v = shipped ? 'B' : ((hashStr(sid + '|' + e.slug) % 100) < (e.split || 50) ? 'B' : 'A');
        if (!shipped){ expAssignments[e.slug] = v; if (!assignedExp){ assignedExp = e.slug; assignedVariant = v; } }
        if (v !== 'B' || !Array.isArray(e.changes)) continue;
        var flag = 'data-exp-' + e.slug.replace(/[^a-z0-9-]/gi, '');
        if (document.documentElement.hasAttribute(flag)) continue;
        document.documentElement.setAttribute(flag, '1');
        if (e.css){ try { var st = document.createElement('style'); st.setAttribute('data-exp', e.slug); st.textContent = e.css; document.head.appendChild(st); } catch (ec){} }
        e.changes.forEach(function(ch){ try { applyChange(ch); if (ch.op === 'inject') injected = true; } catch (e2){} });
      }
      if (injected){
        try { applyLang(); } catch (el2){}
        wireExpChips();
      }
    }
    /* quick-select chips (pattern brief-quick-select) — pre-fill form fields, no form-logic change */
    function wireExpChips(){
      document.querySelectorAll('[data-exp-chips] .exp-chip-row').forEach(function(row){
        if (row.__wired) return; row.__wired = true;
        var target = document.querySelector(row.getAttribute('data-target'));
        var prefix = row.getAttribute('data-prefix') || '';
        row.querySelectorAll('button').forEach(function(btn){
          btn.addEventListener('click', function(){
            row.querySelectorAll('button').forEach(function(b){ b.classList.remove('on'); });
            btn.classList.add('on');
            if (!target) return;
            var val = btn.getAttribute('data-val') || btn.textContent.trim();
            if (target.tagName === 'TEXTAREA'){
              var base = target.value.replace(new RegExp('(^|\\n)' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*'), '').trim();
              target.value = (base ? base + '\n' : '') + prefix + val;
            } else { target.value = val; }
            target.dispatchEvent(new Event('input', { bubbles: true }));
          });
        });
      });
    }
    var viewSent = false;
    function sendView(){
      if (viewSent) return; viewSent = true;
      // text/plain keeps this a CORS "simple" request (no preflight); body is JSON, parsed server-side.
      fetch(EP, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          event: 'view', path: location.pathname, query: location.search || '',
          referrer: document.referrer || '', session_id: sid, client_pv_id: pvid,
          exp: assignedExp, variant: assignedVariant, exps: expAssignments
        }),
        keepalive: true
      }).catch(function(){});
    }
    var viewCap = setTimeout(sendView, 1200); // never let a slow experiments.json delay the view beacon
    fetch('/data/experiments.json', { cache: 'default' })
      .then(function(r){ return r.ok ? r.json() : []; })
      .then(function(list){ applyExperiments(list); })
      .catch(function(){})
      .then(function(){ clearTimeout(viewCap); sendView(); });

    function sendEngage(){
      if (engageSent) return;
      engageSent = true;
      trackScroll();
      var payload = JSON.stringify({
        event: 'engage', client_pv_id: pvid, session_id: sid,
        duration_ms: Date.now() - t0, max_scroll: maxScroll
      });
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon(EP, new Blob([payload], { type: 'text/plain' }));
        } else {
          fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: payload, keepalive: true }).catch(function(){});
        }
      } catch (e) {
        try { fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: payload, keepalive: true }).catch(function(){}); } catch (e2) {}
      }
    }
    document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') sendEngage(); });
    window.addEventListener('pagehide', sendEngage);

    /* ---- conversion micro-events (P6/P8) — anonymous, same session id, no PII ---- */
    var convSent = {};
    window.__opTrack = function(kind, meta){
      try {
        if (!kind) return;
        // dedupe rapid repeats of the same kind on the same page load
        if (convSent[kind] && (Date.now() - convSent[kind]) < 1500) return;
        convSent[kind] = Date.now();
        var payload = JSON.stringify({
          event: 'conv', kind: String(kind).slice(0, 32),
          path: location.pathname, session_id: sid, client_pv_id: pvid,
          exp: assignedExp, variant: assignedVariant, exps: expAssignments, meta: meta || null
        });
        if (navigator.sendBeacon) navigator.sendBeacon(EP, new Blob([payload], { type: 'text/plain' }));
        else fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: payload, keepalive: true }).catch(function(){});
        // Mirror conversions to GA4 (consent-gated; no-op when analytics storage is denied)
        try { if (window.gtag) window.gtag('event', String(kind).slice(0, 32), { page_path: location.pathname, meta: meta || undefined }); } catch (e2) {}
      } catch (e) {}
    };
    // delegated: any WhatsApp link anywhere on the page (nav, hero, footer, assistant widget)
    document.addEventListener('click', function(ev){
      var a = ev.target && ev.target.closest && ev.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (/wa\.me\/|api\.whatsapp\.com|\/\/whatsapp\.com/i.test(href)) window.__opTrack('whatsapp_click', { href: href.slice(0, 80) });
      else if (a.classList.contains('hero-cta') || /(^|\s)cta(\s|$|-)/i.test(a.className)) window.__opTrack('cta_click', { txt: (a.textContent || '').trim().slice(0, 40) });
    }, true);
  } catch (e) { /* tracking must never break the page */ }
})();

/* ---------- CUSTOM CURSOR OVER PORTFOLIO CARDS (desktop pointer only) ---------- */
(function(){
  if (!window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const grid = document.getElementById('work-grid');
  if (!grid) return;
  const cursor = document.createElement('div');
  cursor.className = 'work-cursor';
  // outer div = position only (no CSS transition); inner div = the circle that pops in.
  // data-en/data-ar so a later toggleLang() (re-runs applyLang() over every [data-en]) keeps the label synced.
  cursor.innerHTML =
    '<div class="work-cursor-inner">' +
    '<svg class="work-cursor-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16"/><path d="m13 5 7 7-7 7"/></svg>' +
    '<span data-en="View" data-ar="عرض">' + (isAR ? 'عرض' : 'View') + '</span>' +
    '</div>';
  document.body.appendChild(cursor);

  // light lerp toward the pointer: smooth, but catches up in ~3 frames (no perceptible lag,
  // no spring overshoot). The rAF loop only runs while the cursor is visible and still moving.
  const reduce = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  const EASE = reduce ? 1 : 0.45;   // snappy follow — barely a trail, no spring/overshoot
  let tx = -200, ty = -200, cx = -200, cy = -200, raf = null;
  function draw(){ cursor.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)'; }
  function loop(){
    cx += (tx - cx) * EASE; cy += (ty - cy) * EASE;
    draw();
    if (Math.abs(tx - cx) > 0.2 || Math.abs(ty - cy) > 0.2) { raf = requestAnimationFrame(loop); }
    else { cx = tx; cy = ty; draw(); raf = null; }
  }
  function kick(){ if (!raf && cursor.classList.contains('show')) raf = requestAnimationFrame(loop); }
  document.addEventListener('mousemove', (e) => { tx = e.clientX; ty = e.clientY; kick(); }, { passive: true });
  grid.addEventListener('mouseover', (e) => {
    if (!e.target.closest('.work-item')) return;
    tx = e.clientX; ty = e.clientY; cx = tx; cy = ty; draw();   // appear exactly under the pointer
    cursor.classList.add('show');
  });
  grid.addEventListener('mouseout', (e) => {
    if (e.target.closest('.work-item') && !e.relatedTarget?.closest?.('.work-item')) cursor.classList.remove('show');
  });
})();

/* ---------- WEB3FORMS CONTACT SUBMISSION ---------- */
const WEB3FORMS_KEY = 'ff11effc-e6b6-4651-a553-491e2f96b044';
async function submitForm(e){
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('.submit');
  const note = form.querySelector('.form-note');
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = isAR ? 'يُرسَل…' : 'Sending…';
  if (note) { note.textContent = ''; note.className = 'form-note'; }

  const payload = {
    access_key: WEB3FORMS_KEY,
    subject: 'New brief — ONE+ Events website',
    from_name: 'ONE+ Events site',
    company: form.querySelector('#f-co').value,
    email: form.querySelector('#f-em').value,
    phone: form.querySelector('#f-ph').value,
    target_event: form.querySelector('#f-ev').value,
    area: form.querySelector('#f-ar').value,
    brief: form.querySelector('#f-br').value
  };

  try { if (window.__opTrack) window.__opTrack('form_submit'); } catch (e) {}

  // Best-effort lead qualification -- never blocks or affects the real Web3Forms
  // submission below. A failure here (webhook down, network) is silently ignored.
  fetch('https://n8n.oneplusevents.com/webhook/web-lead-qualify', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      company: payload.company, event: payload.target_event, phone: payload.phone,
      area: payload.area, email: payload.email, channel: 'form'
    })
  }).catch(() => {});

  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      try { if (window.__opTrack) window.__opTrack('form_success'); } catch (e) {}
      btn.textContent = isAR ? 'تم الاستلام ✓' : 'Received ✓';
      if (note) { note.textContent = isAR ? 'نردّ خلال ٢٤ ساعة.' : "We'll reply within 24 hours."; note.className = 'form-note ok'; }
      form.reset();
      // Accurate conversion measurement: dedicated thank-you page (week-1 program)
      setTimeout(function(){ location.assign('/thanks/' + (isAR ? '?lang=ar' : '')); }, 900);
    } else {
      throw new Error(data.message || 'submit failed');
    }
  } catch (err) {
    btn.textContent = original;
    if (note) { note.textContent = isAR ? 'تعذّر الإرسال. جرّب واتساب مباشرة.' : 'Something went wrong. Try WhatsApp instead.'; note.className = 'form-note err'; }
  } finally {
    setTimeout(() => { btn.disabled = false; if (btn.textContent !== original) btn.textContent = original; }, 3500);
  }
  return false;
}

/* ---------- ASSISTANT WIDGET (P2, WEBSITE_V5_BUILD_PLAN.md §2A) ---------- */
(function () {
  const WEBHOOK_URL = 'https://n8n.oneplusevents.com/webhook/web-assistant';
  // S82: share the pageview beacon's session id so a visit's pages + chat correlate (anonymously)
  const SESSION_KEY = 'op_sid';

  function getSessionId() {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = 'sid-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  }

  const T = {
    title: { en: 'ONE+ Assistant', ar: 'مساعد \u2066ONE+\u2069' },
    subtitle: { en: 'Services and proposals', ar: 'الخدمات وعروض الأسعار' },
    welcome: {
      en: "Hi! I'm the ONE+ Events assistant. Ask me about our services, process, or how to request a proposal.",
      ar: 'مرحبًا! أنا مساعد ONE+ Events. اسألني عن خدماتنا أو منهجيتنا أو كيفية طلب عرض.'
    },
    placeholder: { en: 'Type a message…', ar: 'اكتب رسالتك…' },
    waLabel: { en: 'Prefer WhatsApp?', ar: 'تفضّل واتساب؟' },
    genericError: {
      en: 'Something went wrong. Please try again or reach us on WhatsApp.',
      ar: 'حدث خلل ما. برجاء المحاولة مرة أخرى أو التواصل عبر واتساب.'
    }
  };
  function tr(key) { return isAR ? T[key].ar : T[key].en; }

  let fab, panel, body, input, sendBtn, headTitle, headSub, waLabel, attachBtn, fileInput, previewBar, previewThumb, previewRemove;
  let isOpen = false;
  let hasWelcomed = false;
  let userHasSent = false;
  let welcomeEl = null;
  let sending = false;
  let pendingImage = null; // { base64, mime } -- ephemeral, cleared after send

  const IMAGE_MAX_DIM = 1280;
  const IMAGE_JPEG_QUALITY = 0.72;

  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(jpeg|png|webp|gif)$/.test(file.type)) { reject(new Error('unsupported_type')); return; }
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, IMAGE_MAX_DIM / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY);
        resolve({ base64: dataUrl.split(',')[1], mime: 'image/jpeg', previewUrl: dataUrl });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode_failed')); };
      img.src = url;
    });
  }

  function setPendingImage(data) {
    pendingImage = data ? { base64: data.base64, mime: data.mime } : null;
    if (!previewBar) return;
    if (data) {
      previewThumb.src = data.previewUrl;
      previewBar.classList.add('show');
    } else {
      previewBar.classList.remove('show');
      previewThumb.src = '';
    }
  }

  function build() {
    fab = document.createElement('button');
    fab.className = 'chat-fab';
    fab.setAttribute('aria-label', 'ONE+ Assistant');
    fab.innerHTML =
      '<svg class="chat-fab-chat" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/></svg>' +
      '<svg class="chat-fab-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

    panel = document.createElement('div');
    panel.className = 'chat-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'ONE+ Assistant chat');
    panel.innerHTML =
      '<div class="chat-head">' +
        '<div><div class="chat-head-title"></div><div class="chat-head-sub"><span class="dot"></span><span></span></div></div>' +
        '<button class="chat-close" aria-label="Close">×</button>' +
      '</div>' +
      '<div class="chat-body"></div>' +
      '<div class="chat-foot">' +
        '<div class="chat-preview"><img class="chat-preview-img" alt="" /><button class="chat-preview-remove" type="button" aria-label="Remove image">×</button></div>' +
        '<div class="chat-inputrow">' +
          '<button class="chat-attach" type="button" aria-label="Attach image"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"/></svg></button>' +
          '<input type="file" class="chat-file-input" accept="image/jpeg,image/png,image/webp,image/gif" hidden />' +
          '<textarea class="chat-input" rows="1" maxlength="1000"></textarea>' +
          '<input type="text" class="chat-honeypot" name="website" tabindex="-1" autocomplete="off" />' +
          '<button class="chat-send" aria-label="Send"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/></svg></button>' +
        '</div>' +
        '<a class="chat-wa" href="https://wa.me/966566369163" target="_blank" rel="noopener"><span class="wa-label"></span> <bdi class="ltr-num">+966 566 369 163</bdi></a>' +
      '</div>';

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    body = panel.querySelector('.chat-body');
    input = panel.querySelector('.chat-input');
    sendBtn = panel.querySelector('.chat-send');
    headTitle = panel.querySelector('.chat-head-title');
    headSub = panel.querySelector('.chat-head-sub span:last-child');
    waLabel = panel.querySelector('.wa-label');
    attachBtn = panel.querySelector('.chat-attach');
    fileInput = panel.querySelector('.chat-file-input');
    previewBar = panel.querySelector('.chat-preview');
    previewThumb = panel.querySelector('.chat-preview-img');
    previewRemove = panel.querySelector('.chat-preview-remove');

    fab.addEventListener('click', toggle);
    panel.querySelector('.chat-close').addEventListener('click', () => setOpen(false));
    sendBtn.addEventListener('click', send);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    });
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 88) + 'px';
    });
    attachBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      try {
        const data = await loadImageFile(file);
        setPendingImage(data);
      } catch (e) {
        addMessage('error', tr('genericError'));
      }
    });
    previewRemove.addEventListener('click', () => setPendingImage(null));

    updateAssistantLang();
  }

  function toggle() { setOpen(!isOpen); }
  function setOpen(open) {
    isOpen = open;
    fab.classList.toggle('open', open);
    panel.classList.toggle('open', open);
    if (open) {
      if (!hasWelcomed) {
        hasWelcomed = true;
        // Personalised opener: the assistant tailors a first line to the page the visitor
        // is on (a project → "seen the X stand?", an article → "reading about Y?", etc.).
        // Falls back to the static welcome if the request fails or is slow.
        welcomeEl = addMessage('assistant', tr('welcome'));
        fetch(WEBHOOK_URL, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'greeting', page: location.pathname, ref: document.referrer || '',
            lang: isAR ? 'ar' : 'en', session_id: getSessionId()
          })
        }).then((r) => r.json()).then((d) => {
          if (d && d.reply && welcomeEl && !userHasSent) welcomeEl.textContent = d.reply;
        }).catch(() => {});
      }
      setTimeout(() => input.focus(), 320);
    }
  }

  // Wraps LTR runs (phone numbers, emails, URLs) in <bdi> so Arabic replies don't
  // scramble embedded numbers/links (site-wide bdi.ltr-num pattern, see site.css FIX-1).
  // Escapes everything else first -- reply text is model-generated, never trust it as HTML.
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const LTR_RUN_RE = /(\+?\d[\d\s\-()]{5,}\d|[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}|https?:\/\/[^\s]+|www\.[^\s]+)/g;
  function renderMessageHtml(text) {
    return escapeHtml(text).split(LTR_RUN_RE).map((part, i) =>
      i % 2 === 1 ? '<bdi class="ltr-num">' + part + '</bdi>' : part
    ).join('');
  }

  function addMessage(role, text) {
    const el = document.createElement('div');
    el.className = 'chat-msg ' + role;
    el.innerHTML = renderMessageHtml(text);
    body.appendChild(el);
    body.scrollTop = body.scrollHeight;
    return el;
  }

  function showTyping() {
    const el = document.createElement('div');
    el.className = 'chat-typing';
    el.innerHTML = '<span></span><span></span><span></span>';
    body.appendChild(el);
    body.scrollTop = body.scrollHeight;
    return el;
  }

  async function send() {
    if (sending) return;
    const text = input.value.trim();
    const image = pendingImage;
    if (!text && !image) return;
    sending = true;
    userHasSent = true;
    sendBtn.disabled = true;
    addMessage('user', text || (isAR ? '(صورة مرفقة)' : '(Image attached)'));
    input.value = '';
    input.style.height = 'auto';
    setPendingImage(null);
    const typingEl = showTyping();

    try {
      const payload = {
        message: text,
        session_id: getSessionId(),
        lang: isAR ? 'ar' : 'en',
        website: panel.querySelector('.chat-honeypot').value
      };
      if (image) { payload.image_base64 = image.base64; payload.image_mime = image.mime; }
      const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      typingEl.remove();
      if (res.status === 429) {
        addMessage('error', data.reply || tr('genericError'));
      } else if (data && data.reply) {
        addMessage('assistant', data.reply);
      } else {
        addMessage('error', tr('genericError'));
      }
    } catch (err) {
      typingEl.remove();
      addMessage('error', tr('genericError'));
    } finally {
      sending = false;
      sendBtn.disabled = false;
    }
  }

  function updateAssistantLang() {
    if (!panel) return;
    headTitle.textContent = tr('title');
    headSub.textContent = tr('subtitle');
    input.placeholder = tr('placeholder');
    waLabel.textContent = tr('waLabel');
    if (welcomeEl && !userHasSent) welcomeEl.textContent = tr('welcome');
  }
  window.updateAssistantLang = updateAssistantLang;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();

/* ---------- RENDER-TO-REALITY SLIDER (UX-1) ---------- */
// Generic: works for any .rtr-frame on the page, driven purely by pointer position along
// the frame's own width. RTL-aware -- the CSS itself decides which side the reveal starts
// from, this only ever reports "how far across the frame, 0-100%", never a direction.
document.querySelectorAll('.rtr-frame').forEach(frame => {
  function setPos(clientX){
    const rect = frame.getBoundingClientRect();
    const pct = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    frame.style.setProperty('--rtr-pos', pct + '%');
  }
  let dragging = false;
  frame.addEventListener('pointerdown', e => { dragging = true; frame.setPointerCapture(e.pointerId); setPos(e.clientX); });
  frame.addEventListener('pointermove', e => { if (dragging) setPos(e.clientX); });
  frame.addEventListener('pointerup', () => { dragging = false; });
  frame.addEventListener('pointercancel', () => { dragging = false; });
});

/* ---------- SHARE BUTTON (Web Share API + copy-link fallback, UX-4) ---------- */
document.querySelectorAll('.share-btn').forEach(btn => {
  const label = btn.querySelector('span');
  const defaultHtml = label ? label.innerHTML : '';
  let resetTimer = null;
  btn.addEventListener('click', async () => {
    const title = btn.dataset.shareTitle || document.title;
    const text = btn.dataset.shareText || '';
    const url = location.href;
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; }
      catch (e) { if (e.name === 'AbortError') return; } // fall through to copy-link on real errors
    }
    try {
      await navigator.clipboard.writeText(url);
      if (label) {
        clearTimeout(resetTimer);
        label.textContent = isAR ? 'تم النسخ ✓' : 'Copied ✓';
        btn.classList.add('copied');
        resetTimer = setTimeout(() => { label.innerHTML = defaultHtml; btn.classList.remove('copied'); }, 2200);
      }
    } catch (e) { /* clipboard blocked (insecure context/permission) -- button stays clickable, no-op */ }
  });
});

/* ---------- HERO BULB GLIMMER (owner-approved canopy; subtle grouped warm glow) ----------
   Glow points are extracted from the actual hero masters into assets/data/hero-bulbs.json,
   so the glimmer sits on the real festoon bulbs. When the hero image changes, regenerate
   that file. The photograph itself stays static. */
(function(){
  const c = document.getElementById('hero-canvas'); if (!c) return;
  const hero = c.closest('.hero'); if (!hero) return;
  const ctx = c.getContext('2d'); if (!ctx) return;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const motion = window.matchMedia('(prefers-reduced-motion:reduce)');
  const mqMobile = window.matchMedia('(max-width:720px)');
  const META = {
    wide:     { iw: 4160, ih: 2340, apex: [0.496, 0.362], posY: 0.50 },
    portrait: { iw: 1080, ih: 1920, apex: [0.496, 0.5193] }
  };
  let bulbs = null, w = 0, h = 0, raf = null, t0 = 0;
  function key(){ return mqMobile.matches ? 'portrait' : 'wide'; }
  function resize(){
    const r = hero.getBoundingClientRect();
    w = c.width = Math.round(r.width * DPR); h = c.height = Math.round(r.height * DPR);
    c.style.width = r.width + 'px'; c.style.height = r.height + 'px';
  }
  /* replicate background-size:cover + background-position for the active image */
  function cover(){
    const m = META[key()]; const cw = w / DPR, ch = h / DPR;
    if (key() === 'portrait'){
      /* mobile CSS: background-size:100% auto, anchored top */
      const scale = cw / m.iw;
      return { m, ox: 0, oy: 0, scale };
    }
    const scale = Math.max(cw / m.iw, ch / m.ih);
    const dw = m.iw * scale, dh = m.ih * scale;
    return { m, ox: (cw - dw) / 2, oy: (ch - dh) * m.posY, scale };
  }
  /* group: 10 angular sectors around the apex x 2 distance rings -> 20 groups that glow in turn */
  function groupOf(x, y, apex){
    const dx = x - apex[0], dy = y - apex[1];
    const ang = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
    const ring = Math.hypot(dx, dy) > 0.16 ? 1 : 0;
    return Math.floor(ang / (Math.PI * 2) * 10) + ring * 10;
  }
  function draw(now){
    if (!bulbs || motion.matches) return;
    if (!t0) t0 = now;
    const t = (now - t0) / 1000;
    const k = key(); const { m, ox, oy, scale } = cover();
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'lighter';
    const pts = bulbs[k];
    for (let i = 0; i < pts.length; i++){
      const x = pts[i][0], y = pts[i][1];
      const g = groupOf(x, y, m.apex);
      /* slow wave: each group brightens in turn, one full sweep every 8s; per-bulb jitter keeps it organic */
      const jitter = ((x * 917 + y * 613) % 1) * 0.9;
      const phase = (t / 8) * Math.PI * 2 - g * (Math.PI * 2 / 20) - jitter;
      const wideView = (k === 'wide');
      const pulse = Math.pow(Math.max(0, Math.sin(phase)), wideView ? 2 : 3);
      const a = (wideView ? 0.9 : 0.55) * pulse;
      if (a < 0.02) continue;
      const px = (ox + x * m.iw * scale) * DPR, py = (oy + y * m.ih * scale) * DPR;
      const size = Math.max(0.30, Math.min(1, scale / 0.38));
      const rCore = (wideView ? 2.0 : 1.6) * DPR * size, rHalo = ((wideView ? 7 : 5) + (wideView ? 11 : 6) * pulse) * DPR * size;
      const grad = ctx.createRadialGradient(px, py, 0, px, py, rHalo);
      grad.addColorStop(0, 'rgba(255,216,150,' + a + ')');
      grad.addColorStop(0.45, 'rgba(255,196,110,' + (a * 0.5) + ')');
      grad.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(px, py, rHalo, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,180,' + Math.min(1, a * 1.2) + ')';
      ctx.beginPath(); ctx.arc(px, py, rCore * (0.8 + 0.5 * pulse), 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    raf = requestAnimationFrame(draw);
  }
  function start(){
    if (raf) cancelAnimationFrame(raf);
    if (!bulbs || motion.matches || document.hidden){ c.classList.remove('in'); return; }
    resize(); c.classList.add('in'); raf = requestAnimationFrame(draw);
  }
  fetch('/assets/data/hero-bulbs.json').then(r => r.json()).then(j => { bulbs = j; start(); }).catch(() => {});
  motion.addEventListener && motion.addEventListener('change', start);
  document.addEventListener('visibilitychange', start);
  let to; addEventListener('resize', () => { clearTimeout(to); to = setTimeout(start, 200); });
  mqMobile.addEventListener && mqMobile.addEventListener('change', start);
})();

/* ---------- WEEK-1: send the same brief via WhatsApp ---------- */
function sendFormWhatsApp(e){
  e.preventDefault();
  const form = document.querySelector('form.form');
  if (!form) return false;
  const v = id => (form.querySelector(id)?.value || '').trim();
  const lines = [
    isAR ? 'مرحبًا ONE+، أرغب في جناح لمعرض' : 'Hello ONE+, I would like a stand for an exhibition',
    (isAR ? 'الجهة: ' : 'Company: ') + (v('#f-co') || '—'),
    (isAR ? 'رقم التواصل: ' : 'Contact: ') + (v('#f-ph') || '—'),
    (isAR ? 'الفعالية: ' : 'Event: ') + (v('#f-ev') || '—'),
    (isAR ? 'المساحة التقريبية: ' : 'Approx. area: ') + (v('#f-ar') || '—'),
    v('#f-br') ? (isAR ? 'نبذة: ' : 'Brief: ') + v('#f-br') : ''
  ].filter(Boolean);
  try { if (window.__opTrack) window.__opTrack('whatsapp_click', { href: 'form-wa-send' }); } catch (e2) {}
  window.open('https://wa.me/966566369163?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  return false;
}

/* ---------- PROVA click-to-play facades: YouTube opens in a full-screen player ---------- */
(function(){
  let box = null, lastFocus = null, closing = false, inerted = [];
  function trapOn(){
    inerted = [];
    Array.from(document.body.children).forEach(el => {
      if (el === box || el.tagName === 'SCRIPT' || el.tagName === 'NOSCRIPT') return;
      inerted.push({ el, inert: el.hasAttribute('inert'), aria: el.getAttribute('aria-hidden') });
      el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true');
    });
  }
  function trapOff(){
    inerted.forEach(r => {
      if (!r.inert) r.el.removeAttribute('inert');
      if (r.aria === null) r.el.removeAttribute('aria-hidden'); else r.el.setAttribute('aria-hidden', r.aria);
    });
    inerted = [];
  }
  function onFocusIn(e){
    if (box && !box.contains(e.target)) { const c = box.querySelector('.yt-full-close'); if (c) c.focus({ preventScroll: true }); }
  }
  function onTab(e){
    if (e.key !== 'Tab' || !box) return;
    const c = box.querySelector('.yt-full-close'), f = box.querySelector('iframe');
    const a = document.activeElement;
    // Keep Tab / Shift+Tab inside the dialog: close button <-> frame.
    if (!box.contains(a)) { e.preventDefault(); c.focus({ preventScroll: true }); return; }
    if (a === c && e.shiftKey) { e.preventDefault(); f.focus({ preventScroll: true }); }
    else if (a === f && !e.shiftKey) { e.preventDefault(); c.focus({ preventScroll: true }); }
    else if (a === c && !e.shiftKey) { e.preventDefault(); f.focus({ preventScroll: true }); }
    else if (a === f && e.shiftKey) { e.preventDefault(); c.focus({ preventScroll: true }); }
  }
  function lockScroll(on){ document.documentElement.classList.toggle('yt-lock', on); }
  function close(){
    if (!box || closing) return;
    closing = true;
    const b = box; box = null;
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('keydown', onTab, true);
    document.removeEventListener('focusin', onFocusIn, true);
    trapOff();
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    try { if (document.fullscreenElement === b && document.exitFullscreen) document.exitFullscreen(); } catch (e) {}
    b.remove();
    lockScroll(false);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    closing = false;
  }
  function onKey(e){ if (e.key === 'Escape') { e.preventDefault(); close(); } }
  document.addEventListener('fullscreenchange', () => {
    // Leaving native fullscreen (Esc or system gesture) also returns to the page.
    if (box && !document.fullscreenElement && box.dataset.native === '1') close();
  });
  document.addEventListener('click', e => {
    const f = e.target.closest('.prova-facade');
    if (!f || !f.dataset.list) return;
    e.preventDefault();
    if (box) close();
    const isAR = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
    const idx = f.dataset.index ? `&index=${f.dataset.index}` : '';
    const src = f.dataset.vid ? `https://www.youtube-nocookie.com/embed/${f.dataset.vid}?autoplay=1&rel=0&playsinline=1` : `https://www.youtube-nocookie.com/embed/videoseries?list=${f.dataset.list}&autoplay=1&playsinline=1${idx}`;
    lastFocus = f;
    box = document.createElement('div');
    box.className = 'yt-full' + (f.classList.contains('prova-short') ? ' yt-full-short' : '');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', isAR ? 'مشغّل الفيديو' : 'Video player');
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'yt-full-close';
    x.setAttribute('aria-label', isAR ? 'إغلاق الفيديو' : 'Close video');
    x.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
    x.addEventListener('click', close);
    const stage = document.createElement('div');
    stage.className = 'yt-full-stage';
    const ifr = document.createElement('iframe');
    ifr.src = src;
    ifr.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
    ifr.allowFullscreen = true;
    ifr.title = 'ONE+ Prova on YouTube';
    ifr.tabIndex = 0;
    stage.appendChild(ifr);
    box.addEventListener('click', ev => { if (ev.target === box || ev.target === stage) close(); });
    // Boundary sentinels: Tab out of the cross-origin frame (either direction) lands here, not on the page body.
    const mk = toFrame => { const g = document.createElement('span'); g.className = 'yt-full-sentinel'; g.tabIndex = 0; g.setAttribute('data-yt-sentinel', toFrame ? 'start' : 'end');
      g.addEventListener('focus', () => { const t = toFrame ? box && box.querySelector('iframe') : box && box.querySelector('.yt-full-close'); if (t) t.focus({ preventScroll: true }); }); return g; };
    box.appendChild(mk(true)); box.appendChild(x); box.appendChild(stage); box.appendChild(mk(false));
    document.body.appendChild(box);
    trapOn();
    lockScroll(true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keydown', onTab, true);
    document.addEventListener('focusin', onFocusIn, true);
    // Native fullscreen where the browser allows it; the fixed overlay is the fallback (e.g. iPhone Safari).
    try {
      const rf = box.requestFullscreen || box.webkitRequestFullscreen;
      if (rf) {
        const r = rf.call(box);
        box.dataset.native = '1';
        const landscape = () => { try { if (box && !box.classList.contains('yt-full-short') && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e2) {} };
        if (r && r.then) r.then(landscape, () => { if (box) box.dataset.native = '0'; });
      }
    } catch (err) { box.dataset.native = '0'; }
    x.focus({ preventScroll: true });
  });
})();

/* ---------- YouTube cards: newest long video + 3 newest Shorts from data/youtube.json ---------- */
/* The static cards in the HTML are the fallback. Any fetch/shape problem leaves them untouched. */
(function(){
  const ID = /^[A-Za-z0-9_-]{11}$/;   // JS $ has no trailing-newline slip (and ids are typeof string checked)
  function apply(btn, item, label){
    if (!btn) return;
    if (btn.dataset.vid !== item.id) {
      btn.dataset.vid = item.id;
      const bg = btn.style.backgroundImage;
      if (bg) btn.style.backgroundImage = bg.replace(/\/vi\/[A-Za-z0-9_-]{11}\//, '/vi/' + item.id + '/');
    }
    // Genuine video title as the accessible name for the Shorts cards (no visible ordinal labels).
    // A blank/missing title never leaves the previous video's name on the card: use a generic one.
    if (label) {
      const t = (typeof item.title === 'string') ? item.title.trim() : '';
      const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
      btn.setAttribute('aria-label', t ? t.slice(0, 140) : (ar ? 'تشغيل الفيديو' : 'Play video'));
    }
  }
  function run(){
    fetch('/data/youtube.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(d => {
      const ok = x => x && typeof x === 'object' && typeof x.id === 'string' && ID.test(x.id);
      if (!d || !ok(d.long) || !Array.isArray(d.shorts) || d.shorts.length < 3 || !d.shorts.slice(0, 3).every(ok)) return;
      // All four cards must be different videos (no featured/Short overlap, no repeated Short).
      if (new Set([d.long.id, d.shorts[0].id, d.shorts[1].id, d.shorts[2].id]).size !== 4) return;
      const feature = document.querySelector('.prova-feature .prova-facade');
      const shorts = document.querySelectorAll('.prova-shorts-row .prova-facade');
      if (!feature || shorts.length < 3) return;
      apply(feature, d.long, false);
      for (let i = 0; i < 3; i++) apply(shorts[i], d.shorts[i], true);
    }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
