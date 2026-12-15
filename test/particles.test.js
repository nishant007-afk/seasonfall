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
