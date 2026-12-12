/* ================================================================
   Ghost Light — 3D stage & Grand Entrance
   ---------------------------------------------------------------
   This file is lazy-loaded by index.html ONLY when the "Grand
   Entrance" button is tapped. The core page never depends on it.

   Two pieces, deliberately separated:

   1) GhostLightStage3D — a reusable 3D stage: proscenium, floor,
      curtains, footlights, a spotlight rig, and one placeholder
      figure per cast part. It exposes the same beats the 2D
      playback engine uses — setSpeaking(i), clearSpeaking(),
      setCurtain(0..1), bowAll(0..1), setHouse(0..1) — so a future
      3D performance view can be driven by that same engine,
      exactly like the 2D stage is today. Tonight only the
      entrance uses it; nothing here is one-shot throwaway code.

   2) GhostLightEntrance — tonight's showpiece: a camera glide
      over a stylized Rockefeller plaza, toward a theater marquee,
      through the doors, settling into the audience as the curtain
      of the stage from (1) opens — then it hands control back to
      the page, which starts the normal Performance Mode playback.

   Failure is a feature: no WebGL, a blocked CDN, reduced motion,
   or any exception along the way calls done(false) and the page
   falls back to plain playback with a small note. A tap anywhere
   (or the Skip button, or Esc) skips to the end at any moment.
   The entrance never touches audio — the page primes its shared
   player inside the original tap.
   ================================================================ */
