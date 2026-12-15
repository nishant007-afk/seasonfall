'use strict';

/*
 * Seasonal particle data. All tuning lives here so the feel of a season
 * can be changed as a data-only diff — gameplay/render code never hardcodes
 * particle stats. Sizes are CSS pixels, speeds are pixels per second.
 *
 * Tuning philosophy: a calm, coherent field (shared wind, depth-based
 * opacity, harmonious colours) reads as weather, whereas wide per-particle
 * randomness reads as confetti. Particle shapes are drawn with per-particle
 * procedural variation (see particles.js shapeA/shapeB) so no two petals
 * or leaves are the same glyph.
 *
 * shape:    canvas drawing routine used by the renderer
 * colors:   particle fill colours (muted, harmonious families)
 * baseCount: particle count on a 1920x1080 screen at density 1
 * size / fallSpeed / swayFrequency / flipSpeed / opacity:
 *           [min, max] ranges sampled per particle
 * rotationAmplitude / rotationFrequency: pendulum-like rotation around
 *           the particle's natural upright orientation (radians / Hz-ish)
 * swayAmplitude: peak sideways sway speed in px/s
 * baseWind: constant drift in px/s (user --wind is added on top)
 * mouseRadius: how close the cursor must be to scatter a particle
 * pollenRatio (summer only): share of particles drawn as pollen sparkles
 *           instead of dandelion seeds
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SeasonfallSeasons = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var SEASONS = {
    spring: {
      id: 'spring',
      label: 'Spring',
      description: 'Cherry blossom petals drifting on a light breeze',
      shape: 'petal',
      colors: ['#ecc3d2', '#e8b4c8', '#f3d3df', '#dfa9bf'],
      baseCount: 105,
      size: [11, 19],
      fallSpeed: [22, 34],
      swayAmplitude: 22,
      swayFrequency: [0.7, 0.9],
      rotationAmplitude: [0.3, 0.6],
      rotationFrequency: [0.5, 0.8],
      flipSpeed: [0.6, 1.0],
      opacity: [0.55, 0.85],
      baseWind: 12,
      mouseRadius: 95
    },
    summer: {
      id: 'summer',
      label: 'Summer',
      description: 'Sunlit pollen motes and the odd drifting seed',
      shape: 'seed',
      colors: ['#f2eee3', '#eae3d0'],
      baseCount: 130,
      size: [9, 13],
      fallSpeed: [7, 16],
      swayAmplitude: 16,
      swayFrequency: [0.5, 0.7],
      rotationAmplitude: [0.12, 0.28],
      rotationFrequency: [0.4, 0.6],
      flipSpeed: [0.35, 0.6],
      opacity: [0.55, 0.85],
      baseWind: 9,
      mouseRadius: 95,
      pollenRatio: 0.82
    },
    autumn: {
      id: 'autumn',
      label: 'Autumn',
      description: 'Russet and ochre leaves spiralling down',
      shape: 'leaf',
      colors: ['#a85b32', '#b87333', '#96613a', '#8c4a2f', '#7d6b35'],
      baseCount: 80,
      size: [12, 21],
      fallSpeed: [24, 38],
      swayAmplitude: 24,
      swayFrequency: [0.5, 0.75],
      rotationAmplitude: [0.45, 0.8],
      rotationFrequency: [0.45, 0.7],
      flipSpeed: [0.5, 0.9],
      opacity: [0.65, 0.92],
      baseWind: 14,
      mouseRadius: 105
    },
    winter: {
      id: 'winter',
      label: 'Winter',
      description: 'Layered snowfall, near flakes large and far flakes faint',
      shape: 'snow',
      colors: ['#ffffff'],
      baseCount: 300,
      size: [2.2, 4.6],
      fallSpeed: [34, 48],
      swayAmplitude: 10,
      swayFrequency: [0.6, 0.9],
      rotationAmplitude: [0.1, 0.3],
      rotationFrequency: [0.3, 0.5],
      flipSpeed: [0, 0],
      opacity: [0.5, 0.95],
      baseWind: 7,
      mouseRadius: 70
    }
  };

  return {
    SEASONS: SEASONS,
    SEASON_NAMES: Object.keys(SEASONS)
  };
});
