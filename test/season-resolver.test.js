'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var resolver = require('../src/season-resolver');

test('northern hemisphere months map to meteorological seasons', function () {
  assert.equal(resolver.seasonForMonth(0, 'north'), 'winter');
  assert.equal(resolver.seasonForMonth(1, 'north'), 'winter');
  assert.equal(resolver.seasonForMonth(3, 'north'), 'spring');
  assert.equal(resolver.seasonForMonth(6, 'north'), 'summer');
  assert.equal(resolver.seasonForMonth(9, 'north'), 'autumn');
  assert.equal(resolver.seasonForMonth(11, 'north'), 'winter');
});

test('southern hemisphere is shifted by six months', function () {
  assert.equal(resolver.seasonForMonth(0, 'south'), 'summer');
  assert.equal(resolver.seasonForMonth(6, 'south'), 'winter');
  assert.equal(resolver.seasonForMonth(9, 'south'), 'spring');
});

test('explicit season wins over the date; fall is an alias', function () {
  var january = new Date(2026, 0, 15);
  assert.equal(resolver.resolveSeason({ season: 'summer', date: january }), 'summer');
  assert.equal(resolver.resolveSeason({ season: 'fall', date: january }), 'autumn');
});

test('auto resolves from the date and hemisphere', function () {
  var july = new Date(2026, 6, 15);
  assert.equal(resolver.resolveSeason({ season: 'auto', date: july }), 'summer');
  assert.equal(
    resolver.resolveSeason({ season: 'auto', hemisphere: 'south', date: july }),
    'winter'
  );
  assert.equal(resolver.resolveSeason({ date: new Date(2026, 3, 1) }), 'spring');
});

test('all twelve months map correctly in both hemispheres', function () {
  var north = [
    'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
    'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'
  ];
  var south = [
    'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
    'winter', 'winter', 'spring', 'spring', 'spring', 'summer'
  ];
  for (var m = 0; m < 12; m++) {
    assert.equal(resolver.seasonForMonth(m, 'north'), north[m], 'north month ' + m);
    assert.equal(resolver.seasonForMonth(m, 'south'), south[m], 'south month ' + m);
  }
});

test('invalid input throws helpful errors', function () {
  assert.throws(function () {
    resolver.resolveSeason({ season: 'monsoon' });
  }, /Unknown season/);
  assert.throws(function () {
    resolver.seasonForMonth(12, 'north');
  }, /0 \(January\) and 11/);
  assert.throws(function () {
    resolver.resolveSeason({ hemisphere: 'middle-earth' });
  }, /Unknown hemisphere/);
});
