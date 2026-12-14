/* Ziddi Techies .COM - case-study image lightbox.
   Binds every [data-zoom-src] tile to the #zt-lightbox modal.
   Progressive enhancement: without this file the gallery still renders. */
(function () {
  'use strict';

  var lb = document.getElementById('zt-lightbox');
  if (!lb) return;

  var img = document.getElementById('zt-lightbox-img');
  var titleEl = document.getElementById('zt-lb-title');
  var subEl = document.getElementById('zt-lb-sub');
  var triggers = document.querySelectorAll('[data-zoom-src]');

  function open(src, title, sub) {
    if (!src || !img) return;
    img.setAttribute('src', src);
    img.setAttribute('alt', title || '');
    if (titleEl) titleEl.textContent = title || '';
    if (subEl) subEl.textContent = sub || '';
    lb.classList.add('is-open');
    document.body.classList.add('zt-lb-open');
  }

  function close() {
    lb.classList.remove('is-open');
    document.body.classList.remove('zt-lb-open');
    if (img) {
      img.removeAttribute('src');
      img.setAttribute('alt', '');
    }
  }

  Array.prototype.forEach.call(triggers, function (el) {
    var src = el.getAttribute('data-zoom-src');
    if (!src) return;
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.addEventListener('click', function () {
      open(src, el.getAttribute('data-zoom-title'), el.getAttribute('data-zoom-sub'));
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        el.click();
      }
    });
  });

  lb.addEventListener('click', function (e) {
    if (e.target === lb || (e.target.closest && e.target.closest('.zt-lightbox-close'))) {
      close();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && lb.classList.contains('is-open')) close();
  });
})();
