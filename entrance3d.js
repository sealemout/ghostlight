/* ================================================================
   Ghost Light — 3D stage, Grand Entrance & 3D performance view
   ---------------------------------------------------------------
   This file is lazy-loaded by index.html ONLY when the "Grand
   Entrance" button is tapped or a performance starts in 3D view.
   The core page never depends on it.

   Three pieces, deliberately separated:

   1) GhostLightStage3D — a reusable 3D stage (the Deep stage):
      proscenium, floor, curtains, footlights, a spotlight rig,
      and one PAPER figure per cast part — the cast's own 2D SVG
      artwork stood up on planes in the sets (D1: the low-poly
      figures are retired; the 2D cast is the only cast). It
      exposes the same beats the Flat playback engine uses —
      setSpeaking(i), clearSpeaking(), setCurtain(0..1),
      bowAll(0..1), setHouse(0..1) — so the page's playback
      engine can drive it exactly like the Flat stage. It also
      takes direction: setBlocking(i, dx, dz) nudges a figure
      from its home spot and playGesture(i, name) performs a
      one-shot gesture (wave, hop, spin, bow, point, shake,
      curtsy, tiptoe, gasp, shiver),
      while update(now) — called once per frame by the host's
      render loop — keeps idle life (a gentle sway), gesture
      animation, and the paper billboarding moving.

   2) GhostLightStageView — the 3D performance view: a fullscreen
      theater (the stage from (1), house seats, a caption overlay,
      Stop / back-to-2D controls) that the playback engine drives
      through a small controller object. The controller also
      directs the camera: it frames whoever is speaking (a
      two-shot with the next speaker when they fit, a drift toward
      them as a line runs out, a pull-back for the finale),
      re-spaces the cast for the viewport's shape, and offers a
      fullscreen toggle (the Fullscreen API, or a fill-the-window
      fallback where the API doesn't exist). If WebGL or the
      Three.js CDN is unavailable, open() resolves null and the
      page falls back to the 2D performance with a friendly note.

   3) GhostLightEntrance — the showpiece camera glide over a
      stylized Rockefeller plaza, toward a theater marquee,
      through the doors, settling into the audience as the curtain
      of the stage from (1) opens. In 2D view it hands control
      back and the page starts normal playback; in 3D view
      (playToStage) the flight ends INSIDE the stage view — the
      same renderer, overlay, and stage become the performance
      view, driven by the same controller as (2).

   Failure is a feature: no WebGL, a blocked CDN, reduced motion
   (entrance only), or any exception calls back with a failure
   value and the page falls back to plain 2D playback. A tap
   anywhere (or the Skip button, or Esc) skips the entrance at
   any moment. The 3D never touches audio — the page primes its
   shared player inside the original tap.
   ================================================================ */
