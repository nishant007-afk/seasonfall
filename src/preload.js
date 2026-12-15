'use strict';

var contextBridge = require('electron').contextBridge;
var ipcRenderer = require('electron').ipcRenderer;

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
