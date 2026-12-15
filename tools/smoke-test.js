'use strict';

/*
 * Minimal Electron smoke test: launches the real overlay main process,
 * verifies it stays alive (windows/tray/shortcut setup did not crash),
 * verifies a second launch exits promptly (single-instance lock), then
 * shuts the first instance down.
 *
 * This proves startup + clean shutdown only. It cannot validate real
 * multi-monitor geometry, tray interaction, or display hot-plug; those
 * still need manual checks on desktop systems.
 *
 * On Linux CI, run under Xvfb:  xvfb-run -a node tools/smoke-test.js
 */

var path = require('path');
var childProcess = require('child_process');

var electronPath = require('electron');
if (typeof electronPath !== 'string') {
  console.error('smoke-test: require("electron") did not return a binary path');
  process.exit(1);
}

var mainPath = path.join(__dirname, '..', 'src', 'main.js');
var STARTUP_MS = 5000;
var SECOND_LAUNCH_MS = 8000;

function spawnOverlay() {
  return childProcess.spawn(electronPath, [mainPath, '--season', 'winter'], {
    stdio: 'inherit',
    env: Object.assign({}, process.env, { ELECTRON_ENABLE_LOGGING: '1' })
  });
}

function waitForExit(child, timeoutMs, label) {
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () {
      reject(new Error(label + ' did not exit within ' + timeoutMs + 'ms'));
    }, timeoutMs);
    child.once('exit', function (code, signal) {
      clearTimeout(timer);
      resolve({ code: code, signal: signal });
    });
  });
}

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

async function main() {
  var first = spawnOverlay();
  var firstExited = null;
  first.once('exit', function (code, signal) {
    firstExited = { code: code, signal: signal };
  });

  await sleep(STARTUP_MS);
  if (firstExited) {
    console.error(
      'smoke-test: overlay exited during startup:',
      JSON.stringify(firstExited)
    );
    process.exit(1);
  }
  console.log('smoke-test: first instance still running after startup');

  var second = spawnOverlay();
  var secondExit = await waitForExit(second, SECOND_LAUNCH_MS, 'second instance');
  console.log('smoke-test: second instance exited:', JSON.stringify(secondExit));

  first.kill('SIGTERM');
  var firstExit = await waitForExit(first, SECOND_LAUNCH_MS, 'first instance');
  console.log('smoke-test: first instance shut down:', JSON.stringify(firstExit));
  console.log('smoke-test: PASS');
}

main().catch(function (err) {
  console.error('smoke-test: FAIL - ' + err.message);
  process.exit(1);
});
