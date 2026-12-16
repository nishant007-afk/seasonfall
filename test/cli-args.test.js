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

test('empty inline and separated values are missing values', function () {
  assert.throws(function () {
    cliArgs.parseArgs(['--density=']);
  }, /Missing value for --density/);
  assert.throws(function () {
    cliArgs.parseArgs(['--density=', '1']);
  }, /Missing value for --density/);
  assert.throws(function () {
    cliArgs.parseArgs(['--density', '']);
  }, /Missing value for --density/);
});

test('a following flag is not consumed as a value', function () {
  assert.throws(function () {
    cliArgs.parseArgs(['--season', '--density', '1']);
  }, /Missing value for --season/);
  assert.throws(function () {
    cliArgs.parseArgs(['--density', '--wind', '5']);
  }, /Missing value for --density/);
  assert.equal(cliArgs.parseArgs(['--wind', '-40']).wind, -40);
});

test('boolean flags reject inline values', function () {
  assert.throws(function () {
    cliArgs.parseArgs(['--list=false']);
  }, /--list does not take a value/);
});

test('help and version take precedence over other validation errors', function () {
  assert.equal(cliArgs.parseArgs(['--density', '99', '--help']).help, true);
  assert.equal(cliArgs.parseArgs(['--season', 'monsoon', '--version']).version, true);
  assert.equal(cliArgs.parseArgs(['--version', '--density', '99']).version, true);
});

test('-- terminator ends option parsing', function () {
  assert.equal(cliArgs.parseArgs(['--']).season, 'auto');
  assert.throws(function () {
    cliArgs.parseArgs(['--', 'winter']);
  }, /Unexpected argument: winter/);
});

test('options after -- are not interpreted as flags', function () {
  assert.throws(function () {
    cliArgs.parseArgs(['--', '--help']);
  }, /Unexpected argument: --help/);
  assert.throws(function () {
    cliArgs.parseArgs(['--season', 'winter', '--', '--version']);
  }, /Unexpected argument: --version/);
});

test('help and version reject inline values', function () {
  assert.throws(function () {
    cliArgs.parseArgs(['--help=value']);
  }, /--help does not take a value/);
  assert.throws(function () {
    cliArgs.parseArgs(['--version=value']);
  }, /--version does not take a value/);
});

test('range boundaries are accepted', function () {
  assert.equal(cliArgs.parseArgs(['--density', '0.25']).density, 0.25);
  assert.equal(cliArgs.parseArgs(['--density', '3']).density, 3);
  assert.equal(cliArgs.parseArgs(['--wind', '-150']).wind, -150);
  assert.equal(cliArgs.parseArgs(['--wind', '150']).wind, 150);
  assert.equal(cliArgs.parseArgs(['--speed', '0.25']).speed, 0.25);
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
