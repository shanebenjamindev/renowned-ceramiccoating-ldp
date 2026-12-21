/* Mobile Detailing landing page: page behaviour on top of theme.js.
   Loaded with `defer` before theme.js, so the video guard is in place before any video plays. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* iOS in-app browsers (Instagram, Facebook, TikTok...) open muted background videos full screen.
     There, decorative videos (no controls) never start; if one still goes full screen, close it. */
  function guardInAppVideo() {
    var ua = navigator.userAgent;
    var iOS = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (!iOS) return;
    var blocked = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|MicroMessenger|Messenger|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp|Pinterest/.test(ua) ||
      !/Safari\//.test(ua);
    var proto = HTMLMediaElement.prototype;
    var play = proto.play;
    var decorative = function (v) { return v && v.tagName === 'VIDEO' && !v.controls; };

    proto.play = function () {
      if (blocked && decorative(this)) return Promise.resolve();
      return play.apply(this, arguments);
    };
    document.addEventListener('webkitbeginfullscreen', function (e) {
      var v = e.target;
      if (!decorative(v)) return;
      blocked = true;
      try { v.webkitExitFullscreen(); } catch (err) { /* not supported */ }
      v.pause();
    }, true);
  }

  /* Pause muted videos that scroll off screen or when the tab is hidden; resume them on return. */
  function pauseOffscreenVideos() {
    if (!('IntersectionObserver' in window)) return;
    var held = new WeakSet(), observed = new WeakSet(), visible = new WeakSet();

    var resume = function (v) {
      if (held.has(v) && visible.has(v) && !document.hidden) {
        held.delete(v);
        v.play().catch(function () { /* autoplay blocked */ });
      }
    };
    var pause = function (v) {
      if (v.muted && !v.paused && !v.ended) { held.add(v); v.pause(); }
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { visible.add(e.target); resume(e.target); }
        else { visible.delete(e.target); pause(e.target); }
      });
    }, { rootMargin: '120px 0px', threshold: 0 });

    var watch = function (root) {
      var list = root.matches && root.matches('video') ? [root] : Array.prototype.slice.call(root.querySelectorAll ? root.querySelectorAll('video') : []);
      list.forEach(function (v) {
        if (observed.has(v)) return;
        observed.add(v);
        io.observe(v);
        v.addEventListener('play', function () { if (!visible.has(v) || document.hidden) pause(v); });
      });
    };
    watch(document);
    // theme.js adds some videos later (hero, about background).
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        r.addedNodes.forEach(function (n) { if (n.nodeType === 1) watch(n); });
      });
    }).observe(document.body, { childList: true, subtree: true });

    document.addEventListener('visibilitychange', function () {
      document.querySelectorAll('video').forEach(function (v) { if (document.hidden) pause(v); else resume(v); });
    });
  }

  /* Highlight the menu link of the section in the middle of the screen. */
  function trackActiveNav() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.dm-nav__link[href^="#"], .dm-drawer__link[href^="#"]'));
    if (!links.length || !('IntersectionObserver' in window)) return;
    var activate = function (id) {
      links.forEach(function (a) {
        var on = a.getAttribute('href') === '#' + id;
        a.classList.toggle('is-active', on);
        if (on) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) activate(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach(function (a) {
      var section = document.getElementById(a.getAttribute('href').slice(1));
      if (section) io.observe(section);
    });
  }

  /* "How a mobile detail works" clips: load and play each one only while it is on screen.
     Skipped for reduced motion and slow or data-saver connections. */
  function playBehindVideos() {
    var videos = Array.prototype.slice.call(document.querySelectorAll('[data-behind-video]'));
    var conn = navigator.connection;
    if (!videos.length || reduceMotion || !('IntersectionObserver' in window)) return;
    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (!e.isIntersecting) { v.pause(); return; }
        if (!v.getAttribute('src')) v.src = v.dataset.src;
        v.play().catch(function () { /* autoplay blocked */ });
      });
    }, { threshold: 0.1 });
    videos.forEach(function (v) { v.muted = true; io.observe(v); });
  }

  guardInAppVideo();
  pauseOffscreenVideos();
  trackActiveNav();
  playBehindVideos();
})();
