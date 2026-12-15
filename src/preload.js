'use strict';

var contextBridge = require('electron').contextBridge;
var ipcRenderer = require('electron').ipcRenderer;

contextBridge.exposeInMainWorld('seasonfallAPI', {
  onCursor: function (callback) {
    ipcRenderer.on('cursor', function (_event, data) {
      callback(data);
    });
  },
  onPauseToggle: function (callback) {
    ipcRenderer.on('pause-toggle', function () {
      callback();
    });
  }
});
