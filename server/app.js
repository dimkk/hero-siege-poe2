const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { GameError } = require('./game');

const MAX_BODY_BYTES = 16 * 1024;
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

function sendJson(response, status, data) {
  const body = JSON.stringify(data);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let finished = false;
    const chunks = [];
    if (Number(request.headers['content-length']) > MAX_BODY_BYTES) {
      request.resume();
      reject(new GameError(413, 'Request body is too large.', 'body_too_large'));
      return;
    }
    request.on('data', (chunk) => {
      if (finished) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        finished = true;
        chunks.length = 0;
        request.resume();
        reject(new GameError(413, 'Request body is too large.', 'body_too_large'));
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (finished) return;
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        const payload = JSON.parse(raw);
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          throw new Error('A JSON object is required.');
        }
        resolve(payload);
      } catch (error) {
        reject(new GameError(400, `Invalid JSON request: ${error.message}`, 'invalid_json'));
      }
    });
    request.on('error', (error) => {
      if (!finished) reject(error);
    });
  });
}

function contentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
  })[extension] || 'application/octet-stream';
}

function serveStatic(request, response, pathname, publicDir) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Use GET for game files.' });
    return;
  }
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch {
    sendJson(response, 400, { error: 'Malformed path.' });
    return;
  }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const fullPath = path.resolve(publicDir, relative);
  if (!fullPath.startsWith(`${publicDir}${path.sep}`) && fullPath !== publicDir) {
    sendJson(response, 403, { error: 'Path is outside the game.' });
    return;
  }
  fs.readFile(fullPath, (error, contents) => {
    if (error) {
      sendJson(response, 404, { error: 'Game file not found.' });
      return;
    }
    response.writeHead(200, {
      'content-type': contentType(fullPath),
      'content-length': contents.length,
      'cache-control': fullPath.endsWith('.html') ? 'no-store' : 'public, max-age=300',
      'x-content-type-options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : contents);
  });
}

async function handleApi(game, request, response, url) {
  const route = url.pathname;
  if (request.method === 'GET' && route === '/api/health') {
    sendJson(response, 200, { ok: true, title: 'Gloamward: The Bellfall Siege' });
    return;
  }
  if (request.method === 'GET' && route === '/api/bootstrap') {
    sendJson(response, 200, game.bootstrap(url.searchParams.get('playerId')));
    return;
  }
  if (request.method === 'GET' && route === '/api/battle') {
    sendJson(response, 200, game.battleSnapshot(url.searchParams.get('playerId'), url.searchParams.get('territoryId')));
    return;
  }
  if (request.method !== 'POST') {
    throw new GameError(404, 'Unknown game route.', 'unknown_route');
  }
  const body = await readJson(request);
  if (route === '/api/faction') {
    sendJson(response, 200, game.selectFaction(body.playerId, body.factionId));
  } else if (route === '/api/join') {
    sendJson(response, 200, game.joinBattle(body.playerId, body.territoryId));
  } else if (route === '/api/action') {
    sendJson(response, 200, game.act(body.playerId, body.territoryId, body.action));
  } else if (route === '/api/reward') {
    sendJson(response, 200, game.reward(body.playerId, body.battleId));
  } else {
    throw new GameError(404, 'Unknown game route.', 'unknown_route');
  }
}

function createServer({ game, publicDir = DEFAULT_PUBLIC_DIR } = {}) {
  if (!game) throw new Error('createServer requires a game instance.');
  const resolvedPublicDir = path.resolve(publicDir);
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    try {
      if (url.pathname.startsWith('/api/')) {
        await handleApi(game, request, response, url);
      } else {
        serveStatic(request, response, url.pathname, resolvedPublicDir);
      }
    } catch (error) {
      if (response.headersSent) {
        response.destroy(error);
        return;
      }
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error(error.stack || error);
      sendJson(response, status, {
        error: error.message || 'The game server encountered an error.',
        code: error.code || 'server_error',
      });
    }
  });
}

module.exports = { createServer, MAX_BODY_BYTES };