(function () {
  "use strict";

  var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js";
  var PART_COLORS = [0xd9a441, 0x5b8dd9, 0xb9c2cc, 0xd98a3d, 0x3fae6a, 0xff6b57, 0x9fd8e8, 0xc9a0dc];
  var SKIN = 0xf2c79b;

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

  /* ------------------------------------------------------------
     Small building helpers. Every material is created fresh per
     figure so the speaking/dimming beats can recolor one figure
     without touching its neighbors.
     ------------------------------------------------------------ */
  function std(THREE, color, rough, metal) {
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: rough == null ? 0.75 : rough,
      metalness: metal || 0
    });
  }
  function put(THREE, parent, geo, mat, x, y, z, o) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (o) {
      if (o.rx) m.rotation.x = o.rx;
      if (o.ry) m.rotation.y = o.ry;
      if (o.rz) m.rotation.z = o.rz;
      if (o.sx || o.sy || o.sz) m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
    }
    parent.add(m);
    return m;
  }

  /* ------------------------------------------------------------
     D1 — Paper cast on the Deep stage.
     The low-poly 3D figures are retired. The expressive 2D SVG
     cast (actorSVG in index.html) is the ONLY cast now: each
     figure is that exact artwork, printed on a paper plane and
     stood up in the 3D sets — a paper theater. The plane is
     cut out by the artwork's own transparency (alphaTest), casts
     a soft blob shadow on the boards, and billboards (yaw only)
     toward the audience camera, so the faces the cast knows from
     the Flat stage are the faces they meet in the Deep one.
     Director gestures, blocking and cues drive these paper
     figures exactly as they drove the old ones: placeFigure()
     composes home spot + blocking + speaking lift + gesture +
     idle sway + bow on the outer group, and the billboard pivot
     inside only turns the paper to face the room (a spin or
     point gesture, which IS a turn, is never cancelled by it).
     If the SVG artwork is somehow unavailable, a figure falls
     back to a plain paper silhouette in its part color drawn on
     a canvas — the show still goes on, on paper.
     ------------------------------------------------------------ */
  var PAPER_W = 2.05, PAPER_H = 3.28; // plane size: the 2D viewBox is 100x160
  function paperSVGString(partKey, expr, costumes) {
    try {
      var fn = (typeof window !== "undefined" && window.actorSVG) ||
               (typeof actorSVG === "function" ? actorSVG : null);
      if (!fn) return "";
      var svg = ((costumes && costumes.length) ? fn(partKey, expr || "smile", costumes) : fn(partKey, expr || "smile")) || "";
      if (!svg || svg.indexOf("<svg") !== 0) return "";
      // An <img>-loaded SVG needs its own namespace + intrinsic size.
      return svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="205" height="328" ');
    } catch (e) { return ""; }
  }
  function paperFallbackTexture(THREE, color) {
    // A simple paper person on a canvas: robe, head, smile.
    var cv = document.createElement("canvas");
    cv.width = 205; cv.height = 328;
    var x = cv.getContext("2d");
    var col = "#" + ("000000" + (color || 0xd9a441).toString(16)).slice(-6);
    x.clearRect(0, 0, 205, 328);
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(62, 110); x.lineTo(143, 110); x.lineTo(158, 300); x.lineTo(47, 300); x.closePath(); x.fill();
    x.fillStyle = "#f2c79b";
    x.beginPath(); x.arc(102, 62, 38, 0, 7); x.fill();
    x.fillStyle = "#241631";
    x.beginPath(); x.arc(88, 56, 5, 0, 7); x.arc(117, 56, 5, 0, 7); x.fill();
    x.strokeStyle = "#241631"; x.lineWidth = 4; x.lineCap = "round";
    x.beginPath(); x.arc(102, 66, 16, 0.35, Math.PI - 0.35); x.stroke();
    var tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { loaded: true, paper: true, fallback: true };
    return tex;
  }
  function paperTexture(THREE, partKey, color, expr, costumes) {
    var svg = paperSVGString(partKey, expr, costumes);
    if (!svg) return paperFallbackTexture(THREE, color);
    var img = new Image();
    var tex = new THREE.Texture(img);
    if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.userData = { loaded: false, paper: true, fallback: false };
    img.onload = function () {
      tex.userData.loaded = true;
      tex.needsUpdate = true;
    };
    img.onerror = function () {
      // Swap to the canvas silhouette if the artwork won't load.
      var fb = paperFallbackTexture(THREE, color);
      tex.image = fb.image; tex.userData = fb.userData; tex.needsUpdate = true;
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    tex.needsUpdate = true;
    return tex;
  }
  /* E1 — paper scenery on the Deep stage: the set designer's
     flat props (setPropSVG in index.html) printed on paper
     planes and stood BEHIND the cast (z well upstage), the same
     paper-theater trick as the cast. The page hands the stage
     the currently-effective props via setSetDesign(list). */
  function propSVGString(kind) {
    try {
      var fn = (typeof window !== "undefined" && window.setPropSVG) || null;
      if (!fn) return "";
      var svg = fn(kind) || "";
      if (!svg || svg.indexOf("<svg") !== 0) return "";
      return svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" ');
    } catch (e) { return ""; }
  }
  function propTexture(THREE, kind) {
    var svg = propSVGString(kind);
    if (!svg) {
      var cv = document.createElement("canvas");
      cv.width = 200; cv.height = 200;
      var x2 = cv.getContext("2d");
      x2.clearRect(0, 0, 200, 200);
      x2.fillStyle = "#8d84a8";
      x2.fillRect(60, 60, 80, 110);
      var fb = new THREE.CanvasTexture(cv);
      if (THREE.SRGBColorSpace !== undefined) fb.colorSpace = THREE.SRGBColorSpace;
      fb.userData = { loaded: true, paper: true, fallback: true };
      return fb;
    }
    var img = new Image();
    var tex = new THREE.Texture(img);
    if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.userData = { loaded: false, paper: true, fallback: false };
    img.onload = function () { tex.userData.loaded = true; tex.needsUpdate = true; };
    img.onerror = function () { tex.userData.fallback = true; tex.userData.loaded = true; };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    tex.needsUpdate = true;
    return tex;
  }
  function costumeListOf(f) {
    var v = (f && f.userData && f.userData.costumes) || "";
    return v ? v.split(",").filter(Boolean) : [];
  }
  function buildPaperFigure(THREE, partKey, color) {
    var g = new THREE.Group();
    // Soft shadow: a flat dark ellipse on the boards, riding with
    // the figure (it lives on the outer group, never billboards).
    var shadow = put(THREE, g, new THREE.CircleGeometry(0.92, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.27, depthWrite: false }),
      0, 0.02, 0.12);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1, 0.42, 1);
    shadow.renderOrder = 1;
    // The paper itself, on its billboard pivot.
    var pivot = new THREE.Group();
    pivot.name = "paperPivot";
    g.add(pivot);
    var tex = paperTexture(THREE, partKey, color, "smile");
    var mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, alphaTest: 0.06, side: THREE.DoubleSide
    });
    var plane = put(THREE, pivot, new THREE.PlaneGeometry(PAPER_W, PAPER_H), mat, 0, PAPER_H / 2, 0);
    plane.renderOrder = 2;
    g.userData.mainMat = mat;
    g.userData.paperMat = mat;
    g.userData.paperTex = tex;
    g.userData.paperPivot = pivot;
    g.userData.partKey = partKey || null;
    g.userData.partColor = color || null;
    g.userData.expr = "smile";
    g.userData.costumes = "";
    g.userData.paper = true;
    return g;
  }
  // Every known part builds its paper figure the same way — the
  // artwork differs, the paper never does. (The per-part entries
  // stay so the cast list reads here exactly as it does in 2D.)
  var FIGURE_BUILDERS = {
    scarecrow: function (THREE) { return buildPaperFigure(THREE, "scarecrow"); },
    dorothy: function (THREE) { return buildPaperFigure(THREE, "dorothy"); },
    tinman: function (THREE) { return buildPaperFigure(THREE, "tinman"); },
    lion: function (THREE) { return buildPaperFigure(THREE, "lion"); },
    wizard: function (THREE) { return buildPaperFigure(THREE, "wizard"); },
    chef: function (THREE) { return buildPaperFigure(THREE, "chef"); },
    lobster: function (THREE) { return buildPaperFigure(THREE, "lobster"); },
    waiter: function (THREE) { return buildPaperFigure(THREE, "waiter"); },
    critic: function (THREE) { return buildPaperFigure(THREE, "critic"); },
    cat: function (THREE) { return buildPaperFigure(THREE, "cat"); },
    moon: function (THREE) { return buildPaperFigure(THREE, "moon"); },
    sun: function (THREE) { return buildPaperFigure(THREE, "sun"); },
    star: function (THREE) { return buildPaperFigure(THREE, "star"); },
    owl: function (THREE) { return buildPaperFigure(THREE, "owl"); },
    rat: function (THREE) { return buildPaperFigure(THREE, "rat"); },
    kid: function (THREE) { return buildPaperFigure(THREE, "kid"); },
    grownup: function (THREE) { return buildPaperFigure(THREE, "grownup"); },
    builder: function (THREE) { return buildPaperFigure(THREE, "builder"); },
    keeper: function (THREE) { return buildPaperFigure(THREE, "keeper"); },
    daughter: function (THREE) { return buildPaperFigure(THREE, "daughter"); },
    gull: function (THREE) { return buildPaperFigure(THREE, "gull"); },
    sailor: function (THREE) { return buildPaperFigure(THREE, "sailor"); },
    fog: function (THREE) { return buildPaperFigure(THREE, "fog"); },
    substitute: function (THREE) { return buildPaperFigure(THREE, "substitute"); },
    clown: function (THREE) { return buildPaperFigure(THREE, "clown"); },
    principal: function (THREE) { return buildPaperFigure(THREE, "principal"); },
    plant: function (THREE) { return buildPaperFigure(THREE, "plant"); },
    bossowl: function (THREE) { return buildPaperFigure(THREE, "bossowl"); },
    elephant: function (THREE) { return buildPaperFigure(THREE, "elephant"); },
    penguin: function (THREE) { return buildPaperFigure(THREE, "penguin"); },
    firefly: function (THREE) { return buildPaperFigure(THREE, "firefly"); },
    zookeeper: function (THREE) { return buildPaperFigure(THREE, "zookeeper"); },
    skater: function (THREE) { return buildPaperFigure(THREE, "skater"); },
    snowman: function (THREE) { return buildPaperFigure(THREE, "snowman"); },
    shaker: function (THREE) { return buildPaperFigure(THREE, "shaker"); }
  };
  function placeholderFigure(THREE, color) {
    return buildPaperFigure(THREE, null, color);
  }

  /* ------------------------------------------------------------
     Responsive cast spacing: how far apart the company stands is
     derived from the viewport's shape, so the cast can always fit
     the frame — a tight portrait compresses the line and a wide
     landscape lets it spread. The view controller re-applies this
     on resize / orientation change, even mid-performance.
     ------------------------------------------------------------ */
  function aspectNow() {
    var w = window.innerWidth || 1, h = window.innerHeight || 1;
    return w / h;
  }
  function spreadForAspect(aspect) {
    return aspect >= 1.4 ? 4.6 :
           aspect >= 1.0 ? 4.4 :
           aspect >= 0.75 ? 3.9 :
           aspect >= 0.55 ? 3.3 : 2.9;
  }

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
    // A touch less roughness (plus a whisper of metalness) gives
    // the velvet a soft sheen as the spotlight crosses it.
    var curtainMat = new THREE.MeshStandardMaterial({ color: 0x9c2739, roughness: 0.68, metalness: 0.08 });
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
    var footLight = new THREE.PointLight(0xffd9a0, 1.05, 32);
    footLight.position.set(0, 1.6, 6);
    group.add(footLight);
    // A second, dimmer wash low over the boards so the footlight
    // glow pools instead of pointing.
    var footWash = new THREE.PointLight(0xffbe78, 0.4, 20);
    footWash.position.set(0, 0.7, 3.2);
    group.add(footWash);

    // Lighting rig: house ambient + a follow spotlight with a
    // visible cone. setSpeaking aims both at a figure.
    var ambient = new THREE.AmbientLight(0xfff2d8, 0.55);
    group.add(ambient);
    var spot = new THREE.SpotLight(0xffe9b0, 1.6, 60, 0.36, 0.72, 0.6);
    spot.position.set(0, 13.5, 11);
    group.add(spot);
    group.add(spot.target);
    var coneGeo = new THREE.ConeGeometry(3.4, 1, 24, 1, true);
    coneGeo.translate(0, -0.5, 0); // apex at origin, opens downward -Y
    var cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({
      color: 0xffedb5, transparent: true, opacity: 0.11,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    }));
    cone.rotation.x = -Math.PI / 2; // cone length now runs along +Z
    var coneRig = new THREE.Group();
    coneRig.position.copy(spot.position);
    coneRig.add(cone);
    coneRig.visible = false;
    group.add(coneRig);

    // Bravo motes: dust drifting in the light while the company
    // bows. A small Points cloud over the stage front, faded in
    // by setMotes(true) at the finale and out again after. Under
    // reduced motion the motes hang still instead of drifting.
    var MOTES_REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var moteCount = 70;
    var moteGeo = new THREE.BufferGeometry();
    var motePos = new Float32Array(moteCount * 3);
    var moteBase = new Float32Array(moteCount * 3);
    for (var mi = 0; mi < moteCount; mi++) {
      moteBase[mi * 3] = -13 + Math.random() * 26;
      moteBase[mi * 3 + 1] = 0.4 + Math.random() * 7.5;
      moteBase[mi * 3 + 2] = 0.5 + Math.random() * 4.5;
    }
    motePos.set(moteBase);
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    var moteMat = new THREE.PointsMaterial({
      color: 0xffdf9e, size: 0.16, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    var motes = new THREE.Points(moteGeo, moteMat);
    motes.visible = false;
    group.add(motes);
    var moteTarget = 0; // 0 hidden, 0.85 at the Bravo moment
    // The fade is time-based, not per-frame: a slow device that
    // renders few frames still fades the motes in on schedule.
    var moteFadeFrom = 0, moteFadeStart = 0;

    // E1: the set designer's paper scenery stands upstage of
    // the cast (figures live around z=0; the props at z=-3.4,
    // in front of the back wall). Rebuilt wholesale whenever
    // the page hands over a new effective set.
    var propsGroup = new THREE.Group();
    group.add(propsGroup);
    var propMeshes = [];
    function clearProps() {
      propMeshes.forEach(function (m) {
        propsGroup.remove(m);
        if (m.material && m.material.map && m.material.map.dispose) { try { m.material.map.dispose(); } catch (e) {} }
        if (m.material && m.material.dispose) { try { m.material.dispose(); } catch (e) {} }
        if (m.geometry && m.geometry.dispose) { try { m.geometry.dispose(); } catch (e) {} }
      });
      propMeshes = [];
    }
    function setSetDesign(list) {
      clearProps();
      (Array.isArray(list) ? list : []).forEach(function (p) {
        if (!p || !p.kind) return;
        var sc = Math.max(0.5, Math.min(2, Number(p.s) || 1));
        var size = 3.6 * sc;
        var mat = new THREE.MeshBasicMaterial({
          map: propTexture(THREE, p.kind), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide
        });
        var mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
        var px = Math.max(3, Math.min(97, Number(p.x) || 50));
        var py = Math.max(4, Math.min(96, Number(p.y) || 50));
        mesh.position.set((px / 100 - 0.5) * 26, (1 - py / 100) * 10.5 + 0.4, -3.4);
        if (p.f) mesh.scale.x = -1;
        mesh.renderOrder = 1;
        mesh.userData.setKind = p.kind;
        mesh.userData.setId = p.id || null;
        propsGroup.add(mesh);
        propMeshes.push(mesh);
      });
    }
    function debugSetDesign() {
      return {
        count: propMeshes.length,
        kinds: propMeshes.map(function (m) { return m.userData.setKind; }),
        loaded: propMeshes.filter(function (m) { return m.material.map && m.material.map.userData && m.material.map.userData.loaded; }).length
      };
    }

    // One costumed figure per cast part, in part order. Speaking
    // pops the current figure and lights it while the rest of the
    // cast dims — the same beats the 2D stage performs with CSS.
    var figures = [];
    var viewCamera = null; // D1: the audience camera the paper cast billboards toward
    var castSpacing = 4.4; // home-spot spacing, set by setCast / setSpread
    function buildFigure(partKey, color, x) {
      var builder = partKey && FIGURE_BUILDERS[partKey];
      var g = builder ? builder(THREE) : placeholderFigure(THREE, color);
      var mats = [];
      g.traverse(function (m) {
        if (m.isMesh && m.material && m.material.color) {
          if (mats.indexOf(m.material) < 0) {
            m.material.userData.baseColor = m.material.color.getHex();
            mats.push(m.material);
          }
        }
      });
      g.userData.mats = mats;
      if (!g.userData.mainMat) g.userData.mainMat = mats[0];
      // Direction state: where this figure lives, where the
      // director has nudged it, and what it's doing right now.
      // placeFigure() composes all of it into position/rotation.
      g.userData.homeX = x;
      g.userData.homeZ = 0;
      g.userData.blockX = 0;
      g.userData.blockZ = 0;
      g.userData.speaking = false;
      g.userData.gesture = null;
      g.userData.phase = figures.length * 1.37;
      g.position.set(x, 0, 0);
      group.add(g);
      figures.push(g);
      return g;
    }
    function paintFigure(f, on, anyOn) {
      var dim = anyOn && !on;
      f.userData.mats.forEach(function (mat) {
        mat.color.setHex(mat.userData.baseColor);
        if (dim) mat.color.multiplyScalar(0.42);
        if (mat.emissive) mat.emissive.setHex(on && mat === f.userData.mainMat ? 0x332200 : 0x000000);
      });
    }

    // Figure placement is composed in one place: home spot +
    // director's blocking offset + speaking lift + gesture +
    // idle sway + the company bow. update(now) re-composes every
    // figure each frame; the setters below re-compose on the spot
    // so state is right even between frames.
    var bowAmt = 0;
    var GESTURE_MS = 950;
    var GESTURE_NAMES = ["wave", "hop", "spin", "bow", "point", "shake", "curtsy", "tiptoe", "gasp", "shiver"];
    function placeFigure(f, now) {
      var u = f.userData;
      var x = u.homeX + u.blockX, z = u.homeZ + u.blockZ;
      var y = u.speaking ? 0.22 : 0;
      var rx = bowAmt * 0.5, ry = 0, rz = 0;
      var g = u.gesture;
      if (g) {
        var p = (now - g.start) / GESTURE_MS;
        if (p >= 1) { u.gesture = null; g = null; }
        else {
          var env = Math.sin(p * Math.PI); // rise and settle
          if (g.name === "hop") y += env * 0.85;
          else if (g.name === "spin") ry += p * Math.PI * 2;
          else if (g.name === "wave") rz += Math.sin(p * Math.PI * 4) * 0.16 * env;
          else if (g.name === "bow") rx += env * 0.55;
          else if (g.name === "shake") x += Math.sin(p * Math.PI * 6) * 0.16 * env;
          else if (g.name === "point") {
            ry += (u.homeX > 0.5 ? -0.5 : u.homeX < -0.5 ? 0.5 : 0.35) * env;
            rx += 0.1 * env;
          }
          // X1 extra gestures, in the paper figures' own
          // language: a curtsy dips like a small bow with a
          // sway, a tiptoe rises tall and creeps side to side,
          // a gasp leans back with a start, a shiver trembles.
          else if (g.name === "curtsy") { rx += env * 0.38; y -= env * 0.22; rz += env * 0.1; }
          else if (g.name === "tiptoe") { y += env * 0.5; x += Math.sin(p * Math.PI * 2) * 0.14 * env; rx -= env * 0.06; }
          else if (g.name === "gasp") { rx -= env * 0.3; y += env * 0.32; }
          else if (g.name === "shiver") { x += Math.sin(p * Math.PI * 14) * 0.07 * env; rz += Math.sin(p * Math.PI * 12) * 0.035 * env; y -= env * 0.05; }
        }
      }
      if (!g) {
        // Idle life — the cast breathes a little instead of
        // standing like statues between their lines.
        if (u.speaking) rz += Math.sin(now / 700 + u.phase) * 0.012;
        else {
          y += Math.sin(now / 850 + u.phase) * 0.045;
          rz += Math.sin(now / 1150 + u.phase) * 0.025;
        }
      }
      f.position.set(x, y, z);
      f.rotation.set(rx, ry, rz);
    }
    function placeAll(now) {
      figures.forEach(function (f) { placeFigure(f, now); });
    }

    var stage = {
      group: group,
      figures: figures,
      setCast: function (count, parts) {
        figures.forEach(function (f) { group.remove(f); });
        figures.length = 0;
        var n = Math.max(1, Math.min(count || (parts ? parts.length : 5), PART_COLORS.length));
        castSpacing = spreadForAspect(aspectNow());
        for (var i = 0; i < n; i++) {
          buildFigure(parts && parts[i], PART_COLORS[i % PART_COLORS.length], (i - (n - 1) / 2) * castSpacing);
        }
      },
      // Re-space the company for a new viewport shape: home spots
      // are recomputed around the same center, blocking offsets
      // ride along, and everyone glides to their new spot via the
      // per-frame placement (positions are set directly, so this
      // lands immediately — the camera ease covers the shift).
      setSpread: function (spacing) {
        if (!figures.length || !(spacing > 0)) return;
        castSpacing = spacing;
        figures.forEach(function (f, i) {
          f.userData.homeX = (i - (figures.length - 1) / 2) * spacing;
        });
        placeAll(performance.now());
      },
      getSpread: function () { return castSpacing; },
      setSpeaking: function (idx) {
        figures.forEach(function (f, i) {
          var on = i === idx;
          f.userData.speaking = on;
          f.scale.setScalar(on ? 1.2 : 1);
          paintFigure(f, on, true);
        });
        placeAll(performance.now());
        var f = figures[idx];
        if (f) {
          spot.target.position.set(f.position.x, 1.2, f.position.z);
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
          f.userData.speaking = false;
          f.scale.setScalar(1);
          paintFigure(f, false, false);
        });
        placeAll(performance.now());
        coneRig.visible = false;
      },
      setCurtain: function (open01) {
        var f = Math.max(0, Math.min(1, open01));
        curtainL.position.x = -W / 4 - f * (W / 2 - 2.6);
        curtainR.position.x = W / 4 + f * (W / 2 - 2.6);
      },
      bowAll: function (bow01) {
        bowAmt = Math.max(0, Math.min(1, bow01));
        placeAll(performance.now());
      },
      setHouse: function (level) { // 1 = house up, 0 = dark
        ambient.intensity = 0.12 + 0.5 * Math.max(0, Math.min(1, level));
      },
      // Bravo motes on/off (see the Points cloud above).
      setMotes: function (on) {
        moteTarget = on ? 0.85 : 0;
        moteFadeFrom = moteMat.opacity;
        moteFadeStart = performance.now();
        if (on) motes.visible = true;
      },
      debugMotes: function () {
        return { visible: motes.visible, opacity: Math.round(moteMat.opacity * 100) / 100, target: moteTarget, count: moteCount };
      },
      // Direction: nudge a figure from its home spot (in steps;
      // a step is about a pace) and give it a one-shot gesture.
      setBlocking: function (idx, dx, dz) {
        var f = figures[idx];
        if (!f) return;
        f.userData.blockX = (dx || 0) * 1.0;
        f.userData.blockZ = (dz || 0) * 0.8;
        placeFigure(f, performance.now());
      },
      playGesture: function (idx, name) {
        var f = figures[idx];
        if (!f || GESTURE_NAMES.indexOf(name) < 0) return;
        f.userData.gesture = { name: name, start: performance.now() };
        placeFigure(f, performance.now());
      },
      // Expression cues (D2): re-print this figure's paper with
      // the cued face — the same actorSVG artwork the Flat stage
      // swaps in — and hand the plane the new texture. The old
      // texture is disposed once the new one is on the material.
      setExpression: function (idx, expr) {
        var f = figures[idx];
        if (!f || !f.userData.paper) return;
        var e = expr || "smile";
        if (f.userData.expr === e) return;
        f.userData.expr = e;
        var oldTex = f.userData.paperTex;
        var tex = paperTexture(THREE, f.userData.partKey, f.userData.partColor, e, costumeListOf(f));
        f.userData.paperTex = tex;
        if (f.userData.paperMat) { f.userData.paperMat.map = tex; f.userData.paperMat.needsUpdate = true; }
        if (f.userData.mainMat && f.userData.mainMat !== f.userData.paperMat) { f.userData.mainMat.map = tex; f.userData.mainMat.needsUpdate = true; }
        if (oldTex && oldTex.dispose) { try { oldTex.dispose(); } catch (err) {} }
      },
      // Wardrobe cues (D3): re-print this figure's paper wearing
      // the given costume pieces — the same actorSVG artwork the
      // Flat stage dresses in — keeping the figure's current face.
      // The comma key skips no-change re-prints, like setExpression.
      setCostume: function (idx, pieces) {
        var f = figures[idx];
        if (!f || !f.userData.paper) return;
        var list = Array.isArray(pieces) ? pieces.slice() : [];
        var key = list.join(",");
        if ((f.userData.costumes || "") === key) return;
        f.userData.costumes = key;
        var oldTex = f.userData.paperTex;
        var tex = paperTexture(THREE, f.userData.partKey, f.userData.partColor, f.userData.expr || "smile", list);
        f.userData.paperTex = tex;
        if (f.userData.paperMat) { f.userData.paperMat.map = tex; f.userData.paperMat.needsUpdate = true; }
        if (f.userData.mainMat && f.userData.mainMat !== f.userData.paperMat) { f.userData.mainMat.map = tex; f.userData.mainMat.needsUpdate = true; }
        if (oldTex && oldTex.dispose) { try { oldTex.dispose(); } catch (err) {} }
      },
      // Called once per frame by the host's render loop: keeps
      // gestures playing and the idle sway alive.
      setViewCamera: function (cam) { viewCamera = cam || null; },
      update: function (now) {
        var t = now || performance.now();
        placeAll(t);
        // D1 billboarding: turn each figure's paper pivot (yaw
        // only) so the artwork faces the audience camera. A spin
        // or point gesture is itself a turn, so while one plays
        // the pivot holds still and the gesture reads in full.
        if (viewCamera) {
          var camPos = viewCamera.position;
          figures.forEach(function (f) {
            var piv = f.userData.paperPivot;
            if (!piv) return;
            var gst = f.userData.gesture;
            if (gst && (gst.name === "spin" || gst.name === "point")) return;
            var wp = new THREE.Vector3();
            f.getWorldPosition(wp);
            var yaw = Math.atan2(camPos.x - wp.x, camPos.z - wp.z);
            piv.rotation.y = yaw - f.rotation.y;
            f.userData.billboardYaw = Math.round(piv.rotation.y * 100) / 100;
          });
        }
        // Motes fade toward their target and, unless the audience
        // prefers reduced motion, drift slowly upward, wrapping
        // back to the boards — dust that never quite settles.
        if (motes.visible) {
          var fp = Math.min(1, (t - moteFadeStart) / 900);
          moteMat.opacity = moteFadeFrom + (moteTarget - moteFadeFrom) * fp;
          if (moteMat.opacity <= 0 && moteTarget === 0) motes.visible = false;
          if (!MOTES_REDUCED && moteMat.opacity > 0) {
            var arr = moteGeo.attributes.position.array;
            for (var k = 0; k < moteCount; k++) {
              var rise = ((t / 1000) * (0.12 + (k % 5) * 0.03) + (k % 7) * 1.3) % 8;
              arr[k * 3] = moteBase[k * 3] + Math.sin(t / 1900 + k * 1.7) * 0.35;
              arr[k * 3 + 1] = 0.4 + ((moteBase[k * 3 + 1] - 0.4 + rise) % 8);
            }
            moteGeo.attributes.position.needsUpdate = true;
          }
        }
      },
      debugFigures: function () {
        return figures.map(function (f) {
          return {
            x: Math.round(f.position.x * 100) / 100,
            y: Math.round(f.position.y * 100) / 100,
            z: Math.round(f.position.z * 100) / 100,
            ry: Math.round(f.rotation.y * 100) / 100,
            gesture: f.userData.gesture ? f.userData.gesture.name : null,
            speaking: !!f.userData.speaking,
            paper: !!f.userData.paper,
            part: f.userData.partKey || null,
            expr: f.userData.expr || "smile",
            costumes: f.userData.costumes || "",
            texLoaded: !!(f.userData.paperTex && f.userData.paperTex.userData && f.userData.paperTex.userData.loaded),
            texFallback: !!(f.userData.paperTex && f.userData.paperTex.userData && f.userData.paperTex.userData.fallback),
            billboardYaw: f.userData.billboardYaw == null ? null : f.userData.billboardYaw,
            hasShadow: f.children.some(function (c) { return c.geometry && c.geometry.type === "CircleGeometry"; })
          };
        });
      },
      setSetDesign: setSetDesign,
      debugSetDesign: debugSetDesign,
      debugPaper: function () {
        return {
          paper: figures.length > 0 && figures.every(function (f) { return !!f.userData.paper; }),
          parts: figures.map(function (f) { return f.userData.partKey || null; }),
          loaded: figures.filter(function (f) { return f.userData.paperTex && f.userData.paperTex.userData && f.userData.paperTex.userData.loaded; }).length,
          count: figures.length
        };
      }
    };
    stage.setCast(opts.castCount || (opts.parts ? opts.parts.length : 5), opts.parts);
    stage.setCurtain(0);
    return stage;
  }
  window.GhostLightStage3D = { build: buildStage, PART_COLORS: PART_COLORS };

  /* ------------------------------------------------------------
     The view controller — one object shape for every 3D
     performance, whether the stage view opened on its own or
     the Grand Entrance handed its theater over. The page's
     playback engine drives these beats; the controller owns the
     render loop, gentle tweens for curtain/house/bow, the
     caption overlay, the Bravo banner, and the Stop / Flat
     controls. env.dispose() releases the renderer and any
     listeners the host environment registered.
     ------------------------------------------------------------ */
  var FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
  function makeViewController(env) {
    var THREE = env.THREE, renderer = env.renderer, scene = env.scene,
        camera = env.camera, stage = env.stage, overlay = env.overlay;
    var closed = false, raf = 0;
    var tweens = [];
    var vals = {
      curtain: env.initial && env.initial.curtain != null ? env.initial.curtain : 1,
      house: env.initial && env.initial.house != null ? env.initial.house : 1,
      bow: 0
    };
    var speakingIdx = -1, bravoOn = false;

    var caption = document.createElement("div");
    caption.className = "gl3d-caption";
    caption.style.cssText = "position:absolute;left:10px;right:10px;bottom:14px;z-index:3;text-align:center;" +
      "background:rgba(8,4,14,.85);border:1px solid rgba(255,207,110,.45);border-radius:12px;" +
      "padding:9px 14px;font-family:" + FONT + ";font-size:16px;color:#f6ecd9;opacity:0;transition:opacity .3s ease;pointer-events:none";
    overlay.appendChild(caption);
    var bravo = document.createElement("div");
    bravo.className = "gl3d-bravo";
    bravo.textContent = "Bravo!";
    bravo.style.cssText = "position:absolute;top:15%;left:0;right:0;z-index:4;text-align:center;pointer-events:none;" +
      "font-family:Georgia,serif;font-size:46px;letter-spacing:3px;color:#ffcf6e;" +
      "text-shadow:0 0 24px rgba(255,180,60,.8),0 3px 0 #7a4d05;opacity:0;transform:scale(.7);transition:all .5s ease";
    overlay.appendChild(bravo);
    var controls = document.createElement("div");
    controls.style.cssText = "position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;z-index:5;display:flex;gap:8px";
    var btnCss = "font:inherit;font-weight:700;font-size:14px;border-radius:999px;cursor:pointer;padding:10px 16px;" +
      "border:1px solid #ffcf6e;background:rgba(20,10,30,.8);color:#ffcf6e";
    var btn2d = document.createElement("button");
    btn2d.className = "gl3d-back2d";
    btn2d.textContent = "⇤ Flat stage";
    btn2d.style.cssText = btnCss;
    btn2d.addEventListener("click", function (e) { e.stopPropagation(); if (env.onBackTo2D) env.onBackTo2D(); });
    var btnFs = document.createElement("button");
    btnFs.className = "gl3d-fs";
    btnFs.textContent = "⛶ Full screen";
    btnFs.style.cssText = btnCss;
    btnFs.addEventListener("click", function (e) { e.stopPropagation(); toggleFs(); });
    var btnStop = document.createElement("button");
    btnStop.className = "gl3d-stop";
    btnStop.textContent = "■ Stop";
    btnStop.style.cssText = btnCss + ";background:#b03047;border-color:#b03047;color:#fff";
    btnStop.addEventListener("click", function (e) { e.stopPropagation(); if (env.onStop) env.onStop(); });
    controls.appendChild(btn2d);
    controls.appendChild(btnFs);
    controls.appendChild(btnStop);
    overlay.appendChild(controls);

    /* ---- Full screen: the standard API where the platform
       offers it, and a fill-the-window mode where it does not
       (iPhone Safari has no element fullscreen). Either way the
       button toggles back out, and playback is never touched. -- */
    function fsActive() { return !!document.fullscreenElement || overlay.classList.contains("gl-fill"); }
    function setFill(on) {
      overlay.classList.toggle("gl-fill", on);
      overlay.style.width = on ? "100dvw" : "";
      overlay.style.height = on ? "100dvh" : "";
    }
    function syncFsBtn() {
      var on = fsActive();
      btnFs.textContent = on ? "⛶ Exit full screen" : "⛶ Full screen";
      btnFs.setAttribute("aria-pressed", on ? "true" : "false");
    }
    function fillFallback() { if (!document.fullscreenElement) setFill(true); syncFsBtn(); }
    function toggleFs() {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      if (overlay.classList.contains("gl-fill")) { setFill(false); syncFsBtn(); return; }
      var pr = null;
      try { pr = overlay.requestFullscreen ? overlay.requestFullscreen() : null; }
      catch (e) { pr = null; }
      if (pr && pr.catch) pr.catch(fillFallback);
      else if (!overlay.requestFullscreen) fillFallback();
      // Some engines take a beat to engage; if nothing did, fill.
      setTimeout(function () {
        if (!document.fullscreenElement && !overlay.classList.contains("gl-fill")) fillFallback();
      }, 450);
      syncFsBtn();
    }
    var onFsChange = function () {
      if (document.fullscreenElement) setFill(false);
      syncFsBtn();
      setTimeout(onResizeCtl, 80); // let the new size settle, then reframe
    };
    document.addEventListener("fullscreenchange", onFsChange);

    var onKey = function (e) { if (e.key === "Escape" && env.onStop) env.onStop(); };
    document.addEventListener("keydown", onKey);

    function applyKind(kind, v) {
      vals[kind] = v;
      if (kind === "curtain") stage.setCurtain(v);
      else if (kind === "house") stage.setHouse(v);
      else if (kind === "bow") stage.bowAll(v);
    }
    function tween(kind, to, ms) {
      tweens = tweens.filter(function (t) { return t.kind !== kind; });
      if (!ms || ms <= 0) { applyKind(kind, to); return; }
      tweens.push({ kind: kind, from: vals[kind], to: to, start: performance.now(), dur: ms });
    }
    function stepTweens(now) {
      tweens = tweens.filter(function (t) {
        var p = Math.min(1, (now - t.start) / t.dur);
        var e = p * p * (3 - 2 * p);
        applyKind(t.kind, t.from + (t.to - t.from) * e);
        return p < 1;
      });
    }

    /* ------------------------------------------------------------
       The director's camera. The performance view used to sit in
       one fixed seat, and on a portrait phone the ends of the
       company simply fell out of the frame — a speaker could
       deliver a whole line from off-stage. Now the camera works:
       it eases to whoever is speaking, widens to a two-shot when
       the next speaker stands close enough to share the frame,
       drifts toward the next speaker as the current line runs
       out (anticipate), and pulls back to the whole cast for the
       ceremony and the finale. The solver below guarantees the
       framed figures fit horizontally AND vertically at any
       aspect ratio; the motion is an exponential ease (never a
       whip-pan), and reduced-motion audiences get clean cuts.
       ------------------------------------------------------------ */
    var REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    /* X3 — Audience view: an optional very slow camera sway,
       like sitting in a seat and leaning while the show plays.
       OFF by default (the stage-bar toggle is the only way in;
       the preference is read here as a fallback so a view opened
       before the page wires it still honors the device choice).
       The sway is a small offset layered over the director's
       solved framing each frame — a gentle lean (26s period,
       +/-0.38) with a smaller rise and fall (37s, +/-0.16) and a
       whisper of look drift — and reduced-motion audiences never
       sway. Turning it off settles the camera straight back. */
    var swayOn = false;
    try { swayOn = !!(window.localStorage && window.localStorage.getItem("ghostlight:audienceSway") === "1"); } catch (err) {}
    var swayCur = { x: 0, y: 0, lookX: 0 };
    function swayOffset(now) {
      if (!swayOn || REDUCED) { swayCur = { x: 0, y: 0, lookX: 0 }; return swayCur; }
      var t = now || performance.now();
      var lean = Math.sin(t * (Math.PI * 2 / 26000));
      swayCur = {
        x: lean * 0.38,
        y: Math.sin(t * (Math.PI * 2 / 37000) + 1.35) * 0.16,
        lookX: Math.sin(t * (Math.PI * 2 / 26000) - 0.35) * 0.14
      };
      return swayCur;
    }
    var camPos = camera.position.clone();
    var camLook = (function () {
      var d = new THREE.Vector3();
      try { camera.getWorldDirection(d); } catch (e) { d.set(0, 0, -1); }
      return camPos.clone().add(d.multiplyScalar(24));
    })();
    var goalPos = camPos.clone(), goalLook = camLook.clone();
    var camTau = 0.8;
    // The ease is computed from absolute elapsed time, not from
    // per-frame deltas, so it converges on schedule even when a
    // slow device renders few frames per second.
    var easeStart = 0, easeFromPos = camPos.clone(), easeFromLook = camLook.clone();
    var upNextIdx = -1, focusKind = "wide";
    var FIG_MARGIN = 1.8;    // breathing room either side of a framed figure
    var HEIGHT_NEED = 2.6;   // half-height the frame must hold around the look point
    var MIN_DIST = 8, MAX_DIST = 64;

    function figWorld(idx, out) {
      var f = stage.figures[idx];
      if (!f) return null;
      f.getWorldPosition(out);
      return out;
    }
    // Solve a camera position + look point that frames the given
    // figures: centered on their span, far enough back that the
    // span (plus margin) fits the horizontal field of view and a
    // full figure fits the vertical, at the camera's live aspect.
    function framePoints(idxs) {
      var tmp = new THREE.Vector3();
      var minX = Infinity, maxX = -Infinity, sumZ = 0, feetY = 0, n = 0;
      for (var k = 0; k < idxs.length; k++) {
        if (!figWorld(idxs[k], tmp)) continue;
        if (tmp.x < minX) minX = tmp.x;
        if (tmp.x > maxX) maxX = tmp.x;
        sumZ += tmp.z; feetY = tmp.y; n++;
      }
      if (!n) return null;
      var cx = (minX + maxX) / 2, cz = sumZ / n;
      var halfNeed = (maxX - minX) / 2 + FIG_MARGIN;
      var th = Math.tan(((camera.fov || 58) * Math.PI / 180) / 2);
      var aspect = Math.max(0.3, camera.aspect || 1);
      var dist = Math.max(halfNeed / (th * aspect), HEIGHT_NEED / th);
      dist = Math.min(MAX_DIST, Math.max(MIN_DIST, dist));
      return {
        pos: new THREE.Vector3(cx, feetY + 3.0 + dist * 0.05, cz + dist),
        look: new THREE.Vector3(cx, feetY + 1.8, cz),
        dist: dist
      };
    }
    function allIdxs() {
      var a = [];
      for (var i = 0; i < stage.figures.length; i++) a.push(i);
      return a;
    }
    function applyCam() {
      camera.position.copy(camPos);
      camera.lookAt(camLook);
    }
    function retarget(kind, idxs, tau) {
      var fr = framePoints(idxs);
      if (!fr) return;
      focusKind = kind;
      goalPos.copy(fr.pos);
      goalLook.copy(fr.look);
      camTau = tau;
      easeFromPos.copy(camPos);
      easeFromLook.copy(camLook);
      easeStart = performance.now();
      if (REDUCED) { camPos.copy(goalPos); camLook.copy(goalLook); applyCam(); }
    }
    function focusSpeaker() {
      if (speakingIdx < 0) { retarget("wide", allIdxs(), 0.9); return; }
      var idxs = [speakingIdx], tau = 0.5;
      if (upNextIdx >= 0 && upNextIdx !== speakingIdx) {
        // Paul's two-shot: if the next speaker can share this
        // frame without pulling way back, frame them together.
        var two = framePoints([speakingIdx, upNextIdx]);
        var one = framePoints([speakingIdx]);
        if (two && one && two.dist <= one.dist * 1.8) { idxs = [speakingIdx, upNextIdx]; tau = 0.6; }
      }
      retarget("line", idxs, tau);
    }
    function stepCam(now) {
      if (REDUCED) { applyCam(); return; }
      var p = 1 - Math.exp(-(now - easeStart) / (camTau * 1000));
      if (p >= 0.995) {
        camPos.copy(goalPos);
        camLook.copy(goalLook);
      } else {
        camPos.lerpVectors(easeFromPos, goalPos, p);
        camLook.lerpVectors(easeFromLook, goalLook, p);
      }
      applyCam();
    }
    // A new viewport shape (rotate, resize, fullscreen): re-space
    // the company for it and re-solve the current framing.
    function onResizeCtl() {
      if (closed) return;
      var w = window.innerWidth || 1, h = window.innerHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      try { stage.setSpread(spreadForAspect(w / h)); } catch (e) {}
      if (focusKind === "line" && speakingIdx >= 0) focusSpeaker();
      else retarget("wide", allIdxs(), 0.4);
    }
    window.addEventListener("resize", onResizeCtl);

    function frame(now) {
      if (closed) return;
      stepTweens(now || performance.now());
      if (stage.setViewCamera) { try { stage.setViewCamera(camera); } catch (e) {} }
      if (stage.update) { try { stage.update(now || performance.now()); } catch (e) {} }
      stepCam(now || performance.now());
      // X3: layer the audience sway over the director's framing.
      var sw = swayOffset(now || performance.now());
      if (sw.x || sw.y || sw.lookX) {
        camera.position.x += sw.x;
        camera.position.y += sw.y;
        camera.lookAt(camLook.x + sw.lookX, camLook.y, camLook.z);
      }
      try { renderer.render(scene, camera); }
      catch (e) { close(); return; }
      raf = requestAnimationFrame(frame);
    }

    var controller = {
      setCurtain: function (v) { tween("curtain", v, 0); },
      tweenCurtain: function (v, ms) { tween("curtain", v, ms == null ? 900 : ms); },
      setHouse: function (v) { tween("house", v, 0); },
      tweenHouse: function (v, ms) { tween("house", v, ms == null ? 700 : ms); },
      bowAll: function (v) { tween("bow", v, 0); },
      tweenBow: function (v, ms) { tween("bow", v, ms == null ? 900 : ms); },
      setAudienceSway: function (on) { swayOn = !!on; if (!swayOn) swayCur = { x: 0, y: 0, lookX: 0 }; },
      setSpeaking: function (idx) { speakingIdx = idx; stage.setSpeaking(idx); focusSpeaker(); },
      clearSpeaking: function () {
        speakingIdx = -1; upNextIdx = -1;
        stage.clearSpeaking();
        retarget("wide", allIdxs(), 0.9);
      },
      // The engine names the next speaker as each line starts, so
      // the camera can hold a two-shot or begin its drift in time.
      setUpNext: function (idx) {
        upNextIdx = (typeof idx === "number" && idx >= 0) ? idx : -1;
        if (speakingIdx >= 0) focusSpeaker();
      },
      // Called as the current line runs out (~55% through): begin
      // easing toward the next speaker — by widening toward the
      // two-shot that holds them both, so the current speaker
      // never leaves the frame while the camera travels. When the
      // next line lands, focusSpeaker tightens onto its speaker.
      anticipate: function () {
        if (closed || speakingIdx < 0) return;
        if (upNextIdx >= 0 && upNextIdx !== speakingIdx) retarget("line", [speakingIdx, upNextIdx], 1.25);
      },
      playGesture: function (idx, name) { if (stage.playGesture) stage.playGesture(idx, name); },
      setExpression: function (idx, expr) { if (stage.setExpression) stage.setExpression(idx, expr); },
      setCostume: function (idx, pieces) { if (stage.setCostume) stage.setCostume(idx, pieces); },
      setSetDesign: function (list) { if (stage.setSetDesign) stage.setSetDesign(list); },
      setBlocking: function (idx, dx, dz) { if (stage.setBlocking) stage.setBlocking(idx, dx, dz); },
      setCaption: function (html) {
        if (!html) { caption.innerHTML = ""; caption.style.opacity = "0"; caption._html = ""; return; }
        var changed = html !== caption._html;
        caption.innerHTML = html;
        caption.style.opacity = "1";
        caption._html = html;
        // Page-turn of captions (P5): a new line settles in with
        // the same small lift as the 2D caption bar. Purely
        // decorative, guarded, and still for reduced motion.
        if (changed && caption.animate && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
          try {
            caption.animate([
              { opacity: 0.3, transform: "perspective(500px) rotateX(12deg) translateY(4px)" },
              { opacity: 1, transform: "none" }
            ], { duration: 420, easing: "ease-out" });
          } catch (e) {}
        }
      },
      showBravo: function (on) {
        bravoOn = !!on;
        bravo.style.opacity = on ? "1" : "0";
        bravo.style.transform = on ? "scale(1)" : "scale(.7)";
        if (stage.setMotes) { try { stage.setMotes(!!on); } catch (e) {} }
        if (on) retarget("wide", allIdxs(), 0.55); // the finale frames the whole company, briskly
      },
      debug: function () {
        var r2 = function (v) { return Math.round(v * 100) / 100; };
        var w = window.innerWidth || 1, h = window.innerHeight || 1;
        var screen = stage.figures.map(function (f) {
          var v = new THREE.Vector3();
          f.getWorldPosition(v);
          v.y += 1.55; // chest height — the part of a figure that must read on screen
          v.project(camera);
          return {
            x: Math.round((v.x * 0.5 + 0.5) * w),
            y: Math.round((0.5 - v.y * 0.5) * h),
            behind: v.z > 1 || v.z < -1
          };
        });
        return {
          figures: stage.figures.length,
          speaking: speakingIdx,
          upNext: upNextIdx,
          curtain: Math.round(vals.curtain * 100) / 100,
          house: Math.round(vals.house * 100) / 100,
          bow: Math.round(vals.bow * 100) / 100,
          bravo: bravoOn,
          cast: stage.debugFigures ? stage.debugFigures() : [],
          cam: { x: r2(camPos.x), y: r2(camPos.y), z: r2(camPos.z) },
          sway: { on: swayOn, reduced: REDUCED, x: r2(swayCur.x), y: r2(swayCur.y), lookX: r2(swayCur.lookX) },
          camTarget: { x: r2(camLook.x), y: r2(camLook.y), z: r2(camLook.z) },
          camGoal: { x: r2(goalLook.x), y: r2(goalLook.y), z: r2(goalLook.z) },
          spread: stage.getSpread ? stage.getSpread() : null,
          motes: stage.debugMotes ? stage.debugMotes() : null,
          paper: stage.debugPaper ? stage.debugPaper() : null,
          setdesign: stage.debugSetDesign ? stage.debugSetDesign() : null,
          screen: screen,
          closed: closed
        };
      },
      close: close
    };
    function close() {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("resize", onResizeCtl);
      if (window.GhostLightStageView && window.GhostLightStageView._active === controller) {
        window.GhostLightStageView._active = null;
      }
      if (env.dispose) { try { env.dispose(); } catch (e) {} }
      overlay.style.transition = "opacity .4s ease";
      overlay.style.opacity = "0";
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 430);
    }
    if (window.GhostLightStageView) window.GhostLightStageView._active = controller;
    // Opening framing: space the company for this screen and
    // settle into the wide shot the ceremony starts from.
    try { stage.setSpread(spreadForAspect(aspectNow())); } catch (e) {}
    retarget("wide", allIdxs(), 1.0);
    raf = requestAnimationFrame(frame);
    return controller;
  }

  /* ------------------------------------------------------------
     GhostLightStageView — the standalone 3D performance view:
     a dark house, a few seat backs, and the reusable stage.
     open() resolves a controller, or null when 3D can't run.
     ------------------------------------------------------------ */
  function frameCamera(THREE, camera, stageZ) {
    var w = window.innerWidth || 1, h = window.innerHeight || 1;
    var aspect = w / h;
    camera.aspect = aspect;
    camera.fov = 60;
    var vfov = 60 * Math.PI / 180;
    var need = 10.8 / (Math.tan(vfov / 2) * Math.max(0.4, aspect));
    var dist = Math.min(64, Math.max(25, need));
    camera.position.set(0, 4.4, stageZ + dist);
    camera.lookAt(0, 4.6, stageZ);
    camera.updateProjectionMatrix();
  }
  function runStageView(THREE, opts) {
    var overlay = document.createElement("div");
    overlay.className = "gl3d-view";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "Deep stage view");
    overlay.style.cssText = "position:fixed;inset:0;z-index:95;background:#05030a;opacity:1";
    document.body.appendChild(overlay);
    var renderer = null, onResize = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      overlay.appendChild(renderer.domElement);

      var scene = new THREE.Scene();
      scene.background = new THREE.Color(0x05030a);
      var camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 300);

      scene.add(new THREE.AmbientLight(0x33415e, 0.55));
      var houseGlow = new THREE.PointLight(0xffd9a0, 0.8, 80);
      houseGlow.position.set(0, 7, 18);
      scene.add(houseGlow);
      var fill = new THREE.DirectionalLight(0xfff2d8, 0.35);
      fill.position.set(0, 10, 30);
      scene.add(fill);

      // The house: a dark shell and two rows of seat backs.
      var shell = new THREE.Mesh(
        new THREE.BoxGeometry(52, 26, 52),
        new THREE.MeshStandardMaterial({ color: 0x0a0614, roughness: 1, side: THREE.BackSide })
      );
      shell.position.set(0, 10, 0);
      scene.add(shell);
      var seatMat = new THREE.MeshStandardMaterial({ color: 0x171126, roughness: 1 });
      var seatMat2 = new THREE.MeshStandardMaterial({ color: 0x100b1c, roughness: 1 });
      for (var r = 0; r < 2; r++) {
        for (var sx = -3; sx <= 3; sx++) {
          var seat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.5, 0.6), r ? seatMat2 : seatMat);
          seat.position.set(sx * 3.1, r ? 0.1 : 0.75, r ? 21.5 : 19.2);
          seat.rotation.x = -0.15;
          scene.add(seat);
        }
      }

      var stageZ = -4;
      var stage = buildStage(THREE, { parts: opts.parts });
      stage.group.position.set(0, 0.6, stageZ);
      scene.add(stage.group);
      stage.setCurtain(1);
      stage.setHouse(1);
      frameCamera(THREE, camera, stageZ);

      onResize = function () {
        // Size only: the view controller's director camera owns
        // aspect, cast spacing, and framing from here on.
        renderer.setSize(window.innerWidth, window.innerHeight);
      };
      window.addEventListener("resize", onResize);

      return makeViewController({
        THREE: THREE, renderer: renderer, scene: scene, camera: camera,
        stage: stage, overlay: overlay,
        onStop: opts.onStop, onBackTo2D: opts.onBackTo2D,
        initial: { curtain: 1, house: 1 },
        dispose: function () {
          if (onResize) window.removeEventListener("resize", onResize);
          try { renderer.dispose(); } catch (e) {}
        }
      });
    } catch (e) {
      if (onResize) window.removeEventListener("resize", onResize);
      if (renderer) { try { renderer.dispose(); } catch (e2) {} }
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      return null;
    }
  }
  function openStageView(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var settled = false;
      function give(v) { if (!settled) { settled = true; resolve(v); } }
      if (!webglOK()) return give(null);
      loadThree(function (ok) {
        if (!ok || !window.THREE) return give(null);
        var ctl = null;
        try { ctl = runStageView(window.THREE, opts); } catch (e) { ctl = null; }
        give(ctl);
      });
    });
  }
  window.GhostLightStageView = { open: openStageView, _active: null };

  /* ------------------------------------------------------------
     GhostLightEntrance — the camera flight.
     ------------------------------------------------------------ */
  function marqueeTexture(THREE, opts) {
    opts = opts || {};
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
    x.textAlign = "center";
    // Fit a line of text to the marquee's width by shrinking
    // the font until it fits — long starring lines stay whole.
    function fit(text, size, weight) {
      var s = size;
      x.font = (weight || "") + " " + s + "px Georgia, serif";
      while (s > 15 && x.measureText(text).width > 940) {
        s -= 3;
        x.font = (weight || "") + " " + s + "px Georgia, serif";
      }
      return s;
    }
    var starring = typeof opts.starring === "string" && opts.starring ? opts.starring : null;
    x.fillStyle = "#ffcf6e";
    if (starring) {
      // M1: launched from a production, the marquee gains the
      // show's title and its starring line under the studio name.
      fit("GHOST LIGHT", 76, "bold");
      x.fillText("GHOST LIGHT", 512, 104);
      x.fillStyle = "#f6ecd9";
      fit("★  A  PLAYWRIGHT  STUDIO  ★", 24);
      x.fillText("★  A  PLAYWRIGHT  STUDIO  ★", 512, 142);
      if (opts.title) {
        x.fillStyle = "#ffdf8a";
        fit("“" + opts.title + "”", 30);
        x.fillText("“" + opts.title + "”", 512, 182);
      }
      x.fillStyle = "#f6ecd9";
      fit(starring.toUpperCase(), 27, "bold");
      x.fillText(starring.toUpperCase(), 512, 218);
    } else {
      fit("GHOST LIGHT", 104, "bold");
      x.fillText("GHOST LIGHT", 512, 138);
      x.fillStyle = "#f6ecd9";
      fit("★  A  PLAYWRIGHT  STUDIO  ★", 30);
      x.fillText("★  A  PLAYWRIGHT  STUDIO  ★", 512, 196);
    }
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

  function playEntrance(done, opts) {
    opts = opts || {};
    var handoff = !!opts.handoff;
    var finished = false, handedOff = false;
    var raf = 0, renderer = null, overlay = null, onKey = null, onResize = null;
    var clock = { start: 0 };

    function teardown() {
      cancelAnimationFrame(raf);
      if (onKey) document.removeEventListener("keydown", onKey);
      if (onResize) window.removeEventListener("resize", onResize);
      if (renderer) { try { renderer.dispose(); } catch (e) {} }
      renderer = null;
    }
    function cleanup() {
      teardown();
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      overlay = null;
    }
    function finish(ok) {
      if (finished || handedOff) return;
      finished = true;
      if (overlay) {
        overlay.style.transition = "opacity .45s ease";
        overlay.style.opacity = "0";
        setTimeout(function () { cleanup(); done(ok); }, 470);
      } else { cleanup(); done(ok); }
    }
    function fail() { finish(handoff ? null : false); }

    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return fail();
    if (!webglOK()) return fail();
    loadThree(function (ok) {
      if (!ok || !window.THREE) return fail();
      try { run(window.THREE); } catch (e) { fail(); }
    });

    function run(THREE) {
      overlay = document.createElement("div");
      overlay.className = "gl-entrance";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-label", "Grand Entrance");
      overlay.style.cssText = "position:fixed;inset:0;z-index:90;background:#05030a;opacity:1;";
      var skip = document.createElement("button");
      skip.textContent = "Skip ⏭";
      skip.style.cssText = "position:absolute;right:16px;bottom:20px;z-index:2;font:inherit;font-weight:700;" +
        "border-radius:999px;border:1px solid #ffcf6e;background:rgba(20,10,30,.75);color:#ffcf6e;padding:10px 18px;cursor:pointer";
      skip.addEventListener("click", function (e) { e.stopPropagation(); skipFlight(); });
      overlay.appendChild(skip);
      var hint = document.createElement("div");
      hint.textContent = "✨ The Grand Entrance — tap anywhere to skip";
      hint.style.cssText = "position:absolute;left:0;right:0;bottom:22px;text-align:center;color:#c9b894;" +
        "font-family:" + FONT + ";font-size:13px;pointer-events:none";
      overlay.appendChild(hint);
      var onOverlayClick = function () { skipFlight(); };
      overlay.addEventListener("click", onOverlayClick);
      document.body.appendChild(overlay);
      onKey = function (e) { if (e.key === "Escape") skipFlight(); };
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
        new THREE.MeshBasicMaterial({ map: marqueeTexture(THREE, opts) }));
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

      var stage = buildStage(THREE, { castCount: 5, parts: opts.parts });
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

      // In 3D view the flight ends by handing this very theater —
      // renderer, overlay, and stage — to the view controller, and
      // the performance plays on without a blink.
      function handoffNow() {
        if (finished || handedOff) return;
        handedOff = true;
        cancelAnimationFrame(raf);
        if (skip.parentNode) skip.parentNode.removeChild(skip);
        if (hint.parentNode) hint.parentNode.removeChild(hint);
        overlay.removeEventListener("click", onOverlayClick);
        if (onKey) { document.removeEventListener("keydown", onKey); onKey = null; }
        // Settle the camera in the audience and reset the beats.
        var end = sample(DUR);
        camera.position.set(end.pos[0], end.pos[1], end.pos[2]);
        camera.lookAt(end.look[0], end.look[1], end.look[2]);
        stage.bowAll(0);
        stage.clearSpeaking();
        stage.setCurtain(1);
        var ctl = makeViewController({
          THREE: THREE, renderer: renderer, scene: scene, camera: camera,
          stage: stage, overlay: overlay,
          onStop: opts.onStop, onBackTo2D: opts.onBackTo2D,
          initial: { curtain: 1, house: 0.25 },
          dispose: function () {
            if (onResize) { window.removeEventListener("resize", onResize); onResize = null; }
            if (renderer) { try { renderer.dispose(); } catch (e) {} renderer = null; }
          }
        });
        done(ctl);
      }
      function skipFlight() {
        if (handoff) handoffNow();
        else finish(true);
      }

      clock.start = performance.now();
      var spotFigure = 0, spotTimer = 0;
      function frame(now) {
        if (finished || handedOff) return;
        var t = (now - clock.start) / 1000;
        if (t > DUR + 6) return handoff ? handoffNow() : finish(true); // wall-clock safety net
        var s = sample(Math.min(t, DUR));
        camera.position.set(s.pos[0], s.pos[1], s.pos[2]);
        camera.lookAt(s.look[0], s.look[1], s.look[2]);
        snow.rotation.y = t * 0.012;
        star.rotation.y = t * 0.8;
        if (stage.setViewCamera) { try { stage.setViewCamera(camera); } catch (e) {} }
        if (stage.update) { try { stage.update(now); } catch (e) {} }
        // Curtain opens as the camera settles; a spotlight finds a
        // figure — the same beats the playback engine will drive.
        if (t > 7.4) stage.setCurtain(Math.min(1, (t - 7.4) / 1.6));
        if (t > 8.6) {
          spotTimer += 1;
          if (spotTimer % 50 === 0) { spotFigure = (spotFigure + 1) % 5; stage.setSpeaking(spotFigure); }
        }
        if (t > DUR - 0.9 && !handoff) stage.bowAll(Math.min(1, (t - (DUR - 0.9)) / 0.9));
        try { renderer.render(scene, camera); } catch (e) { return fail(); }
        if (t >= DUR) return handoff ? handoffNow() : finish(true);
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
  }

  window.GhostLightEntrance = {
    _marqueeTexture: marqueeTexture, // exposed for the headless checks (M1)
    play: function (done, opts) { playEntrance(done, opts || {}); },
    playToStage: function (opts, cb) {
      var o = {};
      for (var k in (opts || {})) o[k] = opts[k];
      o.handoff = true;
      playEntrance(cb, o);
    }
  };
})();
