# Gloamward: The Last March

A first party Canvas siege RPG. Raise either banner, move through a live top down battle, command shieldbearers, defeat the frontier tyrant, and claim a relic. The three battlefields are Cinderfall March, Mourning Fen, and Pale Meridian. Each victory changes the shared territory map and starts the next depth.

## Run

Requires Node 22 or newer. No install step or third party package is needed.

```sh
npm start
# or, during development
npm run dev
```

Open the address printed by the server. Set `PORT` to choose a port. The game starts its JSON save in `data/gloamward.json`; set `DATA_DIR` to keep saves somewhere else. Add `npm run smoke` to run the two player and restart check.

## Controls

- WASD / arrow keys or click / touch the field to move
- Strike: left click a foe or button 1; Cleave: Space or button 2
- Formation: 3; tonic: 4 or E; recruit: R
- Touch the map cards to choose the next territory after the current siege

Raise your faction standard on the opening screen. The two factions are the Ember Synod and the Veilborn.

## Multiplayer and saves

All browser sessions connected to the same Node server share one active siege, territory map, enemy health, and victory progression. The browser polls the server for updates; every participating character can damage enemies, and the faction with more contribution takes the territory. Characters and the campaign are saved to local JSON by one Node process, including a per browser session credential hash. Claim records are permanent and duplicate reward orders are idempotent. This is a small, single process game server: it does not synchronize separate server instances or separate save directories, and its JSON save should be backed up like any local save.
