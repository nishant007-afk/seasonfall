'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var queryOptions = require('../src/query-options');
var cliArgs = require('../src/cli-args');

test('valid values pass through, including the fall alias', function () {
  var opts = queryOptions.sanitizeOptions({
    season: 'fall',
    hemisphere: 'south',
    density: '1.5',
    wind: '-40',
    speed: '0.7'
  });
  assert.deepEqual(opts, {
    season: 'autumn',
    hemisphere: 'south',
    density: 1.5,
    wind: -40,
    speed: 0.7
  });
});

test('missing values fall back to defaults', function () {
  assert.deepEqual(queryOptions.sanitizeOptions({}), {
    season: 'auto',
    hemisphere: 'north',
    density: 1,
    wind: 0,
    speed: 1
  });
  assert.deepEqual(queryOptions.sanitizeOptions(null), {
    season: 'auto',
    hemisphere: 'north',
    density: 1,
    wind: 0,
    speed: 1
  });
});

test('invalid season and hemisphere fall back instead of throwing', function () {
  var opts = queryOptions.sanitizeOptions({ season: 'monsoon', hemisphere: 'middle-earth' });
  assert.equal(opts.season, 'auto');
  assert.equal(opts.hemisphere, 'north');
});

test('out-of-range numbers are clamped to the CLI ranges', function () {
  var opts = queryOptions.sanitizeOptions({ density: '99', wind: '999', speed: '0' });
  assert.equal(opts.density, 3);
  assert.equal(opts.wind, 150);
  assert.equal(opts.speed, 0.25);

  var low = queryOptions.sanitizeOptions({ density: '-5', wind: '-999', speed: '42' });
  assert.equal(low.density, 0.25);
  assert.equal(low.wind, -150);
  assert.equal(low.speed, 3);
});

test('non-numeric values fall back to defaults', function () {
  var opts = queryOptions.sanitizeOptions({ density: 'lots', wind: '', speed: 'NaN' });
  assert.equal(opts.density, 1);
  assert.equal(opts.wind, 0);
  assert.equal(opts.speed, 1);
});

test('ranges are shared with the CLI parser', function () {
  assert.deepEqual(queryOptions.RANGES, cliArgs.RANGES);
});
