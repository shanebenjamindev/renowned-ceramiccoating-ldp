/* Ceramic Coating landing page: page behaviour (reveal, header, before/after, FAQ, steps).
   Loaded with `defer`, so the DOM is ready when this runs. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* Scroll reveal for .dm-rv elements. The inline head script adds .js-rv to <html>
     and removes it after 2.5s if this never marks the page ready. */
  function initReveal() {
    var root = document.documentElement;
    var els = $$('.dm-rv');
    if (!els.length) { root.classList.remove('js-rv'); return; }
    if (reduceMotion || !('IntersectionObserver' in window) || !root.classList.contains('js-rv')) {
      root.classList.remove('js-rv');
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    root.setAttribute('data-rv-ready', '');

    var show = function (el, delay) {
      el.style.transitionDelay = delay + 'ms';
      el.classList.add('is-in');
      setTimeout(function () {
        el.classList.remove('dm-rv');
        el.style.transitionDelay = '';
      }, delay + 1150);
    };
    var io = new IntersectionObserver(function (entries) {
      entries.filter(function (e) { return e.isIntersecting; }).forEach(function (e, n) {
        var pending = $$('.dm-rv', e.target.parentNode).filter(function (s) { return !s.classList.contains('is-in'); });
        var i = Math.max(0, pending.indexOf(e.target));
        show(e.target, Math.min(Math.max(i, n) * 90, 360));
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });

    // Catch anything already on screen that the observer missed.
    var sweep = function () {
      els.forEach(function (el) {
        if (el.classList.contains('is-in')) return;
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) show(el, 0);
      });
    };
    window.addEventListener('load', sweep);
    setTimeout(sweep, 1200);
  }

  /* Fade lazy images in once loaded (3s fallback in case load never fires). */
  function initLazyFade() {
    if (reduceMotion || !document.documentElement.classList.contains('js-rv')) return;
    var watch = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        watch.unobserve(e.target);
        setTimeout(function () { if (e.target._lzDone) e.target._lzDone(); }, 3000);
      });
    }) : null;

    $$('img[loading="lazy"]').forEach(function (img) {
      if (img.complete && img.naturalWidth) return;
      if (img.closest('[aria-hidden="true"]') && !img.closest('.dm-compare')) return;
      img.classList.add('is-lz');
      var done = false;
      img._lzDone = function () {
        if (done) return;
        done = true;
        img.classList.add('is-lz-t');
        requestAnimationFrame(function () { img.classList.remove('is-lz'); });
        setTimeout(function () { img.classList.remove('is-lz-t'); }, 1000);
      };
      img.addEventListener('load', img._lzDone, { once: true });
      img.addEventListener('error', img._lzDone, { once: true });
      if (watch) watch.observe(img);
    });
  }

  /* Header: compact style after scrolling; expose its height as --inst-top for the sticky process aside. */
  function initHeader() {
    var header = $('#dm-header');
    if (!header) return;
    var tick = function () { header.classList.toggle('is-stuck', window.scrollY > 24); };
    tick();
    window.addEventListener('scroll', tick, { passive: true });

    var process = $('#process');
    if (!process) return;
    var setTop = function () { process.style.setProperty('--inst-top', header.offsetHeight + 'px'); };
    setTop();
    if ('ResizeObserver' in window) new ResizeObserver(setTop).observe(header);
  }

  /* Before/after panel: rub the "before" layer away on a canvas. */
  function initCompareScrub() {
    var fig = $('[data-scrub]');
    var cv = fig && $('canvas', fig);
    var src = fig && $('.dm-compare__before', fig);
    if (!cv || !src || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var pad = $('.dm-compare__pad', fig);
    var tag = $('[data-scrub-tag]', fig);
    var meter = $('[data-scrub-meter]', fig);
    var btn = $('[data-scrub-btn]', fig);
    var img = new Image();
    var COLS = 48, ROWS = 27, FINISH = 0.6;
    var W = 0, H = 0, R = 60, dpr = 1, brush = null;
    var grid = [], hit = 0, done = false, ready = false;

    var cover = function () {
      var s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, (W - dw) / 2 * dpr, (H - dh) / 2 * dpr, dw * dpr, dh * dpr);
    };
    var makeBrush = function () {
      var d = Math.ceil(R * 2 * dpr);
      brush = document.createElement('canvas');
      brush.width = brush.height = d;
      var b = brush.getContext('2d');
      var g = b.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, d / 2);
      g.addColorStop(0, 'rgba(0,0,0,.95)');
      g.addColorStop(0.55, 'rgba(0,0,0,.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = g;
      b.fillRect(0, 0, d, d);
    };
    var resetGrid = function () {
      grid = new Array(COLS * ROWS).fill(0);
      hit = 0;
      if (meter) meter.style.transform = 'scaleX(0)';
    };
    var size = function () {
      var r = fig.getBoundingClientRect();
      if (!r.width) return;
      W = r.width; H = r.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      R = Math.max(30, Math.min(78, W * 0.062));
      fig.style.setProperty('--pad', (R * 1.6).toFixed(0) + 'px');
      makeBrush();
      if (!done) { cover(); resetGrid(); }
    };

    // Track how much of the panel has been rubbed, on a coarse grid.
    var mark = function (x, y) {
      var cw = W / COLS, ch = H / ROWS, rr = R * 0.7;
      var c0 = Math.max(0, Math.floor((x - rr) / cw)), c1 = Math.min(COLS - 1, Math.floor((x + rr) / cw));
      var r0 = Math.max(0, Math.floor((y - rr) / ch)), r1 = Math.min(ROWS - 1, Math.floor((y + rr) / ch));
      for (var r = r0; r <= r1; r++) {
        for (var c = c0; c <= c1; c++) {
          var dx = (c + 0.5) * cw - x, dy = (r + 0.5) * ch - y, k = r * COLS + c;
          if (!grid[k] && dx * dx + dy * dy <= rr * rr) { grid[k] = 1; hit++; }
        }
      }
    };
    var stamp = function (x, y) {
      var d = brush.width;
      ctx.drawImage(brush, x * dpr - d / 2, y * dpr - d / 2);
      mark(x, y);
    };

    var last = null, queue = [], raf = 0;
    var flush = function () {
      raf = 0;
      if (done || !ready) { queue = []; return; }
      ctx.globalCompositeOperation = 'destination-out';
      queue.forEach(function (p) {
        if (p.lift) { last = null; return; }
        if (last) {
          var dx = p.x - last.x, dy = p.y - last.y;
          var n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / (R * 0.22));
          for (var i = 1; i <= n; i++) stamp(last.x + dx * i / n, last.y + dy * i / n);
        } else {
          stamp(p.x, p.y);
        }
        last = p;
      });
      queue = [];
      var progress = hit / grid.length;
      if (meter) meter.style.transform = 'scaleX(' + Math.min(1, progress / FINISH).toFixed(3) + ')';
      if (progress >= FINISH) finish();
    };
    var enqueue = function (p) {
      queue.push(p);
      if (!raf) raf = requestAnimationFrame(flush);
    };
    var push = function (x, y) { enqueue({ x: x, y: y }); };
    var lift = function () { enqueue({ lift: true }); };

    var finish = function () {
      if (done) return;
      done = true;
      fig.classList.add('is-done', 'is-started');
      if (!reduceMotion) {
        fig.classList.remove('is-shine');
        void fig.offsetWidth; // restart the shine animation
        fig.classList.add('is-shine');
      }
      if (tag) tag.textContent = 'After';
      if (btn) btn.textContent = 'Polish again';
      if (meter) meter.style.transform = 'scaleX(1)';
    };
    var again = function () {
      done = false;
      last = null;
      fig.classList.remove('is-done', 'is-shine', 'is-started');
      if (tag) tag.textContent = 'Before';
      if (btn) btn.textContent = 'Show the finish';
      cover();
      resetGrid();
    };
    if (btn) btn.addEventListener('click', function () { if (ready) (done ? again : finish)(); });

    var at = function (e) {
      var r = fig.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    var started = function () { fig.classList.add('is-started'); };
    var down = false;

    fig.addEventListener('pointerdown', function (e) {
      if (e.target === btn || !ready || e.pointerType === 'mouse') return;
      fig.classList.add('is-touch');
      if (done) return;
      down = true;
      try { fig.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ }
      var p = at(e);
      lift();
      push(p.x, p.y);
      started();
    });
    fig.addEventListener('pointermove', function (e) {
      if (!ready) return;
      if (e.target === btn) { fig.classList.remove('is-pad'); return; }
      var list = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
      if (!list.length) list = [e];
      var rub = function () { list.forEach(function (ev) { var q = at(ev); push(q.x, q.y); }); };
      if (e.pointerType === 'mouse') {
        var p = at(e);
        if (pad) pad.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0)';
        fig.classList.add('is-pad');
        if (done) return;
        rub();
        started();
      } else if (down && !done) {
        if (e.cancelable) e.preventDefault();
        rub();
      }
    });
    var up = function () { down = false; lift(); };
    fig.addEventListener('pointerup', up);
    fig.addEventListener('pointercancel', up);
    fig.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse') { fig.classList.remove('is-pad'); lift(); }
    });
    fig.addEventListener('touchmove', function (e) {
      if (down && !done && e.cancelable) e.preventDefault();
    }, { passive: false });
    if (window.matchMedia('(hover:none)').matches) fig.classList.add('is-touch');

    var boot = function () {
      if (ready) return;
      img.onload = function () {
        ready = true;
        fig.classList.add('is-scrub');
        size();
        if ('ResizeObserver' in window) {
          var w0 = W;
          new ResizeObserver(function () {
            var w = fig.getBoundingClientRect().width;
            if (Math.abs(w - w0) > 2) { w0 = w; size(); }
          }).observe(fig);
        }
      };
      img.src = src.currentSrc || src.getAttribute('src');
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { io.disconnect(); boot(); }
      }, { rootMargin: '400px 0px' });
      io.observe(fig);
    } else {
      boot();
    }
  }

  /* Mobile sticky call/quote bar: shows when scrolling up past the hero, hides near the form and footer. */
  function initStickyBar() {
    var bar = $('#dm-sticky');
    if (!bar) return;
    var hero = $('[data-hero]');
    var stops = [$('#quote'), $('.dm-footer')].filter(Boolean);
    var inView = function (el) {
      var r = el.getBoundingClientRect();
      return r.top < window.innerHeight * 0.9 && r.bottom > 0;
    };
    var lastY = window.scrollY, goingUp = false;
    var tick = function () {
      var y = window.scrollY;
      if (Math.abs(y - lastY) > 8) { goingUp = y < lastY; lastY = y; }
      var pastHero = hero ? y > hero.offsetHeight * 0.7 : y > 500;
      bar.classList.toggle('is-on', pastHero && goingUp && !stops.some(inView));
    };
    tick();
    window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', tick);
  }

  /* FAQ accordion; first item starts open. */
  function initFaq() {
    var items = $$('.dm-faq__item');
    if (!items.length) return;
    var root = $('.dm-faq');
    if (root) root.classList.add('is-live');
    items.forEach(function (item, i) {
      var btn = $('.dm-faq__q', item);
      var panel = $('.dm-faq__a', item);
      if (!btn || !panel) return;
      var open = i === 0;
      var set = function (v) {
        open = v;
        btn.setAttribute('aria-expanded', String(v));
        panel.hidden = !v;
        item.classList.toggle('is-open', v);
      };
      set(open);
      btn.addEventListener('click', function () { set(!open); });
    });
  }

  /* Process steps: highlight the step in the middle of the viewport (or under the pointer)
     and show its photo; the first step plays a short video when allowed. */
  function initSteps() {
    var stage = $('[data-steps]');
    if (!stage) return;
    var rows = $$('.dm-inst__row', stage);
    var shots = $$('.dm-inst__shot', stage);
    var caps = $$('.dm-inst__capline', stage);
    var picks = $$('.dm-inst__pick', stage);
    if (!rows.length || rows.length !== shots.length) return;

    var conn = navigator.connection;
    var allowVideo = !reduceMotion && !(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')));
    var vids = shots.map(function (sh) { return $('video', sh); });
    var inView = false, current = 0, pointing = false;

    var playCurrent = function () {
      vids.forEach(function (v, n) {
        if (!v || !v.src) return;
        if (n === current && inView) {
          var p = v.play();
          if (p && p.catch) p.catch(function () { /* autoplay blocked */ });
        } else {
          v.pause();
        }
      });
    };
    var show = function (i) {
      if (i === current) return;
      current = i;
      shots.forEach(function (sh, n) {
        sh.classList.toggle('is-on', n === i);
        var im = $('img', sh);
        if (im) im.toggleAttribute('aria-hidden', n !== i);
      });
      rows.forEach(function (r, n) { r.classList.toggle('is-on', n === i); });
      caps.forEach(function (c, n) { c.classList.toggle('is-on', n === i); });
      picks.forEach(function (p, n) { p.setAttribute('aria-pressed', String(n === i)); });
      playCurrent();
    };

    rows.forEach(function (r, i) {
      r.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        pointing = true;
        show(i);
      });
    });
    var list = $('.dm-inst__list', stage);
    if (list) list.addEventListener('pointerleave', function () { pointing = false; });
    picks.forEach(function (p, i) {
      p.addEventListener('click', function () { show(i); });
      p.addEventListener('focus', function () { show(i); });
    });

    if (!('IntersectionObserver' in window)) return;

    var narrow = window.matchMedia('(max-width:900px)');
    var line;
    var watchRows = function () {
      if (line) line.disconnect();
      line = new IntersectionObserver(function (entries) {
        if (pointing) return;
        entries.forEach(function (e) { if (e.isIntersecting) show(rows.indexOf(e.target)); });
      }, { rootMargin: narrow.matches ? '-40% 0px -52% 0px' : '-46% 0px -46% 0px' });
      rows.forEach(function (r) { line.observe(r); });
    };
    watchRows();
    if (narrow.addEventListener) narrow.addEventListener('change', watchRows);

    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      if (inView && allowVideo) {
        vids.forEach(function (v) {
          if (!v || v.src) return;
          v.addEventListener('canplay', function () { v.classList.add('is-ready'); }, { once: true });
          v.src = v.getAttribute('data-src');
          v.load();
        });
      }
      playCurrent();
    }, { rootMargin: '300px 0px' }).observe(stage);
  }

  function setYear() {
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  }

  initReveal();
  initLazyFade();
  initHeader();
  initCompareScrub();
  initStickyBar();
  initFaq();
  initSteps();
  setYear();
})();
