/* ilans.net - analytics for every page except the homepage (main.js handles that one).
   GoatCounter: no cookies, no personal data. Events carry a label and the page path only,
   never anything a visitor typed. Loaded by writing.js (writing, services, roles, try)
   and by a script tag on /cv/, /work/*, /lab/ and the 404 page. */
(function () {
  'use strict';
  if (window.__ilansTrack) return;
  window.__ilansTrack = true;

  if (!document.querySelector('script[data-goatcounter]')) {
    var gc = document.createElement('script');
    gc.async = true;
    gc.src = 'https://gc.zgo.at/count.js';
    gc.setAttribute('data-goatcounter', 'https://ilans.goatcounter.com/count');
    document.head.appendChild(gc);
  }

  function count(name) {
    var gcApi = window.goatcounter;
    if (gcApi && gcApi.count) gcApi.count({ path: name + ':' + location.pathname, event: true });
  }
  window.ilansTrack = count;

  function label(a) {
    var href = a.getAttribute('href') || '';
    if (a.hasAttribute('data-ask')) return 'cv-ask';
    if (/^mailto:/i.test(href)) return 'email-click';
    if (/wa\.me\//i.test(href)) return 'whatsapp-click';
    if (/t\.me\//i.test(href)) return 'telegram-click';
    if (/linkedin\.com/i.test(href)) return 'linkedin-click';
    if (/github\.com/i.test(href)) return 'github-click';
    if (/\.pdf(\?|#|$)/i.test(href)) return 'pdf-download';
    if (/(^|\/)cv\/?(index\.html)?(#.*)?$/i.test(href) && !/^\/cv\//.test(location.pathname)) return 'cv-open';
    if (/^https?:\/\/[a-z0-9-]+\.ilans\.net/i.test(href) || /apps\.apple\.com|chromewebstore|play\.google/i.test(href)) return 'demo-launch';
    return null;
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href], [data-ask]');
    if (!a) return;
    var name = label(a);
    if (name) count(name);
  }, true);
})();
