# Mournvale

A shared pixel-art siege RPG for Node 22+ and a browser. No dependencies, downloads or API keys. Run `npm start` or `npm run dev`, then open the address on port 3000. Set `PORT` to change it. Point both players at the same running server. Separate browser profiles or devices create separate wardens.

Move with WASD or arrows and hold Space to strike. Tap or drag a destination to move and auto-strike. Q releases a Vesper pulse. E switches retainers between advance and guard. The same actions have touch buttons. Choose your banner before battle, raise retainers with silver and revisit territories from the campaign map. A fallen warden revives after a short delay.

Each territory hosts one live cooperative siege. Characters from either banner share enemies and can contest the claim. The banner dealing the most damage wins control. Ties favor Gloamward. Every contributor receives silver, XP and a relic. Every level adds five vitality on the next deployment. Your highest relic tier boosts your attacks and retainers. Every capture raises that territory's next difficulty.

The server atomically replaces `data/campaign.json`; `DATA_DIR` overrides its directory. Characters, gear, rewards and territory ownership/tier persist on the same disk. The browser keeps a private bearer token in local storage. Clearing it loses access to that character. Live combat and positions reset on restart. Use one server process per save directory. WebContainer saves survive only for the lifetime of its persisted filesystem. Rewards settle once during victory; repeated receipt reads cannot grant them again.

Run `npm test` for a two-client siege using an isolated temporary save, including a real boss kill, reward replay and restart.
