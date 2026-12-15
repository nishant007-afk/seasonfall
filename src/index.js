'use strict';

/*
 * Public API. `start(options)` spawns the Electron overlay as a child
 * process and returns it, so callers can kill it later:
 *
 *   const { start } = require('seasonfall');
 *   const child = start({ season: 'winter', density: 1.5 });
 *   // ... later
 *   child.kill();
 *
 * The pure helpers (resolveSeason, SEASONS, parseArgs) work anywhere.
 */

var path = require('path');
var spawn = require('child_process').spawn;

var seasonsModule = require('./seasons');
var resolver = require('./season-resolver');
var cliArgs = require('./cli-args');

function optionsToArgv(options) {
  var opts = options || {};
  var argv = [];
  if (opts.season != null) argv.push('--season', String(opts.season));
  if (opts.hemisphere != null) argv.push('--hemisphere', String(opts.hemisphere));
  if (opts.density != null) argv.push('--density', String(opts.density));
  if (opts.wind != null) argv.push('--wind', String(opts.wind));
  if (opts.speed != null) argv.push('--speed', String(opts.speed));
  return argv;
}

function start(options) {
  var opts = options || {};
  // Reuse CLI validation so the API and CLI can never disagree.
  var parsed = cliArgs.parseArgs(optionsToArgv(opts));

  var electronPath;
  try {
    electronPath = require('electron');
  } catch (err) {
    throw new Error(
      'seasonfall: the "electron" package could not be loaded (' + err.message + '). ' +
        'Reinstall seasonfall, or run it via the seasonfall CLI.'
    );
  }
  if (typeof electronPath !== 'string') {
    throw new Error(
      'seasonfall.start() must be called from plain Node.js, not from inside an Electron app. ' +
        'Use the seasonfall CLI instead.'
    );
  }

  var mainPath = path.join(__dirname, 'main.js');
  var child = spawn(electronPath, [mainPath].concat(optionsToArgv(parsed)), {
    stdio: opts.stdio || 'inherit',
    detached: Boolean(opts.detached)
  });
  if (opts.detached) child.unref();
  return child;
}

module.exports = {
  start: start,
  resolveSeason: resolver.resolveSeason,
  seasonForMonth: resolver.seasonForMonth,
  normalizeSeason: resolver.normalizeSeason,
  SEASONS: seasonsModule.SEASONS,
  SEASON_NAMES: seasonsModule.SEASON_NAMES,
  parseArgs: cliArgs.parseArgs
};
