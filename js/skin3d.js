/* MiddleLands — 3D-модели игроков (skinview3d).
   MLSkin3D.mount(el, { nick, pose, follow }) → Promise<{ setNick(nick), dispose() }>
   pose: 'idle' | 'sit' (сидит на краю карточки, болтает ногами) | 'lean' (опирается на рамку, дышит)
         | 'hero' (руки на поясе, героическая стойка).
   Библиотека грузится только когда модель реально нужна. Нет WebGL или CDN недоступен —
   остаётся 2D-картинка с mc-heads.net, которая лежит внутри el с атрибутом data-skin-fallback. */
(function () {
  'use strict';
  var LIB = 'https://cdn.jsdelivr.net/npm/skinview3d@3.1.0/bundles/skinview3d.bundle.js';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var libPromise = null;

  function skinUrl(nick) { return 'https://mc-heads.net/skin/' + encodeURIComponent(nick || 'Steve'); }
  function bodyUrl(nick) { return 'https://mc-heads.net/body/' + encodeURIComponent(nick || 'Steve') + '/right'; }

  var webgl = (function () {
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
    catch (e) { return false; }
  })();

  function loadLib() {
    if (window.skinview3d) return Promise.resolve(window.skinview3d);
    if (libPromise) return libPromise;
    libPromise = new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = LIB; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = function () { window.skinview3d ? ok(window.skinview3d) : fail(new Error('skinview3d')); };
      s.onerror = function () { libPromise = null; fail(new Error('skinview3d')); };
      document.head.appendChild(s);
    });
    return libPromise;
  }

  // Курсор для «следящей» головы — общий на страницу.
  var mouse = { x: 0, y: 0 };
  addEventListener('pointermove', function (e) {
    mouse.x = e.clientX / innerWidth * 2 - 1;
    mouse.y = e.clientY / innerHeight * 2 - 1;
  }, { passive: true });

  function lookAt(skin, el, k) {
    var r = el.getBoundingClientRect();
    var cx = (r.left + r.width / 2) / innerWidth * 2 - 1, cy = (r.top + r.height * 0.25) / innerHeight * 2 - 1;
    var ty = Math.max(-0.9, Math.min(0.9, (mouse.x - cx) * 1.1));
    var tx = Math.max(-0.5, Math.min(0.45, (mouse.y - cy) * 0.7));
    skin.head.rotation.y += (ty - skin.head.rotation.y) * k;
    skin.head.rotation.x += (tx - skin.head.rotation.x) * k;
  }

  var POSES = {
    idle: function (p, t, el, follow) {
      var s = p.skin;
      s.rightArm.rotation.z = Math.cos(t * 1.6) * 0.03 + 0.04;
      s.leftArm.rotation.z = -Math.cos(t * 1.6) * 0.03 - 0.04;
      if (follow) lookAt(s, el, 0.08);
    },
    // Сидит на краю карточки и болтает ногами
    sit: function (p, t, el, follow) {
      var s = p.skin;
      p.position.y = -7;
      s.rightLeg.rotation.x = -1.35 + Math.sin(t * 2.4) * 0.32;
      s.leftLeg.rotation.x = -1.35 + Math.sin(t * 2.4 + Math.PI) * 0.32;
      s.rightLeg.rotation.z = 0.06; s.leftLeg.rotation.z = -0.06;
      s.rightArm.rotation.x = -0.55; s.leftArm.rotation.x = -0.55;
      s.rightArm.rotation.z = 0.22; s.leftArm.rotation.z = -0.22;
      s.body.rotation.x = -0.04;
      if (follow) lookAt(s, el, 0.06); else s.head.rotation.y = Math.sin(t * 0.7) * 0.35;
    },
    // Опирается на рамку стола, дышит, голова следит за курсором
    lean: function (p, t, el, follow) {
      var s = p.skin;
      var br = Math.sin(t * 1.8);
      p.rotation.z = 0.09;
      p.position.x = -1.5;
      s.body.scale.set(1 + br * 0.012, 1 + br * 0.018, 1 + br * 0.03);
      s.rightArm.rotation.z = 0.95 + br * 0.02; s.rightArm.rotation.x = -0.15;
      s.leftArm.rotation.z = -0.12 - br * 0.03; s.leftArm.rotation.x = 0.1;
      s.rightLeg.rotation.z = 0.12; s.leftLeg.rotation.z = -0.02; s.leftLeg.rotation.x = 0.18;
      lookAt(s, el, follow ? 0.08 : 0.03);
    },
    // Руки на поясе, широкая героическая стойка
    hero: function (p, t, el, follow) {
      var s = p.skin;
      var br = Math.sin(t * 1.4);
      s.body.scale.set(1, 1 + br * 0.012, 1 + br * 0.03);
      s.rightArm.rotation.z = 0.62; s.rightArm.rotation.x = -0.12; s.rightArm.rotation.y = 0.5;
      s.leftArm.rotation.z = -0.62; s.leftArm.rotation.x = -0.12; s.leftArm.rotation.y = -0.5;
      s.rightLeg.rotation.z = 0.16; s.leftLeg.rotation.z = -0.16;
      s.head.rotation.x += ((follow ? 0 : -0.12) - s.head.rotation.x) * 0.05;
      if (follow) lookAt(s, el, 0.05); else s.head.rotation.y = Math.sin(t * 0.5) * 0.25;
    }
  };

  function mount(el, opts) {
    opts = opts || {};
    var fallback = el.querySelector('[data-skin-fallback]');
    if (fallback && !fallback.getAttribute('src')) fallback.src = bodyUrl(opts.nick);
    var api2d = {
      is3d: false,
      setNick: function (n) { opts.nick = n; if (fallback) fallback.src = bodyUrl(n); return Promise.resolve(); },
      dispose: function () {}
    };
    if (!webgl || opts.flat) return Promise.resolve(api2d);

    return loadLib().then(function (sv) {
      var canvas = document.createElement('canvas');
      canvas.className = 'skin3d-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      el.appendChild(canvas);
      var w = el.clientWidth || 220, h = el.clientHeight || 300;
      var viewer = new sv.SkinViewer({ canvas: canvas, width: w, height: h, preserveDrawingBuffer: false });
      viewer.zoom = opts.zoom || 0.85;
      viewer.fov = 40;
      viewer.controls.enableZoom = false;
      viewer.controls.enablePan = false;
      viewer.controls.enableRotate = opts.rotate !== false;
      viewer.globalLight.intensity = 2.4;
      viewer.cameraLight.intensity = 0.9;
      if (opts.angle) viewer.playerWrapper.rotation.y = opts.angle;
      var pose = POSES[opts.pose] || POSES.idle;
      var t = 0;
      viewer.animation = new sv.FunctionAnimation(function (player, progress, delta) {
        if (!reduce) t += delta;
        pose(player, t, el, opts.follow !== false);
      });

      var current = null;
      function setNick(n) {
        current = n;
        el.classList.add('is-loading-skin');
        return viewer.loadSkin(skinUrl(n), { model: 'auto-detect' }).then(function () {
          if (current !== n) return;
          el.classList.remove('is-loading-skin');
          el.classList.add('is-3d');
          if (fallback) fallback.src = bodyUrl(n);
        }, function () {
          el.classList.remove('is-loading-skin');
          return viewer.loadSkin(skinUrl('Steve'));
        });
      }

      var ro = 'ResizeObserver' in window ? new ResizeObserver(function () {
        if (el.clientWidth && el.clientHeight) viewer.setSize(el.clientWidth, el.clientHeight);
      }) : null;
      if (ro) ro.observe(el);
      var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
        viewer.renderPaused = !es[0].isIntersecting || document.hidden;
      }) : null;
      if (io) io.observe(el);

      return setNick(opts.nick).then(function () {
        return {
          is3d: true,
          viewer: viewer,
          setNick: setNick,
          dispose: function () { if (ro) ro.disconnect(); if (io) io.disconnect(); viewer.dispose(); canvas.remove(); el.classList.remove('is-3d'); }
        };
      });
    }).catch(function () { return api2d; });
  }

  window.MLSkin3D = { mount: mount, webgl: webgl, skinUrl: skinUrl, bodyUrl: bodyUrl };
})();
