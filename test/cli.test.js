'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var EventEmitter = require('node:events').EventEmitter;

var cli = require('../src/cli');

function captureConsole(fn) {
  var logs = [];
  var errors = [];
  var originalLog = console.log;
  var originalError = console.error;
  console.log = function (line) {
    logs.push(String(line));
  };
  console.error = function (line) {
    errors.push(String(line));
  };
  try {
    fn();
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  return { logs: logs, errors: errors };
}

test('a synchronous start failure exits 1 with a concise error, no banner', function () {
  var exitCodes = [];
  var output = captureConsole(function () {
    cli.main([], {
      exit: function (code) {
        exitCodes.push(code);
      },
      api: {
        start: function () {
          throw new Error('seasonfall: the "electron" package could not be loaded');
        }
      }
    });
  });

  assert.deepEqual(exitCodes, [1]);
  assert.equal(output.errors.length, 1);
  assert.match(output.errors[0], /electron.*could not be loaded/);
  assert.equal(output.errors[0].indexOf('at '), -1, 'no stack trace');
  assert.ok(
    output.logs.every(function (line) {
      return line.indexOf('press F9') === -1;
    }),
    'success banner is not printed before spawn succeeds'
  );
});

test('the startup banner prints only after start succeeds', function () {
  var child = new EventEmitter();
  child.kill = function () {};
  var exitCodes = [];
  var beforeInt = process.listeners('SIGINT');
  var beforeTerm = process.listeners('SIGTERM');
  var output = captureConsole(function () {
    cli.main([], {
      exit: function (code) {
        exitCodes.push(code);
      },
      api: {
        start: function () {
          return child;
        }
      }
    });
  });
  // Remove the signal handlers main() registered for this test.
  process.listeners('SIGINT').forEach(function (fn) {
    if (beforeInt.indexOf(fn) === -1) process.removeListener('SIGINT', fn);
  });
  process.listeners('SIGTERM').forEach(function (fn) {
    if (beforeTerm.indexOf(fn) === -1) process.removeListener('SIGTERM', fn);
  });

  assert.deepEqual(exitCodes, []);
  assert.ok(
    output.logs.some(function (line) {
      return line.indexOf('press F9') !== -1;
    })
  );
});
