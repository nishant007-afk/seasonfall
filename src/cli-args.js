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
  for (var i = 0; i < args.length; i++) {
    var token = args[i];
    if (token === '--') continue;

    var eq = token.indexOf('=');
    var name = eq === -1 ? token : token.slice(0, eq);
    var inlineValue = eq === -1 ? null : token.slice(eq + 1);

    function valueFor(flag) {
      if (inlineValue != null && inlineValue !== '') return inlineValue;
      if (i + 1 >= args.length) throw new Error('Missing value for ' + flag);
      i += 1;
      return args[i];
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
        options.list = true;
        break;
      case '--season':
        options.season = resolver.normalizeSeason(valueFor('--season'));
        break;
      case '--hemisphere':
        options.hemisphere = resolver.normalizeHemisphere(valueFor('--hemisphere'));
        break;
      case '--density':
        options.density = parseNumber('density', valueFor('--density'), RANGES.density);
        break;
      case '--wind':
        options.wind = parseNumber('wind', valueFor('--wind'), RANGES.wind);
        break;
      case '--speed':
        options.speed = parseNumber('speed', valueFor('--speed'), RANGES.speed);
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
