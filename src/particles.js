'use strict';

/*
 * Pure particle simulation: no DOM, no canvas, no renderer APIs.
 * The renderer reads particle state each frame and draws it, which keeps
 * this testable in plain Node. Coordinates are CSS pixels; speeds px/s.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SeasonfallParticles = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var REFERENCE_AREA = 1920 * 1080;
  var MIN_PARTICLES = 8;
  var MAX_PARTICLES = 600;

  function rand(rng, min, max) {
    return min + rng() * (max - min);
  }

  function pick(rng, list) {
    return list[Math.floor(rng() * list.length) % list.length];
  }

  function particleCountFor(width, height, config, density) {
    var areaScale = (width * height) / REFERENCE_AREA;
    // Floor the scale so small windows/previews are not left empty.
    var scale = Math.max(areaScale, 0.35);
    var count = Math.round(config.baseCount * (density == null ? 1 : density) * scale);
    return Math.max(MIN_PARTICLES, Math.min(MAX_PARTICLES, count));
  }

  function respawnParticle(particle, width, config, rng) {
    var random = rng || Math.random;
    particle.x = random() * width;
    particle.y = -(particle.size * 3 + 10);
    particle.color = particle.variant === 'pollen' ? '#e9c979' : pick(random, config.colors);
    return particle;
  }

  function createParticles(options) {
    var width = options.width;
    var height = options.height;
    var config = options.config;
    var density = options.density == null ? 1 : options.density;
    var rng = options.rng || Math.random;

    var count = particleCountFor(width, height, config, density);
    var particles = [];

    // Initial placement: stratified by row (so the field covers the
    // screen evenly) but fully random in x, like wind-blown weather —
    // a visible grid reads as a repeating pattern of icons.
    var rotAmpRange = config.rotationAmplitude || [0, 0.3];
    var rotFreqRange = config.rotationFrequency || [0, 0.5];

    for (var i = 0; i < count; i++) {
      var depth = 0.55 + rng() * 0.9; // 0.55 (far) .. 1.45 (near)
      var variant = config.shape;
      if (config.shape === 'seed') {
        // Near seeds read as little icons, so summer is mostly pollen
        // motes; seeds only appear small/far (depth <= 1.05).
        variant =
          rng() < (config.pollenRatio == null ? 0.28 : config.pollenRatio) || depth > 1.05
            ? 'pollen'
            : 'seed';
      }
      var size = rand(rng, config.size[0], config.size[1]) * (0.65 + depth * 0.5);

      // Opacity follows depth (far = faint, near = solid) with only a
      // little jitter, so depth reads coherently instead of randomly.
      var depthT = Math.max(0, Math.min(1, (depth - 0.55) / 0.9));
      var opacityBase =
        config.opacity[0] + (config.opacity[1] - config.opacity[0]) * depthT;

      // Natural upright orientation per shape (snowflakes may start at
      // any angle; seeds stay nearly upright, fluff up / seed down).
      var baseRotation;
      if (config.shape === 'snow') baseRotation = rng() * Math.PI * 2;
      else if (config.shape === 'leaf') baseRotation = (rng() * 2 - 1) * 1.15;
      else if (config.shape === 'petal') baseRotation = (rng() * 2 - 1) * 0.9;
      else baseRotation = (rng() * 2 - 1) * 0.5;

      particles.push({
        x: rng() * width,
        y: ((i + 0.15 + rng() * 0.7) / count) * height,
        variant: variant,
        star: config.shape === 'snow' && size > 3.4 && rng() < 0.05,
        color: variant === 'pollen' ? '#e9c979' : pick(rng, config.colors),
        size: size,
        depth: depth,
        fallSpeed: rand(rng, config.fallSpeed[0], config.fallSpeed[1]) * depth,
        swayPhase: rng() * Math.PI * 2,
        swayFrequency: rand(rng, config.swayFrequency[0], config.swayFrequency[1]),
        swayAmplitude: config.swayAmplitude * (0.6 + rng() * 0.8),
        rotation: baseRotation,
        baseRotation: baseRotation,
        rotationAmplitude: rand(rng, rotAmpRange[0], rotAmpRange[1]),
        rotationFrequency: rand(rng, rotFreqRange[0], rotFreqRange[1]),
        flip: rng() * Math.PI * 2,
        flipSpeed: rand(rng, config.flipSpeed[0], config.flipSpeed[1]),
        // Per-particle shape variation seeds: the renderer uses these
        // to bend, stretch and asymmetrise each drawing so no two
        // particles are the same stamped glyph.
        shapeA: rng(),
        shapeB: rng(),
        opacity: Math.min(config.opacity[1], opacityBase * (0.92 + rng() * 0.16)),
        mouseRadius: config.mouseRadius * (0.7 + depth * 0.5)
      });
    }
    return particles;
  }

  function updateParticles(particles, dt, env) {
    var width = env.width;
    var height = env.height;
    var config = env.config;
    var speed = env.speed == null ? 1 : env.speed;
    var time = env.time || 0;
    var mouse = env.mouse || null;
    var windTotal = config.baseWind + (env.wind || 0) + (env.gust || 0);

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];

      p.y += p.fallSpeed * speed * dt;
      // A shared spatial wave (phase travels with position) plus a
      // little per-particle phase: the whole field breathes together
      // instead of every particle wiggling independently.
      var wave = Math.sin(
        time * p.swayFrequency + p.y * 0.01 + p.x * 0.0015 + p.swayPhase * 0.35
      );
      p.x += (windTotal * p.depth * 0.6 + wave * p.swayAmplitude) * dt;
      // Pendulum rotation around the natural upright orientation,
      // rather than a constant spin.
      p.rotation =
        p.baseRotation +
        Math.sin(time * p.rotationFrequency + p.swayPhase) * p.rotationAmplitude;
      p.flip += p.flipSpeed * dt;

      if (mouse && mouse.active) {
        var dx = p.x - mouse.x;
        var dy = p.y - mouse.y;
        var distSq = dx * dx + dy * dy;
        var radius = p.mouseRadius;
        if (distSq < radius * radius && distSq > 0.01) {
          var dist = Math.sqrt(distSq);
          var force = 1 - dist / radius;
          var push = force * 320 * dt;
          p.x += (dx / dist) * push;
          p.y += (dy / dist) * push * 0.6;
        }
      }

      var margin = p.size * 3 + 10;
      if (p.y > height + margin) {
        respawnParticle(p, width, config, Math.random);
      } else if (p.x < -margin) {
        p.x = width + margin;
      } else if (p.x > width + margin) {
        p.x = -margin;
      }
    }
    return particles;
  }

  // Fit an existing field into new bounds without discarding it:
  // positions scale proportionally, surplus particles are subsampled
  // evenly (keeping the spread), and a deficit is topped up with
  // freshly created particles.
  function resizeParticles(particles, options) {
    var width = options.width;
    var height = options.height;
    var oldWidth = options.oldWidth;
    var oldHeight = options.oldHeight;
    var config = options.config;
    var density = options.density == null ? 1 : options.density;
    var rng = options.rng || Math.random;

    var target = particleCountFor(width, height, config, density);
    var scaleX = oldWidth > 0 ? width / oldWidth : 1;
    var scaleY = oldHeight > 0 ? height / oldHeight : 1;
    particles.forEach(function (p) {
      p.x *= scaleX;
      p.y *= scaleY;
    });

    if (particles.length > target) {
      var kept = [];
      for (var i = 0; i < target; i++) {
        var index =
          target === 1 ? 0 : Math.round((i * (particles.length - 1)) / (target - 1));
        kept.push(particles[index]);
      }
      return kept;
    }
    if (particles.length < target) {
      var fresh = createParticles({
        width: width,
        height: height,
        config: config,
        density: density,
        rng: rng
      });
      var needed = target - particles.length;
      for (var j = 0; j < needed; j++) {
        var freshIndex =
          needed === 1 ? 0 : Math.round((j * (fresh.length - 1)) / (needed - 1));
        particles.push(fresh[freshIndex]);
      }
    }
    return particles;
  }

  return {
    particleCountFor: particleCountFor,
    createParticles: createParticles,
    updateParticles: updateParticles,
    respawnParticle: respawnParticle,
    resizeParticles: resizeParticles
  };
});
