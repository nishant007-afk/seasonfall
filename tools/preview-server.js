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

var MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

var server = http.createServer(function (req, res) {
  var url = new URL(req.url, 'http://localhost:' + PORT);
  var pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') {
    // Redirect (rather than serving in place) so the renderer's relative
    // ../seasons.js paths resolve against /src/renderer/, exactly like
    // they do under Electron's file:// loading.
    res.writeHead(302, { Location: '/src/renderer/index.html' + url.search });
    res.end();
    return;
  }

  var filePath = path.normalize(path.join(ROOT, pathname));
  if (filePath.indexOf(ROOT) !== 0) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, function (err, data) {
    if (err) {
      res.writeHead(404);
      res.end('Not found: ' + pathname);
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

if (require.main === module) {
  server.listen(PORT, function () {
    console.log('seasonfall preview: http://localhost:' + PORT + '/');
    console.log('Try: http://localhost:' + PORT + '/?season=winter');
    console.log('     http://localhost:' + PORT + '/?season=autumn&density=1.5');
  });
}

module.exports = server;
