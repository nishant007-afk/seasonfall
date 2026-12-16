'use strict';

/*
 * Tiny static server for the browser preview of the overlay renderer.
 *   npm run preview
 *   -> http://localhost:4173/                   (current season, auto)
 *   -> http://localhost:4173/?season=winter     (force a season)
 */

var http = require('http');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var PORT = Number(process.env.PORT || 4173);

var ALLOWED_ROOTS = [path.join(ROOT, 'src'), path.join(ROOT, 'assets')];
var ALLOWED_ROOTS_REAL = ALLOWED_ROOTS.map(function (dir) {
  try {
    return fs.realpathSync(dir);
  } catch (err) {
    return dir;
  }
});

var MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function isPathInsideDir(filePath, dir) {
  var rel = path.relative(dir, filePath);
  return rel !== '' && rel !== '..' && rel.indexOf('..' + path.sep) !== 0 && !path.isAbsolute(rel);
}

var server = http.createServer(function (req, res) {
  var url = new URL(req.url, 'http://localhost:' + PORT);
  var pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (err) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  if (pathname === '/') {
    // Redirect (rather than serving in place) so the renderer's relative
    // ../seasons.js paths resolve against /src/renderer/, exactly like
    // they do under Electron's file:// loading.
    res.writeHead(302, { Location: '/src/renderer/index.html' + url.search });
    res.end();
    return;
  }

  var filePath = path.normalize(path.join(ROOT, pathname));
  var allowed = ALLOWED_ROOTS.some(function (dir) {
    return isPathInsideDir(filePath, dir);
  });
  if (!allowed) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.realpath(filePath, function (realErr, realPath) {
    if (realErr) {
      res.writeHead(404);
      res.end('Not found: ' + pathname);
      return;
    }
    var resolvedAllowed = ALLOWED_ROOTS_REAL.some(function (dir) {
      return isPathInsideDir(realPath, dir);
    });
    if (!resolvedAllowed) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.readFile(realPath, function (err, data) {
      if (err) {
        if (err.code === 'EISDIR' || err.code === 'EPERM') {
          res.writeHead(403);
          res.end('Forbidden');
        } else {
          res.writeHead(404);
          res.end('Not found: ' + pathname);
        }
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(realPath)] || 'application/octet-stream' });
      res.end(data);
    });
  });
});

if (require.main === module) {
  server.listen(PORT, '127.0.0.1', function () {
    console.log('seasonfall preview: http://localhost:' + PORT + '/');
    console.log('Try: http://localhost:' + PORT + '/?season=winter');
    console.log('     http://localhost:' + PORT + '/?season=autumn&density=1.5');
  });
}

module.exports = server;
