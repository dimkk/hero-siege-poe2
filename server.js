const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'gloamward.json');
const PUBLIC = path.join(__dirname, 'public');
const FRONTIER = {
  cinder: { name: 'Cinderfall March', epithet: 'The briar road burns again', colors: ['#281b20', '#b95435', '#ffb45d'], enemy: 'The Ashen Regent' },
  fen: { name: 'Mourning Fen', epithet: 'The bells ring beneath the water', colors: ['#122a2b', '#3f8f83', '#8fe0c6'], enemy: 'The Drowned Cantor' },
  meridian: { name: 'Pale Meridian', epithet: 'Noon has forgotten the sun', colors: ['#29242b', '#aa8c63', '#f2dc9c'], enemy: 'The Glass Hierophant' }
};
const FACTIONS = ['ember', 'veil'];
const TYPES = {
  husk: { name: 'Briar husk', hp: 47, damage: 7, speed: 38, hue: '#b5b666', reward: 8 },
  stitcher: { name: 'Mire stitcher', hp: 58, damage: 9, speed: 30, hue: '#78c8bb', reward: 10 },
  wraith: { name: 'Bell wraith', hp: 70, damage: 11, speed: 52, hue: '#bb9cff', reward: 12 },
  marshal: { name: 'The Ashen Regent', hp: 270, damage: 15, speed: 22, hue: '#ff8c59', reward: 0 },
  cantor: { name: 'The Drowned Cantor', hp: 300, damage: 14, speed: 25, hue: '#78ded0', reward: 0 },
  hierophant: { name: 'The Glass Hierophant', hp: 320, damage: 14, speed: 22, hue: '#f1d58f', reward: 0 }
};

function makeFreshState() {
  const state = {
    version: 1, idCounter: 1, lastTick: Date.now(),
    campaign: {
      depth: 1, selectedTerritoryId: 'cinder', territories: {
        cinder: { owner: 'veil', sieges: 0 }, fen: { owner: 'ember', sieges: 0 }, meridian: { owner: 'veil', sieges: 0 }
      }, battle: null, ledger: {}
    }, characters: {}
  };
  state.campaign.battle = makeBattle(state, 'cinder', 1);
  return state;
}

function makeBattle(state, territoryId, depth) {
  const runId = 'siege-' + depth + '-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
  const battle = { runId, territoryId, depth, phase: 'active', wave: 1, enemies: [], contributors: {}, factionDamage: { ember: 0, veil: 0 }, startedAt: Date.now(), finishedAt: null, winner: null, nextArmyAt: Date.now() + 1700, message: 'The front is yours. Hold the line.' };
  spawnWave(state, battle, 1);
  return battle;
}

function spawnWave(state, battle, wave) {
  battle.wave = wave;
  const depth = battle.depth;
  const enemy = (type, x, y, hpScale) => {
    const base = TYPES[type];
    const hp = Math.round(base.hp * hpScale + Math.max(0, depth - 1) * (type === 'marshal' || type === 'cantor' || type === 'hierophant' ? 34 : 8));
    return { id: 'foe-' + state.idCounter++, type, x, y, hp, maxHp: hp, attackAt: Date.now() + 500 + Math.random() * 400, bornAt: Date.now(), dead: false };
  };
  if (wave === 1) {
    battle.enemies = [enemy('husk', 680, 250, 1), enemy('husk', 760, 365, 1), enemy('husk', 860, 310, 1)];
    battle.message = 'Briar husks spill through the breach.';
  } else if (wave === 2) {
    battle.enemies = [enemy('stitcher', 710, 235, 1), enemy('stitcher', 795, 385, 1), enemy('husk', 900, 305, 1.15)];
    battle.message = 'The fen-born line is joining the siege.';
  } else {
    const boss = battle.territoryId === 'cinder' ? 'marshal' : battle.territoryId === 'fen' ? 'cantor' : 'hierophant';
    battle.enemies = [enemy('wraith', 695, 235, 1), enemy('wraith', 760, 395, 1), enemy(boss, 865, 312, 1)];
    battle.message = FRONTIER[battle.territoryId].enemy + ' has entered the field.';
  }
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, DATA_FILE);
}

let state;
try {
  state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (!state.campaign || !state.characters || !state.campaign.battle) throw new Error('incomplete save');
  state.lastTick = Date.now();
} catch (_) {
  state = makeFreshState();
  save();
}

function normalizeId(value) {
  const id = String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return id || crypto.randomUUID();
}

