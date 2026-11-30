const assert = require('node:assert/strict');
const { Readable, Writable } = require('node:stream');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('./server/app');
const { createGame } = require('./server/game');
const { loadStore, saveStore } = require('./server/store');
const { effectAge, acceptsResponse, shouldPollCampaign } = require('./public/runtime');

const frameTimestamp = 840;
const serverTimestamp = 1_800_000_000_120;
assert.equal(effectAge(serverTimestamp, frameTimestamp), 0, 'page-relative frame clocks cannot create a negative effect radius');
assert.equal(effectAge(serverTimestamp, serverTimestamp + 140), 140, 'server effect age advances on an epoch clock');
assert.equal(effectAge(serverTimestamp, serverTimestamp + 2000), 750, 'old effects clamp to their visible lifetime');
assert.equal(acceptsResponse(3, 4, 9, 2), false, 'a response from an earlier view cannot replace the current view');
assert.equal(acceptsResponse(4, 4, 8, 7), true, 'a current newer response can be applied');
assert.equal(shouldPollCampaign(2200, 0, false), true, 'the open campaign map refreshes its ledger');
assert.equal(shouldPollCampaign(2200, 0, true), false, 'campaign refresh waits while a siege snapshot is polling');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloamward-smoke-'));
const saveFile = path.join(tempDir, 'campaign.json');
let clock = Date.now();

function makeServer() {
  const game = createGame(loadStore(saveFile), {
    now: () => clock,
    onSave: (state) => saveStore(saveFile, state),
  });
  return createServer({ game, publicDir: path.join(__dirname, 'public') });
}

function dispatch(server, method, route, payload, rawBody) {
  const body = rawBody ?? (payload === undefined ? '' : JSON.stringify(payload));
  const request = Readable.from(body ? [Buffer.from(body)] : []);
  request.method = method;
  request.url = route;
  request.headers = { host: 'gloamward.test' };
  if (body) request.headers['content-length'] = String(Buffer.byteLength(body));

  let output = '';
  const response = new Writable({
    write(chunk, encoding, callback) {
      output += chunk.toString();
      callback();
    },
  });
  response.statusCode = 200;
  response.headersSent = false;
  response.responseHeaders = {};
  response.writeHead = function writeHead(status, headers) {
    this.statusCode = status;
    this.responseHeaders = headers;
    this.headersSent = true;
    return this;
  };

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`${method} ${route} handler did not finish`)), 3000);
    response.once('finish', () => {
      clearTimeout(timeout);
      let data = output;
      if (String(response.responseHeaders['content-type'] || '').includes('application/json')) {
        try { data = JSON.parse(output); } catch (error) { reject(error); return; }
      }
      resolve({ status: response.statusCode, headers: response.responseHeaders, data });
    });
    response.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    server.emit('request', request, response);
  });
}

async function api(server, method, route, payload) {
  const response = await dispatch(server, method, route, payload);
  assert.ok(response.status >= 200 && response.status < 300,
    `${method} ${route} returned ${response.status}: ${response.data?.error || 'request failed'}`);
  return response.data;
}

async function clearSiege(server, playerIds, territoryId) {
  for (let attempt = 0; attempt < 140; attempt += 1) {
    const snapshot = await api(server, 'GET', `/api/battle?playerId=${playerIds[0]}&territoryId=${territoryId}`);
    if (snapshot.battle.status === 'won') return snapshot;
    const target = snapshot.battle.enemies[0];
    if (!target) {
      clock += 700;
      continue;
    }
    clock += 260;
    const actor = playerIds[attempt % playerIds.length];
    await api(server, 'POST', '/api/action', {
      playerId: actor, territoryId, action: { type: 'attack', targetId: target.id },
    });
  }
  throw new Error(`The ${territoryId} siege did not reach victory.`);
}

