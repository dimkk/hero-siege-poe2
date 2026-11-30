# Gloamward: The Last Bell

An original, small-scale top-down siege RPG. Two rival banners are trying to reclaim the Gloamward while its keep-born armies press out of the dark. The battlefield is drawn in first-party Canvas code; the project has no external images, fonts, runtime services, or dependencies.

## Start

Requires Node.js 22 or newer.

```sh
npm start
```

Open `http://localhost:3000`. `PORT` is respected, so a hosted Bolt/WebContainer can choose its own port. For live server reloads while editing, run:

```sh
npm run dev
```

## Play

- Choose a champion name and either the **Lantern Compact** or **Briar Throne**. A browser keeps that character ID and rejoins its last territory and tier.
- Move with **W A S D** or the arrow keys. On touch screens use the directional pad.
- Aim with the pointer and hold the left mouse button to strike. **Space** and the touch **Strike** button also attack.
- Press **F** for a short-range Beacon Burst. It hits nearby enemies and recharges in ten seconds.
- Press **1** to rally, **2** to hold position, or **3** to charge. These orders change the company’s follow distance and damage. The touch order buttons work the same way.
- Use **Recruit** to spend 6 essence on two more pikes. Sieges, loot, and XP supply more essence.
- Break both assault waves, reach the gatekeeper, and defeat the boss to win the siege. Increase the tier to face a tougher repeat siege. Choose Emberfen Causeway, Gloamspire, or Mosswake Vale to fight that territory’s unique host and boss.

## Shared campaign

All browser sessions connected to one running server share the same battle room for the selected territory and tier. The server simulates enemies and troop attacks; clients send movement, attacks, abilities, and company orders, then see one another in the room through state polling. Coordinate by selecting the same territory and tier. The Warboard shows which banner is doing the most siege damage. Each boss victory weights persistent Lantern Compact and Briar Throne influence toward the leading banner, so other sessions see the territory turn. A victory ID is recorded with its character reward; retrying the reward acknowledgement cannot award it twice.

This is a guest game with no account system: a browser-generated character ID identifies a save, and a user can edit local storage. Run one server process for a shared campaign. It is designed for a local/Bolt playable artifact, not as a hardened public game service.

## Persistence boundary

By default, `data/campaign.json` stores character names, faction, level, XP, renown, essence, recruits, loot, reward IDs, and campaign territory influence and victory totals. Writes use a temporary file followed by rename. Set `GLOAMWARD_DATA_DIR` to choose another save directory. Keep that directory to retain progress across restarts.

The active battle rooms, living enemies, current player positions, and current wave live in server memory and reset when the server restarts. Browser local storage retains the guest character ID and selected territory/tier. The first server process that creates a save starts a fresh campaign.

## Smoke check

Run `npm run smoke` to start an isolated local server and exercise two guest sessions in one battle, troop orders/recruiting, a boss victory, duplicate reward acknowledgements, and profile/campaign persistence after a server restart. It uses a temporary save directory and removes it when done.
