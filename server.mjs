import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.GLOAMWARD_DATA_DIR || path.join(ROOT, 'data');
const SAVE_PATH = path.join(DATA_DIR, 'campaign.json');
const PORT = Number(process.env.PORT || 3000);
const WIDTH = 1280;
const HEIGHT = 800;

const REGIONS = {
  emberfen: {
    id: 'emberfen', name: 'Emberfen Causeway', short: 'EMBERFEN',
    subtitle: 'The drowned road', palette: ['#4b4035', '#68513e', '#bf6036'],
    boss: 'The Cinder Bailiff', common: 'Cinderling', elite: 'Soot archer', gate: 'The Bell Gate'
  },
  gloamspire: {
    id: 'gloamspire', name: 'Gloamspire', short: 'GLOAMSPIRE',
    subtitle: 'A keep without dawn', palette: ['#353443', '#51465a', '#a45261'],
    boss: 'The Veilbound Regent', common: 'Veil wretch', elite: 'Grave cantor', gate: 'The Dusk Gate'
  },
  mosswake: {
    id: 'mosswake', name: 'Mosswake Vale', short: 'MOSSWAKE',
    subtitle: 'Where roots remember', palette: ['#39463a', '#526045', '#a8773e'],
    boss: 'The Root-Crowned', common: 'Mireling', elite: 'Briar bowman', gate: 'The Green Gate'
  }
};
const FACTIONS = {
  lantern: { id: 'lantern', name: 'Lantern Compact', color: '#e8b65d', motto: 'Hold the line. Keep one light.' },
  briar: { id: 'briar', name: 'Briar Throne', color: '#a7c47a', motto: 'Take back what the roots recall.' }
};
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml'
};