async function main() {
  try {
    const server = makeServer();
    const firstScreen = await dispatch(server, 'GET', '/');
    assert.equal(firstScreen.status, 200, 'first screen is served from the game route');
    assert.match(firstScreen.data, /id="arena"/, 'first screen contains the battlefield canvas');
    const stylesheet = await dispatch(server, 'GET', '/styles.css');
    assert.equal(stylesheet.status, 200, 'game styles are served');
    assert.match(stylesheet.data, /\.bottom-hud\s*>\s*\*\s*\{\s*pointer-events:\s*auto;/,
      'HUD action panels remain clickable above the canvas');
    assert.doesNotMatch(stylesheet.data, /\.recruit-button\s*\{\s*display:\s*none;/,
      'touch layouts retain access to recruitment');
    const panelRule = stylesheet.data.match(/\.territory-panel, \.warband-panel\s*\{([^}]+)\}/)?.[1] || '';
    assert.match(panelRule, /overflow-y:\s*auto/, 'short screens can scroll the side panels');
    const clientScript = await dispatch(server, 'GET', '/app.js');
    assert.equal(clientScript.status, 200, 'game client is served');
    assert.match(clientScript.data, /Runtime\.effectAge/, 'renderer uses clamped wall-clock effect timing');
    assert.match(clientScript.data, /acceptsResponse/, 'stale asynchronous responses are checked before applying the view');
    assert.match(clientScript.data, /shouldPollCampaign/, 'map sessions refresh shared territory state');
    const runtimeScript = await dispatch(server, 'GET', '/runtime.js');
    assert.equal(runtimeScript.status, 200, 'effect timing and view guards are served');
    const health = await api(server, 'GET', '/api/health');
    assert.equal(health.ok, true, 'game health route responds');
    const players = ['smoke-warden-ash', 'smoke-warden-veil'];
    const rival = 'smoke-warden-moth';
    const mapObserver = 'smoke-warden-map';
    const territoryId = 'rookfen';
    const [first, second] = await Promise.all(players.map((playerId) =>
      api(server, 'GET', `/api/bootstrap?playerId=${playerId}`)));
    assert.equal(first.player.id, players[0], 'first character loads');
    assert.equal(second.player.id, players[1], 'second character loads');
    await Promise.all(players.map((playerId) => api(server, 'POST', '/api/faction', {
      playerId, factionId: 'cinder',
    })));
    const badFaction = await dispatch(server, 'POST', '/api/faction', {
      playerId: players[0], factionId: 'moon-ash',
    });
    assert.equal(badFaction.status, 404, 'unknown faction IDs are rejected');
    const badTerritory = await dispatch(server, 'POST', '/api/join', {
      playerId: players[0], territoryId: 'lost-spire',
    });
    assert.equal(badTerritory.status, 404, 'unknown territory IDs are rejected');

    const joinedA = await api(server, 'POST', '/api/join', { playerId: players[0], territoryId });
    const joinedB = await api(server, 'POST', '/api/join', { playerId: players[1], territoryId });
    assert.equal(joinedB.battle.id, joinedA.battle.id, 'same-faction sessions join one battle');
    assert.equal(joinedB.battle.players.length, 2, 'shared battle contains both champions');

    await api(server, 'POST', '/api/faction', { playerId: rival, factionId: 'veil' });
    await api(server, 'GET', `/api/bootstrap?playerId=${mapObserver}`);
    await api(server, 'POST', '/api/faction', { playerId: mapObserver, factionId: 'cinder' });
    const rivalBattle = await api(server, 'POST', '/api/join', { playerId: rival, territoryId });
    assert.notEqual(rivalBattle.battle.id, joinedA.battle.id, 'rival faction has its own siege instance');

    const beforeRejectedRecruit = await api(server, 'GET', `/api/bootstrap?playerId=${players[0]}`);
    const rejectedRecruit = await dispatch(server, 'POST', '/api/action', {
      playerId: players[0], territoryId: 'unknown-front', action: { type: 'recruit' },
    });
    assert.equal(rejectedRecruit.status, 404, 'recruitment validates the selected front');
    const afterRejectedRecruit = await api(server, 'GET', `/api/bootstrap?playerId=${players[0]}`);
    assert.equal(afterRejectedRecruit.player.cinders, beforeRejectedRecruit.player.cinders, 'rejected recruitment cannot spend cinders');
    assert.equal(afterRejectedRecruit.player.troops, beforeRejectedRecruit.player.troops, 'rejected recruitment cannot change the roster');

    const recruited = await api(server, 'POST', '/api/action', {
      playerId: players[0], territoryId, action: { type: 'recruit' },
    });
    assert.equal(recruited.player.troops, joinedA.player.troops + 1, 'recruitment increases the roster');
    const commanded = await api(server, 'POST', '/api/action', {
      playerId: players[1], territoryId, action: { type: 'command', mode: 'advance' },
    });
    assert.equal(commanded.battle.players.find((player) => player.id === players[1]).command,
      'advance', 'troop order is visible to all participants');
    const badAction = await dispatch(server, 'POST', '/api/action', {
      playerId: players[0], territoryId, action: { type: 'teleport' },
    });
    assert.equal(badAction.status, 400, 'unknown action types are rejected');

    const target = joinedA.battle.enemies[0];
    const hit = await api(server, 'POST', '/api/action', {
      playerId: players[1], territoryId, action: { type: 'attack', targetId: target.id },
    });
    const shared = await api(server, 'GET', `/api/battle?playerId=${players[0]}&territoryId=${territoryId}`);
    const remaining = shared.battle.enemies.find((enemy) => enemy.id === target.id);
    assert.equal(hit.accepted, true, 'second player action is accepted');
    assert.ok(!remaining || remaining.hp < target.hp, 'first player sees the second player damage');

    const cinderWin = await clearSiege(server, players, territoryId);
    assert.equal(cinderWin.territory.tier, 2, 'first victory advances difficulty');
    assert.equal(cinderWin.territory.owner, 'cinder', 'first victory captures the territory');
    for (const playerId of players) {
      assert.ok(cinderWin.players[playerId].reward?.xp > 0, 'each joined champion receives a victory reward');
    }
    const initialXp = cinderWin.player.xp;
    const receipt = await api(server, 'POST', '/api/reward', { playerId: players[0], battleId: cinderWin.battle.id });
    const unknownReward = await dispatch(server, 'POST', '/api/reward', {
      playerId: players[0], battleId: 'unearned-reward-123',
    });
    assert.equal(unknownReward.status, 409, 'unknown reward IDs are not paid');
    const repeated = await api(server, 'POST', '/api/reward', { playerId: players[0], battleId: cinderWin.battle.id });
    assert.deepEqual(repeated.receipt, receipt.receipt, 'repeat reward request returns the same receipt');
    assert.equal(repeated.duplicate, true, 'repeat reward request does not pay twice');

    const redeployed = await api(server, 'POST', '/api/join', { playerId: players[0], territoryId });
    assert.notEqual(redeployed.battle.id, cinderWin.battle.id, 'winner can deploy the next tier immediately');
    const lateTeammate = await api(server, 'GET', `/api/battle?playerId=${players[1]}&territoryId=${territoryId}`);
    assert.equal(lateTeammate.battle.id, cinderWin.battle.id, 'teammate can still retrieve the completed shared siege');
    assert.equal(lateTeammate.battle.status, 'won', 'late teammate sees the victory and its reward');

    const veilWin = await clearSiege(server, [rival], territoryId);
    assert.equal(veilWin.territory.tier, 3, 'a rival victory also advances tier');
    assert.equal(veilWin.territory.owner, 'veil', 'last completed siege owns the territory');
    const refreshedMap = await api(server, 'GET', `/api/bootstrap?playerId=${mapObserver}`);
    assert.equal(refreshedMap.territories.find((entry) => entry.id === territoryId).tier, 3,
      'a player outside the battle sees the shared tier after refreshing the map');
    assert.equal(refreshedMap.territories.find((entry) => entry.id === territoryId).owner, 'veil',
      'a player outside the battle sees the last faction owner');

    const malformed = await dispatch(server, 'POST', '/api/faction', undefined, '{"playerId":');
    assert.equal(malformed.status, 400, 'malformed JSON receives a client error');
    const oversized = await dispatch(server, 'POST', '/api/faction', null,
      JSON.stringify({ playerId: players[0], padding: 'x'.repeat(17_000) }));
    assert.equal(oversized.status, 413, 'oversized JSON receives a client error');
    const invalidId = await dispatch(server, 'GET', '/api/bootstrap?playerId=../secret');
    assert.equal(invalidId.status, 400, 'invalid player IDs do not enter saved state');

    const seeded = loadStore(saveFile);
    seeded.profiles[players[0]].inventory = Array.from({ length: 81 }, (_, index) => `Archive Relic ${index + 1}`);
    saveStore(saveFile, seeded);
    const restarted = makeServer();
    const restored = await api(restarted, 'GET', `/api/bootstrap?playerId=${players[0]}`);
    assert.ok(restored.player.xp >= initialXp, 'character progression survives JSON reload');
    assert.equal(restored.player.inventory.length, 81, 'save reload preserves long-running inventory');
    const restoredTerritory = restored.territories.find((territory) => territory.id === territoryId);
    assert.equal(restoredTerritory.tier, 3, 'difficulty tier survives JSON reload');
    assert.equal(restoredTerritory.owner, 'veil', 'last faction owner survives JSON reload');
    const afterReload = await api(restarted, 'POST', '/api/reward', {
      playerId: players[0], battleId: cinderWin.battle.id,
    });
    assert.deepEqual(afterReload.receipt, receipt.receipt, 'reward receipt survives JSON reload');
    assert.equal(afterReload.player.xp, restored.player.xp, 'reload duplicate does not add XP');
    const recoveredSiege = await api(restarted, 'GET', `/api/battle?playerId=${players[1]}&territoryId=${territoryId}`);
    assert.equal(recoveredSiege.lastReceipt.battleId, cinderWin.battle.id,
      'a teammate can recover the latest victory receipt after server restart');

    console.log('PASS shared and rival sieges, troop recruiting/orders, boss rewards, territory tiers, input rejection, and idempotency across JSON reload');
  } catch (error) {
    console.error(`FAIL Gloamward smoke journey: ${error.stack || error}`);
    process.exitCode = 1;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main();
