'use strict';

/*
 * Shared option defaults/ranges plus sanitization for untrusted option
 * sources (the renderer's URL query). The CLI rejects out-of-range
 * values; the renderer instead falls back/clamps so a malformed
 * preview URL can never blank the page or degenerate the simulation.
 * Used by both src/cli-args.js (Node) and src/renderer/ (browser).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./season-resolver'));
  } else {
    root.SeasonfallQueryOptions = factory(root.SeasonfallResolver);
  }
})(typeof self !== 'undefined' ? self : this, function (resolver) {
  var DEFAULTS = Object.freeze({
    season: 'auto',
    hemisphere: 'north',
    density: 1,
    wind: 0,
    speed: 1
  });

  var RANGES = {
    density: [0.25, 3],
    wind: [-150, 150],
    speed: [0.25, 3]
  };

  function clampedNumber(raw, name) {
    var value = raw[name] == null ? NaN : Number(raw[name]);
    if (!Number.isFinite(value)) return DEFAULTS[name];
    var range = RANGES[name];
    return Math.max(range[0], Math.min(range[1], value));
  }

  function sanitizeOptions(raw) {
    var input = raw || {};
    var season = DEFAULTS.season;
    try {
      season = resolver.normalizeSeason(
        input.season == null ? DEFAULTS.season : String(input.season)
      );
    } catch (err) {
      season = DEFAULTS.season;
    }
    var hemisphere = DEFAULTS.hemisphere;
    try {
      hemisphere = resolver.normalizeHemisphere(
        input.hemisphere == null ? DEFAULTS.hemisphere : String(input.hemisphere)
      );
    } catch (err) {
      hemisphere = DEFAULTS.hemisphere;
    }
    return {
      season: season,
      hemisphere: hemisphere,
      density: clampedNumber(input, 'density'),
      wind: clampedNumber(input, 'wind'),
      speed: clampedNumber(input, 'speed')
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    RANGES: RANGES,
    sanitizeOptions: sanitizeOptions
  };
});
