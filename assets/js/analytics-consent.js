(() => {
  'use strict';
  const id = 'G-EX4JZRFP0E';
  const key = 'oneplus-analytics-choice-v1';
  const disableKey = `ga-disable-${id}`;
  const ar = document.documentElement.lang.toLowerCase().startsWith('ar');
  const copy = ar ? {
    title: 'تحليلات الموقع', note: 'لو وافقت، هنستخدم Google Analytics وملفات تعريف الارتباط لقياس زيارات الموقع والصفحات المستخدمة. رفضك لا يؤثر على استخدام الموقع. تقدر تغيّر اختيارك من زر إعدادات الخصوصية.',
    allow: 'السماح بالتحليلات', decline: 'رفض التحليلات', settings: 'إعدادات الخصوصية', close: 'إغلاق',
  } : {
    title: 'Website analytics', note: 'If you agree, we use Google Analytics and cookies to measure visits and which pages are used. Declining does not affect your use of the site. You can change your choice in Privacy settings.',
    allow: 'Allow analytics', decline: 'Decline analytics', settings: 'Privacy settings', close: 'Close',
  };
  let choice = null;
  try { choice = localStorage.getItem(key); } catch {}
  window[disableKey] = choice !== 'allow';
  let started = false;
  function start() {
    if (started || window[disableKey]) return;
    started = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    });
    window.gtag('js', new Date());
    window.gtag('config', id, {
      allow_google_signals: false, allow_ad_personalization_signals: false,
      send_page_view: false, cookie_domain: 'none', cookie_path: '/',
    });
    window.gtag('event', 'page_view', {send_to: id, page_location: location.origin + location.pathname,
      page_title: document.title, page_referrer: ''});
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(tag);
  }
  function save(next) {
    choice = next;
    window[disableKey] = next !== 'allow';
    try { localStorage.setItem(key, next); } catch {}
    if (next === 'allow') {
      if (started && window.gtag) window.gtag('consent', 'update', {analytics_storage: 'granted'});
      start();
    } else {
      if (started && window.gtag) window.gtag('consent', 'update', {analytics_storage: 'denied'});
      const names = new Set(['_ga', `_ga_${id.slice(2)}`]);
      for (const cookie of document.cookie.split(';')) {
        const name = cookie.split('=')[0].trim();
        if (names.has(name)) document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
      }
    }
  }
  function button(text, handle) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    b.addEventListener('click', handle); return b;
  }
  function setup() {
    // Redirect stubs are not content and must not record the navigation twice.
    if (document.querySelector('meta[http-equiv="refresh" i], meta[name="robots"][content*="noindex" i]')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'oneplus-analytics-dialog';
    dialog.setAttribute('aria-labelledby', 'oneplus-analytics-title');
    dialog.setAttribute('aria-describedby', 'oneplus-analytics-note');
    const title = document.createElement('h2'); title.id = 'oneplus-analytics-title'; title.textContent = copy.title;
    const note = document.createElement('p'); note.id = 'oneplus-analytics-note'; note.textContent = copy.note;
    const settings = button(copy.settings, () => dialog.showModal());
    settings.className = 'oneplus-analytics-settings';
    const actions = document.createElement('div'); actions.className = 'oneplus-analytics-actions';
    actions.append(button(copy.allow, () => { save('allow'); dialog.close(); }),
      button(copy.decline, () => { save('decline'); dialog.close(); }), button(copy.close, () => dialog.close()));
    dialog.addEventListener('close', () => settings.focus({preventScroll: true}));
    dialog.append(title, note, actions);
    (document.querySelector('footer') || document.body).append(settings);
    document.body.append(dialog);
    if (choice === 'allow') start();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, {once:true});
  else setup();
})();
