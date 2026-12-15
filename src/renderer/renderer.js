'use strict';

/*
 * Canvas renderer. Reads particle state from the pure simulation and
 * draws it. Runs two ways:
 *  - inside the Electron overlay (window.seasonfallAPI present): cursor
 *    position and the F9 pause hotkey arrive over IPC.
 *  - as a plain browser preview (npm run preview): reads options from
 *    the URL query, tracks the real mouse, P toggles pause.
 *
 * Visual approach (the way polished leaf/petal effects do it): detailed
 * sprites are pre-rendered once to offscreen canvases — gradient fills,
 * veins, speckles, soft edges — and particles blit those images with
 * rotation/flutter instead of re-stamping a flat vector glyph every
 * frame. Far particles use blurred copies of the same sprites
 * (depth of field), near particles stay sharp.
 */

(function () {
  var params = new URLSearchParams(window.location.search);
  var api = window.seasonfallAPI || null;

  // Query values are untrusted (hand-edited preview URLs): sanitize
  // instead of throwing or accepting degenerate values. The Electron
  // path already validated these, so sanitizing is a no-op there.
  var options = window.SeasonfallQueryOptions.sanitizeOptions({
    season: params.get('season'),
    hemisphere: params.get('hemisphere'),
    density: params.get('density'),
    wind: params.get('wind'),
    speed: params.get('speed')
  });

  var seasonName = window.SeasonfallResolver.resolveSeason({
    season: options.season,
    hemisphere: options.hemisphere
  });
  var config = window.SeasonfallSeasons.SEASONS[seasonName];

  // Auto mode resolves the season from the current month on every launch.
  // If the overlay is left running across a month boundary, reload so the
  // new month's season takes over without a restart.
  if (window.SeasonfallResolver.normalizeSeason(options.season) === 'auto') {
    var monthKey = function () {
      var now = new Date();
      return now.getFullYear() + '-' + now.getMonth();
    };
    var currentMonthKey = monthKey();
    window.setInterval(function () {
      if (monthKey() !== currentMonthKey) {
        window.location.reload();
      }
    }, 30000);
  }

  var canvas = document.getElementById('scene');
  var ctx = canvas.getContext('2d');
  var hint = document.getElementById('hint');

  var width = 0;
  var height = 0;
  var particles = [];
  var mouse = { x: -9999, y: -9999, active: false };
  var paused = false;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var oldWidth = width;
    var oldHeight = height;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (particles.length && oldWidth > 0 && oldHeight > 0) {
      particles = window.SeasonfallParticles.resizeParticles(particles, {
        width: width,
        height: height,
        oldWidth: oldWidth,
        oldHeight: oldHeight,
        config: config,
        density: options.density
      });
    } else {
      particles = window.SeasonfallParticles.createParticles({
        width: width,
        height: height,
        config: config,
        density: options.density
      });
    }
  }

  function gustAt(t) {
    return (Math.sin(t * 0.13) + Math.sin(t * 0.041 + 1.3)) * 10;
  }

  // Lighten (factor > 1) or darken (factor < 1) a #rrggbb colour.
  function shadeColor(hex, factor, alpha) {
    var n = parseInt(hex.slice(1), 16);
    function channel(shift) {
      return Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * factor)));
    }
    return (
      'rgba(' + channel(16) + ',' + channel(8) + ',' + channel(0) + ',' +
      (alpha == null ? 1 : alpha) + ')'
    );
  }

  /* ---------------- Sprite factory ---------------- */

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function blurredCopy(src, blurPx) {
    var c = makeCanvas(src.width, src.height);
    var g = c.getContext('2d');
    try {
      g.filter = 'blur(' + blurPx + 'px)';
    } catch (e) {
      /* older engines: fall back to the sharp sprite */
    }
    g.drawImage(src, 0, 0);
    try {
      g.filter = 'none';
    } catch (e) {
      /* ignore */
    }
    g.globalAlpha = 0.55;
    g.drawImage(src, 0, 0);
    return c;
  }

  function leafSprite(color, seed) {
    var rng = mulberry32(seed);
    var c = makeCanvas(128, 128);
    var g = c.getContext('2d');
    var s = 42;
    var cx = 64;
    var cy = 66;
    var bend = (rng() * 2 - 1) * 16;
    var wL = 22 + rng() * 10;
    var wR = 22 + rng() * 10;
    var tipX = cx + bend;
    var tipY = cy - s * 1.05;
    var baseY = cy + s * 0.82;

    function path() {
      g.beginPath();
      g.moveTo(cx, baseY);
      g.bezierCurveTo(cx - wL, cy + s * 0.45, cx - wL * 0.92 + bend * 0.4, cy - s * 0.35, tipX - wL * 0.18, cy - s * 0.72);
      g.bezierCurveTo(tipX - wL * 0.1, cy - s * 0.92, tipX, tipY + s * 0.12, tipX, tipY);
      g.bezierCurveTo(tipX + wR * 0.15, tipY + s * 0.25, cx + wR * 0.95 + bend * 0.35, cy - s * 0.3, cx + wR, cy + s * 0.45);
      g.bezierCurveTo(cx + wR * 0.7, cy + s * 0.72, cx + wR * 0.3, cy + s * 0.82, cx, baseY);
    }

    var grad = g.createLinearGradient(0, tipY, 0, baseY);
    grad.addColorStop(0, shadeColor(color, 1.3, 0.9));
    grad.addColorStop(0.55, shadeColor(color, 1, 0.96));
    grad.addColorStop(1, shadeColor(color, 0.72, 1));
    path();
    g.fillStyle = grad;
    g.fill();

    g.save();
    path();
    g.clip();

    // Speckled texture.
    for (var i = 0; i < 70; i++) {
      g.fillStyle = shadeColor(color, rng() < 0.5 ? 0.7 : 1.3, 0.05 + rng() * 0.12);
      g.beginPath();
      g.arc(
        cx - wL - 8 + rng() * (wL + wR + 16),
        tipY + rng() * (baseY - tipY),
        0.6 + rng() * 1.8,
        0,
        Math.PI * 2
      );
      g.fill();
    }

    // Side veins.
    g.strokeStyle = shadeColor(color, 0.6, 0.22);
    g.lineWidth = 1.2;
    var veinTs = [0.25, 0.45, 0.65, 0.82];
    for (var v = 0; v < veinTs.length; v++) {
      var t = veinTs[v];
      var sx = cx + bend * t * 0.9;
      var sy = baseY - (baseY - tipY) * t;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx - wL * 0.85 * (1 - t * 0.3), sy + 9);
      g.moveTo(sx, sy);
      g.lineTo(sx + wR * 0.85 * (1 - t * 0.3), sy + 9);
      g.stroke();
    }

    // Soft rim light along the edge.
    g.strokeStyle = shadeColor(color, 1.45, 0.22);
    g.lineWidth = 1.2;
    path();
    g.stroke();
    g.restore();

    // Central vein.
    g.strokeStyle = shadeColor(color, 0.55, 0.5);
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx, baseY - 4);
    g.quadraticCurveTo(tipX + (cx - tipX) * 0.3, cy, tipX, tipY + 6);
    g.stroke();

    // Stem.
    g.strokeStyle = 'rgba(111, 69, 37, 0.95)';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(cx, baseY - 6);
    g.quadraticCurveTo(cx - bend * 0.2, cy + s * 1.02, cx - bend * 0.35 + 3, 122);
    g.stroke();

    return c;
  }

  function petalSprite(color, seed) {
    var rng = mulberry32(seed);
    var c = makeCanvas(112, 112);
    var g = c.getContext('2d');
    g.translate(56, 56);
    var s = 40;
    var bend = (rng() * 2 - 1) * 10;
    var wL = s * (0.62 + rng() * 0.28);
    var wR = s * (0.62 + rng() * 0.28);
    var notchY = -s * (0.62 + rng() * 0.22);

    function path() {
      g.beginPath();
      g.moveTo(bend * 0.4, s);
      g.bezierCurveTo(-wL + bend * 0.3, s * 0.35, -wL * 1.02, -s * 0.3, -wL * 0.55 + bend, notchY - s * 0.12);
      g.bezierCurveTo(-wL * 0.3 + bend * 0.8, notchY - s * 0.3, -s * 0.08 + bend, notchY - s * 0.26, bend * 0.7, notchY);
      g.bezierCurveTo(s * 0.08 + bend, notchY - s * 0.26, wR * 0.3 + bend, notchY - s * 0.3, wR * 0.55 + bend, notchY - s * 0.12);
      g.bezierCurveTo(wR * 1.02, -s * 0.3, wR + bend * 0.3, s * 0.35, bend * 0.4, s);
    }

    var grad = g.createLinearGradient(0, -s, 0, s);
    grad.addColorStop(0, shadeColor(color, 1.35, 0.9));
    grad.addColorStop(0.55, shadeColor(color, 1, 0.96));
    grad.addColorStop(1, shadeColor(color, 0.82, 1));
    path();
    g.fillStyle = grad;
    g.fill();

    g.save();
    path();
    g.clip();

    // Blush deepening toward the base.
    var blush = g.createRadialGradient(bend * 0.4, s * 0.55, 2, bend * 0.4, s * 0.55, s * 0.65);
    blush.addColorStop(0, shadeColor(color, 0.78, 0.55));
    blush.addColorStop(1, shadeColor(color, 0.78, 0));
    g.fillStyle = blush;
    g.fillRect(-s, -s, s * 2, s * 2);

    // Veins fanning from the base.
    g.strokeStyle = shadeColor(color, 0.72, 0.28);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(bend * 0.4, s * 0.7);
    g.lineTo(-wL * 0.42 + bend, notchY * 0.8);
    g.moveTo(bend * 0.4, s * 0.7);
    g.lineTo(bend * 0.8, notchY * 0.55);
    g.moveTo(bend * 0.4, s * 0.7);
    g.lineTo(wR * 0.42 + bend, notchY * 0.8);
    g.stroke();

    g.strokeStyle = shadeColor(color, 1.5, 0.3);
    g.lineWidth = 1;
    path();
    g.stroke();
    g.restore();

    return c;
  }

  function seedSprite(seed) {
    var rng = mulberry32(seed);
    var c = makeCanvas(128, 128);
    var g = c.getContext('2d');
    var ox = 64;
    var oy = 54;
    var droop = 0.08 + rng() * 0.16;
    var lenBase = 40 + rng() * 8;

    // Many fine curved hairs at random angles and alphas.
    for (var i = 0; i < 80; i++) {
      var a = -1.35 + rng() * 2.7;
      var len = lenBase * (0.72 + 0.28 * Math.cos(a)) * (0.75 + rng() * 0.4);
      g.strokeStyle = 'rgba(255, 255, 255, ' + (0.18 + rng() * 0.5).toFixed(2) + ')';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(ox, oy);
      g.quadraticCurveTo(
        ox + Math.sin(a) * len * 0.55,
        oy - Math.cos(a) * len * 0.55,
        ox + Math.sin(a) * len * 1.08,
        oy - Math.cos(a) * len * 0.82 + Math.abs(a) * Math.abs(a) * len * droop
      );
      g.stroke();
    }

    // Stalk.
    g.strokeStyle = 'rgba(201, 177, 138, 0.95)';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(ox, oy);
    g.quadraticCurveTo(ox + 4, 76, ox, 94);
    g.stroke();

    // Seed body.
    var grad = g.createLinearGradient(ox, 92, ox, 114);
    grad.addColorStop(0, '#c9a86a');
    grad.addColorStop(1, '#8a6a42');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(ox, 102, 5, 11, 0.1, 0, Math.PI * 2);
    g.fill();

    return c;
  }

  function flakeSprite() {
    var c = makeCanvas(64, 64);
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  function buildSprites() {
    var out = {
      leaf: [],
      leafBlur: [],
      petal: [],
      petalBlur: [],
      seed: [],
      seedBlur: [],
      flake: flakeSprite()
    };
    if (config.shape === 'leaf') {
      config.colors.forEach(function (color, ci) {
        for (var v = 0; v < 2; v++) {
          var sp = leafSprite(color, 2000 + ci * 131 + v * 37);
          out.leaf.push(sp);
          out.leafBlur.push(blurredCopy(sp, 3));
        }
      });
    } else if (config.shape === 'petal') {
      config.colors.forEach(function (color, ci) {
        for (var v = 0; v < 2; v++) {
          var sp = petalSprite(color, 3000 + ci * 131 + v * 37);
          out.petal.push(sp);
          out.petalBlur.push(blurredCopy(sp, 2.5));
        }
      });
    } else if (config.shape === 'seed') {
      for (var s = 0; s < 3; s++) {
        var sd = seedSprite(4000 + s * 91);
        out.seed.push(sd);
        out.seedBlur.push(blurredCopy(sd, 2));
      }
    }
    return out;
  }

  var sprites = buildSprites();

  // Custom painted artwork (assets/*.png, transparent, generated by
  // tools/make-sprites.py). Loaded async; the procedural sprites above
  // remain as the fallback until every artwork image has settled.
  var artwork = {
    leaf: [],
    leafBlur: [],
    petal: [],
    petalBlur: [],
    seed: [],
    seedBlur: [],
    snowflake: null,
    ready: false
  };
  var artworkExpected = 9; // leaf x3, petal x3, seed x2, snowflake x1
  var artworkSettled = 0;

  function artworkSettledStep() {
    artworkSettled += 1;
    if (
      artworkSettled >= artworkExpected &&
      artwork.leaf.length &&
      artwork.petal.length &&
      artwork.seed.length
    ) {
      artwork.ready = true;
    }
  }

  function loadArtworkSet(names, sharp, blur, blurPx) {
    names.forEach(function (name) {
      var img = new Image();
      img.onload = function () {
        sharp.push(img);
        if (blur) blur.push(blurredCopy(img, blurPx));
        artworkSettledStep();
      };
      img.onerror = function () {
        artworkSettledStep();
      };
      img.src = '../../assets/' + name;
    });
  }

  function artworkSprite(list, blurList, p) {
    var idx = Math.floor(p.shapeA * list.length) % list.length;
    return (p.depth < 0.85 ? blurList : list)[idx];
  }

  loadArtworkSet(
    ['leaf-0.png', 'leaf-1.png', 'leaf-2.png'],
    artwork.leaf,
    artwork.leafBlur,
    3
  );
  loadArtworkSet(
    ['petal-0.png', 'petal-1.png', 'petal-2.png'],
    artwork.petal,
    artwork.petalBlur,
    2.5
  );
  loadArtworkSet(['seed-0.png', 'seed-1.png'], artwork.seed, artwork.seedBlur, 2);
  (function loadSnowflakeArtwork() {
    var img = new Image();
    img.onload = function () {
      artwork.snowflake = img;
      artworkSettledStep();
    };
    img.onerror = function () {
      artworkSettledStep();
    };
    img.src = '../../assets/snowflake-0.png';
  })();

  // Far particles (depth < 0.85) use the blurred sprite copies —
  // depth of field — near ones use the sharp originals.
  function variantSprite(sharp, blur, p, perColor) {
    var idx;
    if (perColor) {
      var ci = config.colors.indexOf(p.color);
      if (ci < 0) ci = 0;
      idx = ci * 2 + (p.shapeB < 0.5 ? 0 : 1);
    } else {
      idx = Math.floor(p.shapeA * sharp.length) % sharp.length;
    }
    return (p.depth < 0.85 ? blur : sharp)[idx];
  }

  function drawSpriteGhost(img, w, dy, alphaScale, p) {
    ctx.save();
    ctx.globalAlpha = p.opacity * alphaScale;
    ctx.drawImage(img, -w / 2, -w / 2 + dy, w, w);
    ctx.restore();
  }

  /* ---------------- Particle drawing (sprites) ---------------- */

  // Motion-blur ghosts trail in world space (straight up, behind the
  // fall), each with the particle's own rotation/flip applied fresh.
  function drawSpriteGhosts(img, w, ghosts, flipX, flipY, p) {
    ghosts.forEach(function (ghost) {
      ctx.save();
      ctx.translate(0, ghost[0] * p.size);
      ctx.rotate(p.rotation);
      ctx.scale(flipX, flipY);
      ctx.globalAlpha = p.opacity * ghost[1];
      ctx.drawImage(img, -w / 2, -w / 2, w, w);
      ctx.restore();
    });
  }

  function drawPetal(p) {
    var img =
      artwork.ready && artwork.petal.length
        ? artworkSprite(artwork.petal, artwork.petalBlur, p)
        : variantSprite(sprites.petal, sprites.petalBlur, p, true);
    var w = p.size * 2.6;
    var flip = Math.cos(p.flip);
    var flipX = 0.55 + 0.4 * Math.abs(flip) * (0.8 + 0.4 * p.shapeB);
    drawSpriteGhosts(img, w, [[-0.55, 0.1], [-1.05, 0.04]], flipX, 1, p);
    ctx.rotate(p.rotation);
    ctx.scale(flipX, 1);
    ctx.drawImage(img, -w / 2, -w / 2, w, w);
  }

  function drawLeaf(p) {
    var img =
      artwork.ready && artwork.leaf.length
        ? artworkSprite(artwork.leaf, artwork.leafBlur, p)
        : variantSprite(sprites.leaf, sprites.leafBlur, p, true);
    var w = p.size * 2.9;
    var flip = Math.cos(p.flip);
    var flipY = 0.82 + 0.18 * Math.abs(flip);
    drawSpriteGhosts(img, w, [[-0.6, 0.12], [-1.15, 0.05]], 1, flipY, p);
    ctx.rotate(p.rotation);
    ctx.scale(1, flipY);
    ctx.drawImage(img, -w / 2, -w / 2, w, w);
  }

  function drawSnow(p, time) {
    var twinkle = 0.75 + 0.25 * Math.sin(time * 2 + p.swayPhase);
    var alpha = p.opacity * twinkle;
    if (p.star) {
      if (artwork.ready && artwork.snowflake) {
        var sd = p.size * 4.6;
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;
        ctx.drawImage(artwork.snowflake, -sd / 2, -sd / 2, sd, sd);
        return;
      }
      // Rare branched dendrite flake (procedural fallback).
      ctx.rotate(p.rotation);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.7, p.size * 0.22);
      ctx.lineCap = 'round';
      var len = p.size * 2.1;
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = (i * Math.PI) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        var bx = Math.cos(a) * len * 0.6;
        var by = Math.sin(a) * len * 0.6;
        for (var side = -1; side <= 1; side += 2) {
          var ba = a + side * 0.7;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ba) * len * 0.34, by + Math.sin(ba) * len * 0.34);
        }
      }
      ctx.stroke();
    } else {
      // Soft radial-gradient flake sprite: no hard dot edge.
      var d = p.size * 4.4;
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprites.flake, -d / 2, -d / 2, d, d);
    }
  }

  function drawSeed(p) {
    var img =
      artwork.ready && artwork.seed.length
        ? artworkSprite(artwork.seed, artwork.seedBlur, p)
        : variantSprite(sprites.seed, sprites.seedBlur, p, false);
    var w = p.size * 3.0;
    ctx.rotate(p.rotation);
    drawSpriteGhost(img, w, -p.size * 0.5, 0.1, p);
    ctx.drawImage(img, -w / 2, -w / 2, w, w);
  }

  function drawPollen(p, time) {
    var twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.6 + p.swayPhase));
    // A sunlit dust mote: three soft concentric layers that fade
    // outward with no hard edge, so it glows like pollen caught in
    // light instead of reading as a stamped dot.
    var r = Math.max(1.6, p.size * 0.3);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.opacity * twinkle * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = p.opacity * twinkle * 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = p.opacity * (0.35 + 0.65 * twinkle);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticle(p, time) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = p.opacity;
    switch (p.variant) {
      case 'petal':
        drawPetal(p);
        break;
      case 'leaf':
        drawLeaf(p);
        break;
      case 'snow':
        drawSnow(p, time);
        break;
      case 'seed':
        drawSeed(p);
        break;
      case 'pollen':
        drawPollen(p, time);
        break;
      default:
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        break;
    }
    ctx.restore();
  }

  function setPaused(value) {
    paused = value;
    if (paused) {
      ctx.clearRect(0, 0, width, height);
    }
    if (!api && hint) {
      hint.textContent = paused
        ? 'seasonfall — ' + seasonName + ' (paused, press P)'
        : 'seasonfall — ' + seasonName + ' · press P to pause';
    }
  }

  if (api) {
    hint.classList.add('hidden');
    api.onCursor(function (data) {
      mouse = data;
    });
    api.onPauseState(function (data) {
      setPaused(!!(data && data.paused));
    });
  } else {
    document.body.classList.add('preview');
    window.addEventListener('mousemove', function (event) {
      mouse = { x: event.clientX, y: event.clientY, active: true };
    });
    window.addEventListener('keydown', function (event) {
      if (event.key === 'p' || event.key === 'P' || event.code === 'F9') {
        setPaused(!paused);
      }
    });
    hint.textContent = 'seasonfall — ' + seasonName + ' · press P to pause';
  }

  window.addEventListener('resize', resize);
  resize();

  var lastTimestamp = null;
  var elapsed = 0;

  function frame(timestamp) {
    window.requestAnimationFrame(frame);
    if (lastTimestamp == null) lastTimestamp = timestamp;
    var dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;
    if (paused) return;

    elapsed += dt;
    window.SeasonfallParticles.updateParticles(particles, dt, {
      width: width,
      height: height,
      config: config,
      wind: options.wind,
      gust: gustAt(elapsed),
      speed: options.speed,
      time: elapsed,
      mouse: mouse
    });

    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < particles.length; i++) {
      drawParticle(particles[i], elapsed);
    }
  }

  window.requestAnimationFrame(frame);
})();
