(() => {
  'use strict';
  const id = 'G-EX4JZRFP0E';
  const key = 'oneplus-analytics-choice-v1';
  const disableKey = `ga-disable-${id}`;
  const ar = document.documentElement.lang.toLowerCase().startsWith('ar');
  const copy = ar ? {
    note: 'نستخدم Google Analytics وملفات تعريف الارتباط لقياس استخدام الموقع. يمكنك إدارة Google Analytics من صفحة الخصوصية.',
    policy: 'سياسة الخصوصية', decline: 'إيقاف Google Analytics', allow: 'تشغيل Google Analytics', close: 'إغلاق',
  } : {
    note: 'We use Google Analytics and cookies to measure how this site is used. Manage Google Analytics on our privacy page.',
    policy: 'Privacy policy', decline: 'Turn off Google Analytics', allow: 'Turn on Google Analytics', close: 'Dismiss',
  };
  let choice = null;
  try { choice = localStorage.getItem(key); } catch {}
  window[disableKey] = choice === 'decline';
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
      send_page_view: false, page_location: location.origin + location.pathname, page_referrer: '', cookie_domain: 'none', cookie_path: '/',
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
    const footer = document.querySelector('footer') || document.body;
    const policy = document.createElement('a'); policy.href = ar ? '/ar/privacy/' : '/privacy/';
    policy.textContent = copy.policy; policy.className = 'oneplus-analytics-policy';
    const toggle = button(choice === 'decline' ? copy.allow : copy.decline, () => {
      save(choice === 'decline' ? 'allow' : 'decline'); location.reload();
    });
    toggle.className = 'oneplus-analytics-settings';
    footer.append(policy);
    const settings = document.querySelector('[data-ga4-settings]');
    if (settings) settings.append(toggle);
    let hidden = false;
    try { hidden = localStorage.getItem('oneplus-analytics-notice-v1') === 'dismissed'; } catch {}
    if (!settings && !hidden && choice !== 'decline') {
      const notice = document.createElement('aside'); notice.className = 'oneplus-analytics-notice';
      notice.setAttribute('aria-label', ar ? 'إشعار التحليلات' : 'Analytics notice');
      const note = document.createElement('p'); note.textContent = copy.note;
      const actions = document.createElement('div'); actions.className = 'oneplus-analytics-actions';
      const noticePolicy = policy.cloneNode(true);
      actions.append(noticePolicy,
        button(copy.close, () => {
          try { localStorage.setItem('oneplus-analytics-notice-v1', 'dismissed'); } catch {}
          notice.hidden = true;
        }));
      notice.append(note, actions); document.body.append(notice);
    }
    start();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, {once:true});
  else setup();
})();
