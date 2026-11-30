import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { createInitialAtlasNodes, FACTIONS } from './src/game/data';
import { resolveAtlasConquest } from './src/game/rules';
import { AtlasNode, ChatMessage, FactionId, HeroClassId, RemotePlayer } from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Authoritative MMORPG World State
let atlasNodes: AtlasNode[] = createInitialAtlasNodes();
const connectedPlayers = new Map<string, RemotePlayer>();
const socketToPlayerId = new Map<WebSocket, string>();
const chatHistory: ChatMessage[] = [
  {
    id: 'sys-boot-1',
    sender: 'War Herald',
    faction: 'system',
    channel: 'war',
    text: 'The Atlas of Worlds is contested. Clear Siege Nodes and deploy Faction Armies to seize Citadel strongholds.',
    timestamp: Date.now(),
  },
];

function pushChat(msg: ChatMessage): void {
  chatHistory.push(msg);
  if (chatHistory.length > 45) {
    chatHistory.shift();
  }
}

function getAtlasWirePayload() {
  return atlasNodes.map((n) => ({
    nodeId: n.id,
    controllingFaction: n.controllingFaction,
    influence: n.influence,
  }));
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/world', (_req, res) => {
    res.json({
      onlineCount: connectedPlayers.size,
      atlas: getAtlasWirePayload(),
      chat: chatHistory.slice(-20),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const broadcast = (data: unknown, exclude?: WebSocket) => {
    const raw = JSON.stringify(data);
    for (const client of wss.clients) {
      if (client !== exclude && client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  let nextId = 1;

  wss.on('connection', (ws) => {
    const playerId = `hero-${nextId++}-${Date.now().toString(36)}`;
    socketToPlayerId.set(ws, playerId);

    const defaultPlayer: RemotePlayer = {
      id: playerId,
      name: `Warden ${nextId - 1}`,
      heroClass: 'paladin',
      faction: 'iron_legion',
      nodeId: 'ashen_gate',
      x: 700,
      y: 450,
      targetX: 700,
      targetY: 450,
      hp: 220,
      maxHp: 220,
      level: 1,
      facing: 0,
    };
    connectedPlayers.set(playerId, defaultPlayer);

    // Send authoritative initial world state
    ws.send(
      JSON.stringify({
        type: 'world:init',
        payload: {
          selfId: playerId,
          players: Array.from(connectedPlayers.values()).filter((p) => p.id !== playerId),
          chat: chatHistory,
          atlas: getAtlasWirePayload(),
        },
      })
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        const current = connectedPlayers.get(playerId);
        if (!current) return;

        if (msg.type === 'player:hello') {
          current.name = String(msg.name || current.name).slice(0, 20);
          if (msg.heroClass === 'paladin' || msg.heroClass === 'pyromancer' || msg.heroClass === 'marksman') {
            current.heroClass = msg.heroClass as HeroClassId;
          }
          if (
            msg.faction === 'iron_legion' ||
            msg.faction === 'cinder_covenant' ||
            msg.faction === 'pale_wardens'
          ) {
            current.faction = msg.faction as FactionId;
          }
          current.nodeId = String(msg.nodeId || 'ashen_gate');
          current.level = Math.max(1, Number(msg.level) || 1);
          broadcast({ type: 'player:joined', payload: current }, ws);
        } else if (msg.type === 'player:move' && msg.payload) {
          const p = msg.payload;
          current.nodeId = String(p.nodeId || current.nodeId);
          current.x = Number(p.x) || current.x;
          current.y = Number(p.y) || current.y;
          current.targetX = current.x;
          current.targetY = current.y;
          current.hp = Number(p.hp) || current.hp;
          current.maxHp = Number(p.maxHp) || current.maxHp;
          current.facing = Number(p.facing) || 0;
          current.level = Math.max(1, Number(p.level) || current.level);
          if (p.name) current.name = String(p.name).slice(0, 20);
          if (p.faction) current.faction = p.faction;
          if (p.heroClass) current.heroClass = p.heroClass;

          broadcast(
            {
              type: 'player:moved',
              payload: {
                id: playerId,
                nodeId: current.nodeId,
                x: current.x,
                y: current.y,
                hp: current.hp,
                maxHp: current.maxHp,
                facing: current.facing,
                level: current.level,
                faction: current.faction,
                heroClass: current.heroClass,
                name: current.name,
              },
            },
            ws
          );
        } else if (msg.type === 'fx:cast' && msg.payload) {
          broadcast(
            {
              type: 'fx:cast',
              payload: {
                id: playerId,
                nodeId: String(msg.payload.nodeId || current.nodeId),
                x: Number(msg.payload.x) || current.x,
                y: Number(msg.payload.y) || current.y,
                color: String(msg.payload.color || '#d99b38'),
                radius: Math.min(260, Math.max(16, Number(msg.payload.radius) || 60)),
              },
            },
            ws
          );
        } else if (msg.type === 'chat:send' && msg.payload) {
          const clean = String(msg.payload.text || '')
            .replace(/[\r\n]+/g, ' ')
            .trim()
            .slice(0, 180);
          if (!clean) return;
          const chatMsg: ChatMessage = {
            id: `msg-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            sender: current.name,
            faction: current.faction,
            channel: msg.payload.channel === 'war' ? 'war' : 'world',
            text: clean,
            timestamp: Date.now(),
          };
          pushChat(chatMsg);
          broadcast({ type: 'chat:message', payload: chatMsg });
        } else if (msg.type === 'atlas:conquest' && msg.payload) {
          const { nodeId, faction, influenceGain, nodeName } = msg.payload;
          if (
            typeof nodeId === 'string' &&
            (faction === 'iron_legion' || faction === 'cinder_covenant' || faction === 'pale_wardens')
          ) {
            const gain = Math.min(45, Math.max(5, Number(influenceGain) || 15));
            atlasNodes = resolveAtlasConquest(atlasNodes, nodeId, faction, gain);
            broadcast({ type: 'atlas:update', payload: getAtlasWirePayload() });

            const warAnnouncement: ChatMessage = {
              id: `war-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
              sender: 'War Herald',
              faction: 'system',
              channel: 'war',
              text: `${current.name} (${FACTIONS[faction as FactionId].name}) cleared ${String(nodeName || nodeId)} (+${gain}% Territory Influence).`,
              timestamp: Date.now(),
            };
            pushChat(warAnnouncement);
            broadcast({ type: 'chat:message', payload: warAnnouncement });
          }
        }
      } catch {
        // Ignore invalid frames
      }
    });

    ws.on('close', () => {
      socketToPlayerId.delete(ws);
      connectedPlayers.delete(playerId);
      broadcast({ type: 'player:left', payload: { id: playerId } });
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ironbound Siege server listening on http://localhost:${PORT}`);
  });
}

startServer();
