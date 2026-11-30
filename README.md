# Gloamward: The Bellfall Siege

Gloamward is a small, playable dark-fantasy siege RPG made with first-party Canvas, HTML, CSS, and JavaScript. Choose a banner, lead the Bell-Rider and a Wickguard company through three battle waves, and hunt the Bell-Warden. Victories earn renown, cinders, and relics while changing who holds the territory.

## Run it

Requires Node 22 or newer. There are no packages to install.

```sh
npm start
```

Open `http://localhost:3000`. For development with Node's file watcher:

```sh
npm run dev
```

Set `PORT` to use a different port, for example `PORT=4173 npm start`. The server listens on all interfaces for local hosting and Bolt/WebContainer preview. It stores campaign state at `data/campaign.json`; set `GLOAMWARD_DATA_FILE` to place the save elsewhere.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrow keys | Move through the siege |
| Click or tap open ground | Move toward that point |
| Click or tap a foe | Strike that foe |
| Space | Strike the nearest foe |
| Q | Ring a bell burst around the champion |
| Z | Order Wickguard to advance and attack harder |
| X | Order Wickguard to brace and reduce incoming damage |
| R | Recruit a Wickguard for 14 cinders |
| Escape | Return to the campaign map |

The touch HUD also has large strike, bell, advance, and brace buttons. Pick a faction in the warband panel, choose one of the three territories, and press **Deploy**. If the Bell-Warden falls, the victory panel shows each participant's reward and the new territory tier.

## Shared campaign

The Node server owns combat state. Players who choose the same faction and deploy to the same territory join one shared siege: they see each other's champions, and either player's attacks damage the same enemies and boss. The rival faction gets a separate siege in the same territory, so the two banners can compete. Every completed siege transfers territory ownership to its winning faction and raises its difficulty tier. The last completed victory determines the current owner.

Each browser profile stores a character ID in `localStorage`. To join as two players, open the game in two browser profiles or in a regular and private window, then choose the same faction. This prototype has no account system or identity recovery; clearing that browser's storage creates a new character.

## Saves and limits

The JSON save contains character names/IDs, faction, level and XP, cinders, troop roster, loot, idempotent victory receipts, faction win totals, and territory owners/tiers. Writes use a temporary file and atomic rename. These values survive a Node server restart when the workspace filesystem remains available.

In Bolt/WebContainer, persistence lasts only as long as that workspace's storage is retained. The game has no remote database, cloud backup, or cross-workspace sync. In-progress battles live in server memory: a server restart clears unfinished waves and positions, and a siege with no activity for 90 seconds expires. Completed territory and character progression remain saved. Victory rewards are granted once per player and battle; repeating the reward request returns the saved receipt without paying again.

`npm run smoke` exercises the same HTTP handler with separate player IDs in-process. It checks shared and rival sieges, combat, troop orders, territory progression, invalid input, duplicate rewards, and reloading the JSON file. It does not open a TCP listener, so it also runs in environments that restrict local socket binding.
