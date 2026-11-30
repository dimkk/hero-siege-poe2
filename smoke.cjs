const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function freePort() {
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return port;
}

async function main() {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloamward-smoke-'));
  const players = [
    { id: 'smoke-alpha', token: crypto.randomUUID(), faction: 'ember' },
    { id: 'smoke-beta', token: crypto.randomUUID(), faction: 'veil' }
  ];
  let child;
  const url = 'http://127.0.0.1:' + port;
  const launch = async () => {
    child = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
      cwd: __dirname, env: { ...process.env, PORT: String(port), DATA_DIR: dataDir }, stdio: 'ignore'
    });
    for (let i = 0; i < 80; i++) {
      if (child.exitCode !== null) throw new Error('Server exited before becoming ready.');
      try { if ((await fetch(url + '/api/health')).ok) return; } catch (_) { /* startup race */ }
      await wait(75);
    }
    throw new Error('Server did not become ready.');
  };
  const getState = async player => {
    const response = await fetch(url + '/api/state?playerId=' + player.id, { headers: { 'X-Gloamward-Session': player.token } });
    assert.equal(response.status, 200, 'session can load its character');
    return response.json();
  };
  const action = async (player, type, extra = {}) => {
    const response = await fetch(url + '/api/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: player.id, sessionToken: player.token, type, ...extra })
    });
    const payload = await response.json();
    if (!response.ok && payload.error !== 'Recovering.' && payload.error !== 'Your blade is still turning.') throw new Error(payload.error);
    return payload;
  };
  try {
    await launch();
    for (const player of players) await action(player, 'choose', { faction: player.faction });
    await action(players[0], 'move', { x: 530, y: 300 });
    await action(players[1], 'move', { x: 490, y: 345 });
    let shared = await getState(players[0]);
    assert.equal(shared.players.length, 2, 'both browser sessions are present in one live front');
    const startingRun = shared.campaign.battle.runId;
    let turn = 0;
    const deadline = Date.now() + 28000;
    while (Date.now() < deadline) {
      const player = players[turn++ % players.length];
      const result = await action(player, 'attack');
      shared = result.campaign ? result : await getState(players[0]);
      if (shared.campaign.battle.phase === 'victory') break;
      await wait(275);
    }
    assert.equal(shared.campaign.battle.runId, startingRun);
    assert.equal(shared.campaign.battle.phase, 'victory', 'the two players can finish the siege and defeat its boss');
    assert.ok(shared.campaign.territories.cinder.sieges >= 1, 'the victory changes territory control');
    for (const player of players) {
      const state = await getState(player);
      assert.ok(state.self.pendingRewards.some(reward => reward.runId === startingRun), 'each contributor receives a pending claim');
      await action(player, 'claim', { runId: startingRun });
    }
    let alpha = await getState(players[0]);
    assert.ok(alpha.self.xp > 0 && alpha.self.loot.some(item => item.runId === startingRun), 'the claim grants persisted renown and loot');
    const xpBeforeDuplicate = alpha.self.xp;
    const duplicate = await action(players[0], 'claim', { runId: startingRun });
    assert.equal(duplicate.duplicate, true, 'replaying a reward order is harmless');
    alpha = await getState(players[0]);
    assert.equal(alpha.self.xp, xpBeforeDuplicate, 'a duplicate claim cannot add more renown');
    await action(players[0], 'select', { territoryId: 'fen' });
    await action(players[0], 'next');
    const progressed = await getState(players[0]);
    assert.equal(progressed.campaign.battle.territoryId, 'fen', 'players can carry the campaign to another battlefield');
    assert.ok(progressed.campaign.depth >= 2, 'the next sortie increases repeatable depth');
    const wrongSession = await fetch(url + '/api/state?playerId=' + players[0].id, { headers: { 'X-Gloamward-Session': crypto.randomUUID() } });
    assert.equal(wrongSession.status, 401, 'public player IDs alone do not authorize a session');
    assert.ok(!JSON.stringify(progressed).includes(players[0].token), 'session credentials are never returned in public state');
    await new Promise(resolve => { child.once('exit', resolve); child.kill('SIGTERM'); });
    await launch();
    const restored = await getState(players[0]);
    assert.equal(restored.campaign.battle.territoryId, 'fen', 'campaign state survives a server restart');
    assert.ok(restored.self.xp >= xpBeforeDuplicate && restored.self.loot.some(item => item.runId === startingRun), 'character progression survives a server restart');
    console.log('Gloamward smoke passed: two players, shared victory, faction territory, idempotent rewards, depth progression, session boundary, and restart persistence.');
  } finally {
    if (child && child.exitCode === null) { child.kill('SIGTERM'); await wait(100); }
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
