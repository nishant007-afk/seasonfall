'use strict';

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

var children = [];
var output = [];

function spawnOverlay() {
  var child = childProcess.spawn(electronPath, [mainPath, '--season', 'winter'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    // CI runners lack a correctly setuid chrome-sandbox helper, which
    // makes Electron abort with SIGTRAP; disable it just for this test.
    env: Object.assign({}, process.env, {
      ELECTRON_ENABLE_LOGGING: '1',
      ELECTRON_DISABLE_SANDBOX: '1'
    })
  });
  child.stdout.on('data', function (chunk) {
    output.push(String(chunk));
  });
  child.stderr.on('data', function (chunk) {
    output.push(String(chunk));
  });
  children.push(child);
  return child;
}

function combinedOutput() {
  return output.join('');
}

function waitForExit(child, timeoutMs, label) {
  return new Promise(function (resolve, reject) {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve({ code: child.exitCode, signal: child.signalCode });
      return;
    }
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

async function cleanup() {
  var pending = children.filter(function (child) {
    return child.exitCode === null && child.signalCode === null;
  });
  pending.forEach(function (child) {
    try {
      child.kill('SIGTERM');
    } catch (err) {
    }
  });
  await Promise.all(
    pending.map(function (child) {
      return waitForExit(child, 3000, 'cleanup').catch(function () {
        try {
          child.kill('SIGKILL');
        } catch (err) {
        }
      });
    })
  );
}

async function main() {
  try {
    var first = spawnOverlay();
    var firstExited = null;
    first.once('exit', function (code, signal) {
      firstExited = { code: code, signal: signal };
    });

    await sleep(STARTUP_MS);
    if (firstExited) {
      throw new Error(
        'overlay exited during startup: ' + JSON.stringify(firstExited)
      );
    }
    console.log('smoke-test: first instance still running after startup');

    var second = spawnOverlay();
    var secondExit = await waitForExit(second, SECOND_LAUNCH_MS, 'second instance');
    if (secondExit.code !== 0 || secondExit.signal) {
      throw new Error(
        'second instance did not exit cleanly: ' + JSON.stringify(secondExit)
      );
    }
    console.log('smoke-test: second instance exited cleanly:', JSON.stringify(secondExit));

    if (combinedOutput().indexOf('already running') === -1) {
      throw new Error('running instance did not acknowledge the second launch');
    }

    first.kill('SIGTERM');
    var firstExit = await waitForExit(first, SECOND_LAUNCH_MS, 'first instance');
    console.log('smoke-test: first instance shut down:', JSON.stringify(firstExit));

    var text = combinedOutput();
    if (text.indexOf('Insecure Content-Security-Policy') !== -1) {
      throw new Error('renderer reported an insecure Content-Security-Policy');
    }
    if (text.indexOf('Uncaught') !== -1) {
      throw new Error('renderer reported an uncaught error');
    }

    console.log('smoke-test: PASS');
  } catch (err) {
    console.error('smoke-test: FAIL - ' + err.message);
    var tail = combinedOutput().slice(-4000);
    if (tail) console.error('--- overlay output (tail) ---\n' + tail);
    process.exitCode = 1;
  } finally {
    await cleanup();
  }
}

main();
