#!/usr/bin/env node
'use strict';

var cliArgs = require('./cli-args');
var resolver = require('./season-resolver');
var seasonsModule = require('./seasons');

function helpText() {
  return [
    'seasonfall — seasonal leaves, cherry blossoms, snow and dandelion seeds',
    'as a transparent, click-through overlay on your desktop.',
    '',
    'Usage:',
    '  seasonfall [options]',
    '  npx seasonfall [options]',
    '',
    'Options:',
    '  --season <name>      auto (default), spring, summer, autumn (fall), winter',
    '  --hemisphere <name>  north (default) or south — flips auto seasons by 6 months',
    '  --density <number>   particle density multiplier, 0.25 to 3 (default 1)',
    '  --wind <number>      extra sideways drift in px/s, -150 to 150 (default 0)',
    '  --speed <number>     fall speed multiplier, 0.25 to 3 (default 1)',
    '  --list               list seasons and exit',
    '  --version            print version and exit',
    '  --help               show this help',
    '',
    'While running:',
    '  F9                   pause / resume the falling particles',
    '  Ctrl+C               stop seasonfall',
    '',
    'Examples:',
    '  seasonfall                        # current season, automatically',
    '  seasonfall --season winter        # snow, whatever the date',
    '  npx seasonfall --season spring --density 1.5',
    '  seasonfall --wind -40 --speed 0.7 # drift left, slower',
    ''
  ].join('\n');
}

function printList(hemisphere) {
  var current = resolver.resolveSeason({ season: 'auto', hemisphere: hemisphere });
  console.log('Seasons (current: ' + current + ', hemisphere: ' + hemisphere + '):');
  seasonsModule.SEASON_NAMES.forEach(function (name) {
    var season = seasonsModule.SEASONS[name];
    console.log('  ' + name.padEnd(8) + ' ' + season.description);
  });
}

function main(argv, deps) {
  var d = deps || {};
  var exit = d.exit || function (code) {
    process.exit(code);
  };
  var options;
  try {
    options = cliArgs.parseArgs(argv || process.argv.slice(2));
  } catch (err) {
    console.error('seasonfall: ' + err.message);
    console.error('Try "seasonfall --help".');
    exit(2);
    return;
  }

  if (options.help) {
    console.log(helpText());
    return;
  }

  if (options.version) {
    console.log(require('../package.json').version);
    return;
  }

  if (options.list) {
    printList(options.hemisphere);
    return;
  }

  var api = d.api || require('./index');
  var season = resolver.resolveSeason(options);

  var child;
  try {
    child = api.start(options);
  } catch (err) {
    console.error(
      err.message.indexOf('seasonfall:') === 0 ? err.message : 'seasonfall: ' + err.message
    );
    exit(1);
    return;
  }
  console.log(
    'seasonfall: ' + season + ' (' + seasonsModule.SEASONS[season].description.toLowerCase() + ')'
  );
  console.log('seasonfall: press F9 to pause/resume, right-click the tray icon for options, Ctrl+C to stop.');

  function stop() {
    try {
      child.kill();
    } catch (err) {
      /* child already gone */
    }
    exit(0);
  }
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  child.on('error', function (err) {
    console.error('seasonfall: failed to start the overlay: ' + err.message);
    exit(1);
  });
  child.on('exit', function (code, signal) {
    if (signal) {
      exit(0);
    }
    exit(code == null ? 0 : code);
  });
}

if (require.main === module) {
  main();
}

module.exports = {
  helpText: helpText,
  main: main
};
