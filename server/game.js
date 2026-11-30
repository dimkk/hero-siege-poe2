const { randomUUID } = require('node:crypto');

const FACTIONS = [
  { id: 'cinder', name: 'Cinder Vow', colors: { main: '#e07843', shade: '#762e34', light: '#f4c58d' }, motto: 'We keep the last fire.' },
  { id: 'veil', name: 'Veil Court', colors: { main: '#8ac7bf', shade: '#354b70', light: '#d8c3ee' }, motto: 'We bind the dark with song.' },
];

const TERRITORIES = [
  { id: 'rookfen', name: 'Rookfen Causeway', subtitle: 'THE DROWNED ROAD', biome: 'marsh', lore: 'A drowned road runs beneath the black reeds.' },
  { id: 'orchard', name: 'Sable Orchard', subtitle: 'THE CINDER TREES', biome: 'orchard', lore: 'Old fruit bells still ring in the ash wind.' },
  { id: 'bellglass', name: 'Bellglass Keep', subtitle: 'THE LAST TOWER', biome: 'keep', lore: 'Blue stone hides a choir of cracked glass.' },
];

const ENEMY_TYPES = {
  saltbound: { name: 'Saltbound', hp: 48, damage: 8, speed: 28, color: '#b6c2b4', xp: 12 },
  hound: { name: 'Mire Hound', hp: 38, damage: 9, speed: 48, color: '#b76b4d', xp: 14 },
  shade: { name: 'Bell Shade', hp: 72, damage: 11, speed: 34, color: '#9383bd', xp: 22 },
  warden: { name: 'Bell-Warden', hp: 280, damage: 15, speed: 23, color: '#e5b766', xp: 55 },
};

