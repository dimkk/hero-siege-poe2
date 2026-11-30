# Gloamward Browser RPG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a playable browser siege RPG with faction-shared battles, persistent characters and territory, and repeatable difficulty tiers.

**Architecture:** A dependency-free Node HTTP server owns profiles, campaign state, and live battle simulations. Same-faction players share one battle per territory; browser clients poll snapshots and submit actions. Persistent campaign data is atomically stored as JSON, while battles remain in memory.

**Tech Stack:** Node 22+, built-in `node:http`, browser Canvas/HTML/CSS/JavaScript, `node:test` or a runnable Node smoke script; no runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-11-30-gloamward-design.md`

## Global Constraints

- Use browser-native HTML/CSS/Canvas/JavaScript with first-party code.
- Provide `npm start`, `npm run dev`, respect `PORT`, and run in Bolt/WebContainer and Node 22+.
- Use no external images, fonts, API keys, paid services, or native addons.
- Include a README with controls, startup, multiplayer behavior, and actual persistence boundaries.
- Character and completed campaign progression survive server restarts; duplicate reward requests are harmless.

## Review Focus

- Unknown player, faction, territory, action, or reward IDs must return a client error without corrupting saved state.
- Repeated victory reward requests, including after restart, must return the same receipt without adding XP, currency, or loot again.
- Two same-faction players must see the same battle and an action from either must change the same enemy state; a second faction may run its own siege of the same territory.
- Concurrent faction victories must each increment territory tier and the last completed victory must own the territory.
- Oversized or malformed JSON bodies must be rejected without crashing the server.

---

### Task 1: Specify the cross-session smoke journey

**Files:**
- Create: `package.json`
- Create: `smoke.js`

**Interfaces:**
- The smoke script calls the same Node HTTP request handler without opening a TCP socket and points the game store at a temporary save file.
- It creates two same-faction character IDs and one rival-faction ID, verifies shared and separate battle state, recruits/commands troops, clears both sieges, checks XP/loot/territory tier, repeats a reward request, reloads the JSON store, and confirms the same receipt and campaign state.

- [x] **Step 1: Write the failing HTTP-handler smoke script and package scripts** (`start`, `dev`, `smoke`).
- [x] **Step 2: Run `npm run smoke` and confirm it fails because the server handler factory is not exported yet.**
- [x] **Step 3: Keep the script dependency-free and make failures print the failed journey assertion.**

### Task 2: Implement persisted game rules and HTTP API

**Files:**
- Create: `server/game.js` — profiles, faction selection, battles, waves, rewards, troop commands, territory capture.
- Create: `server/store.js` — JSON load and atomic temp-file rename.
- Create: `server/app.js` — HTTP routes, bounded JSON parsing, and static assets.
- Create: `server/server.js` — load persistent state and bind on the configured `PORT`.
- Modify: `package.json` — point scripts at the server.
- Test: `smoke.js`

**Interfaces:**
- `createGame(savedData, { onSave, now })` exposes `bootstrap(playerId)`, `selectFaction(playerId, factionId)`, `joinBattle(playerId, territoryId)`, `battleSnapshot(playerId, territoryId)`, `act(playerId, territoryId, action)`, and `reward(playerId, battleId)`.
- `loadStore(filePath)` returns initialized persistent state when missing and reports malformed saved JSON rather than silently erasing it; `saveStore(filePath, state)` writes through a sibling temporary file and rename.
- HTTP: `GET /api/bootstrap?playerId=…`; `POST /api/faction`; `POST /api/join`; `GET /api/battle?playerId=…&territoryId=…`; `POST /api/action`; `POST /api/reward`; `GET /api/health`.
- `server/app.js` exports `createServer({ game, publicDir })`, returning an unbound `http.Server` so route tests do not need socket permission; `server/server.js` listens on `0.0.0.0` and honors `PORT`.
- Player IDs are generated in the browser and validated as bounded strings. Battle state is keyed by territory and faction. Victory saves territory capture, tier increment, faction score, player progression, and one receipt per joined participant together.

- [x] **Step 1: Add failing smoke assertions for same-faction shared state, a separate rival-faction siege, an action changing the shared enemy, troop recruitment/commands, victory progression, and duplicate rewards.**
- [x] **Step 2: Run `npm run smoke` and confirm the missing routes/state produce the expected failure.**
- [x] **Step 3: Implement persistent state, server-owned wave/boss transitions, reward receipts, and bounded route input.**
- [x] **Step 4: Make abandoned or restarted live battles recover at the territory's current tier; revive fallen players automatically.**
- [x] **Step 5: Run `npm run smoke` and confirm it passes, including a server restart.**
- [x] **Step 6: Add smoke assertions for invalid IDs and oversize/malformed request bodies, then rerun it.**

### Task 3: Build the illustrated playable battlefield client

**Files:**
- Create: `public/index.html` — game canvas and semantic HUD/overlays.
- Create: `public/styles.css` — responsive dark-fantasy game interface.
- Create: `public/app.js` — canvas scene, UI state, API client, controls, rendering.

**Interfaces:**
- Uses the `/api` routes and snapshot shape from Task 2.
- Canvas world coordinates are 960×600 and scale to the available viewport. Territory ID selects a deterministic scene palette, landmarks, and decorative terrain.
- Inputs: WASD/arrows or click/tap on ground to move the champion; pointer/tap or Space strikes; Q uses the bell burst; Z/X order troops to advance/brace; R recruits; territory cards deploy; Escape returns to campaign view.

- [x] **Step 1: Build the entry HUD over a rendered battlefield, champion, and troop formation; show faction selection without replacing the scene with a landing page.**
- [x] **Step 2: Add distinct Rookfen, Sable Orchard, and Bellglass scenes with original canvas-drawn terrain, enemies, hit effects, fog, and boss silhouette.**
- [x] **Step 3: Wire faction choice, territory selection, deploy, polling, and rendering of remote players/enemy/boss state.**
- [x] **Step 4: Wire keyboard, pointer, and touch actions; show health, XP, level, currency, troop count/orders, territory owner/tier, and victory loot.**
- [x] **Step 5: Verify the served page and static assets over HTTP and run the full smoke journey.**

### Task 4: Document the runnable artifact and verify delivery

**Files:**
- Create: `README.md`
- Create: `.gitignore`
- Test: `smoke.js`

- [x] **Step 1: Document title, controls, startup/dev commands, how to open two player sessions, shared battle behavior, and exact disk persistence limits.**
- [x] **Step 2: Ignore generated save data and temporary JSON files without hiding source assets.**
- [x] **Step 3: Verify the server reads a custom `PORT` and serves `/api/health` and `/` through the unbound HTTP handler; attempt `npm start` and record whether sandbox socket policy allows a live bind.**
- [x] **Step 4: Run `npm run smoke`; confirm two-player battle, rewards, campaign advancement, deduplication, and restart persistence.**

## Self-review

- Spec coverage: client and visual hierarchy (Task 3); pointer/touch/keyboard controls (Task 3); three territories, boss, loot, and repeatable tier (Tasks 2–3); two-player shared battle and faction outcomes (Tasks 1–2); persistence and deduplication (Tasks 1–2, 4); Node/Bolt startup and `PORT` (Tasks 1–2, 4); README and generated save boundary (Task 4).
- Step scan: each task produces one runnable layer; the smoke script precedes the server and drives its later implementation.
- Interface consistency: routes and game methods use `playerId`, `territoryId`, and `battleId`; the client consumes the same shape.
- Review focus is tied to smoke assertions in Tasks 1–2.
- Proportion: four integrated tasks fit the one-project scope; no optional packages or independent subsystems are introduced.
