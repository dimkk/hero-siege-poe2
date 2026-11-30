const canvas = document.querySelector('#battlefield');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const MAPS = {
  emberfen: {
    title: 'Emberfen Causeway', subtitle: 'The drowned road', gate: 'The Bell Gate',
    ground: '#51463a', tile: '#66533f', dark: '#342f2b', accent: '#b9683e', glow: '#e59b48', plant: '#667047', water: '#34484a',
    stones: ['#77604a', '#80694c', '#4c4036'], skies: ['#57412f', '#85553b', '#c07842']
  },
  gloamspire: {
    title: 'Gloamspire', subtitle: 'A keep without dawn', gate: 'The Dusk Gate',
    ground: '#393944', tile: '#4c4754', dark: '#262932', accent: '#9c5462', glow: '#d88a69', plant: '#54524d', water: '#343946',
    stones: ['#625b63', '#706574', '#383940'], skies: ['#393949', '#674552', '#a45962']
  },
  mosswake: {
    title: 'Mosswake Vale', subtitle: 'Where roots remember', gate: 'The Green Gate',
    ground: '#414a3c', tile: '#535b46', dark: '#2c352d', accent: '#9c7942', glow: '#c49a54', plant: '#708052', water: '#384747',
    stones: ['#697255', '#7b7957', '#424b3c'], skies: ['#3b4d3a', '#687247', '#a58a4f']
  }
};
const FACTIONS = {
  lantern: { name: 'Lantern Compact', color: '#e5b45b', dark: '#865a36', motto: 'Hold the line. Keep one light.' },
  briar: { name: 'Briar Throne', color: '#a9c47d', dark: '#4e714b', motto: 'Take back what the roots recall.' }
};
const keys = new Set();
const backgrounds = new Map();
const embers = Array.from({ length: 32 }, (_, i) => ({ x: (i * 397 + 83) % 1280, y: (i * 181 + 57) % 800, phase: i * 1.7, speed: .15 + (i % 5) * .05 }));
let playerId = localStorage.getItem('gloamward-player-id');
if (!playerId) {
  playerId = crypto.randomUUID ? crypto.randomUUID() : `wayfarer-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem('gloamward-player-id', playerId);
}
let territory = localStorage.getItem('gloamward-territory') || 'emberfen';
if (!MAPS[territory]) territory = 'emberfen';
let tier = Math.max(1, Math.min(25, Number(localStorage.getItem('gloamward-tier')) || 1));
let profile = null;
let room = null;
let campaign = { totalVictories: 0, territories: {} };
let hero = { x: 285, y: 430, hp: 100, maxHp: 100 };
let joined = false;
let activeOrder = 'rally';
let pointerHeld = false;
let touchAttackHeld = false;
let lastAim = { x: 700, y: 420 };
let lastMoveSent = 0;
let lastState = 0;
let lastFrame = performance.now();
let frame = 0;
let abilityReadyAt = 0;
let toastTimer = 0;
let seenVictory = localStorage.getItem('gloamward-last-victory') || '';
const overlay = document.querySelector('#banner-picker');
const victoryBanner = document.querySelector('#victory-banner');
const attackButton = document.querySelector('#touch-attack');
const abilityButton = document.querySelector('#ability-button');

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
function getBackground(id) {
  if (backgrounds.has(id)) return backgrounds.get(id);
  const map = MAPS[id] || MAPS.emberfen;
  const bg = document.createElement('canvas');
  bg.width = 1280; bg.height = 800;
  const g = bg.getContext('2d');
  g.imageSmoothingEnabled = false;
  const gradient = g.createLinearGradient(0, 0, 430, 800);
  gradient.addColorStop(0, map.ground); gradient.addColorStop(.6, map.tile); gradient.addColorStop(1, map.ground);
  g.fillStyle = gradient; g.fillRect(0, 0, 1280, 800);
  const rand = seeded(id.length * 3301 + id.charCodeAt(1) * 71);
  for (let y = 0; y < 800; y += 40) {
    for (let x = 0; x < 1280; x += 40) {
      const n = rand();
      g.fillStyle = n > .72 ? map.tile : n < .11 ? map.dark : 'rgba(0,0,0,0.035)';
      if (n > .11) g.fillRect(x + (n > .72 ? 0 : 3), y + (n > .72 ? 0 : 4), 38, 36);
      if (n > .56) {
        g.fillStyle = map.stones[Math.floor(rand() * map.stones.length)];
        g.fillRect(x + 5 + Math.floor(rand() * 24), y + 5 + Math.floor(rand() * 25), 3 + Math.floor(rand() * 9), 2 + Math.floor(rand() * 5));
      }
      if (n < .09) {
        g.fillStyle = map.plant;
        g.fillRect(x + 12, y + 13, 2, 11); g.fillRect(x + 8, y + 17, 9, 2); g.fillRect(x + 15, y + 20, 8, 2);
      }
    }
  }
  // The broken road is a lighter, scarred path running toward the gate.
  g.fillStyle = 'rgba(148,115,75,.16)';
  g.beginPath(); g.moveTo(230, 308); g.lineTo(1090, 325); g.lineTo(1090, 494); g.lineTo(210, 475); g.closePath(); g.fill();
  for (let i = 0; i < 28; i++) {
    const x = 270 + rand() * 760, y = 329 + rand() * 144;
    g.fillStyle = rand() > .5 ? 'rgba(199,165,109,.1)' : 'rgba(23,27,25,.16)';
    g.fillRect(x, y, 9 + rand() * 38, 2 + rand() * 7);
  }
  // Dead hedges, toppled stones and a few stubborn lanterns frame the causeway.
  for (let i = 0; i < 23; i++) {
    const x = 60 + rand() * 1010;
    const y = rand() > .48 ? 183 + rand() * 86 : 529 + rand() * 112;
    const thorn = rand() > .52;
    g.fillStyle = thorn ? map.plant : map.stones[Math.floor(rand() * map.stones.length)];
    g.fillRect(x, y, thorn ? 4 : 13 + rand() * 17, thorn ? 22 + rand() * 25 : 8 + rand() * 8);
    if (thorn) { g.fillRect(x - 7, y + 7, 18, 3); g.fillRect(x + 2, y + 17, 13, 3); }
    if (i % 7 === 1) {
      g.fillStyle = '#342b20'; g.fillRect(x + 18, y - 13, 4, 24);
      g.fillStyle = map.glow; g.fillRect(x + 15, y - 17, 10, 7);
      g.fillStyle = 'rgba(237,167,76,.18)'; g.fillRect(x + 8, y - 23, 24, 19);
    }
  }
  // Keep wall, broken crenellations, gate teeth and the hanging siege bell.
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(1032, 166, 248, 504);
  g.fillStyle = '#292b2b'; g.fillRect(1075, 184, 205, 455);
  g.fillStyle = map.stones[2]; g.fillRect(1086, 194, 194, 439);
  g.fillStyle = map.stones[0]; g.fillRect(1086, 194, 194, 18); g.fillRect(1086, 615, 194, 18);
  for (let x = 1092; x < 1270; x += 28) {
    g.fillStyle = map.stones[1]; g.fillRect(x, 183, 16, 16); g.fillRect(x, 609, 16, 16);
  }
  for (let y = 219; y < 598; y += 43) {
    for (let x = 1092; x < 1270; x += 48) {
      g.fillStyle = 'rgba(15,18,18,.18)'; g.fillRect(x + ((y / 43) % 2) * 20, y, 2, 31);
      g.fillStyle = 'rgba(194,176,140,.1)'; g.fillRect(x + 4, y + 4, 16, 2);
    }
  }
  g.fillStyle = '#252524'; g.fillRect(1054, 341, 173, 148);
  g.fillStyle = '#392f2d'; g.fillRect(1065, 353, 151, 128);
  g.fillStyle = '#171b1a'; g.fillRect(1080, 365, 121, 110);
  g.fillStyle = map.accent; g.fillRect(1087, 371, 108, 102);
  g.fillStyle = '#302624'; g.fillRect(1095, 379, 92, 94);
  for (let x = 1101; x < 1180; x += 17) {
    g.fillStyle = 'rgba(180,115,78,.3)'; g.fillRect(x, 382, 5, 88);
  }
  g.fillStyle = '#c18d4d'; g.fillRect(1127, 393, 5, 67); g.fillRect(1142, 393, 5, 67); g.fillRect(1127, 408, 20, 4);
  g.fillStyle = '#4d4337'; g.fillRect(1135, 318, 4, 39);
  g.fillStyle = map.glow; g.fillRect(1129, 347, 15, 14); g.fillRect(1131, 344, 11, 3);
  // Corner towers with lit slits.
  for (const y of [161, 623]) {
    g.fillStyle = '#27292a'; g.fillRect(1100, y, 83, 68);
    g.fillStyle = map.stones[0]; g.fillRect(1105, y + 5, 72, 58);
    g.fillStyle = '#242729'; g.fillRect(1127, y + 16, 8, 24);
    g.fillStyle = map.glow; g.fillRect(1129, y + 21, 4, 12);
    g.fillStyle = map.stones[1];
    for (let i = 0; i < 5; i++) g.fillRect(1098 + i * 18, y - 4, 12, 8);
  }
  // Murky edge pools and the darkening sky-line.
  g.fillStyle = 'rgba(10,17,17,.19)';
  g.beginPath(); g.ellipse(480, 245, 118, 28, -.08, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(692, 563, 124, 22, .04, 0, Math.PI * 2); g.fill();
  const vignette = g.createRadialGradient(620, 420, 170, 620, 420, 780);
  vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(3,5,6,.51)');
  g.fillStyle = vignette; g.fillRect(0, 0, 1280, 800);
  backgrounds.set(id, bg);
  return bg;
}

function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
function shadow(x, y, rx, ry, alpha = .35) {
  ctx.fillStyle = `rgba(0,0,0,${alpha})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}
