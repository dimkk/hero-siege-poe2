(() => {
  'use strict';
  const FRONTIERS = {
    cinder: { name: 'Cinderfall March', note: 'The briar road burns again', glyph: '♨', boss: 'The Ashen Regent', palette: ['#16231f', '#26342d', '#b05b3f', '#f6b75f'] },
    fen: { name: 'Mourning Fen', note: 'The bells ring beneath the water', glyph: '◌', boss: 'The Drowned Cantor', palette: ['#102328', '#1e3d3c', '#3e8d7f', '#8ee0c6'] },
    meridian: { name: 'Pale Meridian', note: 'Noon has forgotten the sun', glyph: '⌁', boss: 'The Glass Hierophant', palette: ['#26212a', '#443a38', '#a88861', '#f2db9c'] }
  };
  const FACTION = {
    ember: { name: 'Ember Synod', sigil: '☼', color: '#f1ab63', glow: '#f28745' },
    veil: { name: 'Veilborn', sigil: '◖', color: '#b8a0fa', glow: '#9372ea' }
  };
  const id = getId();
  const sessionToken = getSessionToken();
  const name = localStorage.getItem('gloamward.name') || ('Warden ' + id.replace(/[^a-z0-9]/gi, '').slice(-3).toUpperCase());
  localStorage.setItem('gloamward.name', name);
  const canvas = document.getElementById('battlefield');
  const ctx = canvas.getContext('2d', { alpha: false });
  const byId = key => document.getElementById(key);
  let snapshot = null;
  let moveGoal = null;
  let lastMoveSent = 0;
  let toastTimer = 0;
  let lastShownRun = '';
  let lastClaimResponse = null;
  let keyState = Object.create(null);
  let previousFrame = performance.now();
  let lastStateAt = 0;
  let actionLock = false;

  function getId() {
    let current = localStorage.getItem('gloamward.player');
    if (!current) {
      current = window.crypto && crypto.randomUUID ? crypto.randomUUID() : ('warden-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem('gloamward.player', current);
    }
    return current;
  }

  function getSessionToken() {
    let secret = localStorage.getItem('gloamward.session');
    if (!secret) {
      secret = window.crypto && crypto.randomUUID ? crypto.randomUUID() : ('session-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem('gloamward.session', secret);
    }
    return secret;
  }

  function requestState() {
    return fetch('/api/state?playerId=' + encodeURIComponent(id) + '&name=' + encodeURIComponent(name), { cache: 'no-store', headers: { 'X-Gloamward-Session': sessionToken } }).then(r => r.json()).then(applyState);
  }

  function send(type, extra = {}, silent = false) {
    if (type !== 'move' && actionLock) return Promise.resolve(null);
    if (type !== 'move') actionLock = true;
    return fetch('/api/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: id, sessionToken, name, type, ...extra })
    }).then(async response => {
      const value = await response.json();
      if (value.campaign) applyState(value);
      if (!response.ok && value.error) {
        if (!silent && value.error !== 'Recovering.' && value.error !== 'Your blade is still turning.') showToast(value.error);
      } else if (value.message && !silent) showToast(value.message);
      if (type === 'claim' && response.ok) {
        lastClaimResponse = value;
        if (!value.duplicate && value.item) showToast('Spoils secured · ' + value.item.name + ' +' + value.xp + ' renown');
        renderInterface();
      }
      return value;
    }).catch(() => {
      byId('network-text').textContent = 'RECONNECTING';
      if (!silent) showToast('The shared frontier is out of reach. Trying again…');
      return null;
    }).finally(() => { if (type !== 'move') actionLock = false; });
  }

  function applyState(value) {
    snapshot = value;
    lastStateAt = Date.now();
    byId('network-text').textContent = 'FRONTIER SAVED';
    document.documentElement.dataset.faction = value.self && value.self.faction || '';
    renderInterface();
  }

  function showToast(message) {
    const toast = byId('toast');
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2400);
  }

  function renderInterface() {
    if (!snapshot) return;
    const campaign = snapshot.campaign;
    const battle = campaign.battle;
    const player = snapshot.self;
    const activeFront = FRONTIERS[battle.territoryId];
    const faction = FACTION[player.faction] || null;
    const living = battle.enemies.filter(e => !e.dead && e.hp > 0);
    const online = snapshot.players.length;
    byId('front-name').textContent = activeFront.name;
    byId('front-epithet').textContent = activeFront.note;
    byId('sortie-count').textContent = String(battle.depth).padStart(3, '0');
    byId('wave-count').innerHTML = String(battle.wave).padStart(2, '0') + ' <i>/ 03</i>';
    byId('season-depth').textContent = 'DEPTH ' + String(campaign.depth).padStart(2, '0');
    byId('map-depth').textContent = String(campaign.depth).padStart(2, '0');
    byId('battle-status').textContent = battle.phase === 'active' ? 'LIVE' : 'CLAIMED';
    byId('battle-status').classList.toggle('ended', battle.phase !== 'active');
    byId('battle-message').textContent = battle.message;
    byId('online-count').textContent = String(online);
    byId('field-presence').textContent = online + (online === 1 ? ' WARBAND IN THE FIELD' : ' WARBANDS IN THE FIELD');
    byId('field-player').textContent = player.name;
    byId('field-level').textContent = 'LEVEL ' + String(player.level).padStart(2, '0') + ' · ' + Math.round(player.hp) + ' VITALITY';
    byId('faction-emblem').textContent = faction ? faction.sigil : '✧';
    byId('faction-emblem').style.color = faction ? faction.color : '#e9ba7c';
    byId('faction-emblem').style.borderColor = faction ? faction.color + '99' : '';
    byId('commander-name').textContent = player.name;
    byId('commander-faction').textContent = faction ? faction.name.toUpperCase() : 'FACTION UNCHOSEN';
    byId('commander-level').textContent = 'LV ' + String(player.level).padStart(2, '0');
    byId('avatar-sigil').textContent = faction ? faction.sigil : '?';
    byId('avatar-sigil').style.color = faction ? faction.color : '';
    byId('coin-count').textContent = player.coins;
    byId('unit-count').textContent = String(player.units).padStart(2, '0');
    byId('party-count').textContent = String(player.units).padStart(2, '0') + ' / 08';
    byId('potion-count').textContent = player.potions + (player.potions === 1 ? ' TONIC' : ' TONICS');
    byId('loot-count').textContent = player.loot.length;
    byId('hp-text').innerHTML = Math.round(player.hp) + ' <i>/ 100</i>';
    byId('hp-bar').style.width = Math.max(0, player.hp) + '%';
    byId('down-count').textContent = player.downs ? player.downs + ' FALL' + (player.downs > 1 ? 'S' : '') : 'NO FALLS';
    const xpInLevel = player.xp - (player.level - 1) * (player.level - 1) * 100;
    const nextLevelAt = player.level * player.level * 100;
    byId('xp-bar').style.width = Math.min(100, xpInLevel / Math.max(1, nextLevelAt - (player.level - 1) * (player.level - 1) * 100) * 100) + '%';
    byId('xp-text').textContent = xpInLevel + ' / ' + (nextLevelAt - (player.level - 1) * (player.level - 1) * 100);
    byId('command-title').textContent = player.stance === 'advance' ? 'Advance' : 'Guard';
    byId('command-subtitle').textContent = player.stance === 'advance' ? 'TROOPS ENGAGED' : 'FORMATION HOLDS';
    byId('stance-copy').textContent = player.stance === 'advance' ? 'Marching in assault formation' : 'Shieldwall holding the line';
    byId('aside-command').classList.toggle('guard', player.stance === 'guard');
    byId('recruit-button').disabled = player.units >= 8 || player.coins < 22 || battle.phase !== 'active';
    byId('potion-button').disabled = !player.potions || player.hp >= 100 || battle.phase !== 'active';
    byId('attack-button').disabled = battle.phase !== 'active';
    byId('cleave-button').disabled = battle.phase !== 'active';
    renderTerritories(campaign);
    renderRoster(snapshot.players);
    const boss = living.find(e => e.type === 'marshal' || e.type === 'cantor' || e.type === 'hierophant');
    byId('boss-card').hidden = !boss;
    if (boss) {
      byId('boss-name').textContent = activeFront.boss;
      byId('boss-health').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%';
    }
    byId('battle-banner').hidden = battle.phase === 'active';
    const pending = (player.pendingRewards || []).filter(reward => !player.rewardRuns.includes(reward.runId));
    const modal = byId('spoils-overlay');
    const currentClaimed = battle.phase === 'victory' && player.rewardRuns.includes(battle.runId);
    const reward = pending[0] || (currentClaimed ? { runId: battle.runId, depth: battle.depth, territoryId: battle.territoryId, claimed: true } : null);
    if (reward && player.faction && byId('oath-overlay').hidden) {
      modal.hidden = false;
      if (lastShownRun !== reward.runId) {
        lastShownRun = reward.runId;
        lastClaimResponse = null;
      }
      const item = (lastClaimResponse && lastClaimResponse.runId === reward.runId ? lastClaimResponse.item : null) || player.loot.find(loot => loot.runId === reward.runId) || null;
      byId('spoils-copy').textContent = 'Your contribution shifted the frontier. Your banner now flies over ' + FRONTIERS[reward.territoryId].name + '.';
      byId('reward-name').textContent = item ? item.name : 'A sealed relic awaits';
      byId('reward-rarity').textContent = item ? item.rarity.toUpperCase() + ' · FROM ' + FRONTIERS[reward.territoryId].name.toUpperCase() : 'RELIC · RENOWN · CROWNS · TONIC';
      byId('reward-sigil').textContent = item ? item.sigil : '✧';
      byId('reward-xp').textContent = item ? '+' + lastClaimResponse.xp : '+' + (88 + reward.depth * 16);
      byId('reward-coins').textContent = item ? '+' + lastClaimResponse.coins : '+' + (34 + reward.depth * 6);
      const claimed = player.rewardRuns.includes(reward.runId);
      byId('claim-button').disabled = claimed;
      byId('claim-button').innerHTML = claimed ? 'SPOILS SECURED <span>✓</span>' : 'COLLECT SPOILS <span>→</span>';
      byId('next-button').hidden = battle.phase !== 'victory';
      byId('next-button').textContent = 'MARCH AGAIN · DEPTH ' + String(campaign.depth).padStart(2, '0');
    } else if (!reward) {
      modal.hidden = true;
      lastShownRun = '';
      lastClaimResponse = null;
    }
    if (player.faction) byId('oath-overlay').hidden = true;
    else byId('oath-overlay').hidden = false;
    if (!modal.hidden) byId('oath-overlay').hidden = true;
    const claimButton = byId('claim-button');
    claimButton.dataset.runId = reward ? reward.runId : '';
    const currentFront = FRONTIERS[battle.territoryId];
    document.body.dataset.terrain = battle.territoryId;
    canvas.setAttribute('aria-label', currentFront.name + '. Wave ' + battle.wave + ' of 3. Use WASD or click to move, and attack to fight.');
  }

  function renderTerritories(campaign) {
    const host = byId('territory-list');
    const battle = campaign.battle;
    host.innerHTML = '';
    Object.keys(FRONTIERS).forEach(key => {
      const territory = campaign.territories[key];
      const row = document.createElement('button');
      row.className = 'territory-row' + (campaign.selectedTerritoryId === key ? ' selected' : '') + (battle.territoryId === key ? ' current' : '');
      row.style.setProperty('--territory-glow', FRONTIERS[key].palette[2]);
      row.style.setProperty('--territory-light', FRONTIERS[key].palette[3]);
      row.type = 'button';
      row.setAttribute('aria-label', FRONTIERS[key].name + ', held by ' + (territory.owner === 'ember' ? 'Ember Synod' : 'Veilborn') + (campaign.selectedTerritoryId === key ? ', selected for the next sortie' : ', choose for next sortie'));
      row.innerHTML = '<span class="territory-glyph">' + FRONTIERS[key].glyph + '</span><span class="territory-info"><strong></strong><small></small></span><span class="owner-mark ' + (territory.owner === 'veil' ? 'veil' : '') + '">' + (territory.owner === 'ember' ? 'E' : 'V') + '</span>';
      row.querySelector('.territory-info strong').textContent = FRONTIERS[key].name;
      row.querySelector('.territory-info small').textContent = territory.owner === 'ember' ? 'EMBER HOLDS · ' + territory.sieges + ' SIEGES' : 'VEILBORN HOLD · ' + territory.sieges + ' SIEGES';
      row.addEventListener('click', () => send('select', { territoryId: key }, true).then(() => showToast(FRONTIERS[key].name + ' marked for your next sortie.')));
      host.appendChild(row);
    });
  }

  function renderRoster(players) {
    const host = byId('roster-list');
    host.innerHTML = '';
    const others = players.filter(p => p.id !== id);
    if (!others.length) {
      const empty = document.createElement('span');
      empty.className = 'roster-empty';
      empty.textContent = 'The fog keeps its own counsel.';
      host.appendChild(empty);
      byId('shared-note').textContent = 'Your actions change this shared siege.';
      return;
    }
    byId('shared-note').textContent = 'Every banner shifts the frontier.';
    others.slice(0, 4).forEach(p => {
      const item = document.createElement('div');
      item.className = 'roster-entry';
      const faction = FACTION[p.faction] || FACTION.veil;
      item.style.setProperty('--roster-color', faction.color);
      item.innerHTML = '<i></i><span></span><small></small>';
      item.querySelector('span').textContent = p.name;
      item.querySelector('small').textContent = faction.name.toUpperCase() + ' · ' + p.units + ' TROOPS';
      host.appendChild(item);
    });
  }

  function sizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  window.addEventListener('resize', sizeCanvas);
  sizeCanvas();

  function pointOnCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * 1000, y: (event.clientY - rect.top) / rect.height * 568 };
  }
  canvas.addEventListener('pointerdown', event => {
    if (!snapshot || snapshot.campaign.battle.phase !== 'active' || !snapshot.self.faction) return;
    const point = pointOnCanvas(event);
    const player = snapshot.self;
    const enemies = snapshot.campaign.battle.enemies.filter(e => !e.dead && e.hp > 0);
    const selected = enemies.some(e => Math.hypot(e.x - point.x, e.y - point.y) < 58);
    if (event.button === 0 && (selected || Math.hypot(point.x - player.x, point.y - player.y) < 100)) {
      send(event.shiftKey ? 'cleave' : 'attack');
      return;
    }
    moveGoal = { x: Math.max(70, Math.min(560, point.x)), y: Math.max(95, Math.min(530, point.y)) };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch' || !canvas.hasPointerCapture(event.pointerId)) return;
    const point = pointOnCanvas(event);
    moveGoal = { x: Math.max(70, Math.min(560, point.x)), y: Math.max(95, Math.min(530, point.y)) };
  });
  canvas.addEventListener('pointerup', event => { if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); });

  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    keyState[key] = true;
    if (event.repeat) return;
    if (key === ' ' || key === '2') send('cleave');
    else if (key === '1') send('attack');
    else if (key === '3') send('command');
    else if (key === '4' || key === 'e') send('potion');
    else if (key === 'r') send('recruit');
  });
  window.addEventListener('keyup', event => { keyState[event.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { keyState = Object.create(null); });

  byId('attack-button').addEventListener('click', () => send('attack'));
  byId('cleave-button').addEventListener('click', () => send('cleave'));
  byId('command-button').addEventListener('click', () => send('command'));
  byId('aside-command').addEventListener('click', () => send('command'));
  byId('potion-button').addEventListener('click', () => send('potion'));
  byId('recruit-button').addEventListener('click', () => send('recruit'));
  byId('inventory-button').addEventListener('click', openInventory);
  document.querySelectorAll('[data-faction]').forEach(button => button.addEventListener('click', () => send('choose', { faction: button.dataset.faction }).then(() => showToast('Your standard is raised. The frontier is shared.'))));
  byId('claim-button').addEventListener('click', () => {
    const runId = byId('claim-button').dataset.runId;
    if (runId) send('claim', { runId });
  });
  byId('next-button').addEventListener('click', () => send('next').then(result => { if (result && result.ok) { byId('spoils-overlay').hidden = true; showToast('The next sortie begins at depth ' + String(result.campaign.depth).padStart(2, '0') + '.'); } }));
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => { byId(button.dataset.close).hidden = true; }));
  document.querySelectorAll('.modal-scrim').forEach(scrim => scrim.addEventListener('pointerdown', event => { if (event.target === scrim && scrim.id === 'inventory-overlay') scrim.hidden = true; }));

  function openInventory() {
    if (!snapshot) return;
    const host = byId('inventory-list');
    host.innerHTML = '';
    if (!snapshot.self.loot.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-bag';
      empty.textContent = 'Your satchel is quiet. The tyrant is not.';
      host.appendChild(empty);
    } else snapshot.self.loot.forEach(item => {
      const row = document.createElement('div');
      row.className = 'inventory-item';
      row.innerHTML = '<i></i><span><strong></strong><small></small></span>';
      row.querySelector('i').textContent = item.sigil;
      row.querySelector('strong').textContent = item.name;
      row.querySelector('small').textContent = item.rarity.toUpperCase() + ' · ' + item.from;
      host.appendChild(row);
    });
    byId('inventory-overlay').hidden = false;
  }

  function movePlayer(dt, now) {
    if (!snapshot || snapshot.self.faction == null || snapshot.campaign.battle.phase !== 'active') return;
    const p = snapshot.self;
    let dx = 0, dy = 0;
    if (keyState.w || keyState.arrowup) dy--;
    if (keyState.s || keyState.arrowdown) dy++;
    if (keyState.a || keyState.arrowleft) dx--;
    if (keyState.d || keyState.arrowright) dx++;
    if (dx || dy) {
      const mag = Math.hypot(dx, dy) || 1;
      p.x = Math.max(70, Math.min(560, p.x + dx / mag * 205 * dt));
      p.y = Math.max(95, Math.min(530, p.y + dy / mag * 205 * dt));
      moveGoal = null;
    } else if (moveGoal) {
      const distance = Math.hypot(moveGoal.x - p.x, moveGoal.y - p.y);
      if (distance < 4) moveGoal = null;
      else {
        const step = Math.min(distance, 205 * dt);
        p.x += (moveGoal.x - p.x) / distance * step;
        p.y += (moveGoal.y - p.y) / distance * step;
      }
    }
    if ((dx || dy || moveGoal) && now - lastMoveSent > 130) {
      lastMoveSent = now;
      send('move', { x: Math.round(p.x), y: Math.round(p.y) }, true);
    }
  }

  function frame(now) {
    const dt = Math.min(.05, (now - previousFrame) / 1000);
    previousFrame = now;
    movePlayer(dt, now);
    drawScene(now / 1000);
    requestAnimationFrame(frame);
  }

  function drawScene(time) {
    const sx = canvas.width / 1000, sy = canvas.height / 568;
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    const campaign = snapshot && snapshot.campaign;
    const battle = campaign && campaign.battle;
    const terrainId = battle ? battle.territoryId : 'cinder';
    const palette = FRONTIERS[terrainId].palette;
    drawGround(time, terrainId, palette);
    drawTerrainDetails(time, terrainId, palette);
    drawAltar(time, palette);
    if (snapshot) {
      for (const foe of battle.enemies) if (!foe.dead && foe.hp > 0) drawEnemy(foe, time);
      for (const p of snapshot.players) if (p.id !== id) drawWarband(p, time, true);
      drawWarband({ ...snapshot.self, faction: snapshot.self.faction || 'ember' }, time, false);
    } else drawWarband({ x: 220, y: 360, units: 3, name: 'The Ashen Warden', faction: 'ember' }, time, false);
    drawDrift(time, palette);
    ctx.fillStyle = '#d3cab918';
    for (let y = 3; y < 568; y += 5) ctx.fillRect(0, y, 1000, .5);
  }

  function seeded(seed) {
    let s = seed;
    for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) | 0;
    return () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967295; };
  }

  function drawGround(time, id, pal) {
    const gradient = ctx.createLinearGradient(0, 0, 1000, 568);
    gradient.addColorStop(0, pal[0]); gradient.addColorStop(.54, pal[1]); gradient.addColorStop(1, '#1a171b');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1000, 568);
    const bloom = ctx.createRadialGradient(490, 280, 20, 510, 290, 490);
    bloom.addColorStop(0, pal[2] + '36'); bloom.addColorStop(1, '#10101800');
    ctx.fillStyle = bloom; ctx.fillRect(0, 0, 1000, 568);
    ctx.fillStyle = '#080a0d4d';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(190, 0); ctx.lineTo(90, 180); ctx.lineTo(0, 220); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1000, 0); ctx.lineTo(854, 0); ctx.lineTo(931, 162); ctx.lineTo(1000, 199); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 568); ctx.lineTo(0, 437); ctx.quadraticCurveTo(130, 390, 195, 568); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1000, 568); ctx.lineTo(815, 568); ctx.quadraticCurveTo(906, 427, 1000, 456); ctx.fill();
    ctx.strokeStyle = '#d8caa21c'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-20, 465); ctx.bezierCurveTo(205, 350, 340, 421, 542, 303); ctx.bezierCurveTo(684, 223, 835, 315, 1020, 184); ctx.stroke();
    ctx.strokeStyle = pal[3] + '23'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(-20, 464); ctx.bezierCurveTo(203, 349, 341, 420, 542, 303); ctx.bezierCurveTo(680, 225, 837, 315, 1010, 185); ctx.stroke();
    const rng = seeded(id + '-scatter');
    for (let i = 0; i < 82; i++) {
      const x = 12 + rng() * 976, y = 20 + rng() * 526, r = 1 + rng() * 4;
      ctx.fillStyle = i % 5 === 0 ? pal[3] + '50' : '#0a0c0d52';
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r, rng() * 2, 0, Math.PI * 2); ctx.fill();
      if (i % 9 === 0) { ctx.fillStyle = '#f6d48a30'; ctx.fillRect(x, y - 1, 6, 1); }
    }
    const cloud = ctx.createRadialGradient(500 + Math.sin(time * .18) * 35, 330, 40, 500, 330, 380);
    cloud.addColorStop(0, '#f0bb7930'); cloud.addColorStop(1, '#f0bb7900'); ctx.fillStyle = cloud; ctx.fillRect(0, 0, 1000, 568);
  }

  function drawTerrainDetails(time, id, pal) {
    if (id === 'cinder') {
      for (let i = 0; i < 18; i++) {
        const x = (i * 137 + 15) % 1000, y = 70 + (i * 83) % 435;
        drawThornTree(x, y, .56 + (i % 3) * .12, i % 2 ? '#101719' : '#111418', time, i);
      }
      drawBrokenGate(538, 293, pal[3]);
      drawBanner(307, 198, '#dc764d', 1); drawBanner(718, 421, '#bea077', -1);
    } else if (id === 'fen') {
      for (let i = 0; i < 11; i++) {
        const x = (i * 177 + 92) % 980, y = 75 + (i * 121) % 430;
        ctx.strokeStyle = i % 2 ? '#78c5a544' : '#b9ddaa45'; ctx.lineWidth = 1;
        for (let j = 0; j < 4; j++) { const xx = x + j * 5; ctx.beginPath(); ctx.moveTo(xx, y + 8); ctx.quadraticCurveTo(xx - 2, y - 8 - j % 2 * 5, xx + 4, y - 17); ctx.stroke(); }
      }
      ctx.fillStyle = '#112e2db7';
      [[155,153,82,24],[854,210,77,24],[183,434,104,27],[848,441,82,26]].forEach(p => { ctx.beginPath();ctx.ellipse(p[0],p[1],p[2],p[3],-.12,0,Math.PI*2);ctx.fill(); });
      drawBrokenGate(540, 294, pal[3]); drawBanner(327, 186, '#62b8a4', 1); drawBanner(733, 419, '#d4d0a0', -1);
    } else {
      for (let i = 0; i < 13; i++) {
        const x = (i * 151 + 40) % 1030, y = 110 + (i * 94) % 360;
        drawPillar(x, y, .58 + (i % 3) * .13, i % 2 ? '#403936' : '#322f32');
      }
      ctx.strokeStyle = '#d6bd7b43'; ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(490, 286, 150 + i * 48, 32 + i * 8, -.1, 0, Math.PI * 2); ctx.stroke(); }
      drawBrokenGate(540, 294, pal[3]); drawBanner(307, 205, '#c99e65', 1); drawBanner(742, 410, '#b7a6cd', -1);
    }
  }

  function drawThornTree(x, y, scale, color, time, index) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.fillStyle = '#080a0dcc'; ctx.beginPath(); ctx.ellipse(6, 5, 23, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(4, -31); ctx.lineTo(-10, -47); ctx.moveTo(4, -27); ctx.lineTo(20, -44); ctx.lineTo(23, -62); ctx.moveTo(1, -36); ctx.lineTo(-13, -65); ctx.stroke();
    ctx.strokeStyle = '#67614e'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-14, -62); ctx.lineTo(-10, -73); ctx.lineTo(-7, -65); ctx.moveTo(21, -43); ctx.lineTo(31, -51); ctx.lineTo(23, -50); ctx.stroke();
    if (index % 4 === 0) { ctx.fillStyle = '#e28648'; ctx.globalAlpha = .4 + Math.sin(time + index) * .15; ctx.beginPath(); ctx.arc(4, -25, 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  function drawPillar(x, y, scale, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.fillStyle = '#08090dcc'; ctx.beginPath(); ctx.ellipse(7, 4, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-9, 4); ctx.lineTo(-7, -37); ctx.lineTo(-3, -51); ctx.lineTo(10, -50); ctx.lineTo(14, -34); ctx.lineTo(15, 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c7ae8055'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-6, -34); ctx.lineTo(10, -34); ctx.moveTo(-3, -20); ctx.lineTo(13, -20); ctx.stroke();
    ctx.restore();
  }

  function drawBrokenGate(x, y, glow) {
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = '#111316'; ctx.lineWidth = 11; ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(-41, 17); ctx.lineTo(-40, -27); ctx.lineTo(-31, -49); ctx.lineTo(-8, -52); ctx.moveTo(7, -50); ctx.lineTo(31, -48); ctx.lineTo(42, -28); ctx.lineTo(42, 16); ctx.moveTo(-34, -12); ctx.lineTo(-14, -7); ctx.moveTo(20, -18); ctx.lineTo(40, -8); ctx.stroke();
    ctx.strokeStyle = glow + 'aa'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-41, 17); ctx.lineTo(-40, -27); ctx.lineTo(-31, -49); ctx.lineTo(-8, -52); ctx.moveTo(7, -50); ctx.lineTo(31, -48); ctx.lineTo(42, -28); ctx.lineTo(42, 16); ctx.stroke();
    ctx.restore();
  }

  function drawBanner(x, y, color, direction) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#15151a'; ctx.fillRect(-1, -38, 2, 41);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, -37); ctx.lineTo(23 * direction, -34); ctx.lineTo(17 * direction, -20); ctx.lineTo(0, -25); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f1d39b'; ctx.globalAlpha = .7; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(6 * direction, -32); ctx.lineTo(14 * direction, -27); ctx.stroke(); ctx.restore();
  }

  function drawAltar(time, pal) {
    const pulse = .8 + Math.sin(time * 2.1) * .12;
    ctx.save(); ctx.translate(515, 300);
    ctx.strokeStyle = pal[3] + '55'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, 0, (58 + i * 15) * pulse, 19 + i * 5, -.06, 0, Math.PI * 2); ctx.stroke(); }
    for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4 + time * .04); ctx.strokeStyle = pal[3] + '62'; ctx.beginPath(); ctx.moveTo(71, 0); ctx.lineTo(78, 0); ctx.lineTo(82, -4); ctx.stroke(); ctx.restore(); }
    const aura = ctx.createRadialGradient(0, -12, 2, 0, -12, 48 * pulse); aura.addColorStop(0, pal[3] + '55'); aura.addColorStop(1, pal[3] + '00'); ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, -12, 48 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141418'; ctx.beginPath(); ctx.moveTo(-27, 14); ctx.lineTo(-22, -2); ctx.lineTo(22, -2); ctx.lineTo(27, 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = pal[3] + '95'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = pal[3]; ctx.beginPath(); ctx.moveTo(0, -42); ctx.lineTo(8, -25); ctx.lineTo(3, -8); ctx.lineTo(-2, -13); ctx.lineTo(-7, -28); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = .5; ctx.fillStyle = '#fff0ae'; ctx.beginPath(); ctx.moveTo(0, -42); ctx.lineTo(1, -15); ctx.lineTo(-1, -15); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawWarband(player, time, remote) {
    const faction = FACTION[player.faction] || FACTION.veil;
    for (let i = 0; i < Math.max(0, player.units - 1); i++) {
      const angle = i * 2.4 + .8 + Math.sin(time * .9 + i) * .06;
      const radius = 25 + (i % 2) * 8;
      const x = player.x + Math.cos(angle) * radius, y = player.y + Math.sin(angle) * radius * .58 + 8;
      drawSoldier(x, y, faction.color, time, i);
    }
    drawChampion(player.x, player.y, player.faction, time, remote ? .8 : 1);
    if (remote) {
      ctx.font = '9px DM Mono, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#f2e8d8'; ctx.shadowColor = '#08080a'; ctx.shadowBlur = 7;
      ctx.fillText(player.name, player.x, player.y - 41); ctx.shadowBlur = 0;
    } else if (moveGoal) {
      ctx.strokeStyle = faction.color + 'aa'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(moveGoal.x, moveGoal.y, 10 + Math.sin(time * 7) * 2, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function drawSoldier(x, y, color, time, index) {
    const bounce = Math.sin(time * 4 + index) * 1.1;
    ctx.save(); ctx.translate(x, y + bounce);
    ctx.fillStyle = '#07080a85'; ctx.beginPath(); ctx.ellipse(1, 9, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#292329'; ctx.fillRect(-6, 1, 4, 8); ctx.fillRect(2, 1, 4, 8);
    ctx.fillStyle = '#a9a19a'; ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(7, -10); ctx.lineTo(9, 2); ctx.lineTo(-8, 3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#d5c2a4'; ctx.beginPath(); ctx.arc(0, -14, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(-2, -22); ctx.lineTo(1, -17); ctx.lineTo(5, -22); ctx.lineTo(7, -12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9b68f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(9, -8); ctx.lineTo(17, -22); ctx.stroke();
    ctx.restore();
  }

  function drawChampion(x, y, factionId, time, scale) {
    const faction = FACTION[factionId] || FACTION.ember;
    const bob = Math.sin(time * 4.2 + x * .03) * 1.5;
    ctx.save(); ctx.translate(x, y + bob); ctx.scale(scale, scale);
    ctx.fillStyle = '#0506089c'; ctx.beginPath(); ctx.ellipse(0, 13, 24, 9, -.05, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = faction.glow; ctx.shadowBlur = 13; ctx.fillStyle = faction.glow + '22'; ctx.beginPath(); ctx.ellipse(0, 4, 24, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#393033'; ctx.beginPath(); ctx.moveTo(-8, -13); ctx.lineTo(-20, 3); ctx.lineTo(-15, 9); ctx.lineTo(-1, 0); ctx.lineTo(7, 11); ctx.lineTo(16, 6); ctx.lineTo(9, -18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = faction.color + '9c'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-17, 3); ctx.lineTo(-5, -6); ctx.moveTo(8, -9); ctx.lineTo(14, 5); ctx.stroke();
    ctx.fillStyle = '#302c30'; ctx.fillRect(-8, 2, 6, 11); ctx.fillRect(3, 2, 6, 11);
    ctx.fillStyle = '#c6b7a1'; ctx.fillRect(-9, 10, 8, 4); ctx.fillRect(2, 10, 8, 4);
    ctx.fillStyle = '#aca69d'; ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(9, -14); ctx.lineTo(11, 2); ctx.lineTo(0, 7); ctx.lineTo(-11, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#605c61'; ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(-2, -12); ctx.lineTo(-1, 2); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = faction.color; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(3, -4); ctx.lineTo(0, 1); ctx.lineTo(-3, -4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0c8a8'; ctx.beginPath(); ctx.arc(0, -19, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b4a48'; ctx.beginPath(); ctx.moveTo(-9, -19); ctx.lineTo(-7, -28); ctx.lineTo(-2, -33); ctx.lineTo(0, -26); ctx.lineTo(4, -32); ctx.lineTo(8, -25); ctx.lineTo(9, -16); ctx.lineTo(4, -19); ctx.lineTo(0, -17); ctx.lineTo(-4, -19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = faction.color; ctx.beginPath(); ctx.moveTo(-2, -30); ctx.lineTo(0, -42); ctx.lineTo(4, -31); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f3d99a'; ctx.fillRect(3, -20, 2.5, 1.5);
    ctx.strokeStyle = '#e1c592'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(26, -35); ctx.stroke();
    ctx.fillStyle = '#c5b58f'; ctx.beginPath(); ctx.moveTo(26, -35); ctx.lineTo(31, -47); ctx.lineTo(32, -34); ctx.lineTo(26, -35); ctx.fill();
    ctx.fillStyle = '#38343c'; ctx.strokeStyle = faction.color; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(-14, -3, 8, 12, -.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = faction.color; ctx.beginPath(); ctx.arc(-14, -3, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawEnemy(enemy, time) {
    const big = ['marshal', 'cantor', 'hierophant'].includes(enemy.type);
    const scale = big ? 1.8 : enemy.type === 'wraith' ? 1.14 : 1;
    const col = enemy.type === 'husk' ? '#c3c675' : enemy.type === 'stitcher' ? '#81d6c8' : enemy.type === 'wraith' ? '#c7aaff' : enemy.type === 'cantor' ? '#82ded3' : enemy.type === 'hierophant' ? '#f1d59a' : '#ff996c';
    const bob = Math.sin(time * (big ? 2 : 3.5) + enemy.x) * 2;
    ctx.save(); ctx.translate(enemy.x, enemy.y + bob); ctx.scale(scale, scale);
    ctx.fillStyle = '#02040599'; ctx.beginPath(); ctx.ellipse(0, 13, big ? 22 : 15, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = col; ctx.shadowBlur = big ? 18 : 9;
    if (enemy.type === 'wraith' || enemy.type === 'cantor') {
      ctx.fillStyle = enemy.type === 'cantor' ? '#284b4a' : '#322943';
      ctx.beginPath(); ctx.moveTo(-12, -1); ctx.lineTo(-10, -22); ctx.lineTo(-6, -31); ctx.lineTo(3, -33); ctx.lineTo(12, -23); ctx.lineTo(10, -1); ctx.lineTo(19, 8); ctx.lineTo(9, 6); ctx.lineTo(1, 13); ctx.lineTo(-7, 6); ctx.lineTo(-17, 8); ctx.closePath(); ctx.fill();
    } else if (enemy.type === 'hierophant') {
      ctx.fillStyle = '#786244'; ctx.beginPath(); ctx.moveTo(-20, 9); ctx.lineTo(-15, -22); ctx.lineTo(-9, -31); ctx.lineTo(12, -31); ctx.lineTo(18, -20); ctx.lineTo(21, 9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8d39b'; ctx.beginPath(); ctx.moveTo(-10, -31); ctx.lineTo(-8, -44); ctx.lineTo(0, -35); ctx.lineTo(7, -48); ctx.lineTo(10, -31); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = enemy.type === 'husk' ? '#4d583e' : enemy.type === 'stitcher' ? '#36584f' : '#584037';
      ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(-13, -10); ctx.lineTo(-8, -24); ctx.lineTo(-2, -28); ctx.lineTo(10, -22); ctx.lineTo(14, -8); ctx.lineTo(10, 9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(-15, -34); ctx.lineTo(-13, -19); ctx.moveTo(7, -21); ctx.lineTo(16, -34); ctx.lineTo(14, -19); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = col; ctx.globalAlpha = .94; ctx.fillRect(-5, -17, 3, 2); ctx.fillRect(4, -17, 3, 2);
    ctx.globalAlpha = .8; ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-20, 4); ctx.moveTo(10, -5); ctx.lineTo(18, 2); ctx.stroke();
    if (big) {
      ctx.fillStyle = '#08090bd9'; ctx.fillRect(-28, -50, 56, 4); ctx.fillStyle = col; ctx.fillRect(-28, -50, 56 * Math.max(0, enemy.hp / enemy.maxHp), 4);
    }
    ctx.restore();
  }

  function drawDrift(time, pal) {
    const rng = seeded('gloamward-night');
    for (let i = 0; i < 34; i++) {
      const x = (rng() * 1000 + time * (5 + i % 5)) % 1000;
      const baseY = rng() * 568;
      const y = (baseY - time * (7 + i % 8)) % 568;
      const alpha = .18 + (Math.sin(time * 1.5 + i) + 1) * .15;
      ctx.globalAlpha = alpha; ctx.fillStyle = i % 3 === 0 ? pal[3] : '#e7a36d';
      ctx.beginPath(); ctx.arc(x, y < 0 ? y + 568 : y, i % 4 === 0 ? 1.6 : .9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function poll() {
    requestState().catch(() => { byId('network-text').textContent = 'RECONNECTING'; });
  }
  poll();
  setInterval(() => { if (document.visibilityState !== 'hidden' || Date.now() - lastStateAt > 20000) poll(); }, 850);
  requestAnimationFrame(frame);
})();