class GameError extends Error {
  constructor(status, message, code = 'invalid_request') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function createDefaultState() {
  return {
    schemaVersion: 1,
    profiles: {},
    territories: Object.fromEntries(TERRITORIES.map((territory) => [territory.id, {
      ...territory, owner: null, tier: 1, victories: 0,
    }])),
    factionWins: Object.fromEntries(FACTIONS.map((faction) => [faction.id, 0])),
  };
}

function normalizeState(input) {
  const fresh = createDefaultState();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fresh;
  const territories = { ...fresh.territories };
  if (input.territories && typeof input.territories === 'object' && !Array.isArray(input.territories)) {
    for (const territory of TERRITORIES) {
      const saved = input.territories[territory.id];
      if (saved && typeof saved === 'object') {
        territories[territory.id] = {
          ...territory,
          owner: FACTIONS.some((faction) => faction.id === saved.owner) ? saved.owner : null,
          tier: Math.max(1, Math.floor(Number(saved.tier) || 1)),
          victories: Math.max(0, Math.floor(Number(saved.victories) || 0)),
        };
      }
    }
  }
  const profiles = {};
  if (input.profiles && typeof input.profiles === 'object' && !Array.isArray(input.profiles)) {
    for (const [id, saved] of Object.entries(input.profiles)) {
      if (!validPlayerId(id) || !saved || typeof saved !== 'object') continue;
      profiles[id] = {
        id,
        name: safeName(saved.name, id),
        faction: FACTIONS.some((faction) => faction.id === saved.faction) ? saved.faction : null,
        level: Math.max(1, Math.floor(Number(saved.level) || 1)),
        xp: Math.max(0, Math.floor(Number(saved.xp) || 0)),
        cinders: Math.max(0, Math.floor(Number(saved.cinders) || 0)),
        troops: Math.max(1, Math.min(8, Math.floor(Number(saved.troops) || 3))),
        kills: Math.max(0, Math.floor(Number(saved.kills) || 0)),
        runs: Math.max(0, Math.floor(Number(saved.runs) || 0)),
        inventory: Array.isArray(saved.inventory) ? saved.inventory.filter((item) => typeof item === 'string') : [],
        receipts: saved.receipts && typeof saved.receipts === 'object' && !Array.isArray(saved.receipts) ? saved.receipts : {},
        lastBattleId: typeof saved.lastBattleId === 'string' ? saved.lastBattleId : null,
        lastTerritoryId: typeof saved.lastTerritoryId === 'string' ? saved.lastTerritoryId : null,
      };
    }
  }
  const factionWins = { ...fresh.factionWins };
  if (input.factionWins && typeof input.factionWins === 'object') {
    for (const faction of FACTIONS) factionWins[faction.id] = Math.max(0, Math.floor(Number(input.factionWins[faction.id]) || 0));
  }
  return { schemaVersion: 1, profiles, territories, factionWins };
}

function validPlayerId(value) {
  return typeof value === 'string' && value.length >= 3 && value.length <= 80 && /^[a-zA-Z0-9_-]+$/.test(value);
}

function safeName(name, id) {
  if (typeof name === 'string' && name.trim()) return name.trim().slice(0, 24);
  return `Warden-${id.slice(-4).toUpperCase()}`;
}

function publicProfile(profile) {
  return {
    id: profile.id, name: profile.name, faction: profile.faction, level: profile.level,
    xp: profile.xp, cinders: profile.cinders, troops: profile.troops,
    kills: profile.kills, runs: profile.runs, inventory: [...profile.inventory],
  };
}

function factionById(id) {
  return FACTIONS.find((faction) => faction.id === id) || null;
}

function publicTerritory(territory) {
  const faction = factionById(territory.owner);
  return { ...territory, ownerName: faction ? faction.name : 'Unclaimed' };
}

function createGame(savedState, options = {}) {
  const state = normalizeState(savedState);
  const onSave = typeof options.onSave === 'function' ? options.onSave : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const battles = new Map();
  const completedBattles = new Map();
  let enemySerial = 0;

  function persist() {
    onSave(JSON.parse(JSON.stringify(state)));
  }

  function requirePlayerId(playerId) {
    if (!validPlayerId(playerId)) throw new GameError(400, 'Use a 3–80 character ID with letters, numbers, _ or -.', 'invalid_player_id');
  }

  function ensureProfile(playerId) {
    requirePlayerId(playerId);
    if (!state.profiles[playerId]) {
      state.profiles[playerId] = {
        id: playerId, name: safeName('', playerId), faction: null, level: 1, xp: 0,
        cinders: 30, troops: 3, kills: 0, runs: 0, inventory: [], receipts: {},
      };
      persist();
    }
    return state.profiles[playerId];
  }

  function territoryFor(territoryId) {
    const territory = state.territories[territoryId];
    if (!territory) throw new GameError(404, 'That territory is not on the march map.', 'unknown_territory');
    return territory;
  }

  function battleKey(territoryId, factionId) {
    return `${territoryId}:${factionId}`;
  }

  function makeEnemy(battle, type, x, y) {
    const spec = ENEMY_TYPES[type];
    const scale = 1 + Math.max(0, battle.tier - 1) * 0.32;
    enemySerial += 1;
    return {
      id: `${battle.id.slice(0, 8)}-${battle.wave}-${enemySerial}`,
      type, name: spec.name,
      hp: Math.round(spec.hp * scale), maxHp: Math.round(spec.hp * scale),
      damage: Math.round(spec.damage * (1 + Math.max(0, battle.tier - 1) * 0.16)),
      speed: spec.speed, color: spec.color, xp: spec.xp, x, y,
      nextAttackAt: 0,
    };
  }

  function spawnWave(battle, wave) {
    battle.wave = wave;
    battle.enemies = [];
    if (wave === 1) {
      battle.enemies.push(makeEnemy(battle, 'saltbound', 370, 220), makeEnemy(battle, 'saltbound', 485, 182), makeEnemy(battle, 'saltbound', 600, 220));
    } else if (wave === 2) {
      battle.enemies.push(makeEnemy(battle, 'hound', 340, 190), makeEnemy(battle, 'hound', 440, 244), makeEnemy(battle, 'hound', 530, 190), makeEnemy(battle, 'hound', 630, 244));
    } else {
      battle.enemies.push(makeEnemy(battle, 'shade', 390, 205), makeEnemy(battle, 'warden', 495, 135), makeEnemy(battle, 'shade', 600, 205));
    }
    battle.nextWaveAt = 0;
  }

  function createBattle(territory, factionId) {
    const battle = {
      id: randomUUID(), territoryId: territory.id, factionId, tier: territory.tier,
      status: 'active', wave: 1, enemies: [], players: new Map(),
      lastActivityAt: now(), lastTickAt: now(), nextWaveAt: 0,
      effects: [], wonAt: null,
    };
    spawnWave(battle, 1);
    battles.set(battleKey(territory.id, factionId), battle);
    return battle;
  }

  function archiveBattle(battle) {
    completedBattles.set(battle.id, battle);
    while (completedBattles.size > 64) {
      completedBattles.delete(completedBattles.keys().next().value);
    }
  }

  function publicBattle(battle) {
    const players = [...battle.players.values()].map((player) => {
      const profile = state.profiles[player.id];
      return {
        id: player.id, name: profile.name, faction: profile.faction,
        x: player.x, y: player.y, health: Math.ceil(player.health), maxHealth: player.maxHealth,
        troops: profile.troops, command: player.command, down: player.downUntil > now(),
      };
    });
    return {
      id: battle.id, territoryId: battle.territoryId, factionId: battle.factionId,
      tier: battle.tier, status: battle.status, wave: battle.wave, totalWaves: 3,
      enemies: battle.enemies.map((enemy) => ({ ...enemy })), players,
      effects: battle.effects.filter((effect) => now() - effect.at < 800),
    };
  }

  function snapshot(playerId, territoryId, battle) {
    const territory = territoryFor(territoryId);
    const participantResults = {};
    if (battle) {
      for (const member of battle.players.values()) {
        const profile = state.profiles[member.id];
        participantResults[member.id] = {
          id: member.id, name: profile.name,
          reward: profile.receipts[battle.id] || null,
        };
      }
    }
    return {
      player: publicProfile(ensureProfile(playerId)),
      territory: publicTerritory(territory),
      territories: Object.values(state.territories).map(publicTerritory),
      factions: FACTIONS,
      factionWins: { ...state.factionWins },
      battle: battle ? publicBattle(battle) : null,
      players: participantResults,
      lastReceipt: state.profiles[playerId].receipts[state.profiles[playerId].lastBattleId] || null,
    };
  }

  function joinBattle(playerId, territoryId) {
    const profile = ensureProfile(playerId);
    const territory = territoryFor(territoryId);
    if (!profile.faction) throw new GameError(409, 'Choose a banner before taking the field.', 'faction_required');
    const key = battleKey(territoryId, profile.faction);
    let battle = battles.get(key);
    if (battle && battle.status === 'active' && now() - battle.lastActivityAt > 90_000) {
      battles.delete(key);
      battle = null;
    }
    if (battle?.status === 'won') archiveBattle(battle);
    if (!battle || battle.status === 'won') battle = createBattle(territory, profile.faction);
    if (!battle.players.has(playerId)) {
      const slot = battle.players.size;
      const x = Math.max(350, Math.min(610, 442 + slot * 30));
      battle.players.set(playerId, {
        id: playerId, x, y: 472, health: 100, maxHealth: 100, command: 'advance',
        joinedAt: now(), lastSeenAt: now(), lastMoveAt: now(), lastAttackAt: 0,
        lastBellAt: 0, nextTroopAt: now() + 1200, downUntil: 0,
      });
      profile.runs += 1;
    }
    profile.lastBattleId = battle.id;
    profile.lastTerritoryId = territoryId;
    persist();
    battle.lastActivityAt = now();
    tickBattle(battle, now());
    return snapshot(playerId, territoryId, battle);
  }

  function findBattle(playerId, territoryId) {
    const profile = ensureProfile(playerId);
    const territory = territoryFor(territoryId);
    if (!profile.faction) return { profile, territory, battle: null, player: null };
    let battle = battles.get(battleKey(territoryId, profile.faction));
    if (battle?.status === 'active' && now() - battle.lastActivityAt > 90_000) {
      battles.delete(battleKey(territoryId, profile.faction));
      battle = null;
    }
    let player = battle?.players.get(playerId) || null;
    if (!player) {
      const completed = profile.lastBattleId ? completedBattles.get(profile.lastBattleId) : null;
      if (completed?.status === 'won' && completed.territoryId === territoryId
        && completed.factionId === profile.faction && completed.players.has(playerId)) {
        battle = completed;
        player = completed.players.get(playerId);
      }
    }
    if (battle && player && battle.status === 'active') {
      player.lastSeenAt = now();
      battle.lastActivityAt = now();
      tickBattle(battle, now());
    }
    return { profile, territory, battle: player ? battle : null, player };
  }

  function grantKill(profile, enemy, battle) {
    profile.kills += 1;
    profile.xp += enemy.xp + Math.max(0, battle.tier - 1) * 3;
    profile.cinders += 2 + Math.floor(battle.tier / 3);
    profile.level = Math.floor(profile.xp / 100) + 1;
    persist();
  }

  function defeatEnemy(battle, enemy, killerId) {
    const index = battle.enemies.findIndex((entry) => entry.id === enemy.id);
    if (index === -1) return;
    battle.enemies.splice(index, 1);
    const profile = state.profiles[killerId];
    if (profile) grantKill(profile, enemy, battle);
  }

  function grantVictory(battle) {
    if (battle.status === 'won') return;
    battle.status = 'won';
    battle.wonAt = now();
    const territory = state.territories[battle.territoryId];
    territory.owner = battle.factionId;
    territory.tier += 1;
    territory.victories += 1;
    state.factionWins[battle.factionId] += 1;
    for (const playerId of battle.players.keys()) {
      const profile = state.profiles[playerId];
      if (!profile || profile.receipts[battle.id]) continue;
      const xp = 85 + battle.tier * 18;
      const cinders = 22 + battle.tier * 5;
      const loot = battle.territoryId === 'rookfen'
        ? 'Reed-Crown Sigil'
        : battle.territoryId === 'orchard' ? 'Sableglass Thorn' : 'Bell-Splitter Charm';
      const receipt = {
        battleId: battle.id, playerId, territoryId: battle.territoryId,
        factionId: battle.factionId, tierCleared: battle.tier,
        xp, cinders, loot, grantedAt: now(),
      };
      profile.receipts[battle.id] = receipt;
      profile.xp += xp;
      profile.cinders += cinders;
      profile.inventory.push(loot);
      profile.runs += 0;
      profile.level = Math.floor(profile.xp / 100) + 1;
    }
    battle.lastActivityAt = now();
    persist();
  }

  function progressWaves(battle, time) {
    if (battle.status !== 'active' || battle.enemies.length) return;
    if (battle.wave >= 3) {
      grantVictory(battle);
      return;
    }
    if (!battle.nextWaveAt) battle.nextWaveAt = time + 650;
    if (time >= battle.nextWaveAt) spawnWave(battle, battle.wave + 1);
  }

  function tickBattle(battle, time = now()) {
    if (battle.status !== 'active') return;
    const delta = Math.max(0, Math.min(0.45, (time - battle.lastTickAt) / 1000));
    battle.lastTickAt = time;
    const livePlayers = [...battle.players.values()].filter((player) => time - player.lastSeenAt < 90_000);
    if (!livePlayers.length) return;

    for (const player of livePlayers) {
      if (player.downUntil && time >= player.downUntil) {
        player.downUntil = 0;
        player.health = Math.max(55, player.maxHealth * 0.55);
        player.x = 480;
        player.y = 470;
      }
    }

    for (const enemy of battle.enemies) {
      const target = livePlayers.filter((player) => !player.downUntil)
        .sort((a, b) => Math.hypot(a.x - enemy.x, a.y - enemy.y) - Math.hypot(b.x - enemy.x, b.y - enemy.y))[0];
      if (!target) continue;
      const dx = target.x - enemy.x;
      const dy = target.y - enemy.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance > 34) {
        const move = Math.min(distance - 34, enemy.speed * delta);
        enemy.x += (dx / distance) * move;
        enemy.y += (dy / distance) * move;
      } else if (time >= enemy.nextAttackAt) {
        const mitigation = target.command === 'brace' ? 0.58 : 1;
        target.health -= enemy.damage * mitigation;
        enemy.nextAttackAt = time + (enemy.type === 'warden' ? 1050 : 1350);
        battle.effects.push({ type: 'clash', x: target.x, y: target.y, at: time });
        if (target.health <= 0) {
          target.health = 0;
          target.downUntil = time + 2600;
        }
      }
    }

    for (const player of livePlayers) {
      if (player.downUntil || time < player.nextTroopAt) continue;
      const target = battle.enemies.filter((enemy) => Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 250)
        .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
      if (target) {
        const profile = state.profiles[player.id];
        const order = player.command === 'advance' ? 1.65 : 0.55;
        target.hp -= Math.max(1, Math.round(profile.troops * 2.5 * order));
        battle.effects.push({ type: 'troop', x: target.x, y: target.y, at: time });
        if (target.hp <= 0) defeatEnemy(battle, target, player.id);
      }
      player.nextTroopAt = time + (player.command === 'advance' ? 1150 : 1650);
    }

    battle.effects = battle.effects.filter((effect) => time - effect.at < 900);
    progressWaves(battle, time);
  }

