import { ChatMessage, FactionId, HeroClassId, RemotePlayer, ServerAtlasInfluence } from './types';

export interface NetCallbacks {
  onInit: (payload: {
    selfId: string;
    players: RemotePlayer[];
    chat: ChatMessage[];
    atlas: ServerAtlasInfluence[];
  }) => void;
  onPlayerJoin: (player: RemotePlayer) => void;
  onPlayerMove: (payload: {
    id: string;
    nodeId: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    facing: number;
    level: number;
    faction: FactionId;
    heroClass: HeroClassId;
    name: string;
  }) => void;
  onPlayerLeave: (id: string) => void;
  onChat: (msg: ChatMessage) => void;
  onAtlasUpdate: (nodes: ServerAtlasInfluence[]) => void;
  onRemoteFx: (payload: { id: string; nodeId: string; x: number; y: number; color: string; radius: number }) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class WorldNetClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private closedManually = false;
  private callbacks: NetCallbacks;
  private pendingJoin: {
    name: string;
    heroClass: HeroClassId;
    faction: FactionId;
    nodeId: string;
    level: number;
  } | null = null;

  constructor(callbacks: NetCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(initial: {
    name: string;
    heroClass: HeroClassId;
    faction: FactionId;
    nodeId: string;
    level: number;
  }): void {
    this.pendingJoin = initial;
    this.closedManually = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.callbacks.onConnectionChange(true);
        if (this.pendingJoin) {
          this.send({ type: 'player:hello', ...this.pendingJoin });
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          switch (msg.type) {
            case 'world:init':
              this.callbacks.onInit(msg.payload);
              break;
            case 'player:joined':
              this.callbacks.onPlayerJoin(msg.payload);
              break;
            case 'player:moved':
              this.callbacks.onPlayerMove(msg.payload);
              break;
            case 'player:left':
              this.callbacks.onPlayerLeave(msg.payload.id);
              break;
            case 'chat:message':
              this.callbacks.onChat(msg.payload);
              break;
            case 'atlas:update':
              this.callbacks.onAtlasUpdate(msg.payload);
              break;
            case 'fx:cast':
              this.callbacks.onRemoteFx(msg.payload);
              break;
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        this.callbacks.onConnectionChange(false);
        this.ws = null;
        if (!this.closedManually) {
          this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2500);
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    } catch {
      this.callbacks.onConnectionChange(false);
    }
  }

  private send(data: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  public sendMove(payload: {
    nodeId: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    facing: number;
    level: number;
    faction: FactionId;
    heroClass: HeroClassId;
    name: string;
  }): void {
    this.pendingJoin = {
      name: payload.name,
      heroClass: payload.heroClass,
      faction: payload.faction,
      nodeId: payload.nodeId,
      level: payload.level,
    };
    this.send({ type: 'player:move', payload });
  }

  public sendFx(payload: { nodeId: string; x: number; y: number; color: string; radius: number }): void {
    this.send({ type: 'fx:cast', payload });
  }

  public sendChat(text: string, channel: 'world' | 'war' = 'world'): void {
    const clean = text.trim();
    if (!clean) return;
    this.send({ type: 'chat:send', payload: { text: clean, channel } });
  }

  public sendConquest(nodeId: string, faction: FactionId, influenceGain: number, nodeName: string): void {
    this.send({
      type: 'atlas:conquest',
      payload: { nodeId, faction, influenceGain, nodeName },
    });
  }

  public disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