function playerFor(id, name, secret) {
  if (typeof secret !== 'string' || secret.length < 24 || secret.length > 128) throw new Error('missing session credential');
  const sessionHash = crypto.createHash('sha256').update(secret).digest('hex');
  let player = state.characters[id];
  if (player && player.sessionHash) {
    const prior = Buffer.from(player.sessionHash, 'hex');
    const incoming = Buffer.from(sessionHash, 'hex');
    if (prior.length !== incoming.length || !crypto.timingSafeEqual(prior, incoming)) throw new Error('session credential rejected');
  }
  if (!player) {
    const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(-3).toUpperCase() || '01';
    player = state.characters[id] = {
      id, sessionHash, name: 'Warden ' + suffix, faction: null, xp: 0, level: 1, coins: 80,
      hp: 100, potions: 3, units: 2, stance: 'advance', kills: 0, downs: 0,
      x: 210 + Object.keys(state.characters).length * 22, y: 360, lastSeen: Date.now(),
      attackAt: 0, cleaveAt: 0, armyAt: Date.now() + 1200, rewardRuns: [], loot: []
    };
  }
  if (name && !player.customName) {
    player.name = String(name).replace(/[^a-zA-Z0-9 '-]/g, '').trim().slice(0, 18) || player.name;
    player.customName = true;
  }
  player.lastSeen = Date.now();
  return player;
}

function onlinePlayers(now = Date.now()) {
  return Object.values(state.characters).filter(p => now - p.lastSeen < 24000);
}

function publicState(player) {
  const battle = state.campaign.battle;
  const { sessionHash, ...character } = player;
  const pendingRewards = Object.values(state.campaign.ledger)
    .filter(record => record.contributors[player.id] && !player.rewardRuns.includes(record.runId))
    .sort((a, b) => a.finishedAt - b.finishedAt)
    .map(record => ({ runId: record.runId, depth: record.depth, territoryId: record.territoryId, winner: record.winner }));
  return {
    campaign: {
      depth: state.campaign.depth, selectedTerritoryId: state.campaign.selectedTerritoryId,
      territories: state.campaign.territories, battle: {
        runId: battle.runId, territoryId: battle.territoryId, depth: battle.depth, phase: battle.phase,
        wave: battle.wave, enemies: battle.enemies, contributors: battle.contributors,
        factionDamage: battle.factionDamage, startedAt: battle.startedAt, finishedAt: battle.finishedAt,
        winner: battle.winner, message: battle.message
      }
    },
    players: onlinePlayers().map(p => ({ id: p.id, name: p.name, faction: p.faction, level: p.level, hp: p.hp, units: p.units, stance: p.stance, x: p.x, y: p.y, lastSeen: p.lastSeen })),
    self: { ...character, pendingRewards }
  };
}

function refreshLevels(player) {
  player.level = 1 + Math.floor(Math.sqrt(Math.max(0, player.xp) / 100));
}

function liveEnemies() { return state.campaign.battle.enemies.filter(e => !e.dead && e.hp > 0); }

function rewardFor(player, battleInfo) {
  if (player.rewardRuns.includes(battleInfo.runId)) return { duplicate: true, runId: battleInfo.runId };
  if (!battleInfo.contributors[player.id]) return { error: 'Take part in the siege before claiming its spoils.' };
  const depth = battleInfo.depth;
  const territory = FRONTIER[battleInfo.territoryId];
  const relics = [
    ['Cinderglass Signet', 'rare', '✧'], ['Mirebell Charm', 'uncommon', '◌'],
    ['Sunken Oathsteel', 'rare', '⌁'], ['Crown of Small Ashes', 'epic', '♢'],
    ['Pilgrim’s Last Spark', 'uncommon', '✦']
  ];
  const choice = relics[(depth + territory.name.length) % relics.length];
  const item = { name: choice[0], rarity: choice[1], sigil: choice[2], from: territory.name, runId: battleInfo.runId };
  player.xp += 88 + depth * 16;
  player.coins += 34 + depth * 6;
  player.potions = Math.min(5, player.potions + 1);
  player.loot.unshift(item);
  player.loot = player.loot.slice(0, 12);
  player.rewardRuns.push(battleInfo.runId);
  refreshLevels(player);
  return { duplicate: false, runId: battleInfo.runId, item, xp: 88 + depth * 16, coins: 34 + depth * 6 };
}

function finishBattle() {
  const battle = state.campaign.battle;
  if (battle.phase !== 'active' || liveEnemies().length) return;
  battle.phase = 'victory';
  battle.finishedAt = Date.now();
  const ember = battle.factionDamage.ember;
  const veil = battle.factionDamage.veil;
  battle.winner = ember >= veil ? 'ember' : 'veil';
  battle.message = FRONTIER[battle.territoryId].name + ' answers to the ' + (battle.winner === 'ember' ? 'Ember Synod' : 'Veilborn') + '.';
  const territory = state.campaign.territories[battle.territoryId];
  territory.owner = battle.winner;
  territory.sieges++;
  state.campaign.depth = Math.max(state.campaign.depth, battle.depth + 1);
  state.campaign.ledger[battle.runId] = {
    runId: battle.runId, depth: battle.depth, territoryId: battle.territoryId,
    contributors: { ...battle.contributors }, winner: battle.winner, finishedAt: battle.finishedAt
  };
}

function maybeAdvanceWave() {
  const battle = state.campaign.battle;
  if (battle.phase !== 'active' || liveEnemies().length) return;
  if (battle.wave < 3) {
    spawnWave(state, battle, battle.wave + 1);
  } else {
    finishBattle();
  }
}

function tick(now = Date.now()) {
  const battle = state.campaign.battle;
  const dt = Math.min(1.25, Math.max(0, (now - state.lastTick) / 1000));
  state.lastTick = now;
  if (battle.phase === 'active' && dt > 0) {
    const players = onlinePlayers(now);
    for (const enemy of liveEnemies()) {
      let target = null;
      for (const p of players) {
        const d = Math.hypot(p.x - enemy.x, p.y - enemy.y);
        if (!target || d < target.d) target = { p, d };
      }
      const kind = TYPES[enemy.type];
      const reach = enemy.type === 'marshal' || enemy.type === 'cantor' || enemy.type === 'hierophant' ? 78 : 52;
      if (target && target.d > reach) {
        const speed = kind.speed * dt;
        enemy.x += (target.p.x - enemy.x) / target.d * speed;
        enemy.y += (target.p.y - enemy.y) / target.d * speed;
      } else if (target && now >= enemy.attackAt) {
        const guard = target.p.stance === 'guard' ? 0.58 : 1;
        const ward = target.p.faction === 'veil' ? 0.88 : 1;
        target.p.hp -= Math.max(3, Math.round(kind.damage * guard * ward));
        enemy.attackAt = now + (enemy.type === 'marshal' || enemy.type === 'cantor' || enemy.type === 'hierophant' ? 1050 : 1450);
        if (target.p.hp <= 0) {
          target.p.hp = 100;
          target.p.downs++;
          target.p.x = Math.max(150, target.p.x - 52);
        }
      }
    }
    for (const p of players) {
      if (p.faction && p.stance === 'advance' && p.units > 0 && now >= p.armyAt && liveEnemies().length) {
        const foe = liveEnemies().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
        const damage = p.units * 3 + p.level;
        foe.hp -= damage;
        p.armyAt = now + 1850;
        recordDamage(p, damage);
        if (foe.hp <= 0) killEnemy(foe, p);
      }
    }
    maybeAdvanceWave();
  }
}

function recordDamage(player, damage) {
  const battle = state.campaign.battle;
  battle.contributors[player.id] = (battle.contributors[player.id] || 0) + damage;
  if (player.faction) battle.factionDamage[player.faction] += damage;
}

function killEnemy(enemy, player) {
  enemy.hp = 0;
  enemy.dead = true;
  if (!player) return;
  player.kills++;
  if (TYPES[enemy.type].reward) {
    player.xp += TYPES[enemy.type].reward;
    refreshLevels(player);
  }
}

function act(player, body) {
  const action = body && body.type;
  const battle = state.campaign.battle;
  if (action === 'choose') {
    if (!FACTIONS.includes(body.faction)) return { error: 'Choose one of the two standards.' };
    player.faction = body.faction;
    return { ok: true };
  }
  if (action === 'select') {
    if (!FRONTIER[body.territoryId]) return { error: 'That frontier is not on the map.' };
    state.campaign.selectedTerritoryId = body.territoryId;
    return { ok: true };
  }
  if (action === 'claim') {
    const ledger = state.campaign.ledger[String(body.runId || '')];
    if (!ledger) return { error: 'Those spoils have already left the field.' };
    return rewardFor(player, ledger);
  }
  if (action === 'next') {
    if (battle.phase !== 'victory') return { error: 'The current siege must be won before another can begin.' };
    if (!player.faction) return { error: 'Choose a faction before the next sortie.' };
    state.campaign.battle = makeBattle(state, state.campaign.selectedTerritoryId, state.campaign.depth);
    return { ok: true };
  }
  if (!player.faction) return { error: 'Choose a faction to take the field.' };
  if (battle.phase !== 'active') return { error: 'The siege has ended. Collect your spoils or begin the next sortie.' };
  if (action === 'move') {
    const x = Number(body.x), y = Number(body.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { error: 'Move to a point on the battlefield.' };
    player.x = Math.min(570, Math.max(70, x));
    player.y = Math.min(535, Math.max(90, y));
    return { ok: true };
  }
  if (action === 'recruit') {
    if (player.units >= 8) return { error: 'Your warband is already at full strength.' };
    if (player.coins < 22) return { error: 'You need 22 crowns to recruit a shieldbearer.' };
    player.coins -= 22;
    player.units++;
    return { ok: true, message: 'A shieldbearer joins your warband.' };
  }
  if (action === 'command') {
    player.stance = player.stance === 'advance' ? 'guard' : 'advance';
    return { ok: true, stance: player.stance };
  }
  if (action === 'potion') {
    if (!player.potions) return { error: 'Your satchel is empty.' };
    if (player.hp >= 100) return { error: 'Your wounds are already bound.' };
    player.potions--;
    player.hp = Math.min(100, player.hp + 46);
    return { ok: true };
  }
  if (action === 'attack' || action === 'cleave') {
    const now = Date.now();
    if (action === 'attack' && now < player.attackAt + 260) return { error: 'Recovering.' };
    if (action === 'cleave' && now < player.cleaveAt + 1050) return { error: 'Your blade is still turning.' };
    const enemies = liveEnemies();
    if (!enemies.length) return { error: 'The next wave is forming.' };
    const damage = (action === 'cleave' ? 48 : 32) + Math.min(18, (player.level - 1) * 3) + (player.faction === 'ember' ? 3 : 0);
    let hits = [];
    if (action === 'cleave') {
      hits = enemies.filter(e => Math.hypot(e.x - player.x, e.y - player.y) < 300);
      if (!hits.length) return { error: 'Move closer to the enemy line.' };
      player.cleaveAt = now;
    } else {
      const foe = enemies.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
      if (Math.hypot(foe.x - player.x, foe.y - player.y) > 435) return { error: 'Move closer to the enemy line.' };
      hits = [foe];
      player.attackAt = now;
    }
    for (const foe of hits) {
      const actual = Math.min(foe.hp, damage);
      foe.hp -= damage;
      recordDamage(player, actual);
      if (foe.hp <= 0) killEnemy(foe, player);
    }
    maybeAdvanceWave();
    return { ok: true, hits: hits.length };
  }
  return { error: 'Unknown battlefield order.' };
}

function send(res, status, value, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' });
  res.end(type.startsWith('application/json') ? JSON.stringify(value) : value);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; if (data.length > 12000) req.destroy(); });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (err) { reject(err); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }
  if (url.pathname === '/api/state' && req.method === 'GET') {
    try {
      const player = playerFor(normalizeId(url.searchParams.get('playerId')), url.searchParams.get('name'), req.headers['x-gloamward-session']);
      tick();
      save();
      return send(res, 200, publicState(player));
    } catch (_) { return send(res, 401, { error: 'This champion session is not recognized.' }); }
  }
  if (url.pathname === '/api/action' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const player = playerFor(normalizeId(body.playerId), body.name, body.sessionToken);
      tick();
      const result = act(player, body);
      tick();
      save();
      return send(res, result.error ? 400 : 200, { ...result, ...publicState(player) });
    } catch (err) {
      return send(res, 400, { error: 'The order could not be read.' });
    }
  }
  if (url.pathname === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true, depth: state.campaign.depth });
  let filePath;
  try {
    const relative = url.pathname === '/' ? 'index.html' : path.normalize(decodeURIComponent(url.pathname).replace(/^\/+/, ''));
    filePath = path.resolve(PUBLIC, relative);
  } catch (_) { return send(res, 400, 'Bad path', 'text/plain; charset=utf-8'); }
  if (filePath !== PUBLIC && !filePath.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
  fs.readFile(filePath, (err, buffer) => {
    if (err) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    const ext = path.extname(filePath);
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
    send(res, 200, buffer.toString('utf8'), types[ext] || 'application/octet-stream');
  });
});

const timer = setInterval(() => { tick(); save(); }, 900);
server.listen(PORT, '0.0.0.0', () => console.log('Gloamward listening on port ' + PORT));
function shutDown() { clearInterval(timer); save(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 900).unref(); }
process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);
