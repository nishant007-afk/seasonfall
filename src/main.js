'use strict';

/*
 * Electron main process: one transparent, click-through, always-on-top
 * window per display. The windows never take focus and forward mouse
 * events to the apps below, so the desktop stays fully usable.
 * Cursor position is polled here and pushed to renderers so particles
 * can scatter around the pointer without stealing any clicks.
 */

var path = require('path');
var electron = require('electron');

var app = electron.app;
var BrowserWindow = electron.BrowserWindow;
var globalShortcut = electron.globalShortcut;
var Menu = electron.Menu;
var Tray = electron.Tray;
var nativeImage = electron.nativeImage;
var screen = electron.screen;

var cliArgs = require('./cli-args');

// Only one overlay may run at a time: a second launch must not create
// competing windows/trays or fight over the F9 shortcut. The running
// instance has no focusable window to surface, so a second launch is
// simply acknowledged and ignored.
var gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}
app.on('second-instance', function () {
  console.log('seasonfall: already running; ignoring second launch.');
});

var rawArgs = process.argv.slice(2);
var options;
try {
  options = cliArgs.parseArgs(rawArgs);
} catch (err) {
  console.error('seasonfall: ' + err.message);
  app.exit(2);
}

var windows = new Map(); // display id -> { win, bounds }
var cursorTimer = null;
var PAUSE_KEY = 'F9';
var tray = null;
var pausedMain = false;

function createWindow(display) {
  if (windows.has(display.id)) return;
  var bounds = display.bounds;

  var win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // The overlay only ever displays its own local renderer page:
  // deny popups and any navigation away from file:// documents
  // (in-page reloads for season switches stay allowed).
  win.webContents.setWindowOpenHandler(function () {
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', function (event, url) {
    if (url.indexOf('file:') !== 0) {
      event.preventDefault();
    }
  });

  var entry = { win: win, bounds: bounds };
  windows.set(display.id, entry);
  // Each (re)load must learn the current pause state: the main process
  // is the source of truth, and a fresh renderer boots unpaused.
  win.webContents.on('did-finish-load', function () {
    if (windows.get(display.id) === entry && !win.isDestroyed()) {
      win.webContents.send('pause-state', { paused: pausedMain });
    }
  });
  loadWindow(entry);
  win.on('closed', function () {
    windows.delete(display.id);
  });
}

function broadcast(channel, payload) {
  windows.forEach(function (entry) {
    if (!entry.win.isDestroyed()) {
      entry.win.webContents.send(channel, payload);
    }
  });
}

function broadcastCursor() {
  var point = screen.getCursorScreenPoint();
  windows.forEach(function (entry) {
    if (entry.win.isDestroyed()) return;
    var b = entry.bounds;
    var inside =
      point.x >= b.x && point.x < b.x + b.width && point.y >= b.y && point.y < b.y + b.height;
    entry.win.webContents.send('cursor', {
      x: point.x - b.x,
      y: point.y - b.y,
      active: inside
    });
  });
}

function loadWindow(entry) {
  if (entry.win.isDestroyed()) return;
  entry.win.loadFile(path.join(__dirname, 'renderer', 'index.html'), {
    query: {
      season: options.season,
      hemisphere: options.hemisphere,
      density: String(options.density),
      wind: String(options.wind),
      speed: String(options.speed)
    }
  });
}

function togglePause() {
  pausedMain = !pausedMain;
  broadcast('pause-state', { paused: pausedMain });
  refreshTrayMenu();
}

function setSeason(season) {
  if (options.season === season) return;
  options.season = season;
  windows.forEach(loadWindow);
  refreshTrayMenu();
}

function trayMenuTemplate() {
  var seasonItems = [
    ['auto', 'Auto (by month)'],
    ['spring', 'Spring'],
    ['summer', 'Summer'],
    ['autumn', 'Autumn'],
    ['winter', 'Winter']
  ].map(function (item) {
    return {
      label: item[1],
      type: 'radio',
      checked: options.season === item[0],
      click: function () {
        setSeason(item[0]);
      }
    };
  });
  return [
    {
      label: pausedMain ? 'Resume falling (F9)' : 'Pause falling (F9)',
      click: togglePause
    },
    { type: 'separator' },
    { label: 'Season', submenu: seasonItems },
    { type: 'separator' },
    {
      label: 'Quit seasonfall',
      accelerator: 'CommandOrControl+Q',
      click: function () {
        app.quit();
      }
    }
  ];
}

function refreshTrayMenu() {
  if (tray && !tray.isDestroyed()) {
    tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate()));
  }
}

function createTray() {
  try {
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">' +
      '<path d="M26 6C14 8 7 15 6 26c11-1 18-8 20-20z" fill="#7fb069"/>' +
      '<path d="M6 26C12 18 18 12 26 6" stroke="#4d6f3f" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '</svg>';
    var icon = nativeImage.createFromDataURL(
      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    );
    if (!icon.isEmpty()) icon = icon.resize({ width: 16, height: 16 });
    tray = new Tray(icon);
    tray.setToolTip('seasonfall');
    refreshTrayMenu();
    tray.on('click', function () {
      tray.popUpContextMenu();
    });
  } catch (err) {
    console.warn('seasonfall: system tray unavailable: ' + err.message);
    tray = null;
  }
}

app.whenReady().then(function () {
  if (!gotSingleInstanceLock) return;
  screen.getAllDisplays().forEach(createWindow);
  createTray();

  var registered = globalShortcut.register(PAUSE_KEY, togglePause);
  if (!registered) {
    console.warn('seasonfall: could not register the ' + PAUSE_KEY + ' pause shortcut.');
  }

  cursorTimer = setInterval(broadcastCursor, 50);
  broadcastCursor();

  screen.on('display-added', function (event, newDisplay) {
    createWindow(newDisplay);
  });
  screen.on('display-removed', function (event, oldDisplay) {
    var entry = windows.get(oldDisplay.id);
    if (entry && !entry.win.isDestroyed()) entry.win.close();
    windows.delete(oldDisplay.id);
  });
  screen.on('display-metrics-changed', function (event, display) {
    var entry = windows.get(display.id);
    if (!entry) return;
    entry.bounds = display.bounds;
    if (!entry.win.isDestroyed()) {
      entry.win.setBounds(display.bounds);
    }
  });

  app.on('activate', function () {
    if (windows.size === 0) {
      screen.getAllDisplays().forEach(createWindow);
    }
  });
});

app.on('window-all-closed', function () {
  app.quit();
});

app.on('will-quit', function () {
  if (cursorTimer) clearInterval(cursorTimer);
  if (tray && !tray.isDestroyed()) tray.destroy();
  globalShortcut.unregisterAll();
});
