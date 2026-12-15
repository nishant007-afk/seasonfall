'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var http = require('node:http');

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

  // The server survived the malformed request.
  var after = await get(port, '/src/renderer/index.html');
  assert.equal(after.status, 200);
});
