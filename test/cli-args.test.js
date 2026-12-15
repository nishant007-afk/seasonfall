'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var cliArgs = require('../src/cli-args');

test('defaults are auto season, north, density 1', function () {
  var opts = cliArgs.parseArgs([]);
  assert.equal(opts.season, 'auto');
  assert.equal(opts.hemisphere, 'north');
  assert.equal(opts.density, 1);
  assert.equal(opts.wind, 0);
  assert.equal(opts.speed, 1);
});

test('parses space and equals forms', function () {
  var opts = cliArgs.parseArgs([
    '--season',
    'winter',
    '--density=1.5',
    '--wind',
    '-40',
    '--speed=0.7',
    '--hemisphere',
    'south'
  ]);
  assert.equal(opts.season, 'winter');
  assert.equal(opts.density, 1.5);
  assert.equal(opts.wind, -40);
  assert.equal(opts.speed, 0.7);
  assert.equal(opts.hemisphere, 'south');
});

test('boolean flags', function () {
  assert.equal(cliArgs.parseArgs(['--help']).help, true);
  assert.equal(cliArgs.parseArgs(['-h']).help, true);
  assert.equal(cliArgs.parseArgs(['--version']).version, true);
  assert.equal(cliArgs.parseArgs(['--list']).list, true);
});

test('fall alias and validation errors', function () {
  assert.equal(cliArgs.parseArgs(['--season', 'fall']).season, 'autumn');
  assert.throws(function () {
    cliArgs.parseArgs(['--season', 'nope']);
  }, /Unknown season/);
  assert.throws(function () {
    cliArgs.parseArgs(['--density', '9']);
  }, /--density must be between 0.25 and 3/);
  assert.throws(function () {
    cliArgs.parseArgs(['--density', 'lots']);
  }, /expects a number/);
  assert.throws(function () {
    cliArgs.parseArgs(['--season']);
  }, /Missing value/);
  assert.throws(function () {
    cliArgs.parseArgs(['--sparkle']);
  }, /Unknown option/);
});
