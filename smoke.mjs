import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const root = path.dirname(new URL(import.meta.url).pathname);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloamward-smoke-'));
const ids = [randomUUID(), randomUUID()];
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
let child;

async function freePort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const value = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return value;
}
function launch() {
  child = spawn(process.execPath, ['server.mjs'], {
    cwd: root, env: { ...process.env, PORT: String(port), GLOAMWARD_DATA_DIR: dataDir },
    stdio: ['ignore', 'ignore', 'inherit']
  });
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([once(child, 'exit'), delay(2000)]);
  if (child.exitCode === null) child.kill('SIGKILL');
}
async function request(route, options = {}) {
  const response = await fetch(`${base}${route}`, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json();
  assert.equal(response.ok, true, `${route}: ${data.error || response.status}`);
  return data;
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error(`server exited (${child.exitCode})`);
    try { await fetch(`${base}/`); return; } catch { await delay(100); }
  }
  throw new Error('server did not start in time');
}
async function getState(id) {
  const query = new URLSearchParams({ playerId: id, territory: 'emberfen', tier: '1' });
  return request(`/api/state?${query}`);
}
async function postAction(id, type, fields = {}) {
  return request('/api/action', { method: 'POST', body: JSON.stringify({ playerId: id, territory: 'emberfen', tier: 1, type, ...fields }) });
}

try {
  launch();
  await waitForServer();
  const a = await request('/api/join', { method: 'POST', body: JSON.stringify({ playerId: ids[0], name: 'Mara', faction: 'lantern', territory: 'emberfen', tier: 1 }) });
  const b = await request('/api/join', { method: 'POST', body: JSON.stringify({ playerId: ids[1], name: 'Thorn', faction: 'briar', territory: 'emberfen', tier: 1 }) });
  assert.equal(b.room.participants.length, 2, 'both characters should occupy the same live room');

  await postAction(ids[1], 'command', { order: 'charge' });
  const recruited = await postAction(ids[0], 'recruit');
  assert.equal(recruited.profile.troops.pikes, 6, 'recruit action should persist two pikes');
  assert.equal(recruited.profile.essence, 2, 'recruit should spend six essence');

  let state = await getState(ids[0]);
  const startedAt = Date.now();
  while (state.room.phase !== 'victory' && Date.now() - startedAt < 45000) {
    const enemies = state.room.enemies;
    if (enemies.length) {
      const enemy = enemies.slice().sort((x, y) => Math.hypot(x.x - 790, x.y - 400) - Math.hypot(y.x - 790, y.y - 400))[0];
      const x = Math.max(65, Math.min(1130, enemy.x - 54));
      const y = Math.max(155, Math.min(700, enemy.y));
      await Promise.all(ids.map(id => postAction(id, 'move', { x, y })));
      await Promise.all(ids.map(id => postAction(id, 'attack', { aimX: enemy.x, aimY: enemy.y })));
    }
    await delay(355);
    state = await getState(ids[0]);
  }
  assert.equal(state.room.phase, 'victory', 'two players should be able to defeat the siege boss');
  const victoryId = state.room.lastVictory.id;
  const rewardBefore = state.profile.rewards[victoryId];
  assert.ok(rewardBefore && rewardBefore.xp > 0, 'victory should grant saved XP');
  assert.ok(state.campaign.territories.emberfen.victories > 0, 'victory should advance territory campaign state');
  const savedInfluence = { ...state.campaign.territories.emberfen.influence };
  assert.ok(savedInfluence.lantern + savedInfluence.briar > 0, 'siege effort should move at least one faction influence');
  const xpBeforeRetry = state.profile.xp;
  const firstAck = await postAction(ids[0], 'claim', { victoryId });
  const secondAck = await postAction(ids[0], 'claim', { victoryId });
  assert.equal(firstAck.alreadyAwarded, true);
  assert.equal(secondAck.alreadyAwarded, true);
  assert.equal(secondAck.profile.xp, xpBeforeRetry, 'duplicate acknowledgement must not repeat XP');

  const savedXp = state.profile.xp;
  await stop();
  launch();
  await waitForServer();
  const restored = await getState(ids[0]);
  assert.equal(restored.profile.xp, savedXp, 'character XP should survive a process restart');
  assert.equal(restored.profile.troops.pikes, 6, 'recruited troop progress should survive a process restart');
  assert.deepEqual(restored.campaign.territories.emberfen.influence, savedInfluence, 'territory influence should survive a process restart');
  console.log('Smoke passed: 2 players shared a siege, recruited/commanded troops, defeated the boss, received one reward, and restored character/campaign saves after restart.');
} finally {
  await stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
