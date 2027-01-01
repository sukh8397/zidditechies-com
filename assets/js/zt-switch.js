/**
 * ZIDDI TECHIES — Tactile Mechanical Toggle Switch Engine (Production)
 * - Upgrades header brand mark into the interactive Direction 01 theme switch
 * - Initializes any inline [data-zt-switch] controls (e.g. Hero System Modules)
 * - Adds Signal Amber scroll-progress ruler bar
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'zt-workbench-theme';
  var audioCtx = null;
  var noiseBuffer = null;

  function ensureAudio() {
    var AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!noiseBuffer) {
      var length = Math.floor(audioCtx.sampleRate * 0.06);
      noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
      }
    }
    return audioCtx;
  }

  function playPressTick() {
    try {
      var ctx = ensureAudio();
      if (!ctx) return;
      var now = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.Q.setValueAtTime(2.5, now);
      var gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.016);
    } catch (_) {}
  }

  function playMechanicalSnap(isOn) {
    try {
      var ctx = ensureAudio();
      if (!ctx) return;
      var now = ctx.currentTime;

      var noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isOn ? 1450 : 1050, now);
      bp.Q.setValueAtTime(1.8, now);
      var nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.032);

      var osc = ctx.createOscillator();
      var oGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isOn ? 320 : 240, now);
      osc.frequency.exponentialRampToValueAtTime(isOn ? 95 : 75, now + 0.032);
      oGain.gain.setValueAtTime(0.16, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      osc.connect(oGain);
      oGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch (_) {}
  }

  function renderSwitchSVG(widthPx) {
    return (
      '<svg class="zt-switch-svg" style="--switch-width:' + widthPx + 'px" viewBox="0 0 120 68" fill="none" aria-hidden="true">' +
        '<rect class="zt-switch-housing" x="4" y="4" width="112" height="60" rx="13" stroke-width="5.5"/>' +
        '<g class="zt-rocker-group zt-rocker-on">' +
          '<path d="M58 51.5H102C101 55.5 97.5 57.5 92.5 57.5L64 54.5L58 51.5Z" fill="#D1D5DB" opacity="0.85"/>' +
          '<rect class="zt-switch-well" x="13" y="15" width="52" height="38" rx="7"/>' +
          '<path class="zt-switch-well" d="M54 15L91 11.5C97.5 11 104 14 104 20V46.5C104 51 100.5 53.5 95 53.5L54 53V15Z"/>' +
          '<path class="zt-amber-face" d="M61 18.5C61 17.7 61.6 17.1 62.4 17L85.8 15.2C86.6 15.1 87.3 15.7 87.3 16.5V47.6C87.3 48.4 86.7 49 85.9 49.1L62.5 50.4C61.7 50.4 61 49.8 61 49V18.5Z" fill="#F59E0B"/>' +
          '<path class="zt-amber-face" d="M91.8 16.3C91.8 15.6 92.5 15.1 93.2 15.4L97.8 17.3C98.4 17.6 98.8 18.1 98.8 18.8V46.5C98.8 47.2 98.3 47.8 97.6 47.9L93.1 48.8C92.4 48.9 91.8 48.4 91.8 47.7V16.3Z" fill="#F59E0B"/>' +
        '</g>' +
        '<g transform="translate(120, 0) scale(-1, 1)">' +
        '<g class="zt-rocker-group zt-rocker-off">' +
          '<path d="M58 51.5H102C101 55.5 97.5 57.5 92.5 57.5L64 54.5L58 51.5Z" fill="#D1D5DB" opacity="0.55"/>' +
          '<rect class="zt-switch-well" x="13" y="15" width="52" height="38" rx="7"/>' +
          '<path class="zt-switch-well" d="M54 15L91 11.5C97.5 11 104 14 104 20V46.5C104 51 100.5 53.5 95 53.5L54 53V15Z"/>' +
          '<path d="M61 18.5C61 17.7 61.6 17.1 62.4 17L85.8 15.2C86.6 15.1 87.3 15.7 87.3 16.5V47.6C87.3 48.4 86.7 49 85.9 49.1L62.5 50.4C61.7 50.4 61 49.8 61 49V18.5Z" fill="#6B7280"/>' +
          '<path d="M91.8 16.3C91.8 15.6 92.5 15.1 93.2 15.4L97.8 17.3C98.4 17.6 98.8 18.1 98.8 18.8V46.5C98.8 47.2 98.3 47.8 97.6 47.9L93.1 48.8C92.4 48.9 91.8 48.4 91.8 47.7V16.3Z" fill="#9CA3AF"/>' +
        '</g>' +
        '</g>' +
      '</svg>'
    );
  }

  function wireSwitchButton(btn, size, initialOn, onToggle) {
    btn.classList.add('zt-switch-btn');
    btn.setAttribute('role', 'switch');
    btn.setAttribute('aria-checked', String(initialOn));
    btn.innerHTML = renderSwitchSVG(size);

    btn.addEventListener('pointerdown', function () {
      btn.classList.add('is-pressed');
      playPressTick();
    });
    var release = function () { btn.classList.remove('is-pressed'); };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var nextOn = btn.getAttribute('aria-checked') !== 'true';
      btn.setAttribute('aria-checked', String(nextOn));
      playMechanicalSnap(nextOn);
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
      if (onToggle) onToggle(nextOn);
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(STORAGE_KEY, theme); } catch (_) {}
  }

  function initHeaderSwitch() {
    var saved = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    try {
      var stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') saved = stored;
    } catch (_) {}
    applyTheme(saved);

    var brandImg = document.querySelector('.site-header .brand-mark');
    if (!brandImg) return;
    var brand = brandImg.closest('a.brand');
    if (!brand || !brand.parentNode) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Toggle Workbench Light / Matte Graphite Dark theme');
    btn.title = 'Click to flip Workbench / Matte Graphite mode';

    // Keep the rocker visually beside the wordmark but outside the home link.
    var controls = document.createElement('div');
    controls.className = 'zt-brand-controls';
    brand.parentNode.insertBefore(controls, brand);
    controls.appendChild(btn);
    controls.appendChild(brand);
    brandImg.remove();

    wireSwitchButton(btn, 52, saved === 'light', function (nextOn) {
      applyTheme(nextOn ? 'light' : 'dark');
    });

    function sync() {
      var current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      try {
        var stored = localStorage.getItem(STORAGE_KEY);
        if (stored === 'dark' || stored === 'light') current = stored;
      } catch (_) {}
      applyTheme(current);
      btn.setAttribute('aria-checked', String(current === 'light'));
    }
    window.addEventListener('storage', function (event) {
      if (event.key === STORAGE_KEY || event.key === null) sync();
    });
    window.addEventListener('pageshow', sync);
  }

  function initInlineSwitches() {
    var inlineSwitches = document.querySelectorAll('[data-zt-switch]');
    if (!inlineSwitches.length) return;

    var statusEl = document.getElementById('sys-active-count');
    var updateCount = function () {
      if (!statusEl) return;
      var total = inlineSwitches.length;
      var active = 0;
      inlineSwitches.forEach(function (sw) {
        if (sw.getAttribute('aria-checked') === 'true') active++;
      });
      statusEl.textContent = '● ' + active + '/' + total + ' ACTIVE';
    };

    inlineSwitches.forEach(function (el) {
      var size = Number(el.getAttribute('data-size') || 38);
      var initial = el.getAttribute('data-state') !== 'off';
      wireSwitchButton(el, size, initial, function (nextOn) {
        var row = el.closest('.sys-row');
        if (row) row.setAttribute('data-module-on', String(nextOn));
        updateCount();

        if (el.id === 'pricing-currency-switch') {
          var prices = document.querySelectorAll('.zt-price');
          prices.forEach(function (p) {
            p.textContent = nextOn ? p.getAttribute('data-usd') : p.getAttribute('data-inr');
          });
          var inrLbl = document.getElementById('currency-label-inr');
          var usdLbl = document.getElementById('currency-label-usd');
          if (inrLbl && usdLbl) {
            inrLbl.style.fontWeight = nextOn ? '400' : '700';
            inrLbl.style.color = nextOn ? 'var(--muted)' : 'var(--text)';
            usdLbl.style.fontWeight = nextOn ? '700' : '400';
            usdLbl.style.color = nextOn ? 'var(--text)' : 'var(--muted)';
          }
        }
      });
    });

    updateCount();
  }

  function initScrollRuler() {
    var bar = document.createElement('div');
    bar.className = 'zt-scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    var frame = 0;
    var lastWidth = '';
    var update = function () {
      frame = 0;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      var width = pct.toFixed(1) + '%';
      if (width !== lastWidth) {
        lastWidth = width;
        bar.style.width = width;
      }
    };
    var onScroll = function () {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    onScroll();
  }

  function init() {
    initHeaderSwitch();
    initInlineSwitches();
    initScrollRuler();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
