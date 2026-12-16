'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var particlesModule = require('../src/particles');
var seasonsModule = require('../src/seasons');

var flatConfig = {
  shape: 'snow',
  colors: ['#ffffff'],
  baseCount: 100,
  size: [2, 2],
  fallSpeed: [100, 100],
  swayAmplitude: 0,
  swayFrequency: [0, 0],
  rotationAmplitude: [0, 0],
  rotationFrequency: [0, 0],
  flipSpeed: [0, 0],
  opacity: [1, 1],
  baseWind: 0,
  mouseRadius: 90
};

function env(overrides) {
  return Object.assign(
    {
      width: 800,
      height: 600,
      config: flatConfig,
      wind: 0,
      gust: 0,
      speed: 1,
      time: 0,
      mouse: null
    },
    overrides || {}
  );
}

test('particle count scales with density and has a floor', function () {
  assert.equal(particlesModule.particleCountFor(1920, 1080, flatConfig, 1), 100);
  assert.equal(particlesModule.particleCountFor(1920, 1080, flatConfig, 2), 200);
  assert.equal(particlesModule.particleCountFor(100, 100, flatConfig, 1), 35);
});

test('particles fall at their fallSpeed', function () {
  var particles = particlesModule.createParticles({
    width: 800,
    height: 600,
    config: flatConfig,
    rng: function () {
      return 0.5;
    }
  });
  var p = particles[0];
  assert.equal(p.depth, 1);
  var yBefore = p.y;
  particlesModule.updateParticles(particles, 0.5, env());
  assert.ok(p.y > yBefore + 40, 'expected roughly 50px of fall, got ' + (p.y - yBefore));
});

test('particles wrap from the bottom back to the top', function () {
  var particles = particlesModule.createParticles({
    width: 800,
    height: 600,
    config: flatConfig,
    rng: function () {
      return 0.5;
    }
  });
  particles[0].y = 600 + 100; // below the fold plus margin
  particlesModule.updateParticles(particles, 0.1, env());
  assert.ok(particles[0].y < 0, 'expected respawn above the top, got y=' + particles[0].y);
});

test('particles wrap around both horizontal edges', function () {
  var particles = particlesModule.createParticles({
    width: 800,
    height: 600,
    config: flatConfig,
    rng: function () {
      return 0.5;
    }
  });
  var p = particles[0];
  p.y = 100;
  p.x = -1000;
  particlesModule.updateParticles(particles, 0.01, env());
  assert.ok(p.x > 800, 'wrapped to the right edge, x=' + p.x);

  p.x = 1000;
  particlesModule.updateParticles(particles, 0.01, env());
  assert.ok(p.x < 0, 'wrapped to the left edge, x=' + p.x);
});

test('particle count is capped at the maximum', function () {
  var cap = particlesModule.particleCountFor(7680, 4320, flatConfig, 3);
  assert.equal(cap, 600);
});

test('respawn keeps the variant and resets position above the screen', function () {
  var config = Object.assign({}, flatConfig, {
    shape: 'seed',
    colors: ['#f2eee3', '#eae3d0'],
    pollenRatio: 1
  });
  var p = { variant: 'pollen', size: 10, color: '#e9c979', x: 5, y: 50 };
  particlesModule.respawnParticle(p, 800, config, function () {
    return 0.25;
  });
  assert.equal(p.variant, 'pollen');
  assert.equal(p.color, '#e9c979');
  assert.equal(p.x, 200);
  assert.ok(p.y < 0, 'respawned above the top, y=' + p.y);

  var leaf = { variant: 'leaf', size: 10, color: '#000000', x: 5, y: 50 };
  particlesModule.respawnParticle(
    leaf,
    800,
    Object.assign({}, config, { colors: ['#a85b32'] }),
    function () {
      return 0.25;
    }
  );
  assert.equal(leaf.color, '#a85b32');
});

