# Gloamward: The Bellfall Siege — Design

## Intent

Build a compact, original dark-fantasy action RPG that opens directly on a richly drawn battlefield. A player chooses a faction, takes a champion and its troops through a siege, defeats the Bell-Warden, earns persistent XP and loot, and helps its faction hold three territories. The shared campaign makes victory visible to other browser sessions and raises the next difficulty tier.

## Goals

- Render the title, champion, army, three distinct territories, and readable game HUD in browser-native Canvas, HTML, CSS, and JavaScript.
- Support keyboard movement and combat, pointer aiming/attacks, and touch movement/attacks/commands.
- Let separate players join the same territory battle, share its players, enemies, and boss health, and change its outcome together.
- Give players a faction, recruitable and commandable troops, multiple combat waves, a boss, loot, XP, and repeatable tier progression.
- Persist character profiles, reward receipts, faction scores, territory ownership, and difficulty tiers across Node server restarts.
- Run without dependencies or native addons in Bolt/WebContainer and Node 22+, with `npm start`, `npm run dev`, and a `PORT` override.

## Non-goals

- Accounts, authentication, matchmaking, internet-scale hosting, or authoritative anti-cheat.
- Persistent in-progress battles; only completed campaign outcomes and character progression survive a server restart.
- External art, fonts, APIs, services, or commercial dependencies.

## Constraints

- Use first-party source code and original names, art, and mechanics.
- Use a Node HTTP server and static browser assets; no framework or runtime dependency is needed.
- Persist application state in a local JSON file with atomic replacement.
- Make reward application idempotent by battle and player.

## Approaches

1. **WebSocket server:** push frequent battle frames to all connected players. It offers lower update latency but adds a runtime dependency and a more fragile transport setup for a Bolt/WebContainer artifact.
2. **HTTP polling and actions (chosen):** the Node server owns the battle state; clients poll snapshots and post movement, attacks, recruitment, and troop commands. It has modest update latency, uses only Node and browser APIs, and still gives two sessions a genuinely shared objective.
3. **Client-only battle:** the browser simulates combat and uploads results. It is simplest but cannot make one player's action affect another player's battle, so it fails the multiplayer requirement.

## Game design

- **World and title:** *Gloamward: The Bellfall Siege*, set in a night-flooded borderland where the drowned Bell-Warden is trying to ring the last living town into the Gloam.
- **Factions:** the ember-and-ivory **Cinder Vow** and the teal-and-lilac **Veil Court**. A character chooses one faction; victories transfer territory to it.
- **Territories:** Rookfen Causeway (reed marsh and broken road), Sable Orchard (black trees and ember leaves), and Bellglass Keep (blue stone, brass bells, and cracked glass). Each territory has its own authored canvas palette and landmarks.
- **Enemies:** Saltbound infantry, Mire Hounds, and the Bell-Warden boss. The visual language uses bold top-down silhouettes, custom pixel-like shapes, palette ramps, atmospheric fog, and drawn terrain details.
- **Combat loop:** move through three escalating enemy waves; strike at range, use a cooldown bell burst, and use recruited troops' advance/brace orders. Defeating the boss wins the shared siege.
- **Progression:** wins grant battle-specific loot, XP, and currency; recruiting spends currency to grow the persistent troop roster. Territory wins transfer ownership and increase that territory's tier, scaling later enemy and boss strength without a cap.

## Multiplayer and persistence

Each browser profile receives a locally stored character ID. The server holds one live battle per territory and faction; players of the same faction joining that territory share its enemy list and outcome. Opposing factions can race separate sieges of the same territory. Each victory applies in completion order: the winning faction takes ownership and the territory advances one tier. Polling snapshots expose remote champions, troop orders, and objective health. The server applies actions and simulates enemies; clients only render the shared state.

Fallen champions revive automatically. A battle remains rejoinable while it has had activity within the last 90 seconds; an abandoned in-memory battle expires and can restart at the current territory tier. A server restart also clears unfinished battles. All players who joined before victory qualify, even if down or disconnected at settlement. Victory grants rewards automatically to every participant and saves the receipts and campaign change together. The reward endpoint can return an existing receipt repeatedly without paying twice.

Character profiles and faction campaign state are stored in `data/campaign.json`, written through a temporary file and rename. A completed battle produces one deterministic reward receipt per participating player. Repeating a reward request returns that receipt without paying it again. The JSON file survives server restarts on a persistent checkout disk. A WebContainer's storage is bounded by the lifetime and persistence behavior of its workspace; the app has no remote database or cross-workspace backup. Active battle positions and unfinished enemy waves are in memory and reset on server restart.

## Interface direction

Open immediately on a battlefield canvas with the armored Bell-Rider and a small troop column in the foreground, a ruined gate and enemy silhouettes beyond, and a dark indigo, brass, and ember palette. A compact top bar carries title, faction, territory owner, and tier. A translucent side panel offers the three territories and deployment; bottom panels show health, XP, currency, roster, and controls. The faction chooser and post-boss loot state are game overlays on this same battlefield, not separate marketing screens.

Controls: WASD/arrows to move; left-click/tap to aim and strike; Space to strike; Q to ring the bell burst; Z to order troops to advance; X to order them to brace; R to recruit; Escape to leave the current view.

## Builder decisions

Keep the game small enough to run without installed packages. Use one focused server game module for state transitions, a thin HTTP/static server, and one browser client with a deterministic canvas renderer and DOM interface. The exact combat numbers, UI copy, and low-level drawing techniques are implementation choices as long as the stated journey remains readable and playable.
