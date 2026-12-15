'use strict';

/*
 * Which season is it? Meteorological seasons for the northern hemisphere,
 * shifted by six months for the southern hemisphere.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SeasonfallResolver = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  // Indexed by zero-based month (0 = January).
  var SEASONS_BY_MONTH_NORTH = [
    'winter', 'winter',
    'spring', 'spring', 'spring',
    'summer', 'summer', 'summer',
    'autumn', 'autumn', 'autumn',
    'winter'
  ];

  var SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'];
  var HEMISPHERES = ['north', 'south'];

  var ALIASES = { fall: 'autumn' };

  function normalizeSeason(input) {
    if (typeof input !== 'string') {
      throw new Error('Season must be one of: ' + SEASON_NAMES.join(', ') + ', auto');
    }
    var value = input.trim().toLowerCase();
    if (value === 'auto') return 'auto';
    if (ALIASES[value]) return ALIASES[value];
    if (SEASON_NAMES.indexOf(value) !== -1) return value;
    throw new Error(
      'Unknown season "' + input + '". Valid seasons: ' + SEASON_NAMES.join(', ') + ', auto'
    );
  }

  function normalizeHemisphere(input) {
    var value = String(input == null ? 'north' : input).trim().toLowerCase();
    if (HEMISPHERES.indexOf(value) === -1) {
      throw new Error(
        'Unknown hemisphere "' + input + '". Valid values: ' + HEMISPHERES.join(', ')
      );
    }
    return value;
  }

  function seasonForMonth(monthIndex, hemisphere) {
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
      throw new Error('monthIndex must be an integer between 0 (January) and 11 (December)');
    }
    var hemi = normalizeHemisphere(hemisphere);
    var effectiveMonth = hemi === 'south' ? (monthIndex + 6) % 12 : monthIndex;
    return SEASONS_BY_MONTH_NORTH[effectiveMonth];
  }

  function resolveSeason(options) {
    var opts = options || {};
    var hemisphere = normalizeHemisphere(opts.hemisphere || 'north');
    var requested = opts.season == null ? 'auto' : normalizeSeason(opts.season);
    if (requested !== 'auto') return requested;
    var date = opts.date || new Date();
    return seasonForMonth(date.getMonth(), hemisphere);
  }

  return {
    SEASON_NAMES: SEASON_NAMES,
    HEMISPHERES: HEMISPHERES,
    SEASONS_BY_MONTH_NORTH: SEASONS_BY_MONTH_NORTH,
    normalizeSeason: normalizeSeason,
    normalizeHemisphere: normalizeHemisphere,
    seasonForMonth: seasonForMonth,
    resolveSeason: resolveSeason
  };
});
