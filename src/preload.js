'use strict';

var contextBridge = require('electron').contextBridge;
var ipcRenderer = require('electron').ipcRenderer;

// Reloads (season switch, month rollover) re-execute this preload.
// Stash handlers on the global so re-subscribing replaces the previous
// listener instead of accumulating duplicates when the isolated world
// (and this stash) survives the reload.
var handlers = globalThis.__seasonfallIpcHandlers ||
  (globalThis.__seasonfallIpcHandlers = {});

function subscribe(channel, callback) {
  if (handlers[channel]) {
    ipcRenderer.removeListener(channel, handlers[channel]);
  }
  handlers[channel] = function (_event, data) {
    callback(data);
  };
  ipcRenderer.on(channel, handlers[channel]);
}

contextBridge.exposeInMainWorld('seasonfallAPI', {
  onCursor: function (callback) {
    subscribe('cursor', callback);
  },
  onPauseState: function (callback) {
    subscribe('pause-state', callback);
  }
});
