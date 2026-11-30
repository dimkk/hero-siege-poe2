(() => {
  'use strict';

  const W = 960;
  const H = 600;
  const API = '/api';
  const PLAYER_KEY = 'gloamward.player.v1';
  const TERRITORY_KEY = 'gloamward.front.v1';
  const TERRITORY_META = {
    rookfen: { name: 'Rookfen Causeway', title: 'A bell tolls beneath the marsh.', kicker: 'BORDERLANDS · LAST LIGHT', biome: 'marsh' },
    orchard: { name: 'Sable Orchard', title: 'The ash trees remember.', kicker: 'BLACKROOT · CINDERFALL', biome: 'orchard' },
    bellglass: { name: 'Bellglass Keep', title: 'Stone keeps the old song.', kicker: 'NORTH SPIRE · GLOAMWARD', biome: 'keep' },
  };
  const FACTION_COLORS = { cinder: '#e28b55', veil: '#92c8bb' };
  const Runtime = window.GloamwardRuntime;
  const $ = (selector) => document.querySelector(selector);
  const canvas = $('#arena');
  const ctx = canvas.getContext('2d', { alpha: false });
  const state = {
    playerId: getPlayerId(),
    player: null,
    territories: [],
    factions: [],
    factionWins: { cinder: 0, veil: 0 },
    territoryId: readStorage(TERRITORY_KEY) || 'rookfen',
    battle: null,
    inBattle: false,
    toastTimer: null,
    victoryBattleId: null,
    sceneCanvas: null,
    sceneKey: '',
    pixelRatio: 1,
    viewScale: 1,
    viewX: 0,
    viewY: 0,
    localPosition: { x: 480, y: 472 },
    moveTarget: null,
    moveInFlight: false,
    lastMoveSent: 0,
    lastAttack: 0,
    held: new Set(),
    pointerWorld: null,
    connected: false,
    lastPoll: 0,
    lastWorldPoll: 0,
    viewEpoch: 0,
    requestSequence: 0,
    lastAppliedSequence: 0,
    participantRewards: {},
  };

  const palettes = {
    marsh: { ground: '#243433', dark: '#142422', path: '#6b6652', pathLight: '#9a8967', water: '#1b4240', glow: '#d4a66d', leaf: '#6f8b69' },
    orchard: { ground: '#39312c', dark: '#211e20', path: '#7c5945', pathLight: '#b07b51', water: '#273d39', glow: '#e18b52', leaf: '#9b5642' },
    keep: { ground: '#273443', dark: '#18232d', path: '#687079', pathLight: '#a6a28d', water: '#263e52', glow: '#e0bb74', leaf: '#617f86' },
  };

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function writeStorage(key, value) {
    try { localStorage.setItem(key, value); } catch { /* the server still keeps the campaign */ }
  }

  function getPlayerId() {
    const existing = readStorage(PLAYER_KEY);
    if (existing && /^[a-zA-Z0-9_-]{3,80}$/.test(existing)) return existing;
    const generated = globalThis.crypto?.randomUUID?.().replaceAll('-', '')
      || `ward-${Math.random().toString(36).slice(2, 14)}`;
    writeStorage(PLAYER_KEY, generated);
    return generated;
  }

  async function request(route, method = 'GET', body) {
    const viewEpoch = state.viewEpoch;
    const sequence = ++state.requestSequence;
    const response = await fetch(`${API}${route}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || `The campaign server returned ${response.status}.`);
      error.status = response.status;
      error.code = data.code;
      throw error;
    }
    state.connected = true;
    Object.defineProperties(data, {
      _viewEpoch: { value: viewEpoch },
      _sequence: { value: sequence },
    });
    return data;
  }

  function showToast(message, duration = 2400) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
  }

  function setDisconnected(error) {
    state.connected = false;
    $('#sync-caption').textContent = 'Reconnecting to the march…';
    if (error?.status === 409 && error.code === 'faction_required') {
      showToast('Choose a banner before you deploy.');
    } else if (error?.status === 409 && error.code === 'no_active_battle') {
      state.inBattle = false;
      state.battle = null;
      showToast('That siege has moved on. Muster again from the map.');
    } else if (error && !state.connected) {
      showToast(error.message || 'The campaign ledger is out of reach.', 3200);
    }
  }

  function responseIsCurrent(world) {
    return Runtime.acceptsResponse(world._viewEpoch, state.viewEpoch, world._sequence, state.lastAppliedSequence);
  }

  function applyWorld(world) {
    if (!responseIsCurrent(world)) return false;
    state.lastAppliedSequence = world._sequence;
    if (world.player) state.player = world.player;
    if (world.territories) state.territories = world.territories;
    if (world.factions) state.factions = world.factions;
    if (world.factionWins) state.factionWins = world.factionWins;
    if (world.players) state.participantRewards = world.players;
    if (Object.prototype.hasOwnProperty.call(world, 'battle')) {
      state.battle = world.battle;
      if (state.inBattle && world.battle) {
        const local = world.battle.players.find((player) => player.id === state.playerId);
        if (local && !state.moveTarget && state.held.size === 0) {
          state.localPosition = { x: local.x, y: local.y };
        }
      }
    }
    renderUI();
    return true;
  }

  function territory() {
    return state.territories.find((entry) => entry.id === state.territoryId) || {
      id: state.territoryId, name: TERRITORY_META[state.territoryId]?.name || 'The Marches', ownerName: 'Unclaimed', tier: 1,
    };
  }

  function roman(value) {
    const numerals = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    return numerals[value] || String(value);
  }

  function renderUI() {
    const player = state.player;
    const currentTerritory = territory();
    const meta = TERRITORY_META[state.territoryId] || TERRITORY_META.rookfen;
    const faction = state.factions.find((entry) => entry.id === player?.faction);
    const battle = state.battle;
    $('#sync-caption').textContent = state.connected ? 'Campaign ledger linked' : 'Reconnecting to the march…';
    $('#mode-caption').textContent = battle?.status === 'active' ? 'SIEGE CHANNEL OPEN' : 'THE NIGHT FRONT';
    $('#front-kicker').textContent = battle?.status === 'active' ? `SHARED SIEGE · ${faction?.name || 'WAR PARTY'}` : meta.kicker;
    $('#front-title').textContent = battle?.status === 'active' ? 'Break the Bell-Warden’s host.' : meta.title;
    $('#front-location').textContent = currentTerritory.name.toUpperCase();
    $('#front-tier').textContent = `THREAT ${roman(battle?.tier || currentTerritory.tier || 1)}`;
    $('#front-wave').textContent = battle?.status === 'active' ? `WAVE ${roman(battle.wave)} · ${String(battle.enemies.length).padStart(2, '0')} HOSTILES` : 'WAR COUNCIL';
    $('#champion-name').textContent = faction ? 'THE BELL-RIDER' : 'THE UNSWORN RIDER';
    $('#faction-motto').textContent = faction?.motto || 'A nameless oath waits to be sworn.';
    $('#faction-picker').hidden = Boolean(player?.faction);
    document.querySelectorAll('.faction-choice').forEach((button) => {
      const chosen = button.dataset.faction === player?.faction;
      button.classList.toggle('selected', chosen);
      button.disabled = Boolean(player?.faction);
      button.setAttribute('aria-pressed', String(chosen));
      button.querySelector('.choice-mark').textContent = chosen ? '✓' : '+';
    });
    $('#level-value').textContent = String(player?.level || 1).padStart(2, '0');
    $('#xp-level').textContent = String(player?.level || 1).padStart(2, '0');
    $('#cinders-value').textContent = String(player?.cinders || 0).padStart(3, '0');
    $('#troop-count').textContent = String(player?.troops || 3).padStart(2, '0');
    $('#last-loot').textContent = player?.inventory?.at(-1) || '—';
    $('#cinder-score').textContent = String(state.factionWins.cinder || 0).padStart(2, '0');
    $('#veil-score').textContent = String(state.factionWins.veil || 0).padStart(2, '0');
    $('#deploy-button').disabled = !player?.faction;
    $('#deploy-button').querySelector('span:nth-of-type(2)').textContent = `DEPLOY TO ${currentTerritory.name.split(' ')[0].toUpperCase()}`;
    $('#deploy-button').querySelector('small').textContent = player?.faction ? 'ENTER THE SIEGE' : 'CHOOSE A BANNER';
    $('#recruit-button').disabled = !player || player.troops >= 8 || player.cinders < 14;
    $('#party-caption').textContent = battle?.players?.length > 1
      ? `${battle.players.length} champions share this siege.`
      : 'The march answers every banner.';
    $('#battle-participants').textContent = state.inBattle && battle
      ? `${battle.players.length} WARDEN${battle.players.length === 1 ? '' : 'S'} IN THE FIELD`
      : 'NO ACTIVE SIEGE';
    const self = battle?.players?.find((entry) => entry.id === state.playerId);
    const health = self?.health ?? 100;
    const healthMax = self?.maxHealth ?? 100;
    $('#health-value').textContent = String(health).padStart(3, '0');
    $('#health-max').textContent = String(healthMax).padStart(3, '0');
    $('#health-fill').style.width = `${Math.max(0, Math.min(100, (health / healthMax) * 100))}%`;
    const xp = player?.xp || 0;
    $('#xp-fill').style.width = `${xp % 100}%`;
    const order = self?.command;
    $('#order-caption').textContent = order === 'advance' ? 'Warband ordered to advance' : order === 'brace' ? 'Warband braced against the host' : 'Awaiting your command';
    document.querySelector('.order-state').classList.toggle('brace', order === 'brace');
    $('#territory-list').querySelectorAll('.territory-card').forEach((button) => {
      const entry = state.territories.find((item) => item.id === button.dataset.territory);
      button.classList.toggle('selected', button.dataset.territory === state.territoryId);
      if (entry) {
        const em = button.querySelector('em');
        em.textContent = `${entry.ownerName || 'Unclaimed'} · Tier ${roman(entry.tier)}`;
        em.style.color = entry.owner === 'cinder' ? '#db9567' : entry.owner === 'veil' ? '#9bcfc2' : '';
      }
    });
    const roster = $('#troop-pips');
    roster.replaceChildren(...Array.from({ length: 8 }, (_, index) => {
      const pip = document.createElement('i');
      pip.classList.toggle('empty', index >= (player?.troops || 3));
      return pip;
    }));
    roster.setAttribute('aria-label', `${player?.troops || 3} recruited Wickguard`);
    if (battle?.status === 'active') $('#combat-hint').textContent = 'Click the ground to move · click a foe to strike';
    else $('#combat-hint').textContent = 'Choose a banner and territory, then lead the charge';
  }

  async function loadCampaign() {
    try {
      const world = await request(`/bootstrap?playerId=${encodeURIComponent(state.playerId)}`);
      applyWorld(world);
      if (!state.territories.some((entry) => entry.id === state.territoryId)) state.territoryId = 'rookfen';
      renderUI();
    } catch (error) {
      setDisconnected(error);
    }
  }

  async function chooseFaction(factionId) {
    state.viewEpoch += 1;
    try {
      const world = await request('/faction', 'POST', { playerId: state.playerId, factionId });
      if (!applyWorld(world)) return;
      showToast(`${world.factions.find((faction) => faction.id === factionId).name} receives you.`);
    } catch (error) { showToast(error.message); }
  }

  async function deploy() {
    if (!state.player?.faction) {
      showToast('Choose your banner before you deploy.');
      return;
    }
    state.viewEpoch += 1;
    try {
      const world = await request('/join', 'POST', { playerId: state.playerId, territoryId: state.territoryId });
      if (!responseIsCurrent(world)) return;
      state.inBattle = true;
      state.victoryBattleId = null;
      state.moveTarget = null;
      if (world.battle) {
        const self = world.battle.players.find((player) => player.id === state.playerId);
        if (self) state.localPosition = { x: self.x, y: self.y };
      }
      applyWorld(world);
      $('#victory-screen').hidden = true;
      showToast(`The ${territory().name} siege is shared with your banner.`);
    } catch (error) { setDisconnected(error); }
  }

  function leaveSiege() {
    state.viewEpoch += 1;
    state.inBattle = false;
    state.battle = null;
    state.moveTarget = null;
    state.held.clear();
    $('#victory-screen').hidden = true;
    renderUI();
  }

  async function act(action) {
    try {
      const world = await request('/action', 'POST', {
        playerId: state.playerId, territoryId: state.territoryId, action,
      });
      applyWorld(world);
      if (world.accepted === false && world.reason) showToast(world.reason);
      return world;
    } catch (error) {
      if (error.code === 'no_active_battle') setDisconnected(error);
      else showToast(error.message);
      return null;
    }
  }

  async function issueCommand(mode) {
    if (!state.inBattle) {
      showToast('Deploy before giving field orders.');
      return;
    }
    const result = await act({ type: 'command', mode });
    if (result?.accepted) showToast(mode === 'advance' ? 'Wickguard: advance!' : 'Wickguard: lock shields!');
  }

  function nearestEnemy(point = state.localPosition) {
    if (!state.battle?.enemies?.length) return null;
    return state.battle.enemies.slice().sort((a, b) => {
      return Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y);
    })[0] || null;
  }

  async function strike(targetId) {
    if (!state.inBattle) {
      showToast('The Bell-Warden waits beyond the gate.');
      return;
    }
    const target = targetId ? state.battle?.enemies.find((enemy) => enemy.id === targetId) : nearestEnemy();
    if (!target) {
      showToast('No foe is in sight.');
      return;
    }
    await act({ type: 'attack', targetId: target.id });
  }

  function screenToWorld(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / W, rect.height / H);
    const offsetX = (rect.width - W * scale) / 2;
    const offsetY = (rect.height - H * scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale,
    };
  }

  function pointerAction(event) {
    event.preventDefault();
    const point = screenToWorld(event);
    if (point.x < 0 || point.x > W || point.y < 0 || point.y > H) return;
    state.pointerWorld = point;
    if (!state.inBattle || !state.battle) {
      showToast('Choose a banner and deploy to the field first.');
      return;
    }
    const clicked = state.battle.enemies
      .map((enemy) => ({ enemy, distance: Math.hypot(enemy.x - point.x, enemy.y - point.y) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (clicked && clicked.distance < (event.pointerType === 'touch' ? 54 : 42)) {
      strike(clicked.enemy.id);
    } else {
      state.moveTarget = { x: Math.max(50, Math.min(910, point.x)), y: Math.max(100, Math.min(545, point.y)) };
    }
  }

  function keyDown(event) {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (key === 'escape') {
      if (!$('#victory-screen').hidden) leaveSiege();
      else if (state.inBattle) leaveSiege();
      return;
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright', ' '].includes(key)) {
      state.held.add(key);
    }
    if (event.repeat) return;
    if (key === 'q') act({ type: 'bell' });
    else if (key === 'z') issueCommand('advance');
    else if (key === 'x') issueCommand('brace');
    else if (key === 'r') act({ type: 'recruit' });
  }

  function keyUp(event) { state.held.delete(event.key.toLowerCase()); }

  function moveInput(dt, time) {
    if (!state.inBattle || state.battle?.status !== 'active') return;
    const position = state.localPosition;
    let dx = 0;
    let dy = 0;
    if (state.held.has('a') || state.held.has('arrowleft')) dx -= 1;
    if (state.held.has('d') || state.held.has('arrowright')) dx += 1;
    if (state.held.has('w') || state.held.has('arrowup')) dy -= 1;
    if (state.held.has('s') || state.held.has('arrowdown')) dy += 1;
    if (dx || dy) {
      state.moveTarget = null;
      const length = Math.hypot(dx, dy) || 1;
      dx /= length;
      dy /= length;
    } else if (state.moveTarget) {
      dx = state.moveTarget.x - position.x;
      dy = state.moveTarget.y - position.y;
      const length = Math.hypot(dx, dy);
      if (length < 7) {
        state.moveTarget = null;
        dx = 0;
        dy = 0;
      } else {
        dx /= length;
        dy /= length;
      }
    }
    if (dx || dy) {
      state.localPosition = {
        x: Math.max(44, Math.min(916, position.x + dx * 184 * dt)),
        y: Math.max(90, Math.min(552, position.y + dy * 184 * dt)),
      };
      if (!state.moveInFlight && time - state.lastMoveSent > 90) {
        state.moveInFlight = true;
        state.lastMoveSent = time;
        const target = { ...state.localPosition };
        act({ type: 'move', x: target.x, y: target.y }).finally(() => { state.moveInFlight = false; });
      }
    }
    if (state.held.has(' ') && time - state.lastAttack > 340) {
      state.lastAttack = time;
      strike();
    }
  }

  function checkVictory() {
    const battle = state.battle;
    if (!battle || battle.status !== 'won' || state.victoryBattleId === battle.id) return;
    state.victoryBattleId = battle.id;
    $('#victory-screen').hidden = false;
    $('#victory-copy').textContent = `${battle.factionId === state.player?.faction ? 'Your banner' : 'The warband'} holds ${territory().name}; the next siege rises to tier ${roman(territory().tier)}.`;
    const initial = state.participantRewards?.[state.playerId]?.reward;
    if (initial) showReward(initial);
    request('/reward', 'POST', { playerId: state.playerId, battleId: battle.id })
      .then((result) => {
        if (!responseIsCurrent(result)) return;
        state.lastAppliedSequence = result._sequence;
        state.player = result.player;
        showReward(result.receipt);
        renderUI();
      })
      .catch((error) => showToast(error.message));
  }

  function showReward(receipt) {
    $('#reward-xp').textContent = `+${receipt.xp} XP`;
    $('#reward-cinders').textContent = `+${receipt.cinders}`;
    $('#reward-loot').textContent = receipt.loot;
    $('#victory-copy').textContent = `${state.player?.faction === 'veil' ? 'The Veil Court' : 'The Cinder Vow'} takes ${territory().name}. Tier ${roman(territory().tier)} now answers the bell.`;
  }

  function updateBattlePolling(time) {
    if (!state.inBattle || time - state.lastPoll < 420) return;
    state.lastPoll = time;
    request(`/battle?playerId=${encodeURIComponent(state.playerId)}&territoryId=${encodeURIComponent(state.territoryId)}`)
      .then((world) => {
        if (!responseIsCurrent(world)) return;
        if (!world.battle) {
          if (world.lastReceipt?.territoryId === state.territoryId) {
            applyWorld(world);
            state.battle = {
              id: world.lastReceipt.battleId, territoryId: world.lastReceipt.territoryId,
              factionId: world.lastReceipt.factionId, tier: world.lastReceipt.tierCleared,
              status: 'won', wave: 3, totalWaves: 3, enemies: [], players: [],
            };
            checkVictory();
            renderUI();
            return;
          }
          applyWorld(world);
          state.inBattle = false;
          showToast('The old siege has passed. Your banner can muster at the new tier.');
        } else {
          applyWorld(world);
          checkVictory();
        }
      })
      .catch((error) => setDisconnected(error));
  }

  function updateCampaignPolling(time) {
    if (!Runtime.shouldPollCampaign(time, state.lastWorldPoll, state.inBattle)) return;
    state.lastWorldPoll = time;
    request(`/bootstrap?playerId=${encodeURIComponent(state.playerId)}`)
      .then((world) => applyWorld(world))
      .catch((error) => setDisconnected(error));
  }

  function sceneSeed(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
  }

  function randomFrom(seed) {
    let value = seed >>> 0;
    return () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function buildScene(territoryId) {
    const meta = TERRITORY_META[territoryId] || TERRITORY_META.rookfen;
    const colors = palettes[meta.biome];
    const random = randomFrom(sceneSeed(territoryId));
    const art = document.createElement('canvas');
    art.width = W;
    art.height = H;
    const paint = art.getContext('2d');
    const ground = paint.createLinearGradient(0, 0, W, H);
    ground.addColorStop(0, colors.ground);
    ground.addColorStop(.55, colors.dark);
    ground.addColorStop(1, '#182126');
    paint.fillStyle = ground;
    paint.fillRect(0, 0, W, H);

    for (let i = 0; i < 230; i += 1) {
      const x = random() * W;
      const y = 115 + random() * 485;
      const size = 1 + random() * 8;
      paint.globalAlpha = .05 + random() * .12;
      paint.fillStyle = i % 3 === 0 ? colors.pathLight : colors.leaf;
      if (meta.biome === 'keep') {
        paint.fillRect(x, y, size * 1.4, 1 + random() * 3);
      } else {
        paint.beginPath();
        paint.ellipse(x, y, size, size * .34, random(), 0, Math.PI * 2);
        paint.fill();
      }
    }
    paint.globalAlpha = 1;

    if (meta.biome === 'keep') drawKeepFloor(paint, random, colors);
    else drawWindingRoad(paint, colors, random);
    drawGate(paint, colors, meta.biome);
    if (meta.biome === 'marsh') drawMarsh(paint, random, colors);
    else if (meta.biome === 'orchard') drawOrchard(paint, random, colors);
    else drawKeepRuins(paint, random, colors);
    drawBanners(paint, colors, meta.biome);
    state.sceneCanvas = art;
    state.sceneKey = territoryId;
  }

  function drawWindingRoad(paint, colors, random) {
    paint.beginPath();
    paint.moveTo(365, 600);
    paint.bezierCurveTo(390, 492, 570, 450, 510, 345);
    paint.bezierCurveTo(440, 236, 412, 204, 442, 125);
    paint.lineTo(563, 125);
    paint.bezierCurveTo(545, 237, 573, 274, 594, 352);
    paint.bezierCurveTo(622, 455, 526, 500, 558, 600);
    paint.closePath();
    const road = paint.createLinearGradient(370, 0, 620, 0);
    road.addColorStop(0, colors.dark);
    road.addColorStop(.5, colors.path);
    road.addColorStop(1, colors.dark);
    paint.fillStyle = road;
    paint.fill();
    paint.strokeStyle = 'rgba(215, 190, 139, .22)';
    paint.lineWidth = 2;
    paint.stroke();
    for (let i = 0; i < 23; i += 1) {
      const y = 155 + i * 19;
      const half = 45 + Math.sin(i * .58) * 25;
      const center = 480 + Math.sin(i * .43) * 63;
      paint.globalAlpha = .12 + random() * .12;
      paint.fillStyle = i % 2 ? colors.pathLight : '#20272a';
      paint.fillRect(center - half, y, half * 2, 2 + random() * 2);
    }
    paint.globalAlpha = 1;
  }

  function drawKeepFloor(paint, random, colors) {
    paint.fillStyle = 'rgba(9, 14, 20, .34)';
    paint.fillRect(0, 120, W, 480);
    for (let y = 130; y < H; y += 38) {
      const shift = ((y / 38) % 2) * 27;
      for (let x = -40 + shift; x < W; x += 54) {
        paint.strokeStyle = `rgba(173, 190, 195, ${.08 + random() * .07})`;
        paint.lineWidth = 1;
        paint.strokeRect(x, y, 54, 38);
      }
    }
    paint.beginPath();
    paint.moveTo(379, 600);
    paint.lineTo(392, 260);
    paint.lineTo(458, 132);
    paint.lineTo(563, 132);
    paint.lineTo(644, 600);
    paint.closePath();
    paint.fillStyle = 'rgba(122, 125, 119, .22)';
    paint.fill();
    paint.strokeStyle = 'rgba(221, 194, 134, .27)';
    paint.stroke();
    for (let i = 0; i < 18; i += 1) {
      const x = 392 + random() * 220;
      const y = 190 + random() * 390;
      paint.beginPath();
      paint.moveTo(x, y);
      paint.lineTo(x + (random() - .5) * 17, y + 8 + random() * 18);
      paint.lineTo(x + (random() - .5) * 35, y + 20 + random() * 28);
      paint.strokeStyle = `rgba(148, 200, 205, ${.16 + random() * .22})`;
      paint.lineWidth = 1;
      paint.stroke();
      paint.fillStyle = colors.glow;
      paint.fillRect(x - 1, y + 1, 2, 2);
    }
  }

  function drawGate(paint, colors, biome) {
    const wall = biome === 'keep' ? '#19242c' : '#171d20';
    const stone = biome === 'orchard' ? '#292221' : '#293034';
    paint.fillStyle = 'rgba(3, 5, 8, .35)';
    paint.fillRect(0, 18, W, 112);
    paint.fillStyle = wall;
    paint.fillRect(0, 35, 311, 96);
    paint.fillRect(650, 35, 310, 96);
    paint.fillStyle = stone;
    paint.fillRect(8, 44, 285, 77);
    paint.fillRect(666, 44, 286, 77);
    for (let i = 0; i < 11; i += 1) {
      const x = 20 + i * 25;
      paint.fillStyle = i % 2 ? '#323b3a' : '#3b403c';
      paint.fillRect(x, 35, 17, 10);
      paint.fillRect(676 + i * 24, 35, 17, 10);
    }
    paint.fillStyle = '#10161a';
    paint.fillRect(330, 23, 300, 125);
    paint.fillStyle = '#272d2c';
    paint.fillRect(358, 41, 245, 107);
    paint.fillStyle = '#101519';
    paint.beginPath();
    paint.moveTo(405, 148);
    paint.lineTo(405, 89);
    paint.quadraticCurveTo(480, 21, 555, 89);
    paint.lineTo(555, 148);
    paint.closePath();
    paint.fill();
    paint.strokeStyle = 'rgba(214, 190, 141, .29)';
    paint.lineWidth = 2;
    paint.stroke();
    paint.fillStyle = 'rgba(220, 170, 98, .72)';
    paint.fillRect(469, 85, 22, 47);
    paint.fillStyle = 'rgba(239, 187, 113, .34)';
    paint.fillRect(464, 78, 32, 5);
    paint.fillRect(475, 68, 10, 9);
    const glow = paint.createRadialGradient(480, 119, 3, 480, 119, 120);
    glow.addColorStop(0, 'rgba(220, 166, 96, .12)');
    glow.addColorStop(1, 'rgba(220, 166, 96, 0)');
    paint.fillStyle = glow;
    paint.fillRect(350, 54, 260, 220);
    paint.fillStyle = colors.glow;
    paint.globalAlpha = .46;
    paint.fillRect(376, 67, 4, 13);
    paint.fillRect(582, 68, 4, 13);
    paint.globalAlpha = 1;
  }

  function drawMarsh(paint, random, colors) {
    for (let i = 0; i < 23; i += 1) {
      const x = random() * W;
      const y = 135 + random() * 440;
      const rx = 18 + random() * 48;
      const ry = 4 + random() * 10;
      paint.beginPath();
      paint.ellipse(x, y, rx, ry, random() * .2, 0, Math.PI * 2);
      paint.fillStyle = `rgba(18, 57, 54, ${.27 + random() * .3})`;
      paint.fill();
      paint.strokeStyle = 'rgba(118, 164, 143, .2)';
      paint.lineWidth = 1;
      paint.stroke();
      paint.fillStyle = 'rgba(193, 165, 112, .36)';
      paint.fillRect(x + rx * .32, y - 1, 3, 1);
    }
    for (let i = 0; i < 48; i += 1) {
      const x = random() * W;
      const y = 151 + random() * 430;
      const height = 12 + random() * 35;
      paint.strokeStyle = `rgba(107, 135, 91, ${.28 + random() * .3})`;
      paint.lineWidth = 2;
      paint.beginPath();
      paint.moveTo(x, y);
      paint.quadraticCurveTo(x - 6, y - height * .6, x - 2, y - height);
      paint.stroke();
      if (i % 3 === 0) {
        paint.fillStyle = '#a88a5d';
        paint.fillRect(x - 3, y - height - 3, 3, 7);
      }
    }
    for (let i = 0; i < 19; i += 1) {
      const x = i * 53 - 22;
      const y = 425 + random() * 170;
      paint.fillStyle = 'rgba(13, 20, 20, .43)';
      paint.beginPath();
      paint.ellipse(x, y, 21 + random() * 22, 7 + random() * 9, -.1, 0, Math.PI * 2);
      paint.fill();
      paint.strokeStyle = 'rgba(129, 140, 102, .35)';
      paint.beginPath();
      paint.moveTo(x - 12, y + 3);
      paint.lineTo(x + 15, y - 2);
      paint.stroke();
    }
    paint.fillStyle = colors.water;
    paint.globalAlpha = .12;
    paint.fillRect(0, 0, W, H);
    paint.globalAlpha = 1;
  }

  function drawOrchard(paint, random, colors) {
    for (let side = 0; side < 2; side += 1) {
      for (let i = 0; i < 7; i += 1) {
        const x = side === 0 ? 22 + i * 42 : 666 + i * 43;
        const y = 164 + random() * 256;
        const tall = 95 + random() * 115;
        paint.fillStyle = 'rgba(8, 10, 12, .44)';
        paint.beginPath();
        paint.ellipse(x + 7, y + 4, 30, 8, -.13, 0, Math.PI * 2);
        paint.fill();
        paint.strokeStyle = i % 2 ? '#342724' : '#44302a';
        paint.lineWidth = 8 + random() * 5;
        paint.beginPath();
        paint.moveTo(x, y + 6);
        paint.bezierCurveTo(x - 10, y - tall * .4, x + 17, y - tall * .72, x + 1, y - tall);
        paint.stroke();
        paint.lineWidth = 4;
        paint.beginPath();
        paint.moveTo(x + 4, y - tall * .54);
        paint.lineTo(x - 21, y - tall * .72);
        paint.moveTo(x + 8, y - tall * .7);
        paint.lineTo(x + 27, y - tall * .88);
        paint.stroke();
        for (let j = 0; j < 5; j += 1) {
          const leafX = x - 23 + random() * 56;
          const leafY = y - tall * .78 + random() * 48;
          paint.fillStyle = j % 2 ? 'rgba(130, 65, 52, .75)' : 'rgba(171, 89, 55, .68)';
          paint.beginPath();
          paint.ellipse(leafX, leafY, 14 + random() * 9, 6 + random() * 7, random(), 0, Math.PI * 2);
          paint.fill();
        }
      }
    }
    for (let i = 0; i < 32; i += 1) {
      const x = random() * W;
      const y = 150 + random() * 440;
      paint.fillStyle = i % 2 ? 'rgba(201, 116, 64, .57)' : 'rgba(146, 64, 51, .65)';
      paint.save();
      paint.translate(x, y);
      paint.rotate(random() * 3);
      paint.beginPath();
      paint.ellipse(0, 0, 3 + random() * 3, 1.3, 0, 0, Math.PI * 2);
      paint.fill();
      paint.restore();
    }
    paint.fillStyle = colors.glow;
    for (let i = 0; i < 15; i += 1) {
      const x = random() * W;
      const y = 190 + random() * 290;
      paint.globalAlpha = .12 + random() * .18;
      paint.fillRect(x, y, 2, 2);
    }
    paint.globalAlpha = 1;
  }

  function drawKeepRuins(paint, random, colors) {
    for (let side = 0; side < 2; side += 1) {
      for (let i = 0; i < 4; i += 1) {
        const x = side === 0 ? 20 + i * 70 : 675 + i * 69;
        const y = 232 + random() * 120;
        const h = 52 + random() * 55;
        paint.fillStyle = '#1c2931';
        paint.fillRect(x, y - h, 37, h);
        paint.fillStyle = '#35424a';
        for (let row = 0; row < Math.floor(h / 15); row += 1) {
          paint.fillRect(x + 4 + (row % 2) * 8, y - h + row * 15, 25, 1);
        }
        paint.fillStyle = 'rgba(213, 177, 107, .58)';
        paint.fillRect(x + 14, y - h + 14, 8, 11);
      }
    }
    for (let i = 0; i < 15; i += 1) {
      const x = random() * W;
      const y = 147 + random() * 440;
      paint.fillStyle = 'rgba(78, 119, 134, .5)';
      paint.beginPath();
      paint.moveTo(x, y);
      paint.lineTo(x + random() * 12, y + 16 + random() * 17);
      paint.lineTo(x - 5, y + 30 + random() * 15);
      paint.closePath();
      paint.fill();
      paint.strokeStyle = 'rgba(180, 221, 215, .43)';
      paint.stroke();
    }
    paint.fillStyle = colors.glow;
    for (let i = 0; i < 9; i += 1) {
      paint.globalAlpha = .35;
      paint.fillRect(155 + i * 82, 114, 3, 8);
    }
    paint.globalAlpha = 1;
  }

  function drawBanners(paint, colors, biome) {
    for (const [x, y, color] of [[323, 99, '#d47c4d'], [638, 99, '#83bcb4']]) {
      paint.strokeStyle = '#5c5142';
      paint.lineWidth = 2;
      paint.beginPath();
      paint.moveTo(x, y - 34);
      paint.lineTo(x, y + 24);
      paint.stroke();
      paint.fillStyle = color;
      paint.beginPath();
      paint.moveTo(x + 1, y - 31);
      paint.lineTo(x + 25, y - 23);
      paint.lineTo(x + 15, y - 12);
      paint.lineTo(x + 1, y - 15);
      paint.closePath();
      paint.fill();
      paint.fillStyle = 'rgba(17, 22, 24, .75)';
      paint.beginPath();
      paint.arc(x + 11, y - 22, 3, 0, Math.PI * 2);
      paint.fill();
    }
    if (biome === 'marsh') {
      paint.strokeStyle = 'rgba(189, 172, 134, .18)';
      paint.lineWidth = 5;
      paint.beginPath();
      paint.moveTo(346, 149);
      paint.lineTo(392, 133);
      paint.moveTo(616, 143);
      paint.lineTo(660, 153);
      paint.stroke();
    }
  }

  function drawChampion(paint, x, y, factionId, scale = 1, variant = 0) {
    const cloth = FACTION_COLORS[factionId] || '#d0b37c';
    paint.save();
    paint.translate(x, y);
    paint.scale(scale, scale);
    paint.fillStyle = 'rgba(3, 7, 9, .58)';
    paint.beginPath();
    paint.ellipse(1, 11, 15, 7, 0, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = '#242a2c';
    paint.beginPath();
    paint.moveTo(-11, -7);
    paint.lineTo(-8, 3);
    paint.lineTo(-16, 13);
    paint.lineTo(-2, 9);
    paint.lineTo(3, 16);
    paint.lineTo(10, 4);
    paint.lineTo(8, -8);
    paint.closePath();
    paint.fill();
    paint.fillStyle = cloth;
    paint.beginPath();
    paint.moveTo(-7, -8);
    paint.lineTo(7, -8);
    paint.lineTo(11, 7);
    paint.lineTo(2, 14);
    paint.lineTo(-11, 6);
    paint.closePath();
    paint.fill();
    paint.fillStyle = '#555a55';
    paint.fillRect(-7, -8, 14, 13);
    paint.fillStyle = '#aeb2a4';
    paint.fillRect(-5, -7, 10, 8);
    paint.fillStyle = '#3b4140';
    paint.fillRect(-4, -5, 8, 5);
    paint.fillStyle = '#b87e4f';
    paint.fillRect(-7, -13, 14, 7);
    paint.fillStyle = '#d4c39f';
    paint.fillRect(-5, -12, 10, 3);
    paint.fillStyle = '#20272a';
    paint.fillRect(-3, -10, 6, 3);
    paint.fillStyle = cloth;
    paint.beginPath();
    paint.moveTo(-5, -14);
    paint.lineTo(-1, -23 - variant);
    paint.lineTo(3, -14);
    paint.closePath();
    paint.fill();
    paint.strokeStyle = '#d6c59c';
    paint.lineWidth = 2;
    paint.beginPath();
    paint.moveTo(10, -2);
    paint.lineTo(16, -19);
    paint.stroke();
    paint.fillStyle = '#d7b675';
    paint.beginPath();
    paint.arc(16, -20, 4, 0, Math.PI * 2);
    paint.fill();
    paint.strokeStyle = 'rgba(238, 202, 129, .7)';
    paint.lineWidth = 1;
    paint.beginPath();
    paint.arc(16, -20, 6, 0, Math.PI * 2);
    paint.stroke();
    paint.restore();
  }

  function drawTrooper(paint, x, y, factionId, index, order) {
    const color = FACTION_COLORS[factionId] || '#b99a66';
    const scale = .7 + Math.min(index, 4) * .015;
    paint.save();
    paint.translate(x, y);
    paint.scale(scale, scale);
    paint.fillStyle = 'rgba(3, 7, 9, .55)';
    paint.beginPath();
    paint.ellipse(1, 8, 9, 4, 0, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = '#2a3434';
    paint.beginPath();
    paint.moveTo(-7, -3); paint.lineTo(-5, 6); paint.lineTo(2, 8); paint.lineTo(8, 0); paint.lineTo(5, -8); paint.closePath();
    paint.fill();
    paint.fillStyle = index % 2 ? '#657e70' : '#506d67';
    paint.fillRect(-5, -6, 10, 11);
    paint.fillStyle = color;
    paint.fillRect(-5, -8, 10, 4);
    paint.fillStyle = '#c0b18e';
    paint.fillRect(-3, -6, 6, 3);
    paint.strokeStyle = order === 'advance' ? '#d0ae69' : '#a9c9c1';
    paint.lineWidth = 1.5;
    paint.beginPath();
    paint.moveTo(7, -1);
    paint.lineTo(11, -14 - (index % 2) * 3);
    paint.stroke();
    paint.restore();
  }

  function drawArmy(paint, x, y, count, factionId, command = 'advance') {
    const positions = [];
    for (let i = 0; i < count; i += 1) {
      const row = Math.floor(i / 4);
      const column = i % 4;
      const center = (Math.min(count, 4) - 1) / 2;
      positions.push({ x: x + (column - center) * 23, y: y + 26 + row * 22 });
    }
    positions.reverse().forEach((point, index) => drawTrooper(paint, point.x, point.y, factionId, index, command));
  }

  function drawEnemy(paint, enemy, time) {
    const x = enemy.x;
    const y = enemy.y;
    const phase = Math.sin(time / 210 + x * .01) * 1.2;
    const type = enemy.type;
    const boss = type === 'warden';
    const s = boss ? 1.65 : type === 'hound' ? .82 : 1;
    paint.save();
    paint.translate(x, y + phase);
    paint.scale(s, s);
    paint.fillStyle = 'rgba(2, 4, 7, .6)';
    paint.beginPath();
    paint.ellipse(0, 10, boss ? 26 : 16, boss ? 11 : 7, 0, 0, Math.PI * 2);
    paint.fill();
    if (type === 'hound') {
      paint.fillStyle = '#4a3935';
      paint.beginPath();
      paint.ellipse(0, 0, 16, 8, -.15, 0, Math.PI * 2);
      paint.fill();
      paint.fillRect(8, -8, 11, 8);
      paint.fillStyle = '#9d624a';
      paint.beginPath();
      paint.moveTo(13, -7); paint.lineTo(11, -17); paint.lineTo(17, -10); paint.fill();
      paint.beginPath();
      paint.moveTo(18, -5); paint.lineTo(22, -13); paint.lineTo(22, -4); paint.fill();
      paint.strokeStyle = '#261f20';
      paint.lineWidth = 3;
      for (const leg of [-9, 3, 10]) {
        paint.beginPath(); paint.moveTo(leg, 3); paint.lineTo(leg - 3, 12); paint.stroke();
      }
      paint.fillStyle = '#efb273';
      paint.fillRect(17, -5, 2, 2);
    } else if (type === 'shade') {
      paint.fillStyle = 'rgba(115, 103, 155, .86)';
      paint.beginPath();
      paint.moveTo(-13, 5); paint.lineTo(-10, -12); paint.lineTo(-6, -19); paint.lineTo(2, -16); paint.lineTo(9, -10); paint.lineTo(13, 5); paint.lineTo(7, 1); paint.lineTo(2, 7); paint.lineTo(-4, 1); paint.closePath();
      paint.fill();
      paint.fillStyle = '#d3c58b';
      paint.fillRect(-5, -9, 3, 2); paint.fillRect(3, -9, 3, 2);
      paint.strokeStyle = 'rgba(177, 159, 228, .8)';
      paint.beginPath(); paint.arc(0, -4, 17, Math.PI, Math.PI * 2); paint.stroke();
    } else {
      paint.fillStyle = boss ? '#343436' : '#464b47';
      paint.beginPath();
      paint.moveTo(-12, -7); paint.lineTo(-10, 4); paint.lineTo(-17, 12); paint.lineTo(0, 9); paint.lineTo(15, 12); paint.lineTo(10, -7); paint.closePath();
      paint.fill();
      paint.fillStyle = boss ? '#6b5b43' : '#869286';
      paint.fillRect(-9, -10, 18, 7);
      paint.fillStyle = boss ? '#9f8051' : '#b6c2b4';
      paint.fillRect(-6, -15, 12, 6);
      paint.fillStyle = '#151b1e';
      paint.fillRect(-5, -13, 10, 3);
      paint.fillStyle = boss ? '#e5bb70' : '#dbbc82';
      paint.fillRect(-3, -12, 2, 1); paint.fillRect(2, -12, 2, 1);
      paint.strokeStyle = boss ? '#c49e5f' : '#927e5e';
      paint.lineWidth = boss ? 4 : 2;
      paint.beginPath(); paint.moveTo(-12, -7); paint.lineTo(-20, -18); paint.moveTo(12, -6); paint.lineTo(18, -17); paint.stroke();
      if (boss) {
        paint.strokeStyle = '#dfbc7a'; paint.lineWidth = 2;
        paint.beginPath(); paint.arc(0, -15, 17, Math.PI, Math.PI * 2); paint.stroke();
        paint.fillStyle = '#c99e60'; paint.fillRect(-3, -30, 6, 8);
      }
    }
    paint.restore();
    const width = boss ? 62 : 37;
    const hpPct = Math.max(0, enemy.hp / enemy.maxHp);
    paint.fillStyle = 'rgba(5, 7, 10, .78)';
    paint.fillRect(x - width / 2, y - (boss ? 47 : 30), width, 4);
    paint.fillStyle = boss ? '#dcae68' : '#bd7863';
    paint.fillRect(x - width / 2 + 1, y - (boss ? 46 : 29), (width - 2) * hpPct, 2);
    if (boss) {
      paint.fillStyle = '#e0ccaa';
      paint.font = '7px monospace';
      paint.textAlign = 'center';
      paint.fillText('BELL-WARDEN', x, y - 51);
    }
  }

  function drawEffects(paint) {
    const effects = state.battle?.effects || [];
    for (const effect of effects) {
      const age = Runtime.effectAge(effect.at, Date.now());
      const progress = age / Runtime.EFFECT_LIFETIME_MS;
      const fade = 1 - progress;
      if (effect.type === 'bell') {
        paint.strokeStyle = `rgba(234, 201, 129, ${fade * .75})`;
        paint.lineWidth = 2;
        paint.beginPath();
        paint.arc(effect.x, effect.y, 35 + progress * 120, 0, Math.PI * 2);
        paint.stroke();
        paint.strokeStyle = `rgba(204, 174, 117, ${fade * .3})`;
        paint.beginPath(); paint.arc(effect.x, effect.y, 23 + progress * 65, 0, Math.PI * 2); paint.stroke();
      } else {
        paint.fillStyle = `rgba(236, 192, 116, ${fade * .6})`;
        paint.beginPath(); paint.arc(effect.x, effect.y, 3 + (1 - fade) * 5, 0, Math.PI * 2); paint.fill();
      }
    }
  }

  function renderWorld(time) {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.ceil(rect.width * ratio) || canvas.height !== Math.ceil(rect.height * ratio)) {
      canvas.width = Math.ceil(rect.width * ratio);
      canvas.height = Math.ceil(rect.height * ratio);
      state.pixelRatio = ratio;
    }
    const width = rect.width;
    const height = rect.height;
    const scale = Math.min(width / W, height / H);
    const offsetX = (width - W * scale) / 2;
    const offsetY = (height - H * scale) / 2;
    state.viewScale = scale;
    state.viewX = offsetX;
    state.viewY = offsetY;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11151b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * offsetX, ratio * offsetY);
    ctx.imageSmoothingEnabled = false;
    if (state.sceneKey !== state.territoryId || !state.sceneCanvas) buildScene(state.territoryId);
    ctx.drawImage(state.sceneCanvas, 0, 0);

    const haze = ctx.createLinearGradient(0, 130, 0, 505);
    haze.addColorStop(0, 'rgba(182, 194, 173, .07)');
    haze.addColorStop(.48, 'rgba(160, 173, 166, .025)');
    haze.addColorStop(1, 'rgba(8, 13, 17, .18)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 130, W, 410);
    for (let i = 0; i < 4; i += 1) {
      const drift = (time * (.004 + i * .0007) + i * 175) % 1120 - 80;
      const fog = ctx.createRadialGradient(drift, 260 + i * 62, 4, drift, 260 + i * 62, 150);
      fog.addColorStop(0, `rgba(181, 190, 174, ${.042 - i * .005})`);
      fog.addColorStop(1, 'rgba(173, 183, 168, 0)');
      ctx.fillStyle = fog;
      ctx.fillRect(drift - 170, 180 + i * 42, 340, 150);
    }

    const enemies = state.battle?.enemies || [
      { id: 'demo-salt-1', type: 'saltbound', name: 'Saltbound', x: 386, y: 247, hp: 48, maxHp: 48 },
      { id: 'demo-hound-1', type: 'hound', name: 'Mire Hound', x: 568, y: 248, hp: 38, maxHp: 38 },
    ];
    enemies.slice().sort((a, b) => a.y - b.y).forEach((enemy) => drawEnemy(ctx, enemy, time));

    if (state.inBattle && state.battle?.players?.length) {
      const remote = state.battle.players.filter((player) => player.id !== state.playerId).sort((a, b) => a.y - b.y);
      for (const player of remote) {
        drawArmy(ctx, player.x, player.y, player.troops, player.faction, player.command);
        drawChampion(ctx, player.x, player.y, player.faction, .88, 1);
        ctx.fillStyle = '#e0d7c4';
        ctx.font = '7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(player.name, player.x, player.y + 44);
        if (player.down) drawDownMark(ctx, player.x, player.y);
      }
    }

    const me = state.inBattle && state.battle?.players?.find((player) => player.id === state.playerId);
    const heroX = me ? state.localPosition.x : 478;
    const heroY = me ? state.localPosition.y : 415;
    drawArmy(ctx, heroX, heroY, state.player?.troops || 3, state.player?.faction, me?.command || 'advance');
    drawChampion(ctx, heroX, heroY, state.player?.faction, 1.22, 0);
    if (me?.down) drawDownMark(ctx, heroX, heroY);
    if (!state.inBattle) drawCampfires(ctx, time, territory().id);
    drawEffects(ctx);
    if (state.moveTarget && state.inBattle) {
      ctx.strokeStyle = 'rgba(236, 214, 167, .65)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(state.moveTarget.x, state.moveTarget.y, 8 + Math.sin(time / 120) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(236, 214, 167, .5)';
      ctx.fillRect(state.moveTarget.x - 1, state.moveTarget.y - 1, 2, 2);
    }
    if (state.pointerWorld && state.inBattle) {
      ctx.strokeStyle = 'rgba(229, 187, 119, .36)';
      ctx.beginPath(); ctx.arc(state.pointerWorld.x, state.pointerWorld.y, 6, 0, Math.PI * 2); ctx.stroke();
    }
    drawSkyMotes(ctx, time);
    updateBattlePolling(time);
    updateCampaignPolling(time);
  }

  function drawDownMark(paint, x, y) {
    paint.fillStyle = 'rgba(11, 14, 17, .74)';
    paint.beginPath(); paint.arc(x, y - 1, 20, 0, Math.PI * 2); paint.fill();
    paint.strokeStyle = '#c78069'; paint.lineWidth = 2;
    paint.beginPath(); paint.moveTo(x - 5, y - 6); paint.lineTo(x + 5, y + 4); paint.moveTo(x + 5, y - 6); paint.lineTo(x - 5, y + 4); paint.stroke();
  }

  function drawCampfires(paint, time, territoryId) {
    const ember = territoryId === 'orchard' ? '#eb8953' : territoryId === 'bellglass' ? '#dfbd78' : '#df9760';
    for (const [x, y] of [[338, 388], [624, 348]]) {
      const flicker = Math.sin(time / 80 + x) * 2;
      const glow = paint.createRadialGradient(x, y, 1, x, y, 45 + flicker);
      glow.addColorStop(0, 'rgba(230, 151, 87, .28)'); glow.addColorStop(1, 'rgba(230, 151, 87, 0)');
      paint.fillStyle = glow; paint.fillRect(x - 50, y - 50, 100, 100);
      paint.fillStyle = '#242421'; paint.fillRect(x - 8, y + 3, 17, 5);
      paint.fillStyle = ember; paint.beginPath(); paint.moveTo(x, y + 4); paint.lineTo(x - 5, y - 8 - flicker); paint.lineTo(x, y - 17); paint.lineTo(x + 5, y - 8 - flicker); paint.closePath(); paint.fill();
    }
  }

  function drawSkyMotes(paint, time) {
    for (let i = 0; i < 27; i += 1) {
      const seed = sceneSeed(state.territoryId) + i * 7919;
      const x = ((seed % 937) + time * (.002 + (i % 4) * .0004)) % W;
      const y = 150 + ((seed * .00017) % 400);
      const twinkle = .25 + (Math.sin(time / 420 + i * 3) + 1) * .19;
      paint.globalAlpha = twinkle;
      paint.fillStyle = i % 3 === 0 ? '#e8c988' : '#bac8b1';
      paint.fillRect(x, y, i % 5 === 0 ? 2 : 1, 1);
    }
    paint.globalAlpha = 1;
  }

  function frame(time) {
    const dt = Math.min(.055, Math.max(0, (time - (frame.last || time)) / 1000));
    frame.last = time;
    moveInput(dt, time);
    renderWorld(time);
    requestAnimationFrame(frame);
  }

  function attachControls() {
    canvas.addEventListener('pointerdown', pointerAction, { passive: false });
    window.addEventListener('keydown', keyDown, { passive: false });
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', () => state.held.clear());
    window.addEventListener('focus', () => { state.lastWorldPoll = 0; });
    window.addEventListener('resize', renderUI);
    document.querySelectorAll('.faction-choice').forEach((button) => {
      button.addEventListener('click', () => chooseFaction(button.dataset.faction));
    });
    document.querySelectorAll('.territory-card').forEach((button) => {
      button.addEventListener('click', () => {
        if (state.inBattle && state.battle?.status === 'active') leaveSiege();
        state.viewEpoch += 1;
        state.territoryId = button.dataset.territory;
        writeStorage(TERRITORY_KEY, state.territoryId);
        state.sceneKey = '';
        renderUI();
      });
    });
    $('#deploy-button').addEventListener('click', deploy);
    $('#redeploy-button').addEventListener('click', deploy);
    $('#map-button').addEventListener('click', leaveSiege);
    $('#return-map-button').addEventListener('click', leaveSiege);
    $('#recruit-button').addEventListener('click', () => act({ type: 'recruit' }));
    $('#strike-button').addEventListener('click', () => strike());
    $('#bell-button').addEventListener('click', () => act({ type: 'bell' }));
    $('#advance-button').addEventListener('click', () => issueCommand('advance'));
    $('#brace-button').addEventListener('click', () => issueCommand('brace'));
  }

  attachControls();
  renderUI();
  loadCampaign();
  requestAnimationFrame(frame);
})();