(function () {
  "use strict";

  var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js";
  var PART_COLORS = [0xd9a441, 0x5b8dd9, 0xb9c2cc, 0xd98a3d, 0x3fae6a, 0xff6b57, 0x9fd8e8, 0xc9a0dc];

  /* ------------------------------------------------------------
     GhostLightStage3D — the reusable stage.
     Local space: stage floor top is y=0, the audience sits toward
     +Z, the curtain line is z=+3, figures stand around z=0.
     ------------------------------------------------------------ */
  function buildStage(THREE, opts) {
    opts = opts || {};
    var group = new THREE.Group();

    var W = 34, D = 18; // stage floor width / depth
    var floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, 1, D),
      new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.85 })
    );
    floor.position.y = -0.5;
    group.add(floor);

    var back = new THREE.Mesh(
      new THREE.BoxGeometry(W, 15, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x3b2a63, roughness: 1 })
    );
    back.position.set(0, 7, -D / 2);
    group.add(back);

    // Proscenium: two columns + top beam, deep red with gold trim.
    var prosMat = new THREE.MeshStandardMaterial({ color: 0x5d1420, roughness: 0.8 });
    var trimMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.4, metalness: 0.5 });
    [-1, 1].forEach(function (s) {
      var col = new THREE.Mesh(new THREE.BoxGeometry(2.2, 15, 1.6), prosMat);
      col.position.set(s * (W / 2 - 1.1), 7, 3.4);
      group.add(col);
      var trim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 15, 0.3), trimMat);
      trim.position.set(s * (W / 2 - 2.4), 7, 4.1);
      group.add(trim);
    });
    var beam = new THREE.Mesh(new THREE.BoxGeometry(W, 2.2, 1.6), prosMat);
    beam.position.set(0, 14.2, 3.4);
    group.add(beam);

    // Curtains: two panels + valance, slid by setCurtain(0..1).
    var curtainMat = new THREE.MeshStandardMaterial({ color: 0x9c2739, roughness: 0.95 });
    var curtainL = new THREE.Mesh(new THREE.BoxGeometry(W / 2, 13.4, 0.5), curtainMat);
    var curtainR = curtainL.clone();
    curtainL.position.set(-W / 4, 6.7, 2.6);
    curtainR.position.set(W / 4, 6.7, 2.6);
    group.add(curtainL); group.add(curtainR);
    var valance = new THREE.Mesh(new THREE.BoxGeometry(W, 2.4, 0.55), curtainMat);
    valance.position.set(0, 12.6, 2.6);
    group.add(valance);

    // Footlights: a row of warm bulbs along the stage lip.
    var footMat = new THREE.MeshBasicMaterial({ color: 0xffdf8a });
    for (var i = 0; i < 11; i++) {
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), footMat);
      bulb.position.set(-W / 2 + 2 + i * ((W - 4) / 10), 0.25, 4.6);
      group.add(bulb);
    }
    var footLight = new THREE.PointLight(0xffc873, 0.7, 30);
    footLight.position.set(0, 1.6, 6);
    group.add(footLight);

    // Lighting rig: house ambient + a follow spotlight with a
    // visible cone. setSpeaking aims both at a figure.
    var ambient = new THREE.AmbientLight(0xfff2d8, 0.55);
    group.add(ambient);
    var spot = new THREE.SpotLight(0xffe9b0, 1.6, 60, 0.32, 0.45, 0.6);
    spot.position.set(0, 13.5, 11);
    group.add(spot);
    group.add(spot.target);
    var coneGeo = new THREE.ConeGeometry(3.4, 1, 24, 1, true);
    coneGeo.translate(0, -0.5, 0); // apex at origin, opens downward -Y
    var cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({
      color: 0xffedb5, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    }));
    cone.rotation.x = -Math.PI / 2; // cone length now runs along +Z
    var coneRig = new THREE.Group();
    coneRig.position.copy(spot.position);
    coneRig.add(cone);
    coneRig.visible = false;
    group.add(coneRig);

    // Placeholder figures, one per cast part, in part order. A
    // future performance view swaps these for costumed figures;
    // positions and the speaking/bow beats stay the same.
    var figures = [];
    function buildFigure(color, x) {
      var g = new THREE.Group();
      var bodyMat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.7 });
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.68, 1.9, 14), bodyMat);
      body.position.y = 0.95;
      g.add(body);
      var head = new THREE.Mesh(
        new THREE.SphereGeometry(0.44, 16, 14),
        new THREE.MeshStandardMaterial({ color: 0xf2c79b, roughness: 0.6 })
      );
      head.position.y = 2.25;
      g.add(head);
      var hat = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.55, 14), bodyMat);
      hat.position.y = 2.72;
      g.add(hat);
      g.position.set(x, 0, 0);
      g.userData.bodyMat = bodyMat;
      group.add(g);
      figures.push(g);
      return g;
    }

    var stage = {
      group: group,
      figures: figures,
      setCast: function (count) {
        figures.forEach(function (f) { group.remove(f); });
        figures.length = 0;
        var n = Math.max(1, Math.min(count || 5, PART_COLORS.length));
        for (var i = 0; i < n; i++) {
          buildFigure(PART_COLORS[i % PART_COLORS.length], (i - (n - 1) / 2) * 4.4);
        }
      },
      setSpeaking: function (idx) {
        figures.forEach(function (f, i) {
          var on = i === idx;
          f.scale.setScalar(on ? 1.22 : 1);
          f.position.y = on ? 0.25 : 0;
          f.userData.bodyMat.emissive = f.userData.bodyMat.emissive || new THREE.Color(0);
          f.userData.bodyMat.emissive.setHex(on ? 0x332200 : 0x000000);
        });
        var f = figures[idx];
        if (f) {
          spot.target.position.set(f.position.x, 1.2, 0);
          coneRig.visible = true;
          // lookAt works in world space; the distance is the same in
          // local space (the stage group is never scaled).
          var dist = coneRig.position.distanceTo(spot.target.position);
          var world = new THREE.Vector3();
          f.getWorldPosition(world);
          world.y += 1.2;
          coneRig.lookAt(world);
          cone.scale.set(1, dist, 1);
        }
      },
      clearSpeaking: function () {
        figures.forEach(function (f) {
          f.scale.setScalar(1);
          f.position.y = 0;
          if (f.userData.bodyMat.emissive) f.userData.bodyMat.emissive.setHex(0x000000);
        });
        coneRig.visible = false;
      },
      setCurtain: function (open01) {
        var f = Math.max(0, Math.min(1, open01));
        curtainL.position.x = -W / 4 - f * (W / 2 - 2.6);
        curtainR.position.x = W / 4 + f * (W / 2 - 2.6);
      },
      bowAll: function (bow01) {
        var a = Math.max(0, Math.min(1, bow01)) * 0.5;
        figures.forEach(function (f) { f.rotation.x = a; });
      },
      setHouse: function (level) { // 1 = house up, 0 = dark
        ambient.intensity = 0.12 + 0.5 * Math.max(0, Math.min(1, level));
      }
    };
    stage.setCast(opts.castCount || 5);
    stage.setCurtain(0);
    return stage;
  }
  window.GhostLightStage3D = { build: buildStage, PART_COLORS: PART_COLORS };

  /* ------------------------------------------------------------
     GhostLightEntrance — tonight's camera flight.
     ------------------------------------------------------------ */
  function loadThree(cb) {
    if (window.THREE) return cb(true);
    var s = document.createElement("script");
    s.src = THREE_URL;
    s.onload = function () { cb(!!window.THREE); };
    s.onerror = function () { cb(false); };
    document.head.appendChild(s);
  }
  function webglOK() {
    try {
      var c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch (e) { return false; }
  }
  function marqueeTexture(THREE) {
    var cv = document.createElement("canvas");
    cv.width = 1024; cv.height = 256;
    var x = cv.getContext("2d");
    x.fillStyle = "#2a0f18"; x.fillRect(0, 0, 1024, 256);
    x.strokeStyle = "#ffcf6e"; x.lineWidth = 6; x.strokeRect(14, 14, 996, 228);
    for (var i = 0; i < 22; i++) {
      x.beginPath();
      x.arc(40 + i * 44, 34, 8, 0, 7);
      x.arc(40 + i * 44, 222, 8, 0, 7);
      x.fillStyle = i % 2 ? "#ffdf8a" : "#f0a832";
      x.fill();
    }
    x.fillStyle = "#ffcf6e";
    x.font = "bold 104px Georgia, serif";
    x.textAlign = "center";
    x.fillText("GHOST LIGHT", 512, 138);
    x.fillStyle = "#f6ecd9";
    x.font = "30px Georgia, serif";
    x.fillText("★  A  PLAYWRIGHT  STUDIO  ★", 512, 196);
    var tex = new THREE.CanvasTexture(cv);
    return tex;
  }
  function windowsTexture(THREE) {
    var cv = document.createElement("canvas");
    cv.width = 128; cv.height = 256;
    var x = cv.getContext("2d");
    x.fillStyle = "#1c2a52"; x.fillRect(0, 0, 128, 256);
    for (var r = 0; r < 12; r++) for (var c = 0; c < 5; c++) {
      x.fillStyle = Math.random() < 0.55 ? "#ffdf8a" : "#24355f";
      x.fillRect(10 + c * 24, 12 + r * 20, 13, 11);
    }
    return new THREE.CanvasTexture(cv);
  }

  function playEntrance(done) {
    var finished = false;
    var raf = 0, renderer = null, overlay = null, onKey = null, onResize = null;
    var clock = { start: 0 };

    function cleanup() {
      cancelAnimationFrame(raf);
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (onKey) document.removeEventListener("keydown", onKey);
      if (onResize) window.removeEventListener("resize", onResize);
      if (renderer) { try { renderer.dispose(); } catch (e) {} }
      overlay = null; renderer = null;
    }
    function finish(ok) {
      if (finished) return;
      finished = true;
      if (overlay) {
        overlay.style.transition = "opacity .45s ease";
        overlay.style.opacity = "0";
        setTimeout(function () { cleanup(); done(ok); }, 470);
      } else { cleanup(); done(ok); }
    }

    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish(false);
    if (!webglOK()) return finish(false);
    loadThree(function (ok) {
      if (!ok || !window.THREE) return finish(false);
      try { run(window.THREE); } catch (e) { finish(false); }
    });

    function run(THREE) {
      overlay = document.createElement("div");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-label", "Grand Entrance");
      overlay.style.cssText = "position:fixed;inset:0;z-index:90;background:#05030a;opacity:1;";
      var skip = document.createElement("button");
      skip.textContent = "Skip ⏭";
      skip.style.cssText = "position:absolute;right:16px;bottom:20px;z-index:2;font:inherit;font-weight:700;" +
        "border-radius:999px;border:1px solid #ffcf6e;background:rgba(20,10,30,.75);color:#ffcf6e;padding:10px 18px;cursor:pointer";
      skip.addEventListener("click", function (e) { e.stopPropagation(); finish(true); });
      overlay.appendChild(skip);
      var hint = document.createElement("div");
      hint.textContent = "✨ The Grand Entrance — tap anywhere to skip";
      hint.style.cssText = "position:absolute;left:0;right:0;bottom:22px;text-align:center;color:#c9b894;" +
        "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px;pointer-events:none";
      overlay.appendChild(hint);
      overlay.addEventListener("click", function () { finish(true); });
      document.body.appendChild(overlay);
      onKey = function (e) { if (e.key === "Escape") finish(true); };
      document.addEventListener("keydown", onKey);

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      overlay.insertBefore(renderer.domElement, skip);
      onResize = function () {
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
      };
      window.addEventListener("resize", onResize);

      var scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b1229);
      scene.fog = new THREE.Fog(0x0b1229, 90, 210);
      var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 400);

      scene.add(new THREE.AmbientLight(0xbfd0ff, 0.5));
      var moon = new THREE.DirectionalLight(0xdfe8ff, 0.7);
      moon.position.set(-30, 50, 30);
      scene.add(moon);

      /* ---- The plaza ---- */
      var plaza = new THREE.Group();
      scene.add(plaza);
      var ground = new THREE.Mesh(
        new THREE.CircleGeometry(95, 40),
        new THREE.MeshStandardMaterial({ color: 0x141c33, roughness: 1 })
      );
      ground.rotation.x = -Math.PI / 2;
      plaza.add(ground);
      var rink = new THREE.Mesh(
        new THREE.CircleGeometry(24, 40),
        new THREE.MeshStandardMaterial({ color: 0xbcd7ea, roughness: 0.35, metalness: 0.1 })
      );
      rink.rotation.x = -Math.PI / 2;
      rink.position.set(0, 0.03, 6);
      plaza.add(rink);

      // Buildings around the plaza.
      var winTex = windowsTexture(THREE);
      var bMat = new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.9 });
      [[-58, -30, 20, 62], [58, -26, 22, 74], [-64, 22, 18, 48], [64, 26, 18, 54],
       [-40, -58, 24, 44], [42, -58, 24, 50], [-78, -8, 16, 84], [80, -4, 16, 68]].forEach(function (b) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(b[2], b[3], b[2]), bMat);
        m.position.set(b[0], b[3] / 2, b[1]);
        plaza.add(m);
      });

      // The tree: stacked cones, colored lights, a star.
      var tree = new THREE.Group();
      var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x5a3a22 }));
      trunk.position.y = 1.2;
      tree.add(trunk);
      [[5.2, 5.5, 4.4], [4.1, 5, 8.2], [2.9, 4.4, 11.6], [1.7, 3.6, 14.6]].forEach(function (c) {
        var cone = new THREE.Mesh(new THREE.ConeGeometry(c[0], c[1], 12),
          new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 1 }));
        cone.position.y = c[2];
        tree.add(cone);
      });
      var lightCols = [0xff5a5a, 0xffcf6e, 0x7ec8ff, 0xff9ff3];
      for (var i = 0; i < 42; i++) {
        var a = i * 2.4, r = 4.6 - (i % 9) * 0.42, y = 3.4 + (i % 12) * 1.05;
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8),
          new THREE.MeshBasicMaterial({ color: lightCols[i % 4] }));
        bulb.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        tree.add(bulb);
      }
      var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.65),
        new THREE.MeshBasicMaterial({ color: 0xffdf8a }));
      star.position.y = 17.2;
      tree.add(star);
      tree.position.set(0, 0, -8);
      plaza.add(tree);

      // The gold statue on its pedestal.
      var statue = new THREE.Group();
      var ped = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.4),
        new THREE.MeshStandardMaterial({ color: 0x8a8f9a, roughness: 0.8 }));
      ped.position.y = 1.1;
      statue.add(ped);
      var goldMat = new THREE.MeshStandardMaterial({ color: 0xc9962e, roughness: 0.3, metalness: 0.8 });
      var fig = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 2.2, 10), goldMat);
      fig.position.y = 3.3;
      statue.add(fig);
      var figHead = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), goldMat);
      figHead.position.y = 4.7;
      statue.add(figHead);
      statue.position.set(-15, 0, 8);
      plaza.add(statue);

      // Snow: a few hundred drifting points.
      var snowGeo = new THREE.BufferGeometry();
      var snowPos = new Float32Array(240 * 3);
      for (var s2 = 0; s2 < 240; s2++) {
        snowPos[s2 * 3] = (Math.random() - 0.5) * 150;
        snowPos[s2 * 3 + 1] = Math.random() * 45;
        snowPos[s2 * 3 + 2] = (Math.random() - 0.5) * 150;
      }
      snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
      var snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
        color: 0xffffff, size: 0.4, transparent: true, opacity: 0.8
      }));
      scene.add(snow);

      /* ---- The theater: facade + marquee outside, the reusable
              stage (GhostLightStage3D) inside, down the hall. ---- */
      var theater = new THREE.Group();
      scene.add(theater);
      var facadeMat = new THREE.MeshStandardMaterial({ color: 0x2a1c3d, roughness: 0.9 });
      var sideL = new THREE.Mesh(new THREE.BoxGeometry(17, 21, 2), facadeMat);
      sideL.position.set(-13.5, 10.5, -40);
      theater.add(sideL);
      var sideR = sideL.clone();
      sideR.position.x = 13.5;
      theater.add(sideR);
      var top = new THREE.Mesh(new THREE.BoxGeometry(44, 13, 2), facadeMat);
      top.position.set(0, 15.5, -40);
      theater.add(top);
      var marquee = new THREE.Mesh(new THREE.BoxGeometry(24, 5.4, 5),
        new THREE.MeshStandardMaterial({ color: 0x2a0f18, roughness: 0.7 }));
      marquee.position.set(0, 10.6, -37.5);
      theater.add(marquee);
      var marqueeFace = new THREE.Mesh(new THREE.PlaneGeometry(23, 4.6),
        new THREE.MeshBasicMaterial({ map: marqueeTexture(THREE) }));
      marqueeFace.position.set(0, 10.6, -34.9);
      theater.add(marqueeFace);
      var doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 8.6),
        new THREE.MeshBasicMaterial({ color: 0xffdf8a }));
      doorGlow.position.set(0, 4.3, -39.2);
      theater.add(doorGlow);
      // Interior shell: dark walls so the stage glows at the end of the hall.
      var shellMat = new THREE.MeshStandardMaterial({ color: 0x0a0614, roughness: 1, side: THREE.BackSide });
      var shell = new THREE.Mesh(new THREE.BoxGeometry(46, 22, 52), shellMat);
      shell.position.set(0, 10, -68);
      theater.add(shell);

      var stage = buildStage(THREE, { castCount: 5 });
      stage.group.position.set(0, 0.6, -84);
      theater.add(stage.group);
      stage.setHouse(0.25);

      /* ---- Camera flight: over the plaza, past the tree, to the
              marquee, through the doors, settling in the audience
              as the curtain opens on the reusable stage. ---- */
      var DUR = 10.5;
      var KEYS = [
        { t: 0.0, pos: [0, 30, 96], look: [0, 9, -8] },
        { t: 2.2, pos: [14, 13, 46], look: [0, 8, -20] },
        { t: 4.4, pos: [0, 6, 8], look: [0, 9, -38] },
        { t: 6.2, pos: [0, 4.2, -22], look: [0, 5, -44] },
        { t: 7.6, pos: [0, 3.6, -38.5], look: [0, 4, -70] },
        { t: 9.2, pos: [0, 3.6, -56], look: [0, 5.5, -84] },
        { t: 10.5, pos: [0, 4.2, -58], look: [0, 5.5, -84] }
      ];
      function sample(time) {
        var a = KEYS[0], b = KEYS[KEYS.length - 1];
        for (var k = 0; k < KEYS.length - 1; k++) {
          if (time >= KEYS[k].t && time <= KEYS[k + 1].t) { a = KEYS[k]; b = KEYS[k + 1]; break; }
        }
        var f = b.t === a.t ? 0 : (time - a.t) / (b.t - a.t);
        f = f * f * (3 - 2 * f); // smoothstep
        var pos = a.pos.map(function (v, i2) { return v + (b.pos[i2] - v) * f; });
        var look = a.look.map(function (v, i2) { return v + (b.look[i2] - v) * f; });
        return { pos: pos, look: look };
      }

      clock.start = performance.now();
      var spotFigure = 0, spotTimer = 0;
      function frame(now) {
        if (finished) return;
        var t = (now - clock.start) / 1000;
        if (t > DUR + 6) return finish(true); // wall-clock safety net
        var s = sample(Math.min(t, DUR));
        camera.position.set(s.pos[0], s.pos[1], s.pos[2]);
        camera.lookAt(s.look[0], s.look[1], s.look[2]);
        snow.rotation.y = t * 0.012;
        star.rotation.y = t * 0.8;
        // Curtain opens as the camera settles; a spotlight finds a
        // figure — the same beats the playback engine will drive.
        if (t > 7.4) stage.setCurtain(Math.min(1, (t - 7.4) / 1.6));
        if (t > 8.6) {
          spotTimer += 1;
          if (spotTimer % 50 === 0) { spotFigure = (spotFigure + 1) % 5; stage.setSpeaking(spotFigure); }
        }
        if (t > DUR - 0.9) stage.bowAll(Math.min(1, (t - (DUR - 0.9)) / 0.9));
        try { renderer.render(scene, camera); } catch (e) { return finish(false); }
        if (t >= DUR) return finish(true);
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
  }

  window.GhostLightEntrance = { play: playEntrance };
})();