  function bootstrap(playerId) {
    const player = ensureProfile(playerId);
    return {
      player: publicProfile(player),
      territories: Object.values(state.territories).map(publicTerritory),
      factions: FACTIONS,
      factionWins: { ...state.factionWins },
    };
  }

  function selectFaction(playerId, factionId) {
    const profile = ensureProfile(playerId);
    if (!factionById(factionId)) throw new GameError(404, 'Choose one of the banners shown on the map.', 'unknown_faction');
    if (profile.faction && profile.faction !== factionId) {
      throw new GameError(409, 'This champion has already sworn a banner.', 'faction_locked');
    }
    profile.faction = factionId;
    persist();
    return bootstrap(playerId);
  }

  function battleSnapshot(playerId, territoryId) {
    requirePlayerId(playerId);
    const found = findBattle(playerId, territoryId);
    return snapshot(playerId, territoryId, found.battle);
  }

  function act(playerId, territoryId, action) {
    if (!action || typeof action !== 'object' || Array.isArray(action)) throw new GameError(400, 'Action must be a JSON object.', 'invalid_action');
    territoryFor(territoryId);
    const profile = ensureProfile(playerId);
    if (action.type === 'recruit') {
      if (profile.troops >= 8) throw new GameError(409, 'Your warband is already at its field limit.', 'roster_full');
      if (profile.cinders < 14) throw new GameError(409, 'Recruiting a Wickguard costs 14 cinders.', 'not_enough_cinders');
      profile.cinders -= 14;
      profile.troops += 1;
      persist();
      const found = profile.faction ? findBattle(playerId, territoryId) : { battle: null };
      return { ...snapshot(playerId, territoryId, found.battle), accepted: true };
    }

    if (action.type === 'command') {
      const found = findBattle(playerId, territoryId);
      if (!found.battle || !found.player || found.battle.status !== 'active') throw new GameError(409, 'Join an active siege before ordering troops.', 'no_active_battle');
      if (!['advance', 'brace'].includes(action.mode)) throw new GameError(400, 'Troop order must be advance or brace.', 'invalid_command');
      found.player.command = action.mode;
      return { ...snapshot(playerId, territoryId, found.battle), accepted: true };
    }

    const found = findBattle(playerId, territoryId);
    if (!found.battle || !found.player || found.battle.status !== 'active') throw new GameError(409, 'Join an active siege before taking an action.', 'no_active_battle');
    const battle = found.battle;
    const player = found.player;
    const time = now();
    let accepted = true;
    let reason = null;

    if (action.type === 'move') {
      const x = Number(action.x);
      const y = Number(action.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new GameError(400, 'Movement needs finite x and y coordinates.', 'invalid_position');
      const targetX = Math.max(44, Math.min(916, x));
      const targetY = Math.max(90, Math.min(552, y));
      const dx = targetX - player.x;
      const dy = targetY - player.y;
      const distance = Math.hypot(dx, dy);
      const allowance = Math.min(150, Math.max(24, (time - player.lastMoveAt) * 0.26));
      const fraction = distance > allowance ? allowance / distance : 1;
      player.x += dx * fraction;
      player.y += dy * fraction;
      player.lastMoveAt = time;
    } else if (action.type === 'attack') {
      if (time - player.lastAttackAt < 230) {
        accepted = false;
        reason = 'The next strike is not ready.';
      } else {
        const enemy = battle.enemies.find((entry) => entry.id === action.targetId);
        if (!enemy) {
          accepted = false;
          reason = 'That foe has already fallen.';
        } else if (Math.hypot(enemy.x - player.x, enemy.y - player.y) > 340) {
          accepted = false;
          reason = 'Move closer to reach that foe.';
        } else {
          player.lastAttackAt = time;
          enemy.hp -= 54 + profile.level * 3 + Math.floor(profile.troops * 1.5);
          battle.effects.push({ type: 'strike', x: enemy.x, y: enemy.y, at: time });
          if (enemy.hp <= 0) defeatEnemy(battle, enemy, playerId);
        }
      }
    } else if (action.type === 'bell') {
      if (time - player.lastBellAt < 5200) {
        accepted = false;
        reason = 'The bell is still gathering its note.';
      } else {
        player.lastBellAt = time;
        for (const enemy of [...battle.enemies]) {
          if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 225) {
            enemy.hp -= 74 + profile.level * 5;
            if (enemy.hp <= 0) defeatEnemy(battle, enemy, playerId);
          }
        }
        battle.effects.push({ type: 'bell', x: player.x, y: player.y, at: time });
      }
    } else {
      throw new GameError(400, 'Unknown action. Use move, attack, bell, command, or recruit.', 'unknown_action');
    }

    progressWaves(battle, time);
    return { ...snapshot(playerId, territoryId, battle), accepted, reason };
  }

