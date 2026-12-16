'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var http = require('node:http');
var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');
var net = require('node:net');
var childProcess = require('node:child_process');

var server = require('../tools/preview-server');

function get(port, path) {
  return new Promise(function (resolve, reject) {
    var req = http.request(
      { host: '127.0.0.1', port: port, path: path, method: 'GET' },
      function (res) {
        var chunks = [];
        res.on('data', function (chunk) {
          chunks.push(chunk);
        });
        res.on('end', function () {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks)
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

test('preview server serves only preview assets and rejects escapes', async function (t) {
  await new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(function () {
    server.close();
  });
  var port = server.address().port;

  var root = await get(port, '/?season=winter');
  assert.equal(root.status, 302);
  assert.equal(root.headers.location, '/src/renderer/index.html?season=winter');

  var page = await get(port, '/src/renderer/index.html');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);

  var script = await get(port, '/src/seasons.js');
  assert.equal(script.status, 200);

  var artwork = await get(port, '/assets/leaf-0.png');
  assert.equal(artwork.status, 200);
  assert.match(artwork.headers['content-type'], /image\/png/);

  var restricted = ['/.git/config', '/package.json', '/package-lock.json', '/tools/preview-server.js'];
  for (var i = 0; i < restricted.length; i++) {
    var res = await get(port, restricted[i]);
    assert.equal(res.status, 403, restricted[i] + ' must be forbidden, got ' + res.status);
  }

  var sibling = await get(port, '/%2e%2e/seasonfall-evil/secret.txt');
  assert.equal(sibling.status, 403);

  var traversal = await get(port, '/src/%2e%2e/%2e%2e/package.json');
  assert.equal(traversal.status, 403);

  var malformed = await get(port, '/%E0%A4%A');
  assert.equal(malformed.status, 400);

  var after = await get(port, '/src/renderer/index.html');
  assert.equal(after.status, 200);
});

test('a symlink inside assets cannot escape the allowed directories', async function (t) {
  var outside = fs.mkdtempSync(path.join(os.tmpdir(), 'seasonfall-escape-'));
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
  var link = path.join(__dirname, '..', 'assets', 'escape-test-link');
  try {
    fs.symlinkSync(outside, link, 'junction');
  } catch (err) {
    fs.rmSync(outside, { recursive: true, force: true });
    t.skip('cannot create symlink here: ' + err.code);
    return;
  }

  await new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    var port = server.address().port;
    var res = await get(port, '/assets/escape-test-link/secret.txt');
    assert.equal(res.status, 403);
  } finally {
    await new Promise(function (resolve) {
      server.close(resolve);
    });
    fs.rmSync(link, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('the preview server binds loopback even when HOST is set externally', async function (t) {
  var interfaces = os.networkInterfaces();
  var externalIp = null;
  Object.keys(interfaces).forEach(function (name) {
    (interfaces[name] || []).forEach(function (entry) {
      if (!externalIp && entry.family === 'IPv4' && !entry.internal) {
        externalIp = entry.address;
      }
    });
  });
  if (!externalIp) {
    t.skip('no external IPv4 interface available');
    return;
  }

  var port = await new Promise(function (resolve, reject) {
    var probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', function () {
      var freePort = probe.address().port;
      probe.close(function () {
        resolve(freePort);
      });
    });
  });

  var child = childProcess.spawn(
    process.execPath,
    [path.join(__dirname, '..', 'tools', 'preview-server.js')],
    {
      env: Object.assign({}, process.env, { PORT: String(port), HOST: '0.0.0.0' }),
      stdio: 'ignore'
    }
  );
  try {
    var deadline = Date.now() + 5000;
    var loopbackOk = false;
    while (Date.now() < deadline) {
      try {
        var res = await get(port, '/src/renderer/index.html');
        loopbackOk = res.status === 200;
        break;
      } catch (err) {
        await new Promise(function (resolve) {
          setTimeout(resolve, 100);
        });
      }
    }
    assert.ok(loopbackOk, 'server answers on loopback');

    var externalAnswered = await new Promise(function (resolve) {
      var req = http.get(
        { host: externalIp, port: port, path: '/src/renderer/index.html', timeout: 1500 },
        function (res) {
          res.resume();
          resolve(true);
        }
      );
      req.on('timeout', function () {
        req.destroy();
        resolve(false);
      });
      req.on('error', function () {
        resolve(false);
      });
    });
    assert.equal(externalAnswered, false, 'server must not answer on external interfaces');
  } finally {
    child.kill();
  }
});
