(function () {
  'use strict';

  var UTM_KEY = 'ocw-utm';
  var ENTRY_KEY = 'ocw-entry';
  var CLARITY_ID = 'zo55j91n23';
  var EEA_ZONES = ['Atlantic/Reykjavik', 'Atlantic/Canary', 'Atlantic/Madeira', 'Atlantic/Azores', 'Atlantic/Faroe'];

  try {
    var qs = window.location.search || '';
    if (qs.indexOf('ocw_internal=1') !== -1) {
      window.localStorage.setItem('ocw-internal', '1');
    } else if (qs.indexOf('ocw_internal=0') !== -1) {
      window.localStorage.removeItem('ocw-internal');
    }
  } catch (e) {}

  function isProd() {
    try { return window.location.hostname === 'openchemworks.com'; } catch (e) { return false; }
  }

  function isInternal() {
    try { return window.localStorage.getItem('ocw-internal') === '1'; } catch (e) { return false; }
  }

  function inEeaRegion() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      return tz.indexOf('Europe/') === 0 || EEA_ZONES.indexOf(tz) !== -1;
    } catch (e) { return false; }
  }

  function loadUtm() {
    var out = {};
    try {
      var q = new URLSearchParams(window.location.search);
      var fromUrl = {};
      ['source', 'medium', 'campaign'].forEach(function (k) {
        var v = q.get('utm_' + k);
        if (v) { fromUrl[k] = v.slice(0, 100); }
      });
      if (Object.keys(fromUrl).length) {
        try { window.sessionStorage.setItem(UTM_KEY, JSON.stringify(fromUrl)); } catch (e) {}
        return fromUrl;
      }
      try {
        var saved = JSON.parse(window.sessionStorage.getItem(UTM_KEY) || 'null');
        if (saved && typeof saved === 'object') {
          ['source', 'medium', 'campaign'].forEach(function (k) {
            if (typeof saved[k] === 'string' && saved[k]) { out[k] = saved[k]; }
          });
        }
      } catch (e) {}
    } catch (e) {}
    return out;
  }

  function pageGroup(path) {
    var p = String(path || '').toLowerCase();
    var rules = [
      ['qc_proof', /^\/qc/],
      ['bench_notes', /^\/bench-notes/],
      ['cdmo', /contract-manufacturers|lab-overflow|cleanup-overflow|subcontract|analyzer-vs-send-out|method-development/],
      ['bioprocess', /cell-culture|spent-media|fermentation|cell-and-gene|cultivated-meat|cell-free|bioreactor|ammonia-cell|^\/notes|peptones|ammonia-glutamine|depletion-atlas|overflow|\/analytes\/ammonia|bioprocess-ai/],
      ['supplement_food', /supplement|creatine|protein-content|sports-nutrition|protein-powders|protein-bars|protein-drink|protein-amino-spiking|verify-bcaa|food|sauces|seasoning|pet-food|animal-feed|plant-based|hydrolysates|label|collagen|homemade|nitrogen-math|medical-nutrition|pre-compliance|biostimulants|peptide-net|sauce|soy|gumm|melatonin|aquaculture|insect-meal|wheat-protein|energy-preworkout|sleep-calm|5-ala/],
      ['preclinical_geochem', /plasma|urine|sediment-soil-thaa/],
      ['lab_shoppers', /^\/$|^\/index|^\/go|^\/services\/?$|^\/services\/(amino-acid-analysis|total-amino-acid-analysis|accq-tag|overnight|sample-submission|coa-analytical)|^\/pricing|^\/quote|^\/about|choosing-an-amino-acid-analysis|price-index|amino-acid-analysis-cost|amino-acid-testing-cost|accredited-amino-acid|how-much-sample|^\/(insights|applications|jobs|tools)\/?$/],
      ['method_learners', /^\/methods|choosing-an-amino-acid-method|hydrolysis-losses|reading-a-lab-report|unit-converter/],
      ['curiosity', /^\/analytes|nitrogen-conversion|protein-quality|essential-amino|free-glutamate|free-vs-total|what-does-an-amino-acid-panel/]
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i][1].test(p)) { return rules[i][0]; }
    }
    return 'other';
  }

  var utm = loadUtm();
  var group = pageGroup(window.location.pathname);

  var exp = '';
  try {
    var expMeta = document.querySelector('meta[name="ocw-exp"]');
    if (expMeta) { exp = String(expMeta.getAttribute('content') || '').slice(0, 40); }
  } catch (e) {}

  function loadEntry() {
    try {
      var raw = window.sessionStorage.getItem(ENTRY_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.landing_page) { return parsed; }
      }
      var refHost = '';
      try {
        if (document.referrer) {
          refHost = (new URL(document.referrer)).hostname.slice(0, 80);
        }
      } catch (e) {}
      var created = {
        landing_page: String(window.location.pathname || '/').slice(0, 120),
        entry_group: group,
        ref_host: refHost || '(direct)'
      };
      try { window.sessionStorage.setItem(ENTRY_KEY, JSON.stringify(created)); } catch (e) {}
      return created;
    } catch (e) {
      return {
        landing_page: String(window.location.pathname || '/').slice(0, 120),
        entry_group: group,
        ref_host: '(direct)'
      };
    }
  }

  var entryInfo = loadEntry();
  var HIGH_INTENT = {
    booking_intent: true,
    booking_submit: true,
    email_click: true,
    copy_contact: true,
    lead_capture_submit: true,
    quote_click: true,
    quote_submit: true
  };

  function send(name, params) {
    try {
      if (!isProd() || isInternal()) { return; }
      if (typeof window.gtag === 'function') {
        params = params || {};
        if (!params.page_group) { params.page_group = group; }
        params.exp = exp || 'none';
        if (HIGH_INTENT[name]) {
          params.landing_page = entryInfo.landing_page;
          params.entry_group = entryInfo.entry_group;
        }
        for (var k in utm) {
          if (Object.prototype.hasOwnProperty.call(utm, k)) { params[k] = utm[k]; }
        }
        window.gtag('event', name, params);
      }
    } catch (e) {}
  }

  window.ocwTrack = function (name, params) {
    send(name, params || { page_path: window.location.pathname });
  };

  try {
    if (isProd() && !isInternal() && typeof window.gtag === 'function') {
      window.gtag('set', { page_group: group, exp: exp || 'none' });
    }
  } catch (e) {}

  function bootClarity() {
    try {
      if (!CLARITY_ID || !isProd() || isInternal() || window.__ocwClarityLoaded) { return; }
      var consentVal = null;
      try { consentVal = window.localStorage.getItem('ocw-consent'); } catch (e) {}
      if (inEeaRegion() && consentVal !== 'granted') {
        if (!window.__ocwClarityWait) {
          window.__ocwClarityWait = true;
          window.addEventListener('ocw:consent-granted', bootClarity, { once: true });
        }
        return;
      }
      window.__ocwClarityLoaded = true;
      (function (c, l, a, r, i, t, y) {
        c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
        t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
        y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
      })(window, document, 'clarity', 'script', CLARITY_ID);
      if (typeof window.clarity === 'function') {
        window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
        window.clarity('set', 'page_group', group);
        if (exp) { window.clarity('set', 'exp', exp); }
      }
    } catch (e) {}
  }
  bootClarity();

  function closestEl(node, selector) {
    try {
      var el = node && node.nodeType === 1 ? node : node && node.parentElement;
      return el && el.closest ? el.closest(selector) : null;
    } catch (e) {
      return null;
    }
  }

  function ctaSlot(el) {
    if (!el || !el.closest) { return 'body'; }
    var slotted = el.closest('[data-cta-slot]');
    if (slotted) {
      var val = String(slotted.getAttribute('data-cta-slot') || '').trim();
      if (val) { return val.slice(0, 60); }
    }
    if (el.closest('header, .ubar')) { return 'header'; }
    if (el.closest('.lot-strip')) { return 'lot_strip'; }
    if (el.closest('.run-strip')) { return 'run_strip'; }
    if (el.closest('.calc-cta')) { return 'calculator'; }
    if (el.closest('.hx, .phero')) { return 'hero'; }
    if (el.closest('.cta-band')) { return 'cta_band'; }
    if (el.closest('footer')) { return 'footer'; }
    return 'body';
  }

  function linkMeta(el) {
    var txt = (el && el.textContent ? el.textContent : '').trim().replace(/\s+/g, ' ').slice(0, 60);
    return {
      page_path: window.location.pathname,
      link_url: (el && el.getAttribute('href')) || '',
      cta_slot: ctaSlot(el),
      link_text: txt
    };
  }

  document.addEventListener('click', function (ev) {
    try {
      var target = ev.target;
      var link;

      link = closestEl(target, 'a[href*="/pricing#order"], a[href*="?add="], a[href="#order"]');
      if (link) {
        send('order_samples_click', linkMeta(link));
      }

      link = closestEl(target, 'a[href^="/quote"]');
      if (link) {
        send('quote_click', linkMeta(link));
      }

      link = closestEl(target, 'a[href^="mailto:"]');
      if (link) {
        send('email_click', linkMeta(link));
      }

      link = closestEl(target, 'a[href$=".pdf"]');
      if (link) {
        send('report_pdf_click', linkMeta(link));
      }

      link = closestEl(target, 'a[href$=".csv"], a[href$=".py"]');
      if (link) {
        send('dataset_download', linkMeta(link));
      }

      link = closestEl(target, 'a[href$=".xlsx"]');
      if (link) {
        send('sample_sheet_download', linkMeta(link));
      }
    } catch (e) {}
  }, true);

  // Scroll depth milestones (25 / 50 / 75%)
  (function () {
    var marks = [25, 50, 75];
    var fired = {};
    var ticking = false;
    function checkScroll() {
      ticking = false;
      try {
        var doc = document.documentElement;
        var body = document.body;
        var scrollTop = window.pageYOffset || doc.scrollTop || (body && body.scrollTop) || 0;
        var winH = window.innerHeight || doc.clientHeight || 0;
        var fullH = Math.max(doc.scrollHeight || 0, (body && body.scrollHeight) || 0);
        if (!fullH || fullH <= winH) { return; }
        var pct = Math.min(100, Math.round(((scrollTop + winH) / fullH) * 100));
        for (var i = 0; i < marks.length; i++) {
          var m = marks[i];
          if (pct >= m && !fired[m]) {
            fired[m] = true;
            send('scroll_depth', { percent_scrolled: m, page_path: window.location.pathname });
          }
        }
      } catch (e) {}
    }
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(checkScroll);
      }
    }, { passive: true });
  })();

  // FAQ <details> interaction tracking
  document.addEventListener('toggle', function (ev) {
    try {
      var el = ev.target;
      if (el && el.tagName === 'DETAILS' && el.open) {
        var sum = el.querySelector('summary');
        var q = (sum && sum.textContent ? sum.textContent : '').trim().replace(/\s+/g, ' ').slice(0, 100);
        if (q) {
          send('faq_open', { faq_question: q, page_path: window.location.pathname });
        }
      }
    } catch (e) {}
  }, true);

  // Copy contact email / lab address detection
  document.addEventListener('copy', function () {
    try {
      var sel = window.getSelection ? String(window.getSelection()) : '';
      var low = sel.toLowerCase();
      var hasEmail = low.indexOf('openchemworks.com') !== -1;
      var hasAddr = low.indexOf('720 olive') !== -1;
      if (hasEmail || hasAddr) {
        send('copy_contact', {
          copied_type: hasEmail ? 'email' : 'address',
          page_path: window.location.pathname
        });
      }
    } catch (e) {}
  });

  // 404 broken-link referrer tracking
  function check404() {
    try {
      if (document.body && document.body.getAttribute('data-page') === '404') {
        send('page_not_found', {
          broken_path: window.location.pathname,
          referrer: (document.referrer || '(direct)').slice(0, 160)
        });
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', check404);
  } else {
    check404();
  }
})();
