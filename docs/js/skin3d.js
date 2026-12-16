/* MiddleLands — 3D-модели игроков (skinview3d).
   MLSkin3D.mount(el, { nick, pose, follow }) → Promise<{ setNick(nick), dispose() }>
   pose: idle | wave | hero | cross | sit | think | point | dance (см. POSE_NAMES); api.setPose(name) меняет плавно.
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

  function lookAt(skin, el, k, bias) {
    var r = el.getBoundingClientRect();
    var cx = (r.left + r.width / 2) / innerWidth * 2 - 1, cy = (r.top + r.height * 0.25) / innerHeight * 2 - 1;
    var ty = Math.max(-0.9, Math.min(0.9, (mouse.x - cx) * 1.1)) + (bias ? bias[1] : 0);
    var tx = Math.max(-0.5, Math.min(0.45, (mouse.y - cy) * 0.7)) + (bias ? bias[0] : 0);
    skin.head.rotation.y += (ty - skin.head.rotation.y) * k;
    skin.head.rotation.x += (tx - skin.head.rotation.x) * k;
  }

  /* Позы. Каждая поза возвращает целевые углы частей тела (радианы), модель плавно перетекает
     к ним — поэтому смена позы в кабинете выглядит как движение, а не как рывок.
     Оси skinview3d: rotation.x < 0 — рука/нога вперёд; у правой руки rotation.z < 0 — в сторону,
     у левой > 0 — в сторону. rotation.x = π — рука поднята вверх. */
  var PARTS = ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'];
  function blank() {
    var o = { y: 0, ry: 0, look: true };
    PARTS.forEach(function (k) { o[k] = [0, 0, 0]; });
    o.rightArm[2] = -0.06; o.leftArm[2] = 0.06;
    return o;
  }
  var POSES = {
    // Спокойная стойка: дыхание, лёгкое покачивание рук, голова смотрит на курсор
    idle: function (t) {
      var o = blank(), b = Math.sin(t * 1.6);
      o.rightArm = [b * 0.04, 0, -0.07 - b * 0.03]; o.leftArm = [-b * 0.04, 0, 0.07 + b * 0.03];
      o.breath = 1;
      return o;
    },
    // Машет рукой
    wave: function (t) {
      var o = blank();
      o.rightArm = [-Math.PI + 0.35, 0, -0.6 + Math.sin(t * 7) * 0.28];
      o.leftArm = [0.05, 0, 0.1];
      o.head = [0, 0, Math.sin(t * 3.5) * 0.06];
      o.body = [0, 0, -0.03];
      o.breath = 1;
      return o;
    },
    // Руки на поясе, широкая стойка, подбородок вверх
    hero: function (t) {
      var o = blank();
      o.rightArm = [0.12, -0.2, -0.42]; o.leftArm = [0.12, 0.2, 0.42];
      o.rightLeg = [0, 0, -0.13]; o.leftLeg = [0, 0, 0.13];
      o.headBias = [-0.12, 0];
      o.breath = 1.4;
      return o;
    },
    // Скрестил руки на груди, вес на одной ноге
    cross: function (t) {
      var o = blank();
      o.rightArm = [-1.25, -0.15, 0.62]; o.leftArm = [-1.05, 0.15, -0.62];
      o.rightLeg = [0.05, 0, -0.05]; o.leftLeg = [-0.12, 0, 0.1];
      o.body = [0, 0, 0.03];
      o.ry = -0.12;
      o.breath = 1;
      return o;
    },
    // Сидит на краю баннера и болтает ногами
    sit: function (t) {
      var o = blank();
      o.y = -7.5;
      o.rightLeg = [-1.45 + Math.sin(t * 2.2) * 0.3, 0, -0.07];
      o.leftLeg = [-1.45 + Math.sin(t * 2.2 + Math.PI) * 0.3, 0, 0.07];
      o.rightArm = [-0.4, 0, 0.18]; o.leftArm = [-0.4, 0, -0.18];
      o.body = [-0.05, 0, 0];
      o.breath = 1;
      return o;
    },
    // Задумался: руки за спиной, взгляд в сторону и вниз, переминается
    think: function (t) {
      var o = blank(), k = Math.sin(t * 0.8);
      o.rightArm = [0.42, 0, 0.16]; o.leftArm = [0.42, 0, -0.16];
      o.rightLeg = [0.04 * k, 0, -0.03]; o.leftLeg = [-0.04 * k, 0, 0.03];
      o.headBias = [0.22, 0.55 + k * 0.08];
      o.head = [0, 0, 0.08];
      o.body = [0.03, 0, 0];
      o.look = false;
      o.breath = 0.8;
      return o;
    },
    // Указывает вперёд — «вперёд, в приключения!»
    point: function (t) {
      var o = blank();
      o.rightArm = [-2.15 + Math.sin(t * 2) * 0.04, 0, -0.2]; o.leftArm = [0.15, 0, 0.1];
      o.rightLeg = [-0.3, 0, 0]; o.leftLeg = [0.25, 0, 0];
      o.body = [-0.03, 0, 0];
      o.headBias = [-0.25, -0.15];
      o.look = false;
      o.ry = -0.55;
      o.breath = 1;
      return o;
    },
    // Танцует
    dance: function (t) {
      var o = blank(), k = Math.sin(t * 5), c = Math.cos(t * 5);
      o.y = -Math.abs(k) * 0.8;
      o.body = [0, 0, k * 0.12];
      o.head = [0, 0, -k * 0.15];
      o.rightArm = [-Math.PI + 0.4 + c * 0.25, 0, -0.5 + k * 0.3];
      o.leftArm = [-Math.PI + 0.4 - c * 0.25, 0, 0.5 + k * 0.3];
      o.rightLeg = [Math.max(0, k) * -0.5, 0, -0.05]; o.leftLeg = [Math.max(0, -k) * -0.5, 0, 0.05];
      o.ry = Math.sin(t * 1.25) * 0.5;
      o.look = false;
      return o;
    },
    // Совместимость со старыми страницами
    lean: function (t) { return POSES.cross(t); }
  };
  var POSE_NAMES = { idle: 'Стойка', wave: 'Привет', hero: 'Герой', cross: 'Скрестил руки', sit: 'Сидит', think: 'Задумался', point: 'Вперёд!', dance: 'Танец' };

  function applyPose(p, target, el, follow, k) {
    var s = p.skin;
    PARTS.forEach(function (name) {
      var r = s[name].rotation, v = target[name];
      if (name === 'head') return;
      r.x += (v[0] - r.x) * k; r.y += (v[1] - r.y) * k; r.z += (v[2] - r.z) * k;
    });
    p.position.y += ((target.y || 0) - p.position.y) * k;
    p.rotation.y += ((target.ry || 0) - p.rotation.y) * k;
    var hb = target.headBias || [0, 0], hz = target.head[2];
    s.head.rotation.z += (hz - s.head.rotation.z) * k;
    if (follow && target.look) {
      lookAt(s, el, 0.08, hb);
    } else {
      s.head.rotation.x += (hb[0] + target.head[0] - s.head.rotation.x) * k;
      s.head.rotation.y += (hb[1] + target.head[1] - s.head.rotation.y) * k;
    }
  }

  function mount(el, opts) {
    opts = opts || {};
    var fallback = el.querySelector('[data-skin-fallback]');
    if (fallback && !fallback.getAttribute('src')) fallback.src = bodyUrl(opts.nick);
    var api2d = {
      is3d: false,
      setNick: function (n) { opts.nick = n; if (fallback) fallback.src = bodyUrl(n); return Promise.resolve(); },
      setPose: function () {},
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
      var t = 0, first = true;
      viewer.animation = new sv.FunctionAnimation(function (player, progress, delta) {
        if (!reduce) t += delta;
        var target = pose(t);
        applyPose(player, target, el, opts.follow !== false, first ? 1 : Math.min(1, delta * 9));
        first = false;
        var br = reduce ? 0 : Math.sin(t * 1.7) * (target.breath || 0);
        player.skin.body.scale.set(1 + br * 0.01, 1 + br * 0.012, 1 + br * 0.03);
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
          setPose: function (name) { pose = POSES[name] || POSES.idle; },
          dispose: function () { if (ro) ro.disconnect(); if (io) io.disconnect(); viewer.dispose(); canvas.remove(); el.classList.remove('is-3d'); }
        };
      });
    }).catch(function () { return api2d; });
  }

  window.MLSkin3D = { mount: mount, webgl: webgl, skinUrl: skinUrl, bodyUrl: bodyUrl, poses: POSE_NAMES };
})();