fs.mkdirSync(DATA_DIR, { recursive: true });
function blankDatabase() {
  return {
    version: 1,
    profiles: {},
    campaign: {
      totalVictories: 0,
      territories: Object.fromEntries(Object.keys(REGIONS).map(id => [id, { control: 'wild', influence: { lantern: 0, briar: 0 }, victories: 0 }]))
    }
  };
}
let db = blankDatabase();
try {
  const loaded = JSON.parse(fs.readFileSync(SAVE_PATH, 'utf8'));
  if (loaded?.version === 1 && loaded.profiles && loaded.campaign) {
    db = loaded;
    for (const id of Object.keys(REGIONS)) {
      db.campaign.territories[id] ||= { control: 'wild', influence: { lantern: 0, briar: 0 }, victories: 0 };
      db.campaign.territories[id].influence ||= { lantern: 0, briar: 0 };
    }
  }
} catch (error) {
  if (error.code !== 'ENOENT') console.warn('Could not read save file; starting a new campaign:', error.message);
}
function save() {
  const temp = `${SAVE_PATH}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(db, null, 2));
  fs.renameSync(temp, SAVE_PATH);
}
function cleanName(input) {
  return String(input || 'Wayfarer').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 20) || 'Wayfarer';
}
function cleanId(input) {
  const id = String(input || '');
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) throw new Error('Choose a valid character id.');
  return id;
}
function regionId(input) { return REGIONS[input] ? input : 'emberfen'; }
function tierNumber(input) { return Math.max(1, Math.min(25, Math.floor(Number(input) || 1))); }
function newProfile(id, name, faction) {
  return {
    id, name: cleanName(name), faction, level: 1, xp: 0, renown: 0, essence: 8,
    troops: { pikes: 4, archers: 1 }, loot: [], rewards: {},
    createdAt: new Date().toISOString(), lastTerritory: 'emberfen', lastTier: 1, x: 250, y: 420
  };
}

const rooms = new Map();
const roomKey = (territory, tier) => `${territory}:${tier}`;
function makeEnemy(type, x, y, tier, region) {
  const isBoss = type === 'boss';
  const isElite = type === 'elite';
  const maxHp = isBoss ? 280 + tier * 110 : isElite ? 58 + tier * 10 : 36 + tier * 7;
  return {
    id: randomUUID(), type, name: isBoss ? region.boss : isElite ? region.elite : region.common,
    x: Math.round(x), y: Math.round(y), hp: maxHp, maxHp,
    speed: isBoss ? 17 + tier : isElite ? 23 + tier : 28 + tier,
    attackAt: 0, radius: isBoss ? 34 : isElite ? 16 : 14
  };
}
function addWave(room, wave) {
  room.wave = wave;
  const region = REGIONS[room.territory];
  const count = wave === 1 ? 5 + Math.floor(room.tier / 3) : 4 + Math.floor(room.tier / 2);
  room.waveCount = count;
  room.enemies = [];
  for (let i = 0; i < count; i++) {
    const elite = i === count - 1 || (i % 4 === 3);
    const x = 665 + ((i * 137 + room.tier * 53 + wave * 79) % 435);
    const y = 200 + ((i * 89 + room.tier * 31 + wave * 47) % 405);
    room.enemies.push(makeEnemy(elite ? 'elite' : 'grunt', x, y, room.tier, region));
  }
  room.phase = 'assault';
}
function newRoom(territory, tier) {
  const room = {
    id: roomKey(territory, tier), territory, tier,
    phase: 'assault', wave: 1, waveCount: 5, enemies: [], participants: {},
    kills: 0, createdAt: Date.now(), lastTick: Date.now(), lastVictory: null,
    nextResetAt: 0, gateProgress: 0
  };
  addWave(room, 1);
  return room;
}
function getRoom(territory, tier) {
  const key = roomKey(territory, tier);
  if (!rooms.has(key)) rooms.set(key, newRoom(territory, tier));
  const room = rooms.get(key);
  if (room.phase === 'victory' && Date.now() > room.nextResetAt) {
    room.kills = 0;
    room.gateProgress = 0;
    for (const part of Object.values(room.participants)) part.damage = 0;
    addWave(room, 1);
  }
  return room;
}
function participant(room, profile) {
  let part = room.participants[profile.id];
  if (!part) {
    part = room.participants[profile.id] = {
      id: profile.id, name: profile.name, faction: profile.faction,
      x: profile.x || 250, y: profile.y || 420, hp: 100, maxHp: 100,
      order: 'rally', troops: { ...profile.troops }, lastSeen: Date.now(),
      downAt: 0, lastAttack: 0, lastAbility: 0, damage: 0
    };
  }
  part.name = profile.name;
  part.faction = profile.faction;
  part.troops = { ...profile.troops };
  part.lastSeen = Date.now();
  return part;
}
function territoryLeader(data) {
  const { lantern, briar } = data.influence;
  if (lantern === briar) return lantern ? 'contested' : 'wild';
  return lantern > briar ? 'lantern' : 'briar';
}
function addXp(profile, amount) {
  profile.xp += amount;
  while (profile.xp >= profile.level * 120) {
    profile.xp -= profile.level * 120;
    profile.level++;
    profile.renown += 1;
  }
}
function grantVictory(room) {
  const id = randomUUID();
  const region = REGIONS[room.territory];
  const campaignTerritory = db.campaign.territories[room.territory];
  const contributors = Object.values(room.participants).filter(part => Date.now() - part.lastSeen < 15000);
  const factionDamage = { lantern: 0, briar: 0 };
  for (const part of contributors) {
    const profile = db.profiles[part.id];
    if (!profile) continue;
    factionDamage[profile.faction] += part.damage || 0;
    const xp = 70 + room.tier * 18;
    const essence = 3 + Math.floor(room.tier / 2);
    const loot = room.tier >= 4 ? 'Warden sigil' : room.territory === 'mosswake' ? 'Rootglass shard' : room.territory === 'gloamspire' ? 'Veil iron' : 'Cinder coin';
    if (!profile.rewards[id]) {
      addXp(profile, xp);
      profile.essence += essence;
      profile.loot.push({ name: loot, territory: room.territory, tier: room.tier, victoryId: id });
      profile.rewards[id] = { xp, essence, loot, awardedAt: new Date().toISOString() };
    }
  }
  const highestEffort = Math.max(factionDamage.lantern, factionDamage.briar);
  if (highestEffort > 0) {
    const leadingBanners = Object.keys(factionDamage).filter(faction => Math.abs(factionDamage[faction] - highestEffort) < 0.01);
    for (const faction of leadingBanners) campaignTerritory.influence[faction] += room.tier + 1;
    const rivalTrace = Math.floor(room.tier / 3);
    for (const faction of Object.keys(factionDamage)) {
      if (factionDamage[faction] > 0 && !leadingBanners.includes(faction)) campaignTerritory.influence[faction] += rivalTrace;
    }
  }
  campaignTerritory.victories++;
  campaignTerritory.control = territoryLeader(campaignTerritory);
  db.campaign.totalVictories++;
  const event = {
    id, territory: room.territory, territoryName: region.name, boss: region.boss,
    tier: room.tier, at: new Date().toISOString(), contributors: contributors.map(p => ({ id: p.id, name: p.name, faction: p.faction })),
    control: campaignTerritory.control
  };
  room.lastVictory = event;
  room.phase = 'victory';
  room.gateProgress = 1;
  room.nextResetAt = Date.now() + 13000;
  save();
}
function killEnemy(room, enemy) {
  if (!room.enemies.includes(enemy)) return;
  room.enemies = room.enemies.filter(item => item.id !== enemy.id);
  room.kills++;
  if (enemy.type === 'boss') {
    grantVictory(room);
    return;
  }
  if (room.enemies.length === 0) {
    if (room.wave === 1) addWave(room, 2);
    else {
      const region = REGIONS[room.territory];
      const boss = makeEnemy('boss', 1000, 409, room.tier, region);
      room.enemies = [boss];
      room.phase = 'boss';
    }
  }
}
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function updateProgress(room) {
  if (room.phase === 'boss') {
    const boss = room.enemies.find(enemy => enemy.type === 'boss');
    room.gateProgress = boss ? 0.72 + 0.28 * (1 - boss.hp / boss.maxHp) : 1;
  } else if (room.phase === 'assault') {
    const base = room.wave === 1 ? 0 : 0.34;
    const span = room.wave === 1 ? 0.34 : 0.38;
    const killedThisWave = room.waveCount - room.enemies.length;
    room.gateProgress = Math.min(0.72, base + span * killedThisWave / room.waveCount);
  }
}
function factionDamageView(room) {
  const scores = { lantern: 0, briar: 0 };
  for (const part of Object.values(room.participants)) {
    if (Date.now() - part.lastSeen < 15000) scores[part.faction] += part.damage || 0;
  }
  if (scores.lantern === scores.briar) return { scores, leader: 'even' };
  return { scores, leader: scores.lantern > scores.briar ? 'lantern' : 'briar' };
}
function tickRoom(room, now) {
  if (room.phase === 'victory') return;
  const dt = Math.min(0.5, Math.max(0.02, (now - room.lastTick) / 1000));
  room.lastTick = now;
  for (const [id, part] of Object.entries(room.participants)) {
    if (now - part.lastSeen > 45000) { delete room.participants[id]; continue; }
    if (part.hp <= 0 && now - part.downAt > 1700) {
      part.hp = part.maxHp;
      part.x = 250;
      part.y = 420;
    }
  }
  const alive = Object.values(room.participants).filter(part => part.hp > 0 && now - part.lastSeen < 15000);
  if (!alive.length) { updateProgress(room); return; }
  const attacks = [];
  for (const enemy of [...room.enemies]) {
    const targets = alive.sort((a, b) => distance(a, enemy) - distance(b, enemy));
    const target = targets[0];
    if (!target) continue;
    const d = distance(enemy, target);
    const reach = enemy.type === 'boss' ? 74 : 36;
    if (d > reach) {
      const step = Math.min(d - reach, enemy.speed * dt);
      enemy.x += (target.x - enemy.x) / d * step;
      enemy.y += (target.y - enemy.y) / d * step;
    } else if (now - enemy.attackAt > (enemy.type === 'boss' ? 1100 : 1450)) {
      enemy.attackAt = now;
      attacks.push({ enemy, target });
    }
    let troopDamage = 0;
    const troopContributions = [];
    for (const part of alive) {
      const range = part.order === 'charge' ? 190 : part.order === 'hold' ? 74 : 112;
      if (distance(part, enemy) <= range) {
        const contribution = Math.max(0, part.troops.pikes || 0) * (part.order === 'charge' ? 3.1 : 1.5) * dt
          + Math.max(0, part.troops.archers || 0) * 2.0 * dt;
        troopDamage += contribution;
        if (contribution > 0) troopContributions.push({ part, contribution });
      }
    }
    if (troopDamage > 0) {
      const applied = Math.min(Math.max(0, enemy.hp), troopDamage);
      for (const { part, contribution } of troopContributions) part.damage += applied * contribution / troopDamage;
      enemy.hp -= troopDamage;
      if (enemy.type === 'boss') updateProgress(room);
      if (enemy.hp <= 0) killEnemy(room, enemy);
    }
  }
  for (const { enemy, target } of attacks) {
    if (target.hp <= 0) continue;
    target.hp = Math.max(0, target.hp - (enemy.type === 'boss' ? 16 + room.tier : 9 + room.tier));
    if (target.hp === 0) target.downAt = now;
  }
  updateProgress(room);
}
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) tickRoom(room, now);
}, 200).unref();

function serializeRoom(room) {
  return {
    id: room.id, territory: room.territory, tier: room.tier,
    phase: room.phase, wave: room.wave, kills: room.kills,
    gateProgress: room.gateProgress,
    factionDamage: factionDamageView(room),
    enemies: room.enemies.map(({ id, type, name, x, y, hp, maxHp, radius }) => ({ id, type, name, x, y, hp: Math.max(0, hp), maxHp, radius })),
    participants: Object.values(room.participants).filter(p => Date.now() - p.lastSeen < 15000).map(({ id, name, faction, x, y, hp, maxHp, order, troops }) => ({ id, name, faction, x, y, hp, maxHp, order, troops })),
    lastVictory: room.lastVictory
  };
}
function campaignView() {
  return {
    totalVictories: db.campaign.totalVictories,
    territories: Object.fromEntries(Object.entries(REGIONS).map(([id, region]) => [id, {
      ...region, ...db.campaign.territories[id], influence: { ...db.campaign.territories[id].influence }
    }]))
  };
}
function stateFor(playerId, territory, tier) {
  const room = getRoom(territory, tier);
  const profile = playerId ? db.profiles[playerId] : null;
  if (profile) participant(room, profile);
  return { room: serializeRoom(room), profile, campaign: campaignView(), regions: REGIONS, factions: FACTIONS };
}
async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20000) throw new Error('Request too large.');
  }
  return body ? JSON.parse(body) : {};
}
function json(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(value));
}
function getProfile(id) {
  const valid = cleanId(id);
  return db.profiles[valid] || null;
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/state') {
    let profileId = '';
    try { profileId = url.searchParams.get('playerId') ? cleanId(url.searchParams.get('playerId')) : ''; } catch {}
    const territory = regionId(url.searchParams.get('territory'));
    const tier = tierNumber(url.searchParams.get('tier'));
    return json(res, 200, stateFor(profileId, territory, tier));
  }
  if (req.method === 'POST' && url.pathname === '/api/join') {
    const body = await readBody(req);
    const id = cleanId(body.playerId);
    const faction = FACTIONS[body.faction] ? body.faction : 'lantern';
    const territory = regionId(body.territory);
    const tier = tierNumber(body.tier);
    let profile = db.profiles[id];
    if (!profile) {
      profile = db.profiles[id] = newProfile(id, body.name, faction);
      save();
    }
    profile.lastTerritory = territory;
    profile.lastTier = tier;
    const room = getRoom(territory, tier);
    participant(room, profile);
    save();
    return json(res, 200, stateFor(id, territory, tier));
  }
  if (req.method === 'POST' && url.pathname === '/api/action') {
    const body = await readBody(req);
    const id = cleanId(body.playerId);
    const profile = getProfile(id);
    if (!profile) return json(res, 404, { error: 'Character not found. Choose a banner first.' });
    const territory = regionId(body.territory);
    const tier = tierNumber(body.tier);
    const room = getRoom(territory, tier);
    const part = room.participants[id];
    if (!part) return json(res, 409, { error: 'Join this siege before acting.' });
    part.lastSeen = Date.now();
    if (body.type === 'move') {
      part.x = Math.max(58, Math.min(WIDTH - 70, Number(body.x) || part.x));
      part.y = Math.max(150, Math.min(HEIGHT - 76, Number(body.y) || part.y));
      profile.x = part.x; profile.y = part.y;
      if (Date.now() - (profile._savedAt || 0) > 6000) { profile._savedAt = Date.now(); save(); }
    } else if (body.type === 'attack' || body.type === 'ability') {
      const now = Date.now();
      const isAbility = body.type === 'ability';
      if (isAbility ? now - part.lastAbility < 10000 : now - part.lastAttack < 330) {
        return json(res, 200, { ok: true, cooldown: true });
      }
      if (isAbility) part.lastAbility = now; else part.lastAttack = now;
      const aim = { x: Number(body.aimX) || part.x, y: Number(body.aimY) || part.y };
      const range = isAbility ? 245 : 158;
      const candidates = room.enemies.map(enemy => ({ enemy, dist: distance(part, enemy), aim: distance(aim, enemy) }))
        .filter(item => item.dist <= range && (isAbility || item.aim <= 100))
        .sort((a, b) => isAbility ? a.dist - b.dist : a.aim - b.aim);
      const hits = isAbility ? candidates.filter(item => item.dist <= range) : candidates.slice(0, 1);
      for (const { enemy } of hits) {
        const amount = isAbility ? 46 + profile.level * 4 : 25 + profile.level * 3;
        part.damage += Math.min(Math.max(0, enemy.hp), amount);
        enemy.hp -= amount;
        if (enemy.type === 'boss') updateProgress(room);
        if (enemy.hp <= 0) killEnemy(room, enemy);
      }
    } else if (body.type === 'command') {
      if (!['rally', 'hold', 'charge'].includes(body.order)) return json(res, 400, { error: 'Unknown troop order.' });
      part.order = body.order;
      profile.order = body.order;
      save();
    } else if (body.type === 'recruit') {
      if (profile.essence < 6) return json(res, 400, { error: 'The quartermaster needs 6 essence.' });
      profile.essence -= 6;
      profile.troops.pikes = Math.min(20, profile.troops.pikes + 2);
      part.troops = { ...profile.troops };
      save();
    } else if (body.type === 'claim') {
      // Rewards are granted at the siege's victory transition. This route is a
      // safe, idempotent acknowledgement for clients that retry after a reload.
      const reward = profile.rewards[String(body.victoryId || '')];
      if (!reward) return json(res, 404, { error: 'No saved reward for that victory.' });
      return json(res, 200, { ok: true, alreadyAwarded: true, reward, profile });
    }
    return json(res, 200, { ok: true, room: serializeRoom(room), profile });
  }
  return json(res, 404, { error: 'No such API route.' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
    const requested = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const filePath = path.resolve(PUBLIC, `.${requested}`);
    if (!filePath.startsWith(`${PUBLIC}${path.sep}`)) return json(res, 403, { error: 'Forbidden.' });
    fs.readFile(filePath, (error, content) => {
      if (error) return json(res, 404, { error: 'File not found.' });
      res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : content);
    });
  } catch (error) {
    const status = error instanceof SyntaxError ? 400 : 500;
    json(res, status, { error: error.message || 'Request failed.' });
  }
});
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Gloamward: Last Bell listening on http://localhost:${PORT}`);
  console.log(`Campaign save: ${SAVE_PATH}`);
});