  function reward(playerId, battleId) {
    const profile = ensureProfile(playerId);
    if (typeof battleId !== 'string' || battleId.length < 8 || battleId.length > 80) {
      throw new GameError(400, 'A valid battle ID is required.', 'invalid_battle_id');
    }
    const receipt = profile.receipts[battleId];
    if (receipt) return { receipt, duplicate: true, player: publicProfile(profile), territories: Object.values(state.territories).map(publicTerritory) };
    const battle = [...battles.values()].find((entry) => entry.id === battleId);
    if (!battle || battle.status !== 'won' || !battle.players.has(playerId)) {
      throw new GameError(409, 'No completed siege reward is waiting for this champion.', 'reward_not_ready');
    }
    // Victory settles every participant at once. This path remains a guard for
    // old saves and is deliberately idempotent by battle ID.
    grantVictory(battle);
    const settled = profile.receipts[battleId];
    if (!settled) throw new GameError(500, 'The siege reward could not be settled.', 'reward_failed');
    return { receipt: settled, duplicate: false, player: publicProfile(profile), territories: Object.values(state.territories).map(publicTerritory) };
  }

  return { bootstrap, selectFaction, joinBattle, battleSnapshot, act, reward, state, battles };
}

module.exports = {
  createGame, createDefaultState, GameError, FACTIONS, TERRITORIES, validPlayerId,
};
