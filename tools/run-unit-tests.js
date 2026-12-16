'use strict';

var fs = require('fs');
var path = require('path');
var childProcess = require('child_process');

var testDir = path.join(__dirname, '..', 'test');
var files = fs
  .readdirSync(testDir)
  .filter(function (name) {
    return name.slice(-8) === '.test.js';
  })
  .sort()
  .map(function (name) {
    return path.join(testDir, name);
  });

if (files.length === 0) {
  console.error('run-unit-tests: no test files found in ' + testDir);
  process.exit(1);
}

var result = childProcess.spawnSync(process.execPath, ['--test'].concat(files), {
  stdio: 'inherit'
});

process.exit(result.status == null ? 1 : result.status);
