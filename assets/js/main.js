/* Ziddi Techies .COM — small progressive enhancements only. */
(function () {
  'use strict';

  // Mobile navigation
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('primary-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav.classList.toggle('open', !open);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        toggle.setAttribute('aria-expanded', 'false');
        nav.classList.remove('open');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  // Current year in footer
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  // Copy-to-clipboard for email addresses
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy]');
    if (!btn) return;
    var value = btn.getAttribute('data-copy');
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(value).then(function () {
      var old = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }).catch(function () { /* clipboard blocked: mailto link still works */ });
  });

  // Conversion & CTA click events (never submits forms, only observes link/button clicks)
  document.addEventListener('click', function (e) {
    if (typeof window.gtag !== 'function') return;
    var t = e.target && e.target.closest ? e.target.closest('a, button') : null;
    if (!t) return;

    var pagePath = location.pathname + location.search;
    var label = (t.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100);

    if (t.hasAttribute('data-copy')) {
      window.gtag('event', 'contact_click', {
        method: 'email_copy',
        destination: t.getAttribute('data-copy') || '',
        page_path: pagePath
      });
      return;
    }

    if (t.tagName !== 'A') return;
    var href = t.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') return;

    if (href.indexOf('mailto:') === 0) {
      window.gtag('event', 'contact_click', {
        method: 'email',
        destination: href.slice(7).split('?')[0],
        page_path: pagePath
      });
      return;
    }

    if (href.indexOf('tel:') === 0) {
      window.gtag('event', 'contact_click', {
        method: 'phone',
        destination: href.slice(4),
        page_path: pagePath
      });
      return;
    }

    if (href.indexOf('wa.me/') !== -1 || href.indexOf('api.whatsapp.com') !== -1) {
      window.gtag('event', 'whatsapp_click', {
        link_text: label,
        destination: href,
        page_path: pagePath
      });
      return;
    }

    // Primary CTA buttons only (nav links and WhatsApp links are not counted here)
    if (t.classList.contains('btn-primary')) {
      window.gtag('event', 'cta_click', {
        link_text: label,
        destination: href,
        page_path: pagePath
      });
    }
  });

  // Scroll reveal (only where supported, and never for reduced-motion users)
  var items = document.querySelectorAll('.reveal');
  if (items.length && 'IntersectionObserver' in window &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var seen = new WeakSet();
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var first = !seen.has(entry.target);
        seen.add(entry.target);
        if (entry.isIntersecting) {
          // Keep first-screen content static; animate only when scrolling reveals it.
          if (!first) entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    // Let IntersectionObserver calculate positions instead of forcing a synchronous
    // geometry scan through the full page during initial mobile rendering.
    items.forEach(function (el) { observer.observe(el); });
  }
})();