function drawTroop(x, y, color, type, bob = 0) {
  y += Math.sin(frame * .045 + bob) * 1.2;
  shadow(x + 1, y + 5, 8, 3, .42);
  rect(x - 5, y - 13, 10, 15, '#282b29');
  rect(x - 4, y - 12, 8, 10, color);
  rect(x - 3, y - 20, 7, 8, '#c2ab7b');
  rect(x - 4, y - 21, 8, 3, '#292d2b');
  rect(x - 4, y + 2, 3, 5, '#242625'); rect(x + 1, y + 2, 3, 5, '#242625');
  if (type === 'archer') {
    rect(x + 5, y - 13, 2, 17, '#9c7850'); rect(x + 7, y - 14, 2, 11, color);
  } else {
    rect(x + 5, y - 26, 2, 27, '#8d7450'); rect(x + 3, y - 26, 6, 2, '#d6c090');
  }
}
function drawCompany(champ, troops, order, faction, seedOffset = 0) {
  const colors = FACTIONS[faction] || FACTIONS.lantern;
  const pikemen = Math.max(0, Number(troops?.pikes) || 0);
  const archers = Math.max(0, Number(troops?.archers) || 0);
  const shownPikes = Math.min(7, pikemen);
  const shownArchers = Math.min(3, archers);
  const spacing = 15;
  for (let i = 0; i < shownPikes; i++) {
    const row = Math.floor(i / 4), col = i % 4;
    const x = champ.x - 30 - col * spacing + row * 8;
    const y = champ.y + 26 + row * 15 + ((i + seedOffset) % 2) * 4;
    drawTroop(x, y, colors.color, 'pike', i + seedOffset);
  }
  for (let i = 0; i < shownArchers; i++) {
    drawTroop(champ.x - 61 - i * 15, champ.y + 9 + i * 13, '#8ea96d', 'archer', i + seedOffset + 2);
  }
  const orderColor = order === 'charge' ? '#d8755e' : order === 'hold' ? '#96bf78' : colors.color;
  ctx.globalAlpha = .85;
  rect(champ.x - 2, champ.y + 31 + Math.sin(frame * .04 + seedOffset) * 1.2, 4, 4, orderColor);
  ctx.globalAlpha = 1;
}
function drawChampion(champ, faction, troops, order, name, isLocal = false, hp = 100, maxHp = 100) {
  const colors = FACTIONS[faction] || FACTIONS.lantern;
  drawCompany(champ, troops, order, faction, isLocal ? 1 : 3);
  const bob = Math.sin(frame * .05 + champ.x) * 1.7;
  const y = champ.y + bob;
  shadow(champ.x, y + 10, 19, 7, .5);
  // Cloak, articulated armor, buckler and the champion's unmistakable long spear.
  ctx.fillStyle = '#302927'; ctx.beginPath(); ctx.moveTo(champ.x - 11, y - 11); ctx.lineTo(champ.x + 12, y - 10); ctx.lineTo(champ.x + 17, y + 12); ctx.lineTo(champ.x + 3, y + 19); ctx.lineTo(champ.x - 14, y + 12); ctx.fill();
  rect(champ.x - 11, y - 13, 21, 20, colors.dark);
  rect(champ.x - 8, y - 12, 16, 17, '#4b514b');
  rect(champ.x - 7, y - 9, 14, 8, colors.color);
  rect(champ.x - 7, y - 18, 14, 10, '#ccb78f');
  rect(champ.x - 9, y - 21, 18, 5, '#242a29');
  rect(champ.x - 4, y - 23, 9, 3, colors.color);
  rect(champ.x - 4, y - 14, 3, 2, '#f2cf7b'); rect(champ.x + 2, y - 14, 3, 2, '#f2cf7b');
  // Shield glint
  rect(champ.x - 19, y - 5, 7, 11, '#c3a96e'); rect(champ.x - 18, y - 4, 5, 9, '#44504a');
  rect(champ.x - 17, y - 2, 3, 4, colors.color);
  // Spear and pale blade.
  rect(champ.x + 11, y - 28, 2, 42, '#987b4e'); rect(champ.x + 8, y - 31, 8, 5, '#dad0b5'); rect(champ.x + 10, y - 34, 4, 4, '#e8d9b9');
  rect(champ.x - 8, y + 7, 5, 9, '#2a2b29'); rect(champ.x + 3, y + 7, 5, 9, '#2a2b29');
  if (maxHp > 0) {
    rect(champ.x - 20, y - 34, 40, 3, '#171918');
    rect(champ.x - 19, y - 33, 38 * Math.max(0, hp / maxHp), 1, hp < 36 ? '#c64d48' : '#82b878');
  }
  if (name) {
    ctx.textAlign = 'center'; ctx.font = isLocal ? 'bold 10px Georgia' : '9px Georgia';
    ctx.fillStyle = 'rgba(15,17,16,.8)'; ctx.fillRect(champ.x - 43, y - 49, 86, 12);
    ctx.fillStyle = colors.color; ctx.fillText(name.slice(0, 15), champ.x, y - 40);
  }
  if (order === 'charge' && isLocal) {
    rect(champ.x - 4, y + 19, 8, 2, '#d67962');
  }
}
function drawEnemy(enemy, regionId) {
  const map = MAPS[regionId] || MAPS.emberfen;
  const boss = enemy.type === 'boss', elite = enemy.type === 'elite';
  const bob = Math.sin(frame * (boss ? .025 : .065) + enemy.x) * (boss ? 2 : 1.7);
  const x = enemy.x, y = enemy.y + bob;
  if (boss) {
    shadow(x, y + 21, 43, 13, .54);
    // Antlered gate warden, with a broken halo and an ember-heart.
    rect(x - 28, y - 23, 56, 44, '#252423'); rect(x - 24, y - 31, 48, 48, '#443539');
    rect(x - 18, y - 29, 36, 37, map.accent); rect(x - 14, y - 18, 28, 25, '#363230');
    rect(x - 12, y - 5, 24, 15, '#bd654a'); rect(x - 7, y - 3, 14, 10, map.glow);
    rect(x - 18, y - 41, 9, 15, '#271f22'); rect(x - 25, y - 48, 8, 9, '#36292a');
    rect(x + 9, y - 41, 9, 15, '#271f22'); rect(x + 17, y - 48, 8, 9, '#36292a');
    rect(x - 12, y - 48, 4, 10, '#dbab67'); rect(x - 19, y - 56, 8, 9, '#dbab67');
    rect(x + 8, y - 48, 4, 10, '#dbab67'); rect(x + 11, y - 56, 8, 9, '#dbab67');
    rect(x - 8, y - 16, 5, 3, '#f3c277'); rect(x + 4, y - 16, 5, 3, '#f3c277');
    rect(x - 35, y - 7, 10, 31, '#352c2c'); rect(x + 25, y - 7, 10, 31, '#352c2c');
    rect(x - 34, y + 18, 16, 5, '#a75342'); rect(x + 18, y + 18, 16, 5, '#a75342');
    // Giant hooked blade.
    rect(x + 36, y - 36, 3, 62, '#7f674c'); rect(x + 29, y - 43, 15, 9, '#b8a180'); rect(x + 38, y - 48, 12, 6, '#c6ad83');
    rect(x - 32, y + 26, 64, 4, '#221f20'); rect(x - 31, y + 27, 62 * Math.max(0, enemy.hp / enemy.maxHp), 2, '#bf5e50');
    ctx.textAlign = 'center'; ctx.font = 'bold 10px Georgia'; ctx.fillStyle = '#f1d4ba'; ctx.fillText(enemy.name, x, y - 68);
    ctx.fillStyle = 'rgba(20,17,18,.9)'; ctx.fillRect(x - 54, y - 80, 108, 15);
    ctx.fillStyle = '#f1d4ba'; ctx.fillText(enemy.name, x, y - 69);
  } else {
    shadow(x, y + 7, 13, 5, .42);
    rect(x - 9, y - 12, 18, 18, elite ? '#393237' : '#292d2c');
    rect(x - 7, y - 18, 14, 10, elite ? '#7a5a4d' : '#657066');
    rect(x - 8, y - 21, 16, 5, '#272b29');
    rect(x - 5, y - 13, 4, 2, '#df9b67'); rect(x + 2, y - 13, 4, 2, '#df9b67');
    rect(x - 7, y + 5, 5, 7, '#252826'); rect(x + 3, y + 5, 5, 7, '#252826');
    if (elite) {
      rect(x + 9, y - 19, 2, 29, '#96734f'); rect(x + 11, y - 18, 2, 17, '#c8b88b');
      rect(x + 5, y - 21, 6, 3, map.accent);
    } else {
      rect(x + 7, y - 18, 3, 20, '#6b543b'); rect(x + 5, y - 19, 7, 3, '#a68a5e');
    }
    rect(x - 12, y - 28, 24, 2, '#211f1e'); rect(x - 11, y - 27, 22 * Math.max(0, enemy.hp / enemy.maxHp), 1, elite ? '#d28c63' : '#ad7062');
  }
}
function drawSiegeFx() {
  for (const ember of embers) {
    const y = (ember.y - frame * ember.speed + 800) % 800;
    const pulse = .4 + .3 * Math.sin(frame * .04 + ember.phase);
    ctx.globalAlpha = pulse;
    rect(ember.x + Math.sin(frame * .017 + ember.phase) * 4, y, 2, 2, '#efb566');
  }
  ctx.globalAlpha = 1;
  // Dust glow in front of the breach.
  const g = ctx.createRadialGradient(1050, 425, 12, 1050, 425, 160);
  g.addColorStop(0, 'rgba(236,133,58,.17)'); g.addColorStop(1, 'rgba(236,133,58,0)');
  ctx.fillStyle = g; ctx.fillRect(880, 250, 300, 350);
}
function drawAim() {
  if (!pointerHeld) return;
  ctx.globalAlpha = .64;
  ctx.strokeStyle = '#f0d28f'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(lastAim.x, lastAim.y, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(lastAim.x - 4, lastAim.y); ctx.lineTo(lastAim.x + 4, lastAim.y); ctx.moveTo(lastAim.x, lastAim.y - 4); ctx.lineTo(lastAim.x, lastAim.y + 4); ctx.stroke();
  ctx.globalAlpha = 1;
}
function draw() {
  frame++;
  ctx.drawImage(getBackground(territory), 0, 0);
  drawSiegeFx();
  if (room) {
    const all = [];
    for (const enemy of room.enemies || []) all.push({ type: 'enemy', y: enemy.y, value: enemy });
    for (const part of room.participants || []) {
      if (part.id === playerId) continue;
      all.push({ type: 'player', y: part.y, value: part });
    }
    all.sort((a, b) => a.y - b.y);
    for (const item of all) {
      if (item.type === 'enemy') drawEnemy(item.value, territory);
      else drawChampion(item.value, item.value.faction, item.value.troops, item.value.order, item.value.name, false, item.value.hp, item.value.maxHp);
    }
  }
  const troops = profile?.troops || { pikes: 4, archers: 1 };
  drawChampion(hero, profile?.faction || 'lantern', troops, activeOrder, profile?.name || 'Wayfarer', true, hero.hp, hero.maxHp);
  drawAim();
  requestAnimationFrame(draw);
}

function setToast(message) {
  const node = document.querySelector('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2200);
}
async function api(url, options = {}) {
  const response = await fetch(url, { cache: 'no-store', ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
  const value = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(value.error || `The war table is silent (${response.status}).`);
  return value;
}
function stateUrl() {
  const query = new URLSearchParams({ playerId, territory, tier: String(tier) });
  return `/api/state?${query}`;
}
function receiveState(data) {
  room = data.room;
  campaign = data.campaign;
  if (data.profile) {
    profile = data.profile;
    joined = true;
    const mine = room.participants.find(part => part.id === playerId);
    if (mine) {
      hero.x = mine.x; hero.y = mine.y; hero.hp = mine.hp; hero.maxHp = mine.maxHp;
      activeOrder = mine.order || profile.order || 'rally';
    }
    overlay.hidden = true;
  }
  renderHud(data);
  checkVictory(room);
}
async function pollState() {
  try {
    const data = await api(stateUrl());
    receiveState(data);
  } catch (error) { if (joined) setToast(error.message); }
  lastState = Date.now();
}
function renderHud(data = {}) {
  const map = MAPS[territory] || MAPS.emberfen;
  document.querySelector('#region-title').textContent = map.title;
  document.querySelector('#region-subtitle').textContent = map.subtitle;
  document.querySelector('#objective-label').textContent = `BREAK ${map.gate.toUpperCase()}`;
  document.querySelector('#tier-value').textContent = String(tier).padStart(2, '0');
  document.querySelector('#tier-current').textContent = String(tier).padStart(2, '0');
  document.querySelector('#tier-down').disabled = tier <= 1;
  document.querySelector('#tier-up').disabled = tier >= 25;
  for (const node of document.querySelectorAll('.region-tab')) node.classList.toggle('active', node.dataset.territory === territory);
  const progress = Math.max(0, Math.min(1, room?.gateProgress || 0));
  document.querySelector('#siege-progress').style.width = `${progress * 100}%`;
  document.querySelector('#progress-label').textContent = `${Math.floor(progress * 100)}%`;
  const phase = room?.phase === 'boss' ? 'GATEKEEPER · LAST STAND' : room?.phase === 'victory' ? 'SIEGE BROKEN · NEXT ASSAULT GATHERS' : `FIRST ASSAULT · WAVE ${room?.wave || 1}`;
  document.querySelector('#phase-label').textContent = phase;
  document.querySelector('#enemy-count').textContent = `${room?.enemies?.length || 0} HOSTILES`;
  const boss = room?.enemies?.find(enemy => enemy.type === 'boss');
  const bossCallout = document.querySelector('#boss-callout');
  bossCallout.hidden = !boss;
  if (boss) {
    document.querySelector('#boss-name').textContent = boss.name;
    document.querySelector('#boss-health-bar').style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;
  }
  if (profile) {
    const faction = FACTIONS[profile.faction] || FACTIONS.lantern;
    document.querySelector('#hero-name').textContent = profile.name;
    document.querySelector('#hero-level').textContent = `LV ${String(profile.level).padStart(2, '0')}`;
    document.querySelector('#xp-progress').style.width = `${Math.min(100, profile.xp / (profile.level * 120) * 100)}%`;
    document.querySelector('#xp-label').innerHTML = `${profile.xp} / ${profile.level * 120} XP <span>·</span> <b>${profile.essence} ESSENCE</b>`;
    document.querySelector('#faction-name').textContent = faction.name;
    document.querySelector('#faction-motto').textContent = faction.motto;
    document.querySelector('#troop-label').textContent = profile.faction === 'briar' ? 'Briar pikes' : 'Lantern pikes';
    document.querySelector('#archer-label').textContent = territory === 'mosswake' ? 'Thorn archers' : territory === 'gloamspire' ? 'Grave archers' : 'Fen archers';
    document.querySelector('#banner-swatch').classList.toggle('briar', profile.faction === 'briar');
    document.querySelector('#banner-swatch').style.borderColor = faction.color;
    document.querySelector('#pike-count').textContent = profile.troops?.pikes || 0;
    document.querySelector('#archer-count').textContent = profile.troops?.archers || 0;
    document.querySelector('#troop-total').textContent = Number(profile.troops?.pikes || 0) + Number(profile.troops?.archers || 0);
    document.querySelector('#recruit-button').disabled = profile.essence < 6 || Number(profile.troops?.pikes || 0) >= 20;
  }
  document.querySelector('#order-label').textContent = activeOrder.toUpperCase();
  for (const button of document.querySelectorAll('.order-button')) button.classList.toggle('selected', button.dataset.order === activeOrder);
  document.querySelector('#world-victories').textContent = String(campaign.totalVictories || 0);
  const regionData = campaign.territories?.[territory];
  if (regionData) {
    const owner = regionData.control;
    document.querySelector('#territory-owner').textContent = owner === 'wild' ? 'UNCLAIMED' : owner === 'contested' ? 'CONTESTED' : owner === 'lantern' ? 'LANTERN COMPACT' : 'BRIAR THRONE';
    document.querySelector('#territory-owner').style.color = owner === 'lantern' ? FACTIONS.lantern.color : owner === 'briar' ? FACTIONS.briar.color : '#d8ba7b';
    document.querySelector('#lantern-influence').textContent = String(regionData.influence?.lantern || 0);
    document.querySelector('#briar-influence').textContent = String(regionData.influence?.briar || 0);
  }
  const siegeLeader = room?.factionDamage?.leader || 'even';
  const leadNode = document.querySelector('#front-runner');
  leadNode.textContent = siegeLeader === 'lantern' ? 'LANTERN LEADS' : siegeLeader === 'briar' ? 'BRIAR LEADS' : 'EVEN';
  leadNode.style.color = siegeLeader === 'lantern' ? FACTIONS.lantern.color : siegeLeader === 'briar' ? FACTIONS.briar.color : '#d8ba7b';
  for (const [id, regionData] of Object.entries(campaign.territories || {})) {
    const node = document.querySelector(`#owner-${id}`);
    if (!node) continue;
    const owner = regionData.control;
    node.textContent = owner === 'wild' ? 'WILD' : owner === 'contested' ? 'TIED' : owner === 'lantern' ? 'LANTERN' : 'BRIAR';
    node.classList.toggle('lantern-owner', owner === 'lantern');
    node.classList.toggle('briar-owner', owner === 'briar');
  }
  const participants = room?.participants || [];
  document.querySelector('#online-count').textContent = String(Math.max(1, participants.length));
  const list = document.querySelector('#player-list');
  if (participants.length > 1) {
    list.innerHTML = participants.slice(0, 4).map(part => `<div class="player-chip" style="--player-color:${FACTIONS[part.faction]?.color || '#ddd'}"><i></i><span>${escapeText(part.name)}${part.id === playerId ? ' (you)' : ''}</span><small>${part.order || 'rally'}</small></div>`).join('');
  } else list.innerHTML = '<span class="muted">Waiting for another champion…</span>';
}
function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
async function createCharacter(faction) {
  const name = document.querySelector('#character-name').value.trim() || 'Wayfarer';
  try {
    const data = await api('/api/join', { method: 'POST', body: JSON.stringify({ playerId, name, faction, territory, tier }) });
    receiveState(data);
    setToast(`${FACTIONS[faction].name} answers the bell.`);
  } catch (error) { setToast(error.message); }
}
async function switchBattle(nextTerritory = territory, nextTier = tier) {
  territory = nextTerritory;
  tier = Math.max(1, Math.min(25, nextTier));
  localStorage.setItem('gloamward-territory', territory);
  localStorage.setItem('gloamward-tier', String(tier));
  renderHud();
  if (profile) {
    try {
      receiveState(await api('/api/join', { method: 'POST', body: JSON.stringify({ playerId, name: profile.name, faction: profile.faction, territory, tier }) }));
    } catch (error) { setToast(error.message); }
  } else {
    await pollState();
  }
}
async function sendAction(type, payload = {}) {
  if (!joined || !profile) return null;
  try {
    const data = await api('/api/action', { method: 'POST', body: JSON.stringify({ playerId, territory, tier, type, ...payload }) });
    if (data.profile) profile = data.profile;
    if (data.room) room = data.room;
    return data;
  } catch (error) {
    if (!error.message.includes('cooldown')) setToast(error.message);
    return null;
  }
}
function checkVictory(nextRoom) {
  const event = nextRoom?.lastVictory;
  if (!event || seenVictory === event.id) return;
  seenVictory = event.id;
  localStorage.setItem('gloamward-last-victory', event.id);
  const reward = profile?.rewards?.[event.id];
  const gained = reward ? `${reward.xp} XP · ${reward.essence} essence · ${reward.loot}` : 'Territory influence advances beneath your banner.';
  document.querySelector('#victory-title').textContent = `${event.boss} is broken`;
  document.querySelector('#victory-detail').textContent = `${gained}. ${event.territoryName} now ${event.control === 'lantern' ? 'leans toward the Lantern Compact' : event.control === 'briar' ? 'leans toward the Briar Throne' : 'stands contested'}.`;
  victoryBanner.hidden = false;
  api('/api/action', { method: 'POST', body: JSON.stringify({ playerId, territory, tier, type: 'claim', victoryId: event.id }) }).catch(() => {});
  setTimeout(pollState, 120);
}
function attack() {
  let aim = lastAim;
  if (touchAttackHeld || keys.has('Space')) {
    const nearest = (room?.enemies || []).slice().sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y))[0];
    if (nearest && Math.hypot(nearest.x - hero.x, nearest.y - hero.y) <= 180) aim = nearest;
    else aim = { x: hero.x + 90, y: hero.y };
  }
  sendAction('attack', { aimX: Math.round(aim.x), aimY: Math.round(aim.y) });
}
function useAbility() {
  if (!joined || Date.now() < abilityReadyAt) return;
  abilityReadyAt = Date.now() + 10000;
  sendAction('ability', { aimX: Math.round(hero.x), aimY: Math.round(hero.y) });
  showAbilityCooldown();
}
function showAbilityCooldown() {
  const remain = Math.max(0, abilityReadyAt - Date.now());
  const label = document.querySelector('#ability-ready');
  abilityButton.classList.toggle('cooldown', remain > 0);
  if (remain > 0) {
    label.textContent = `${Math.ceil(remain / 1000)} SEC`;
    setTimeout(showAbilityCooldown, Math.min(1000, remain));
  } else label.textContent = 'READY';
}
function startAttack() { if (pointerHeld || touchAttackHeld) return; pointerHeld = true; attack(); }
function startTouchAttack() { if (touchAttackHeld) return; touchAttackHeld = true; attack(); }
function stopAttack() { pointerHeld = false; touchAttackHeld = false; }
function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * 1280 / rect.width, y: (event.clientY - rect.top) * 800 / rect.height };
}
function pressKey(code) {
  keys.add(code);
  if (code === 'Space') startAttack();
}
function releaseKey(code) {
  keys.delete(code);
  if (code === 'Space') stopAttack();
}
function frameUpdate(now) {
  const dt = Math.min(.04, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (joined) {
    let dx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    let dy = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    const mag = Math.hypot(dx, dy) || 1;
    if (dx || dy) {
      hero.x = Math.max(58, Math.min(1210, hero.x + dx / mag * 205 * dt));
      hero.y = Math.max(150, Math.min(724, hero.y + dy / mag * 205 * dt));
    }
    if (now - lastMoveSent > 100) {
      lastMoveSent = now;
      sendAction('move', { x: Math.round(hero.x), y: Math.round(hero.y) });
    }
    if ((pointerHeld || touchAttackHeld) && now - (frameUpdate.lastStrike || 0) > 370) {
      frameUpdate.lastStrike = now; attack();
    }
    if (now - lastState > 1100) pollState();
  }
  requestAnimationFrame(frameUpdate);
}

canvas.addEventListener('pointermove', event => { lastAim = pointerPosition(event); });
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  lastAim = pointerPosition(event);
  startAttack();
  try { canvas.setPointerCapture(event.pointerId); } catch {}
});
canvas.addEventListener('contextmenu', event => event.preventDefault());
window.addEventListener('pointerup', stopAttack);
window.addEventListener('pointercancel', stopAttack);
window.addEventListener('blur', () => { keys.clear(); stopAttack(); });
window.addEventListener('keydown', event => {
  if (event.target instanceof HTMLInputElement) return;
  const code = event.code;
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code)) event.preventDefault();
  pressKey(code);
  if (!event.repeat && code === 'KeyF') useAbility();
  if (!event.repeat && ['Digit1','Digit2','Digit3'].includes(code)) setOrder(['rally','hold','charge'][Number(code.at(-1)) - 1]);
});
window.addEventListener('keyup', event => releaseKey(event.code));
for (const button of document.querySelectorAll('.faction-choice')) button.addEventListener('click', () => createCharacter(button.dataset.faction));
for (const button of document.querySelectorAll('.region-tab')) button.addEventListener('click', () => switchBattle(button.dataset.territory, tier));
document.querySelector('#tier-down').addEventListener('click', () => switchBattle(territory, tier - 1));
document.querySelector('#tier-up').addEventListener('click', () => switchBattle(territory, tier + 1));
document.querySelector('#recruit-button').addEventListener('click', async () => {
  const result = await sendAction('recruit');
  if (result?.profile) { profile = result.profile; renderHud(); setToast('Two pikes join the company.'); }
});
async function setOrder(order) {
  activeOrder = order;
  renderHud();
  await sendAction('command', { order });
}
for (const button of document.querySelectorAll('.order-button')) button.addEventListener('click', () => setOrder(button.dataset.order));
abilityButton.addEventListener('click', useAbility);
document.querySelector('#victory-dismiss').addEventListener('click', () => { victoryBanner.hidden = true; });
attackButton.addEventListener('pointerdown', event => { event.preventDefault(); startTouchAttack(); });
document.querySelector('#touch-ability').addEventListener('pointerdown', event => { event.preventDefault(); useAbility(); });
for (const button of document.querySelectorAll('.touch-pad button')) {
  const code = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[button.dataset.dir];
  button.addEventListener('pointerdown', event => { event.preventDefault(); pressKey(code); try { button.setPointerCapture(event.pointerId); } catch {} });
  button.addEventListener('pointerup', () => releaseKey(code));
  button.addEventListener('pointercancel', () => releaseKey(code));
  button.addEventListener('lostpointercapture', () => releaseKey(code));
}

async function init() {
  renderHud();
  try {
    const data = await api(stateUrl());
    receiveState(data);
    if (!data.profile) overlay.hidden = false;
  } catch (error) { setToast(error.message); }
  setInterval(pollState, 1100);
  requestAnimationFrame(draw);
  requestAnimationFrame(frameUpdate);
}
init();
