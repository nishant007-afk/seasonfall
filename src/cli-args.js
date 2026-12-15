'use strict';

var resolver = require('./season-resolver');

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

function parseNumber(flag, value, range) {
  var num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error('--' + flag + ' expects a number, got "' + value + '"');
  }
  if (num < range[0] || num > range[1]) {
    throw new Error(
      '--' + flag + ' must be between ' + range[0] + ' and ' + range[1] + ', got ' + num
    );
  }
  return num;
}

function parseArgs(argv) {
  var options = {
    season: DEFAULTS.season,
    hemisphere: DEFAULTS.hemisphere,
    density: DEFAULTS.density,
    wind: DEFAULTS.wind,
    speed: DEFAULTS.speed,
    help: false,
    version: false,
    list: false
  };

  var args = argv || [];

  // --help/--version win over every other argument, valid or not:
  // asking for help (or the version) should never produce a validation
  // error about unrelated flags.
  for (var s = 0; s < args.length; s++) {
    var scanned = args[s];
    var scannedEq = scanned.indexOf('=');
    var scannedName = scannedEq === -1 ? scanned : scanned.slice(0, scannedEq);
    if (scannedName === '--help' || scannedName === '-h') {
      options.help = true;
      return options;
    }
    if (scannedName === '--version' || scannedName === '-v') {
      options.version = true;
      return options;
    }
  }

  var endedOptions = false;
  for (var i = 0; i < args.length; i++) {
    var token = args[i];
    if (token === '--') {
      endedOptions = true;
      continue;
    }
    if (endedOptions) {
      throw new Error('Unexpected argument: ' + token);
    }

    var eq = token.indexOf('=');
    var name = eq === -1 ? token : token.slice(0, eq);
    var inlineValue = eq === -1 ? null : token.slice(eq + 1);

    function valueFor(flag, isNumber) {
      if (inlineValue != null) {
        if (inlineValue === '') throw new Error('Missing value for ' + flag);
        return inlineValue;
      }
      var next = i + 1 < args.length ? args[i + 1] : null;
      // A following flag (or an empty token) is not a value. Negative
      // numbers are the one exception, for numeric flags.
      var looksLikeFlag =
        next == null ||
        next === '' ||
        (next.charAt(0) === '-' && !(isNumber && /^-(?:\d|\.\d)/.test(next)));
      if (looksLikeFlag) throw new Error('Missing value for ' + flag);
      i += 1;
      return next;
    }

    switch (name) {
      case '--help':
      case '-h':
        options.help = true;
        break;
      case '--version':
      case '-v':
        options.version = true;
        break;
      case '--list':
        if (inlineValue != null) {
          throw new Error('--list does not take a value');
        }
        options.list = true;
        break;
      case '--season':
        options.season = resolver.normalizeSeason(valueFor('--season', false));
        break;
      case '--hemisphere':
        options.hemisphere = resolver.normalizeHemisphere(valueFor('--hemisphere', false));
        break;
      case '--density':
        options.density = parseNumber('density', valueFor('--density', true), RANGES.density);
        break;
      case '--wind':
        options.wind = parseNumber('wind', valueFor('--wind', true), RANGES.wind);
        break;
      case '--speed':
        options.speed = parseNumber('speed', valueFor('--speed', true), RANGES.speed);
        break;
      default:
        if (name.indexOf('-') === 0) {
          throw new Error('Unknown option: ' + name);
        }
        throw new Error('Unexpected argument: ' + token);
    }
  }

  return options;
}

module.exports = {
  DEFAULTS: DEFAULTS,
  RANGES: RANGES,
  parseArgs: parseArgs
};