test('updateParticles uses the injected rng when respawning', function () {
  var particles = particlesModule.createParticles({
    width: 800,
    height: 600,
    config: flatConfig,
    rng: function () {
      return 0.5;
    }
  });
  particles[0].y = 600 + 100;
  particlesModule.updateParticles(
    particles,
    0.01,
    env({
      rng: function () {
        return 0.25;
      }
    })
  );
  assert.equal(particles[0].x, 200);
});

test('mouse scatters nearby particles away', function () {
  var particles = particlesModule.createParticles({
    width: 400,
    height: 400,
    config: flatConfig,
    rng: function () {
      return 0.5;
    }
  });
  var p = particles[0];
  p.x = 150;
  p.y = 100;
  particlesModule.updateParticles(
    particles,
    0.1,
    env({ width: 400, height: 400, mouse: { x: 100, y: 100, active: true } })
  );
  assert.ok(p.x > 150, 'expected particle pushed right, x=' + p.x);
});

test('resizeParticles scales positions into the new bounds', function () {
  var particles = particlesModule.createParticles({
    width: 800,
    height: 600,
    config: flatConfig,
    rng: function () {
      return 0.5;
    }
  });
  particles[0].x = 400;
  particles[0].y = 300;
  var resized = particlesModule.resizeParticles(particles, {
    width: 1600,
    height: 1200,
    oldWidth: 800,
    oldHeight: 600,
    config: flatConfig,
    density: 1,
    rng: function () {
      return 0.5;
    }
  });
  assert.equal(resized[0].x, 800);
  assert.equal(resized[0].y, 600);
});

test('resizeParticles subsamples evenly when the target count is smaller', function () {
  var particles = [];
  for (var i = 0; i < 16; i++) particles.push({ x: i * 100, y: i * 10 });
  var smallConfig = Object.assign({}, flatConfig, { baseCount: 20 });
  var resized = particlesModule.resizeParticles(particles, {
    width: 100,
    height: 100,
    oldWidth: 2000,
    oldHeight: 200,
    config: smallConfig,
    density: 1
  });
  assert.equal(resized.length, 8);
  assert.equal(resized[0].x, 0);
  assert.ok(resized[7].x > resized[0].x, 'spread preserved');
});

test('resizeParticles tops up when the target count is larger', function () {
  var particles = particlesModule.createParticles({
    width: 800,
    height: 600,
    config: flatConfig,
    rng: function () {
      return 0.5;
    }
  });
  var before = particles.length;
  var resized = particlesModule.resizeParticles(particles, {
    width: 1920,
    height: 1080,
    oldWidth: 800,
    oldHeight: 600,
    config: flatConfig,
    density: 1,
    rng: function () {
      return 0.5;
    }
  });
  assert.equal(resized.length, 100);
  assert.ok(resized.length > before);
  assert.equal(resized[0], particles[0], 'existing particles are kept');
});

test('resizeParticles tolerates a zero old size without producing NaN', function () {
  var particles = [{ x: 10, y: 20 }];
  var resized = particlesModule.resizeParticles(particles, {
    width: 800,
    height: 600,
    oldWidth: 0,
    oldHeight: 0,
    config: flatConfig,
    density: 1,
    rng: function () {
      return 0.5;
    }
  });
  assert.ok(Number.isFinite(resized[0].x));
  assert.ok(Number.isFinite(resized[0].y));
  assert.ok(resized.length >= 8);
});

test('every season config creates drawable particles', function () {
  seasonsModule.SEASON_NAMES.forEach(function (name) {
    var config = seasonsModule.SEASONS[name];
    var particles = particlesModule.createParticles({
      width: 1920,
      height: 1080,
      config: config
    });
    assert.equal(particles.length, config.baseCount, name + ' count');
    particles.forEach(function (p) {
      assert.ok(config.colors.indexOf(p.color) !== -1 || p.variant === 'pollen', name + ' color');
      assert.ok(p.size > 0 && p.fallSpeed > 0, name + ' positive size/speed');
    });
  });
});
