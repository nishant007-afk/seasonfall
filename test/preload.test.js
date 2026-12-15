'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var Module = require('node:module');

// The preload runs inside Electron, so substitute a fake 'electron'
// module that records subscriptions the way ipcRenderer would.
function makeFakeElectron() {
  var listeners = {};
  var exposed = null;
  return {
    contextBridge: {
      exposeInMainWorld: function (_name, api) {
        exposed = api;
      }
    },
    ipcRenderer: {
      on: function (channel, handler) {
        if (!listeners[channel]) listeners[channel] = [];
        listeners[channel].push(handler);
      },
      removeListener: function (channel, handler) {
        var list = listeners[channel] || [];
        var index = list.indexOf(handler);
        if (index !== -1) list.splice(index, 1);
      }
    },
    _emit: function (channel, data) {
      (listeners[channel] || []).slice().forEach(function (handler) {
        handler({}, data);
      });
    },
    _count: function (channel) {
      return (listeners[channel] || []).length;
    },
    _api: function () {
      return exposed;
    }
  };
}

function loadPreload(fakeElectron) {
  var originalLoad = Module._load;
  Module._load = function (request) {
    if (request === 'electron') return fakeElectron;
    return originalLoad.apply(this, arguments);
  };
  try {
    var preloadPath = require.resolve('../src/preload');
    delete require.cache[preloadPath];
    require(preloadPath);
  } finally {
    Module._load = originalLoad;
  }
}

test('preload delivers pause-state payloads to subscribers', function () {
  var fake = makeFakeElectron();
  loadPreload(fake);
  var api = fake._api();
  assert.equal(typeof api.onPauseState, 'function');

  var received = [];
  api.onPauseState(function (data) {
    received.push(data);
  });
  fake._emit('pause-state', { paused: true });
  assert.deepEqual(received, [{ paused: true }]);
});

test('re-running the preload does not accumulate duplicate listeners', function () {
  var fake = makeFakeElectron();
  loadPreload(fake);
  loadPreload(fake); // simulate a renderer reload re-executing the preload

  var calls = 0;
  fake._api().onCursor(function () {
    calls += 1;
  });
  assert.equal(fake._count('cursor'), 1);
  fake._emit('cursor', { x: 1, y: 2, active: true });
  assert.equal(calls, 1);
});
