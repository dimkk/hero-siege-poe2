import { soundEngine } from './audio';
import {
  ARMY_UNITS,
  BIOME_VISUALS,
  FACTIONS,
  HERO_CLASSES,
  RARITY_COLORS,
} from './data';
import { calculateWaveBudget, getAdjacentTowerBonus, rollLootItem, rollWaystone } from './rules';
import {
  ArmyUnitType,
  AtlasNode,
  ComputedHeroStats,
  GearItem,
  HeroProgress,
  HudSnapshot,
  RemotePlayer,
  RunSummary,
  Waystone,
} from './types';

export const WORLD_W = 1600;
export const WORLD_H = 1040;

type EnemyArchetype = 'thrall' | 'cultist' | 'juggernaut' | 'stalker' | 'mortar' | 'boss';

interface Obstacle {
  x: number;
  y: number;
  r: number;
}

interface Shrine {
  id: string;
  x: number;
  y: number;
  kind: 'fury' | 'mending';
  used: boolean;
  pulse: number;
}

interface AllyEntity {
  id: number;
  unitType: ArmyUnitType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  speed: number;
  color: string;
  attackCd: number;
  hitFlash: number;
  walkPhase: number;
  facing: number;
  auraTimer: number;
}

interface EnemyEntity {
  id: number;
  archetype: EnemyArchetype;
  name: string;
  isElite: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  color: string;
  accent: string;
  attackCd: number;
  telegraphTimer: number;
  telegraphMax: number;
  telegraphType: 'none' | 'charge' | 'slam' | 'nova' | 'mortar';
  telegraphAngle: number;
  telegraphTargetX: number;
  telegraphTargetY: number;
  chargeTimer: number;
  chargeDirX: number;
  chargeDirY: number;
  orbitSign: number;
  hitFlash: number;
  stunTimer: number;
  slowTimer: number;
  walkPhase: number;
  dying: boolean;
  deathTimer: number;
  bossPhase: number;
}

interface Projectile {
  active: boolean;
  fromPlayer: boolean;
  fromAlly: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  isCrit: boolean;
  color: string;
  life: number;
  pierce: number;
  aoeRadius: number;
  slowDuration: number;
}

interface GroundHazard {
  x: number;
  y: number;
  r: number;
  delay: number;
  maxDelay: number;
  damage: number;
  fromPlayer: boolean;
  color: string;
  detonated: boolean;
  linger: number;
  kind: 'mortar' | 'meteor' | 'consecrate' | 'arrow_storm' | 'boss_slam';
}

interface GroundLoot {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'gold' | 'iron' | 'orb' | 'item' | 'waystone';
  amount: number;
  item?: GearItem;
  waystone?: Waystone;
  age: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big: boolean;
}

interface SlashArc {
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface RemoteFxRing {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLootCollected: (event: {
    gold?: number;
    iron?: number;
    xp?: number;
    item?: GearItem;
    waystone?: Waystone;
    kill?: boolean;
  }) => void;
  onUsePotion: () => boolean;
  onRunEnd: (summary: RunSummary) => void;
  onPlayerSync: (payload: {
    nodeId: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    facing: number;
  }) => void;
  onCastFx: (payload: { nodeId: string; x: number; y: number; color: string; radius: number }) => void;
}

export class SiegeGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private floorCanvas: HTMLCanvasElement | null = null;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTs = 0;
  private paused = true;
  private running = false;

  private progress!: HeroProgress;
  private stats!: ComputedHeroStats;
  private node!: AtlasNode;
  private allNodes: AtlasNode[] = [];
  private waystone: Waystone | null = null;

  // Player state
  private px = WORLD_W / 2;
  private py = WORLD_H / 2;
  private pvx = 0;
  private pvy = 0;
  private pFacing = 0;
  private pHp = 200;
  private pGhostHp = 200;
  private pMana = 100;
  private pWalkPhase = 0;
  private pScaleX = 1;
  private pScaleY = 1;
  private pHitFlash = 0;
  private pInvuln = 0;
  private pDashTimer = 0;
  private pDashDirX = 0;
  private pDashDirY = 0;
  private pAttackTimer = 0;
  private pShrineFuryTimer = 0;
  private pBannerBuffTimer = 0;

  private cooldowns = {
    LMB: 0,
    Q: 0,
    E: 0,
    R: 0,
    dash: 0,
    rally: 0,
    potion: 0,
  };
  private maxCooldowns = {
    Q: 4.5,
    E: 8.0,
    R: 11.0,
    dash: 2.2,
    rally: 12.0,
    potion: 3.0,
  };

  // Camera & Juice
  private camX = WORLD_W / 2;
  private camY = WORLD_H / 2;
  private trauma = 0;
  private hitstop = 0;

  // Input state
  private keysHeld = new Set<string>();
  private keyBuffer = new Map<string, number>();
  private mouseDown = false;
  private mouseClientX = 0;
  private mouseClientY = 0;
  private hasMouseMoved = false;

  // World entities
  private obstacles: Obstacle[] = [];
  private shrines: Shrine[] = [];
  private allies: AllyEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: Projectile[] = [];
  private hazards: GroundHazard[] = [];
  private loots: GroundLoot[] = [];
  private particles: Particle[] = [];
  private particleHead = 0;
  private floatingTexts: FloatingText[] = [];
  private textHead = 0;
  private slashArcs: SlashArc[] = [];
  private remoteFx: RemoteFxRing[] = [];
  private remotePlayers: RemotePlayer[] = [];

  // Wave & Run telemetry
  private entityIdSeq = 1;
  private wave = 1;
  private maxWaves = 3;
  private wavePendingSpawns = 0;
  private waveSpawnTimer = 0;
  private waveDelayTimer = 1.6;
  private burningGroundTimer = 4.0;
  private elapsedSeconds = 0;
  private enemiesSlain = 0;
  private goldEarned = 0;
  private ironEarned = 0;
  private lootDropped = 0;
  private bannerMessage: string | null = null;
  private bannerTimer = 0;
  private endBeatTimer = 0;
  private pendingEndVictory: boolean | null = null;

  // Throttlers
  private hudEmitAccum = 0;
  private netSyncAccum = 0;
  private minimapAccum = 0;

  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    // Pre-allocate zero-GC object pools
    for (let i = 0; i < 320; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#fff',
        life: 0,
        maxLife: 1,
      });
    }
    for (let i = 0; i < 64; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -30,
        text: '',
        color: '#fff',
        life: 0,
        maxLife: 0.7,
        big: false,
      });
    }
    for (let i = 0; i < 160; i++) {
      this.projectiles.push({
        active: false,
        fromPlayer: false,
        fromAlly: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        r: 5,
        damage: 10,
        isCrit: false,
        color: '#fff',
        life: 0,
        pierce: 0,
        aoeRadius: 0,
        slowDuration: 0,
      });
    }

    this.bindInput();
    this.syncCanvasSize();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  public setRemotePlayers(players: RemotePlayer[]): void {
    this.remotePlayers = players;
  }

  public pushRemoteFx(x: number, y: number, color: string, radius: number): void {
    this.remoteFx.push({ x, y, color, radius, life: 0.45, maxLife: 0.45 });
  }

  public updateHeroStats(progress: HeroProgress, stats: ComputedHeroStats): void {
    this.progress = progress;
    const prevMaxHp = this.stats?.maxHp ?? stats.maxHp;
    this.stats = stats;
    if (stats.maxHp > prevMaxHp) {
      this.pHp = Math.min(stats.maxHp, this.pHp + (stats.maxHp - prevMaxHp));
      this.pGhostHp = Math.max(this.pGhostHp, this.pHp);
    } else {
      this.pHp = Math.min(stats.maxHp, this.pHp);
    }
    this.pMana = Math.min(stats.maxMana, this.pMana);
    this.recomputeMaxCooldowns();
  }

  private recomputeMaxCooldowns(): void {
    const cls = HERO_CLASSES[this.progress.heroClass];
    const cdr = 1 - this.stats.cooldownReduction;
    this.maxCooldowns = {
      Q: Number((cls.skills[1].cooldown * cdr).toFixed(2)),
      E: Number((cls.skills[2].cooldown * cdr).toFixed(2)),
      R: Number((cls.skills[3].cooldown * cdr).toFixed(2)),
      dash: Number((2.2 * cdr).toFixed(2)),
      rally: 12.0,
      potion: 2.5,
    };
  }

  public startSession(
    progress: HeroProgress,
    stats: ComputedHeroStats,
    node: AtlasNode,
    allNodes: AtlasNode[],
    waystone: Waystone | null
  ): void {
    this.progress = progress;
    this.stats = stats;
    this.node = node;
    this.allNodes = allNodes;
    this.waystone = waystone;
    this.recomputeMaxCooldowns();

    // Reset player safely in wide-open center
    this.px = WORLD_W / 2;
    this.py = WORLD_H / 2;
    this.pvx = 0;
    this.pvy = 0;
    this.pFacing = 0;
    this.pHp = stats.maxHp;
    this.pGhostHp = stats.maxHp;
    this.pMana = stats.maxMana;
    this.pHitFlash = 0;
    this.pInvuln = 1.2;
    this.pDashTimer = 0;
    this.pShrineFuryTimer = 0;
    this.pBannerBuffTimer = 0;
    this.camX = this.px;
    this.camY = this.py;
    this.trauma = 0;
    this.hitstop = 0;

    this.cooldowns = { LMB: 0, Q: 0, E: 0, R: 0, dash: 0, rally: 0, potion: 0 };
    this.keysHeld.clear();
    this.keyBuffer.clear();
    this.mouseDown = false;

    // Reset entities
    this.enemies = [];
    this.allies = [];
    this.hazards = [];
    this.loots = [];
    this.slashArcs = [];
    this.remoteFx = [];
    for (const p of this.projectiles) p.active = false;
    for (const p of this.particles) p.active = false;
    for (const t of this.floatingTexts) t.active = false;

    this.wave = 1;
    this.maxWaves = node.waves;
    this.wavePendingSpawns = 0;
    this.waveSpawnTimer = 0;
    this.waveDelayTimer = 2.0; // Calm opening beat
    this.burningGroundTimer = 4.5;
    this.elapsedSeconds = 0;
    this.enemiesSlain = 0;
    this.goldEarned = 0;
    this.ironEarned = 0;
    this.lootDropped = 0;
    this.pendingEndVictory = null;
    this.endBeatTimer = 0;
    this.setBanner(`${node.name} · Tier ${Math.max(node.tier, waystone?.tier ?? node.tier)}`, 2.6);

    this.buildArenaLayout();
    this.buildFloorCache();
    this.spawnPlayerArmy();
    this.beginWave(1);

    this.paused = false;
    if (!this.running) {
      this.running = true;
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keysHeld.clear();
      this.mouseDown = false;
    } else {
      this.lastTs = performance.now();
    }
  }

  public triggerSkillFromUi(key: 'Q' | 'E' | 'R' | 'dash' | 'rally' | 'potion'): void {
    if (this.paused || this.pendingEndVictory !== null) return;
    if (key === 'Q') this.tryCastSkill('Q');
    if (key === 'E') this.tryCastSkill('E');
    if (key === 'R') this.tryCastSkill('R');
    if (key === 'dash') this.tryDash();
    if (key === 'rally') this.tryRallyArmy();
    if (key === 'potion') this.tryUsePotion();
  }

  public reinforceUnitOnField(unitType: ArmyUnitType): void {
    if (!this.progress || !this.progress.deployArmyInMaps) return;
    const ang = Math.random() * Math.PI * 2;
    this.spawnSingleAlly(unitType, this.px + Math.cos(ang) * 78, this.py + Math.sin(ang) * 78);
    this.spawnBurst(this.px, this.py, FACTIONS[this.progress.faction].accentColor, 10, 140);
    this.emitHud();
  }

  public destroy(): void {
    this.running = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.unbindInput();
    this.resizeObserver?.disconnect();
  }

  private setBanner(msg: string, seconds = 2.2): void {
    this.bannerMessage = msg;
    this.bannerTimer = seconds;
  }

  private buildArenaLayout(): void {
    // 6 symmetrically placed stone pillars well outside center spawn zone
    this.obstacles = [
      { x: 430, y: 300, r: 38 },
      { x: 1170, y: 300, r: 38 },
      { x: 430, y: 740, r: 38 },
      { x: 1170, y: 740, r: 38 },
      { x: 800, y: 220, r: 34 },
      { x: 800, y: 820, r: 34 },
    ];

    this.shrines = [
      { id: 'shrine-west', x: 560, y: 520, kind: 'fury', used: false, pulse: 0 },
      { id: 'shrine-east', x: 1040, y: 520, kind: 'mending', used: false, pulse: 2 },
    ];
  }

  private buildFloorCache(): void {
    const off = document.createElement('canvas');
    off.width = WORLD_W;
    off.height = WORLD_H;
    const g = off.getContext('2d');
    if (!g) return;

    const vis = BIOME_VISUALS[this.node.biome];
    g.fillStyle = vis.groundBase;
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    // Flagstone grid with weathered variations
    const tile = 64;
    for (let gx = 0; gx < WORLD_W; gx += tile) {
      for (let gy = 0; gy < WORLD_H; gy += tile) {
        const hash = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
        g.fillStyle = hash > 0.45 ? vis.groundTile : vis.groundBase;
        g.fillRect(gx + 2, gy + 2, tile - 4, tile - 4);
        if (hash > 0.86) {
          g.strokeStyle = vis.accentLine;
          g.lineWidth = 1;
          g.strokeRect(gx + 6, gy + 6, tile - 12, tile - 12);
        }
      }
    }

    // Center siege sanctum circle & pathways
    g.save();
    g.strokeStyle = vis.accentLine;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(WORLD_W / 2, WORLD_H / 2, 165, 0, Math.PI * 2);
    g.stroke();

    g.beginPath();
    g.arc(WORLD_W / 2, WORLD_H / 2, 110, 0, Math.PI * 2);
    g.setLineDash([12, 10]);
    g.stroke();
    g.setLineDash([]);

    // Four cardinal siege causeways
    g.fillStyle = 'rgba(255, 240, 210, 0.025)';
    g.fillRect(WORLD_W / 2 - 48, 56, 96, WORLD_H - 112);
    g.fillRect(56, WORLD_H / 2 - 48, WORLD_W - 112, 96);

    // Arena fortress wall perimeter
    g.strokeStyle = vis.obstacleStroke;
    g.lineWidth = 14;
    g.strokeRect(24, 24, WORLD_W - 48, WORLD_H - 48);

    // Subtle biome ambient glow at center
    const grad = g.createRadialGradient(
      WORLD_W / 2,
      WORLD_H / 2,
      40,
      WORLD_W / 2,
      WORLD_H / 2,
      580
    );
    grad.addColorStop(0, `${vis.ambientTint}14`);
    grad.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    // Obstacles shadow + base stone
    for (const obs of this.obstacles) {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.beginPath();
      g.ellipse(obs.x + 6, obs.y + 10, obs.r + 3, obs.r * 0.88, 0, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = vis.obstacleFill;
      g.beginPath();
      g.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = vis.obstacleStroke;
      g.lineWidth = 3;
      g.stroke();

      // Pillar top bevel highlight
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.beginPath();
      g.arc(obs.x - 6, obs.y - 6, obs.r * 0.55, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    this.floorCanvas = off;
  }

  private spawnPlayerArmy(): void {
    if (!this.progress.deployArmyInMaps) return;
    const types: ArmyUnitType[] = ['shieldbearer', 'siege_archer', 'battle_mage', 'war_bannerman'];
    let idx = 0;
    for (const unitType of types) {
      const count = this.progress.army[unitType];
      const def = ARMY_UNITS[unitType];
      for (let i = 0; i < count; i++) {
        const angle = (idx / Math.max(1, count + 4)) * Math.PI * 2 + 0.4;
        const dist = unitType === 'shieldbearer' ? 88 : 112;
        this.spawnSingleAlly(unitType, this.px + Math.cos(angle) * dist, this.py + Math.sin(angle) * dist, def);
        idx++;
      }
    }
  }

  private spawnSingleAlly(
    unitType: ArmyUnitType,
    x: number,
    y: number,
    def = ARMY_UNITS[unitType]
  ): void {
    const power = this.stats.armyPowerMultiplier;
    const factionColor = FACTIONS[this.progress.faction].accentColor;
    this.allies.push({
      id: this.entityIdSeq++,
      unitType,
      x: Math.max(60, Math.min(WORLD_W - 60, x)),
      y: Math.max(60, Math.min(WORLD_H - 60, y)),
      vx: 0,
      vy: 0,
      hp: Math.round(def.hp * power),
      maxHp: Math.round(def.hp * power),
      damage: Math.round(def.damage * power),
      range: def.range,
      speed: def.speed,
      color: unitType === 'war_bannerman' ? factionColor : def.color,
      attackCd: Math.random() * 0.4,
      hitFlash: 0,
      walkPhase: Math.random() * 6,
      facing: 0,
      auraTimer: 0,
    });
  }

  private beginWave(waveNum: number): void {
    this.wave = waveNum;
    const budget = calculateWaveBudget(this.node.tier, waveNum, this.maxWaves, this.waystone);
    this.wavePendingSpawns = budget.enemyCount;
    this.waveSpawnTimer = waveNum === 1 ? 1.5 : 0.4;

    if (budget.isBossWave) {
      this.spawnBoss(budget.hpMultiplier, budget.damageMultiplier);
      this.setBanner(`Boss Wave ${waveNum}/${this.maxWaves} · ${this.node.bossName}`, 3.0);
      soundEngine.playWarHorn();
    } else if (waveNum > 1) {
      this.setBanner(`Siege Wave ${waveNum} of ${this.maxWaves}`, 2.0);
    }
  }

  private spawnEdgePosition(): { x: number; y: number } {
    const side = Math.floor(Math.random() * 4);
    const pad = 75;
    if (side === 0) return { x: pad + Math.random() * (WORLD_W - pad * 2), y: pad };
    if (side === 1) return { x: WORLD_W - pad, y: pad + Math.random() * (WORLD_H - pad * 2) };
    if (side === 2) return { x: pad + Math.random() * (WORLD_W - pad * 2), y: WORLD_H - pad };
    return { x: pad, y: pad + Math.random() * (WORLD_H - pad * 2) };
  }

  private spawnEnemyFromBudget(): void {
    const budget = calculateWaveBudget(this.node.tier, this.wave, this.maxWaves, this.waystone);
    const archetype =
      budget.archetypes[Math.floor(Math.random() * budget.archetypes.length) % budget.archetypes.length];
    const isElite = Math.random() < budget.eliteChance;
    const pos = this.spawnEdgePosition();

    const baseTable: Record<
      Exclude<EnemyArchetype, 'boss'>,
      { name: string; hp: number; dmg: number; speed: number; r: number; color: string; accent: string }
    > = {
      thrall: {
        name: 'Ash Thrall',
        hp: 46,
        dmg: 12,
        speed: 124,
        r: 14,
        color: '#8f3a3a',
        accent: '#d96459',
      },
      cultist: {
        name: 'Cinder Cultist',
        hp: 38,
        dmg: 14,
        speed: 96,
        r: 14,
        color: '#6e345c',
        accent: '#e8783a',
      },
      juggernaut: {
        name: 'Iron Juggernaut',
        hp: 105,
        dmg: 22,
        speed: 84,
        r: 20,
        color: '#4a525e',
        accent: '#c94040',
      },
      stalker: {
        name: 'Rift Stalker',
        hp: 54,
        dmg: 16,
        speed: 146,
        r: 14,
        color: '#2c4a6b',
        accent: '#7ab8ed',
      },
      mortar: {
        name: 'Dread Mortar',
        hp: 82,
        dmg: 24,
        speed: 52,
        r: 18,
        color: '#4e3c30',
        accent: '#f08b3e',
      },
    };

    const cfg = baseTable[archetype];
    const eliteMult = isElite ? 2.1 : 1;
    const maxHp = Math.round(cfg.hp * budget.hpMultiplier * eliteMult);

    this.enemies.push({
      id: this.entityIdSeq++,
      archetype,
      name: isElite ? `Elite ${cfg.name}` : cfg.name,
      isElite,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      r: isElite ? cfg.r + 4 : cfg.r,
      hp: maxHp,
      maxHp,
      damage: Math.round(cfg.dmg * budget.damageMultiplier * (isElite ? 1.3 : 1)),
      speed: Math.round(cfg.speed * budget.speedMultiplier),
      color: cfg.color,
      accent: isElite ? '#f0c24b' : cfg.accent,
      attackCd: 0.6 + Math.random() * 0.8,
      telegraphTimer: 0,
      telegraphMax: 0.6,
      telegraphType: 'none',
      telegraphAngle: 0,
      telegraphTargetX: this.px,
      telegraphTargetY: this.py,
      chargeTimer: 0,
      chargeDirX: 0,
      chargeDirY: 0,
      orbitSign: Math.random() > 0.5 ? 1 : -1,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      walkPhase: Math.random() * 6,
      dying: false,
      deathTimer: 0,
      bossPhase: 1,
    });
  }

  private spawnBoss(hpMult: number, dmgMult: number): void {
    const isCitadel = this.node.kind === 'citadel';
    const maxHp = Math.round((isCitadel ? 1350 : 620) * hpMult);
    this.enemies.push({
      id: this.entityIdSeq++,
      archetype: 'boss',
      name: this.node.bossName,
      isElite: true,
      x: WORLD_W / 2,
      y: 120,
      vx: 0,
      vy: 0,
      r: isCitadel ? 34 : 28,
      hp: maxHp,
      maxHp,
      damage: Math.round((isCitadel ? 34 : 26) * dmgMult),
      speed: 98,
      color: '#3a1a24',
      accent: '#e8524a',
      attackCd: 1.5,
      telegraphTimer: 0,
      telegraphMax: 0.75,
      telegraphType: 'none',
      telegraphAngle: 0,
      telegraphTargetX: this.px,
      telegraphTargetY: this.py,
      chargeTimer: 0,
      chargeDirX: 0,
      chargeDirY: 0,
      orbitSign: 1,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      walkPhase: 0,
      dying: false,
      deathTimer: 0,
      bossPhase: 1,
    });
  }

  // --- Input Handling ---
  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      if (!this.paused) e.preventDefault();
    }
    if (!this.keysHeld.has(code)) {
      this.keyBuffer.set(code, 0.14);
    }
    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    this.mouseClientX = e.clientX;
    this.mouseClientY = e.clientY;
    this.hasMouseMoved = true;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || this.paused) return;
    if (e.target !== this.canvas) return;
    this.mouseClientX = e.clientX;
    this.mouseClientY = e.clientY;
    this.hasMouseMoved = true;
    this.mouseDown = true;
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown = false;
  };

  private onBlur = () => {
    this.keysHeld.clear();
    this.mouseDown = false;
  };

  private bindInput(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);

    this.resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private unbindInput(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
  }

  private syncCanvasSize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const nx = clientX - rect.left - rect.width / 2;
    const ny = clientY - rect.top - rect.height / 2;
    return { x: this.camX + nx, y: this.camY + ny };
  }

  private consumeBuffer(code: string): boolean {
    if ((this.keyBuffer.get(code) ?? 0) > 0) {
      this.keyBuffer.delete(code);
      return true;
    }
    return false;
  }

  // --- Combat Verbs ---
  private getAimWorld(): { x: number; y: number; angle: number } {
    if (this.hasMouseMoved) {
      const w = this.screenToWorld(this.mouseClientX, this.mouseClientY);
      return { x: w.x, y: w.y, angle: Math.atan2(w.y - this.py, w.x - this.px) };
    }
    // Auto-aim nearest living enemy if mouse hasn't moved yet
    let nearest: EnemyEntity | null = null;
    let bestD = 99999;
    for (const e of this.enemies) {
      if (e.dying) continue;
      const d = Math.hypot(e.x - this.px, e.y - this.py);
      if (d < bestD) {
        bestD = d;
        nearest = e;
      }
    }
    if (nearest) {
      return {
        x: nearest.x,
        y: nearest.y,
        angle: Math.atan2(nearest.y - this.py, nearest.x - this.px),
      };
    }
    return {
      x: this.px + Math.cos(this.pFacing) * 180,
      y: this.py + Math.sin(this.pFacing) * 180,
      angle: this.pFacing,
    };
  }

  private rollDamage(multiplier: number): { dmg: number; isCrit: boolean } {
    const furyMult = this.pShrineFuryTimer > 0 ? 1.35 : 1;
    const bannerMult = this.pBannerBuffTimer > 0 ? 1.2 : 1;
    const isCrit = Math.random() < this.stats.critChance;
    const raw =
      this.stats.damage * multiplier * furyMult * bannerMult * (0.92 + Math.random() * 0.16) * (isCrit ? 1.75 : 1);
    return { dmg: Math.max(1, Math.round(raw)), isCrit };
  }

  private tryPrimaryAttack(): void {
    const cls = HERO_CLASSES[this.progress.heroClass];
    const primary = cls.skills[0];
    if (this.cooldowns.LMB > 0) return;

    const aim = this.getAimWorld();
    this.pFacing = aim.angle;
    this.cooldowns.LMB = primary.cooldown * (this.pShrineFuryTimer > 0 ? 0.78 : 1);
    this.pAttackTimer = 0.16;
    this.pScaleX = 1.14;
    this.pScaleY = 0.88;

    if (this.progress.heroClass === 'paladin') {
      soundEngine.playAttack('melee');
      this.slashArcs.push({
        x: this.px,
        y: this.py,
        angle: aim.angle,
        radius: primary.range,
        color: primary.color,
        life: 0.16,
        maxLife: 0.16,
      });
      this.spawnBurst(
        this.px + Math.cos(aim.angle) * 44,
        this.py + Math.sin(aim.angle) * 44,
        primary.color,
        5,
        120
      );
      for (const e of this.enemies) {
        if (e.dying) continue;
        const dx = e.x - this.px;
        const dy = e.y - this.py;
        const dist = Math.hypot(dx, dy);
        if (dist <= primary.range + e.r) {
          let diff = Math.atan2(dy, dx) - aim.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= 1.05) {
            const { dmg, isCrit } = this.rollDamage(primary.damageMultiplier);
            this.damageEnemy(e, dmg, isCrit, Math.cos(aim.angle) * 150, Math.sin(aim.angle) * 150);
          }
        }
      }
    } else if (this.progress.heroClass === 'pyromancer') {
      soundEngine.playAttack('fire');
      const { dmg, isCrit } = this.rollDamage(primary.damageMultiplier);
      this.spawnProjectile({
        fromPlayer: true,
        fromAlly: false,
        x: this.px + Math.cos(aim.angle) * 18,
        y: this.py + Math.sin(aim.angle) * 18,
        vx: Math.cos(aim.angle) * 540,
        vy: Math.sin(aim.angle) * 540,
        r: 7,
        damage: dmg,
        isCrit,
        color: primary.color,
        life: 0.85,
        pierce: 0,
        aoeRadius: 34,
        slowDuration: 0,
      });
    } else {
      soundEngine.playAttack('arrow');
      const { dmg, isCrit } = this.rollDamage(primary.damageMultiplier);
      this.spawnProjectile({
        fromPlayer: true,
        fromAlly: false,
        x: this.px + Math.cos(aim.angle) * 18,
        y: this.py + Math.sin(aim.angle) * 18,
        vx: Math.cos(aim.angle) * 680,
        vy: Math.sin(aim.angle) * 680,
        r: 5,
        damage: dmg,
        isCrit,
        color: primary.color,
        life: 0.78,
        pierce: 1,
        aoeRadius: 0,
        slowDuration: 0,
      });
    }
  }

  private tryCastSkill(slot: 'Q' | 'E' | 'R'): void {
    const cls = HERO_CLASSES[this.progress.heroClass];
    const idx = slot === 'Q' ? 1 : slot === 'E' ? 2 : 3;
    const skill = cls.skills[idx];
    if (this.cooldowns[slot] > 0) return;
    if (this.pMana < skill.manaCost) {
      this.spawnFloatingText(this.px, this.py - 28, 'Low Mana', '#6bb5ef', false);
      return;
    }

    const aim = this.getAimWorld();
    this.pFacing = aim.angle;
    this.pMana -= skill.manaCost;
    this.cooldowns[slot] = this.maxCooldowns[slot];
    this.pScaleX = 1.18;
    this.pScaleY = 0.84;
    soundEngine.playSkillHeavy();
    this.trauma = Math.min(1, this.trauma + (slot === 'R' ? 0.45 : 0.25));

    if (this.progress.heroClass === 'paladin') {
      if (slot === 'Q') {
        // Shield Slam shockwave + stun
        const cx = this.px + Math.cos(aim.angle) * 65;
        const cy = this.py + Math.sin(aim.angle) * 65;
        this.slashArcs.push({ x: cx, y: cy, angle: aim.angle, radius: 115, color: skill.color, life: 0.28, maxLife: 0.28 });
        this.spawnBurst(cx, cy, skill.color, 18, 220);
        this.callbacks.onCastFx({ nodeId: this.node.id, x: cx, y: cy, color: skill.color, radius: 115 });
        for (const e of this.enemies) {
          if (e.dying) continue;
          if (Math.hypot(e.x - cx, e.y - cy) <= 115 + e.r) {
            const { dmg, isCrit } = this.rollDamage(skill.damageMultiplier);
            e.stunTimer = Math.max(e.stunTimer, e.archetype === 'boss' ? 0.5 : 1.4);
            this.damageEnemy(e, dmg, isCrit, Math.cos(aim.angle) * 240, Math.sin(aim.angle) * 240);
          }
        }
      } else if (slot === 'E') {
        // Consecrated Ground heal + burn zone
        const healAmt = Math.round(this.stats.maxHp * 0.2);
        this.pHp = Math.min(this.stats.maxHp, this.pHp + healAmt);
        this.spawnFloatingText(this.px, this.py - 30, `+${healAmt}`, '#4eb883', true);
        this.hazards.push({
          x: this.px,
          y: this.py,
          r: 155,
          delay: 0.05,
          maxDelay: 0.05,
          damage: Math.round(this.stats.damage * skill.damageMultiplier),
          fromPlayer: true,
          color: skill.color,
          detonated: false,
          linger: 2.2,
          kind: 'consecrate',
        });
        this.callbacks.onCastFx({ nodeId: this.node.id, x: this.px, y: this.py, color: skill.color, radius: 155 });
      } else {
        // Judgement falling siege hammer
        const tx = Math.max(60, Math.min(WORLD_W - 60, aim.x));
        const ty = Math.max(60, Math.min(WORLD_H - 60, aim.y));
        this.hazards.push({
          x: tx,
          y: ty,
          r: 140,
          delay: 0.28,
          maxDelay: 0.28,
          damage: Math.round(this.stats.damage * skill.damageMultiplier),
          fromPlayer: true,
          color: skill.color,
          detonated: false,
          linger: 0.4,
          kind: 'meteor',
        });
        this.callbacks.onCastFx({ nodeId: this.node.id, x: tx, y: ty, color: skill.color, radius: 140 });
      }
    } else if (this.progress.heroClass === 'pyromancer') {
      if (slot === 'Q') {
        // 5-Bolt Cinder Fan
        for (let i = -2; i <= 2; i++) {
          const a = aim.angle + i * 0.16;
          const { dmg, isCrit } = this.rollDamage(skill.damageMultiplier * 0.65);
          this.spawnProjectile({
            fromPlayer: true,
            fromAlly: false,
            x: this.px + Math.cos(a) * 18,
            y: this.py + Math.sin(a) * 18,
            vx: Math.cos(a) * 520,
            vy: Math.sin(a) * 520,
            r: 7,
            damage: dmg,
            isCrit,
            color: skill.color,
            life: 0.75,
            pierce: 1,
            aoeRadius: 28,
            slowDuration: 0,
          });
        }
      } else if (slot === 'E') {
        // Inferno Ring 360 knockback nova
        this.spawnBurst(this.px, this.py, skill.color, 26, 280);
        this.remoteFx.push({ x: this.px, y: this.py, radius: 195, color: skill.color, life: 0.35, maxLife: 0.35 });
        this.callbacks.onCastFx({ nodeId: this.node.id, x: this.px, y: this.py, color: skill.color, radius: 195 });
        for (const e of this.enemies) {
          if (e.dying) continue;
          const dx = e.x - this.px;
          const dy = e.y - this.py;
          const d = Math.hypot(dx, dy) || 1;
          if (d <= 195 + e.r) {
            const { dmg, isCrit } = this.rollDamage(skill.damageMultiplier);
            this.damageEnemy(e, dmg, isCrit, (dx / d) * 290, (dy / d) * 290);
          }
        }
      } else {
        // Cataclysm Triple Meteor Barrage
        for (let i = 0; i < 3; i++) {
          const ox = (Math.random() - 0.5) * 130;
          const oy = (Math.random() - 0.5) * 130;
          const tx = Math.max(70, Math.min(WORLD_W - 70, aim.x + ox));
          const ty = Math.max(70, Math.min(WORLD_H - 70, aim.y + oy));
          this.hazards.push({
            x: tx,
            y: ty,
            r: 115,
            delay: 0.25 + i * 0.16,
            maxDelay: 0.25 + i * 0.16,
            damage: Math.round(this.stats.damage * skill.damageMultiplier * 0.72),
            fromPlayer: true,
            color: skill.color,
            detonated: false,
            linger: 0.35,
            kind: 'meteor',
          });
        }
        this.callbacks.onCastFx({ nodeId: this.node.id, x: aim.x, y: aim.y, color: skill.color, radius: 150 });
      }
    } else {
      // Marksman
      if (slot === 'Q') {
        for (let i = -3; i <= 3; i++) {
          const a = aim.angle + i * 0.11;
          const { dmg, isCrit } = this.rollDamage(skill.damageMultiplier * 0.55);
          this.spawnProjectile({
            fromPlayer: true,
            fromAlly: false,
            x: this.px + Math.cos(a) * 16,
            y: this.py + Math.sin(a) * 16,
            vx: Math.cos(a) * 700,
            vy: Math.sin(a) * 700,
            r: 5,
            damage: dmg,
            isCrit,
            color: skill.color,
            life: 0.7,
            pierce: 2,
            aoeRadius: 0,
            slowDuration: 0,
          });
        }
      } else if (slot === 'E') {
        // Frost Snare pulse
        const tx = Math.max(70, Math.min(WORLD_W - 70, aim.x));
        const ty = Math.max(70, Math.min(WORLD_H - 70, aim.y));
        this.spawnBurst(tx, ty, skill.color, 22, 220);
        this.remoteFx.push({ x: tx, y: ty, radius: 165, color: skill.color, life: 0.45, maxLife: 0.45 });
        this.callbacks.onCastFx({ nodeId: this.node.id, x: tx, y: ty, color: skill.color, radius: 165 });
        for (const e of this.enemies) {
          if (e.dying) continue;
          if (Math.hypot(e.x - tx, e.y - ty) <= 165 + e.r) {
            const { dmg, isCrit } = this.rollDamage(skill.damageMultiplier);
            e.slowTimer = Math.max(e.slowTimer, 3.2);
            this.damageEnemy(e, dmg, isCrit, 0, 0);
          }
        }
      } else {
        // Arrow Storm sustained rain
        const tx = Math.max(80, Math.min(WORLD_W - 80, aim.x));
        const ty = Math.max(80, Math.min(WORLD_H - 80, aim.y));
        this.hazards.push({
          x: tx,
          y: ty,
          r: 155,
          delay: 0.15,
          maxDelay: 0.15,
          damage: Math.round(this.stats.damage * skill.damageMultiplier * 0.42),
          fromPlayer: true,
          color: skill.color,
          detonated: false,
          linger: 2.0,
          kind: 'arrow_storm',
        });
        this.callbacks.onCastFx({ nodeId: this.node.id, x: tx, y: ty, color: skill.color, radius: 155 });
      }
    }
  }

  private tryDash(): void {
    if (this.cooldowns.dash > 0 || this.pDashTimer > 0) return;
    let dx = 0;
    let dy = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) dy -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) dy += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) dx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) {
      dx = Math.cos(this.pFacing);
      dy = Math.sin(this.pFacing);
    } else {
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
    }

    this.pDashDirX = dx;
    this.pDashDirY = dy;
    this.pDashTimer = 0.18;
    this.pInvuln = Math.max(this.pInvuln, 0.26);
    this.cooldowns.dash = this.maxCooldowns.dash;
    this.pScaleX = 1.28;
    this.pScaleY = 0.76;
    soundEngine.playDash();
    this.spawnBurst(this.px, this.py, HERO_CLASSES[this.progress.heroClass].accentColor, 8, 150);
  }

  private tryRallyArmy(): void {
    if (this.cooldowns.rally > 0) return;
    this.cooldowns.rally = this.maxCooldowns.rally;
    soundEngine.playWarHorn();
    this.trauma = Math.min(1, this.trauma + 0.2);

    const factionColor = FACTIONS[this.progress.faction].accentColor;
    this.remoteFx.push({ x: this.px, y: this.py, radius: 220, color: factionColor, life: 0.55, maxLife: 0.55 });
    this.callbacks.onCastFx({ nodeId: this.node.id, x: this.px, y: this.py, color: factionColor, radius: 220 });

    // Heal & rally living troops + reinforce up to 2 fallen recruited units
    for (const ally of this.allies) {
      ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.4));
    }

    const totalRecruited =
      this.progress.army.shieldbearer +
      this.progress.army.siege_archer +
      this.progress.army.battle_mage +
      this.progress.army.war_bannerman;

    let reinforced = 0;
    if (this.progress.deployArmyInMaps && this.allies.length < totalRecruited) {
      const types: ArmyUnitType[] = ['shieldbearer', 'siege_archer', 'battle_mage', 'war_bannerman'];
      for (const unitType of types) {
        if (reinforced >= 2) break;
        const aliveOfType = this.allies.filter((a) => a.unitType === unitType).length;
        const missing = this.progress.army[unitType] - aliveOfType;
        for (let i = 0; i < missing && reinforced < 2; i++) {
          const ang = Math.random() * Math.PI * 2;
          this.spawnSingleAlly(unitType, this.px + Math.cos(ang) * 76, this.py + Math.sin(ang) * 76);
          reinforced++;
        }
      }
    }

    this.pBannerBuffTimer = Math.max(this.pBannerBuffTimer, 6.0);
    this.spawnFloatingText(
      this.px,
      this.py - 38,
      reinforced > 0 ? `Army Rallied (+${reinforced})` : 'Army Rallied · +20% DMG',
      factionColor,
      true
    );
  }

  private tryUsePotion(): void {
    if (this.cooldowns.potion > 0 || this.pHp >= this.stats.maxHp) return;
    const consumed = this.callbacks.onUsePotion();
    if (!consumed) {
      this.spawnFloatingText(this.px, this.py - 28, 'No Flasks Left', '#c93b3b', false);
      return;
    }
    this.cooldowns.potion = this.maxCooldowns.potion;
    const heal = Math.round(this.stats.maxHp * 0.48);
    this.pHp = Math.min(this.stats.maxHp, this.pHp + heal);
    this.pMana = Math.min(this.stats.maxMana, this.pMana + Math.round(this.stats.maxMana * 0.3));
    soundEngine.playLoot(false);
    this.spawnBurst(this.px, this.py, '#4eb883', 14, 150);
    this.spawnFloatingText(this.px, this.py - 32, `+${heal} Vitality`, '#4eb883', true);
  }

  private damageEnemy(e: EnemyEntity, dmg: number, isCrit: boolean, kbX: number, kbY: number): void {
    if (e.dying) return;
    e.hp -= dmg;
    e.hitFlash = 0.08;
    const kbResist = e.archetype === 'boss' ? 0.12 : e.archetype === 'juggernaut' ? 0.35 : 1;
    e.vx += kbX * kbResist;
    e.vy += kbY * kbResist;

    soundEngine.playHit(isCrit);
    this.spawnFloatingText(
      e.x + (Math.random() - 0.5) * 18,
      e.y - e.r - 6,
      isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? '#f2c96b' : '#f0ece4',
      isCrit
    );
    this.spawnBurst(e.x, e.y, isCrit ? '#f2c96b' : e.accent, isCrit ? 12 : 6, 160);

    if (isCrit) {
      this.hitstop = Math.max(this.hitstop, 0.032);
      this.trauma = Math.min(1, this.trauma + 0.14);
    }

    // Boss phase shift at 50% HP
    if (e.archetype === 'boss' && e.bossPhase === 1 && e.hp <= e.maxHp * 0.5 && e.hp > 0) {
      e.bossPhase = 2;
      this.hitstop = 0.07;
      this.trauma = Math.min(1, this.trauma + 0.5);
      soundEngine.playWarHorn();
      this.setBanner(`${e.name} Enraged · Phase II`, 2.4);
      this.spawnBurst(e.x, e.y, '#e8524a', 28, 280);
    }

    if (e.hp <= 0) {
      e.hp = 0;
      e.dying = true;
      e.deathTimer = 0.34;
      this.enemiesSlain++;
      soundEngine.playKill();
      this.hitstop = Math.max(this.hitstop, e.archetype === 'boss' ? 0.08 : 0.025);
      this.trauma = Math.min(1, this.trauma + (e.archetype === 'boss' ? 0.65 : e.isElite ? 0.25 : 0.08));
      this.spawnBurst(e.x, e.y, e.accent, e.archetype === 'boss' ? 32 : 14, 210);
      this.dropLootForEnemy(e);
    }
  }

  private damagePlayer(rawDmg: number, fromX: number, fromY: number): void {
    if (this.pInvuln > 0 || this.pendingEndVictory !== null) return;
    const armorMitigation = 100 / (100 + Math.max(0, this.stats.armor));
    const finalDmg = Math.max(4, Math.round(rawDmg * armorMitigation));
    this.pHp = Math.max(0, this.pHp - finalDmg);
    this.pHitFlash = 0.14;
    this.pInvuln = 0.36;
    this.trauma = Math.min(1, this.trauma + 0.34);
    soundEngine.playPlayerHurt();

    const dx = this.px - fromX;
    const dy = this.py - fromY;
    const len = Math.hypot(dx, dy) || 1;
    this.pvx += (dx / len) * 180;
    this.pvy += (dy / len) * 180;
    this.spawnFloatingText(this.px, this.py - 28, `-${finalDmg}`, '#e04856', true);

    if (this.pHp <= 0) {
      this.pendingEndVictory = false;
      this.endBeatTimer = 0.55;
      soundEngine.playDefeat();
      this.setBanner('Hero Fallen in Siege', 2.0);
    }
  }

  private dropLootForEnemy(e: EnemyEntity): void {
    const tier = Math.max(this.node.tier, this.waystone?.tier ?? this.node.tier);
    const towerBonus = getAdjacentTowerBonus(this.allNodes, this.node.id);
    const totalRarity = this.stats.lootRarityBonus + (this.waystone?.lootRarityBonus ?? 0) + towerBonus;

    const xp = e.archetype === 'boss' ? 140 + tier * 24 : e.isElite ? 45 + tier * 8 : 16 + tier * 3;
    this.callbacks.onLootCollected({ xp, kill: true });

    const goldAmt = Math.round((e.archetype === 'boss' ? 130 : e.isElite ? 42 : 14) * (1 + tier * 0.2));
    this.spawnGroundLoot(e.x, e.y, 'gold', goldAmt);

    if (e.isElite || e.archetype === 'boss' || Math.random() < 0.45) {
      const ironAmt = Math.round((e.archetype === 'boss' ? 45 : e.isElite ? 16 : 6) * (1 + tier * 0.15));
      this.spawnGroundLoot(e.x, e.y, 'iron', ironAmt);
    }

    if (Math.random() < (e.isElite ? 0.5 : 0.16)) {
      this.spawnGroundLoot(e.x, e.y, 'orb', Math.round(this.stats.maxHp * 0.15));
    }

    const gearChance = e.archetype === 'boss' ? 1.0 : e.isElite ? 0.55 : 0.1;
    if (Math.random() < gearChance) {
      const item = rollLootItem(tier, totalRarity);
      this.spawnGroundLoot(e.x, e.y, 'item', 1, item);
      this.lootDropped++;
    }

    if (e.archetype === 'boss' || (e.isElite && Math.random() < 0.35)) {
      const ws = rollWaystone(Math.min(15, tier + (e.archetype === 'boss' ? 1 : 0)));
      this.spawnGroundLoot(e.x, e.y, 'waystone', 1, undefined, ws);
      this.lootDropped++;
    }
  }

  private spawnGroundLoot(
    x: number,
    y: number,
    kind: GroundLoot['kind'],
    amount: number,
    item?: GearItem,
    waystone?: Waystone
  ): void {
    const ang = Math.random() * Math.PI * 2;
    const spd = 70 + Math.random() * 80;
    this.loots.push({
      id: this.entityIdSeq++,
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      kind,
      amount,
      item,
      waystone,
      age: 0,
    });
  }

  // --- Pools ---
  private spawnProjectile(cfg: Omit<Projectile, 'active'>): void {
    for (const p of this.projectiles) {
      if (!p.active) {
        Object.assign(p, cfg, { active: true });
        return;
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleHead];
      this.particleHead = (this.particleHead + 1) % this.particles.length;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.75);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.size = 2 + Math.random() * 3.5;
      p.color = color;
      p.maxLife = 0.22 + Math.random() * 0.32;
      p.life = p.maxLife;
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, big: boolean): void {
    const t = this.floatingTexts[this.textHead];
    this.textHead = (this.textHead + 1) % this.floatingTexts.length;
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = big ? -48 : -34;
    t.text = text;
    t.color = color;
    t.maxLife = big ? 0.85 : 0.65;
    t.life = t.maxLife;
    t.big = big;
  }

  // --- Main Loop ---
  private loop = (ts: number) => {
    if (!this.running) return;
    const rawDt = Math.max(0, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    const dt = Math.min(rawDt, 0.05);

    if (!this.paused) {
      this.update(dt);
      this.render();
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private resolveObstacleCollision(x: number, y: number, r: number): { x: number; y: number } {
    let nx = Math.max(36 + r, Math.min(WORLD_W - 36 - r, x));
    let ny = Math.max(36 + r, Math.min(WORLD_H - 36 - r, y));
    for (const obs of this.obstacles) {
      const dx = nx - obs.x;
      const dy = ny - obs.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const minD = r + obs.r;
      if (dist < minD) {
        nx = obs.x + (dx / dist) * minD;
        ny = obs.y + (dy / dist) * minD;
      }
    }
    return { x: nx, y: ny };
  }

  private update(dt: number): void {
    // Visual decay ticks even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    this.pGhostHp += (this.pHp - this.pGhostHp) * Math.min(1, dt * 4.5);
    this.pHitFlash = Math.max(0, this.pHitFlash - dt);
    this.pScaleX += (1 - this.pScaleX) * Math.min(1, dt * 14);
    this.pScaleY += (1 - this.pScaleY) * Math.min(1, dt * 14);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerMessage = null;
    }

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }

    // Victory / Defeat beat delay
    if (this.pendingEndVictory !== null) {
      this.endBeatTimer -= dt;
      this.updateParticles(dt);
      if (this.endBeatTimer <= 0) {
        const victory = this.pendingEndVictory;
        this.pendingEndVictory = null;
        this.paused = true;
        const boss = this.enemies.find((e) => e.archetype === 'boss');
        const bossPct = boss ? Math.round((boss.hp / boss.maxHp) * 100) : 0;
        const towerBonus = getAdjacentTowerBonus(this.allNodes, this.node.id);
        const wsBonus = this.waystone?.influenceBonus ?? 0;
        const influenceGained = victory
          ? Math.round((16 + this.node.tier * 2) * (1 + towerBonus + wsBonus))
          : 0;
        const favorEarned = victory ? Math.round(55 + this.node.tier * 14) : Math.round(10 + this.wave * 4);

        this.callbacks.onRunEnd({
          victory,
          nodeId: this.node.id,
          nodeName: this.node.name,
          nodeTier: Math.max(this.node.tier, this.waystone?.tier ?? this.node.tier),
          wavesCleared: victory ? this.maxWaves : Math.max(0, this.wave - 1),
          totalWaves: this.maxWaves,
          enemiesSlain: this.enemiesSlain,
          clearTimeSeconds: Math.round(this.elapsedSeconds),
          goldEarned: this.goldEarned,
          ironEarned: this.ironEarned,
          favorEarned,
          influenceGained,
          bossHpRemainingPct: victory ? 0 : bossPct,
          lootDropped: this.lootDropped,
        });
      }
      return;
    }

    this.elapsedSeconds += dt;

    // Cooldowns & input buffers
    for (const [k, t] of this.keyBuffer.entries()) {
      if (t - dt <= 0) this.keyBuffer.delete(k);
      else this.keyBuffer.set(k, t - dt);
    }
    this.cooldowns.LMB = Math.max(0, this.cooldowns.LMB - dt);
    this.cooldowns.Q = Math.max(0, this.cooldowns.Q - dt);
    this.cooldowns.E = Math.max(0, this.cooldowns.E - dt);
    this.cooldowns.R = Math.max(0, this.cooldowns.R - dt);
    this.cooldowns.dash = Math.max(0, this.cooldowns.dash - dt);
    this.cooldowns.rally = Math.max(0, this.cooldowns.rally - dt);
    this.cooldowns.potion = Math.max(0, this.cooldowns.potion - dt);
    this.pInvuln = Math.max(0, this.pInvuln - dt);
    this.pAttackTimer = Math.max(0, this.pAttackTimer - dt);
    this.pShrineFuryTimer = Math.max(0, this.pShrineFuryTimer - dt);
    this.pBannerBuffTimer = Math.max(0, this.pBannerBuffTimer - dt);

    // Passive mana regen & banner regen
    this.pMana = Math.min(this.stats.maxMana, this.pMana + this.stats.manaRegen * dt);
    if (this.pBannerBuffTimer > 0) {
      this.pHp = Math.min(this.stats.maxHp, this.pHp + this.stats.maxHp * 0.015 * dt);
    }

    // Consume buffered skill inputs
    if (this.consumeBuffer('Space')) this.tryDash();
    if (this.consumeBuffer('KeyQ') || this.consumeBuffer('Digit1')) this.tryCastSkill('Q');
    if (this.consumeBuffer('KeyE') || this.consumeBuffer('Digit2')) this.tryCastSkill('E');
    if (this.consumeBuffer('KeyR') || this.consumeBuffer('Digit3')) this.tryCastSkill('R');
    if (this.consumeBuffer('KeyG') || this.consumeBuffer('Digit4')) this.tryRallyArmy();
    if (this.consumeBuffer('KeyH') || this.consumeBuffer('Digit5')) this.tryUsePotion();
    if (this.mouseDown || this.keysHeld.has('KeyJ')) this.tryPrimaryAttack();

    // Player movement
    let moveX = 0;
    let moveY = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveY -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveY += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) moveX -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) moveX += 1;

    if (this.pDashTimer > 0) {
      this.pDashTimer -= dt;
      this.px += this.pDashDirX * 640 * dt;
      this.py += this.pDashDirY * 640 * dt;
    } else {
      const len = Math.hypot(moveX, moveY);
      const speedMult = this.pShrineFuryTimer > 0 ? 1.2 : 1;
      if (len > 0) {
        const vx = (moveX / len) * this.stats.moveSpeed * speedMult;
        const vy = (moveY / len) * this.stats.moveSpeed * speedMult;
        this.px += (vx + this.pvx) * dt;
        this.py += (vy + this.pvy) * dt;
        this.pWalkPhase += len * this.stats.moveSpeed * dt * 0.055;
        if (!this.hasMouseMoved) {
          this.pFacing = Math.atan2(vy, vx);
        }
      } else {
        this.px += this.pvx * dt;
        this.py += this.pvy * dt;
      }
    }
    this.pvx *= Math.exp(-10 * dt);
    this.pvy *= Math.exp(-10 * dt);

    const resolved = this.resolveObstacleCollision(this.px, this.py, 17);
    this.px = resolved.x;
    this.py = resolved.y;

    if (this.hasMouseMoved) {
      const w = this.screenToWorld(this.mouseClientX, this.mouseClientY);
      this.pFacing = Math.atan2(w.y - this.py, w.x - this.px);
    }

    // Smooth camera follow clamped inside world bounds
    const viewW = this.canvas.getBoundingClientRect().width || 1280;
    const viewH = this.canvas.getBoundingClientRect().height || 800;
    const targetCamX = Math.max(
      Math.min(WORLD_W / 2, viewW / 2),
      Math.min(Math.max(WORLD_W / 2, WORLD_W - viewW / 2), this.px)
    );
    const targetCamY = Math.max(
      Math.min(WORLD_H / 2, viewH / 2),
      Math.min(Math.max(WORLD_H / 2, WORLD_H - viewH / 2), this.py)
    );
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 8);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 8);

    // Shrines check
    for (const s of this.shrines) {
      s.pulse += dt * 3;
      if (!s.used && Math.hypot(this.px - s.x, this.py - s.y) < 44) {
        s.used = true;
        soundEngine.playLevelUp();
        if (s.kind === 'fury') {
          this.pShrineFuryTimer = 14;
          this.spawnBurst(s.x, s.y, '#e8a238', 22, 200);
          this.spawnFloatingText(s.x, s.y - 26, 'Shrine of Fury · +35% DMG', '#e8a238', true);
        } else {
          const heal = Math.round(this.stats.maxHp * 0.65);
          this.pHp = Math.min(this.stats.maxHp, this.pHp + heal);
          this.pMana = this.stats.maxMana;
          for (const a of this.allies) a.hp = a.maxHp;
          this.spawnBurst(s.x, s.y, '#4eb883', 22, 200);
          this.spawnFloatingText(s.x, s.y - 26, 'Shrine of Mending · Restored', '#4eb883', true);
        }
      }
    }

    // Wave spawning & progression
    if (this.wavePendingSpawns > 0) {
      this.waveSpawnTimer -= dt;
      if (this.waveSpawnTimer <= 0) {
        this.spawnEnemyFromBudget();
        this.wavePendingSpawns--;
        this.waveSpawnTimer = Math.max(0.35, 1.05 - this.wave * 0.12);
      }
    } else {
      const aliveEnemies = this.enemies.filter((e) => !e.dying).length;
      if (aliveEnemies === 0) {
        if (this.wave < this.maxWaves) {
          this.waveDelayTimer -= dt;
          if (this.waveDelayTimer <= 0) {
            this.waveDelayTimer = 2.0;
            this.beginWave(this.wave + 1);
          }
        } else {
          this.pendingEndVictory = true;
          this.endBeatTimer = 0.65;
          soundEngine.playVictory();
          this.setBanner(`${this.node.name} Conquered!`, 3.0);
        }
      }
    }

    // Waystone burning ground hazard
    const budget = calculateWaveBudget(this.node.tier, this.wave, this.maxWaves, this.waystone);
    if (budget.hasBurningGround) {
      this.burningGroundTimer -= dt;
      if (this.burningGroundTimer <= 0) {
        this.burningGroundTimer = 4.2;
        this.hazards.push({
          x: this.px + (Math.random() - 0.5) * 200,
          y: this.py + (Math.random() - 0.5) * 200,
          r: 72,
          delay: 0.85,
          maxDelay: 0.85,
          damage: Math.round(18 * budget.damageMultiplier),
          fromPlayer: false,
          color: '#e05a2b',
          detonated: false,
          linger: 0.25,
          kind: 'mortar',
        });
      }
    }

    this.updateAllies(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateLoot(dt);
    this.updateParticles(dt);

    // Interpolate remote multiplayer heroes
    for (const rp of this.remotePlayers) {
      rp.x += (rp.targetX - rp.x) * Math.min(1, dt * 10);
      rp.y += (rp.targetY - rp.y) * Math.min(1, dt * 10);
    }

    // Throttled HUD, Minimap, and WebSocket sync
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
    this.minimapAccum += dt;
    if (this.minimapAccum >= 0.07) {
      this.minimapAccum = 0;
      this.renderMinimap();
    }
    this.netSyncAccum += dt;
    if (this.netSyncAccum >= 0.14) {
      this.netSyncAccum = 0;
      this.callbacks.onPlayerSync({
        nodeId: this.node.id,
        x: Math.round(this.px),
        y: Math.round(this.py),
        hp: Math.round(this.pHp),
        maxHp: this.stats.maxHp,
        facing: Number(this.pFacing.toFixed(2)),
      });
    }
  }

  private updateAllies(dt: number): void {
    for (let i = this.allies.length - 1; i >= 0; i--) {
      const a = this.allies[i];
      a.hitFlash = Math.max(0, a.hitFlash - dt);
      a.attackCd = Math.max(0, a.attackCd - dt);
      a.auraTimer += dt;

      if (a.unitType === 'war_bannerman') {
        if (Math.hypot(a.x - this.px, a.y - this.py) < 230) {
          this.pBannerBuffTimer = Math.max(this.pBannerBuffTimer, 0.5);
        }
      }

      // Find nearest living enemy
      let target: EnemyEntity | null = null;
      let bestDist = 480;
      for (const e of this.enemies) {
        if (e.dying) continue;
        const d = Math.hypot(e.x - a.x, e.y - a.y);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      let desiredX = this.px;
      let desiredY = this.py;
      if (target) {
        a.facing = Math.atan2(target.y - a.y, target.x - a.x);
        if (bestDist <= a.range + target.r) {
          if (a.attackCd <= 0) {
            if (a.unitType === 'shieldbearer' || a.unitType === 'war_bannerman') {
              a.attackCd = 0.85;
              this.slashArcs.push({
                x: a.x,
                y: a.y,
                angle: a.facing,
                radius: 44,
                color: a.color,
                life: 0.14,
                maxLife: 0.14,
              });
              this.damageEnemy(
                target,
                a.damage,
                false,
                Math.cos(a.facing) * 80,
                Math.sin(a.facing) * 80
              );
            } else {
              a.attackCd = a.unitType === 'siege_archer' ? 0.95 : 1.35;
              this.spawnProjectile({
                fromPlayer: false,
                fromAlly: true,
                x: a.x + Math.cos(a.facing) * 14,
                y: a.y + Math.sin(a.facing) * 14,
                vx: Math.cos(a.facing) * (a.unitType === 'siege_archer' ? 540 : 410),
                vy: Math.sin(a.facing) * (a.unitType === 'siege_archer' ? 540 : 410),
                r: a.unitType === 'battle_mage' ? 7 : 4,
                damage: a.damage,
                isCrit: false,
                color: a.color,
                life: 0.85,
                pierce: 0,
                aoeRadius: a.unitType === 'battle_mage' ? 54 : 0,
                slowDuration: 0,
              });
            }
          }
          // Ranged troops hold formation
          desiredX = a.x;
          desiredY = a.y;
        } else {
          desiredX = target.x;
          desiredY = target.y;
        }
      } else {
        // Orbit formation around player
        const ang = (a.id * 1.3) % (Math.PI * 2);
        desiredX = this.px + Math.cos(ang) * 95;
        desiredY = this.py + Math.sin(ang) * 95;
      }

      const dx = desiredX - a.x;
      const dy = desiredY - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 14) {
        a.x += (dx / d) * a.speed * dt;
        a.y += (dy / d) * a.speed * dt;
        a.walkPhase += a.speed * dt * 0.05;
      }

      const res = this.resolveObstacleCollision(a.x, a.y, 13);
      a.x = res.x;
      a.y = res.y;

      if (a.hp <= 0) {
        this.spawnBurst(a.x, a.y, a.color, 10, 140);
        this.allies.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    // Attack token pool: cap concurrent active telegraphs/heavy attacks at 4
    let activeAttackers = 0;
    for (const e of this.enemies) {
      if (!e.dying && (e.telegraphTimer > 0 || e.chargeTimer > 0)) {
        activeAttackers++;
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.dying) {
        e.deathTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.exp(-8 * dt);
        e.vy *= Math.exp(-8 * dt);
        if (e.deathTimer <= 0) this.enemies.splice(i, 1);
        continue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.vx *= Math.exp(-8 * dt);
        e.vy *= Math.exp(-8 * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        continue;
      }

      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.attackCd = Math.max(0, e.attackCd - dt);
      const speed = e.speed * (e.slowTimer > 0 ? 0.55 : 1);

      // Pick target: shieldbearers taunt nearby enemies, otherwise player
      let targetX = this.px;
      let targetY = this.py;
      let targetAlly: AllyEntity | null = null;
      let bestTargetDist = Math.hypot(this.px - e.x, this.py - e.y);

      for (const a of this.allies) {
        const d = Math.hypot(a.x - e.x, a.y - e.y);
        const weight = a.unitType === 'shieldbearer' ? 0.65 : 1.05;
        if (d * weight < bestTargetDist && d < 240) {
          bestTargetDist = d;
          targetX = a.x;
          targetY = a.y;
          targetAlly = a;
        }
      }

      const dx = targetX - e.x;
      const dy = targetY - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const angle = Math.atan2(dy, dx);

      // Active telegraph windup
      if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          if (e.telegraphType === 'charge') {
            e.chargeTimer = 0.42;
            e.chargeDirX = Math.cos(e.telegraphAngle);
            e.chargeDirY = Math.sin(e.telegraphAngle);
          } else if (e.telegraphType === 'mortar') {
            this.hazards.push({
              x: e.telegraphTargetX,
              y: e.telegraphTargetY,
              r: 68,
              delay: 0.65,
              maxDelay: 0.65,
              damage: e.damage,
              fromPlayer: false,
              color: '#e8524a',
              detonated: false,
              linger: 0.2,
              kind: 'mortar',
            });
          } else if (e.telegraphType === 'nova') {
            // Boss radial bullet nova
            const bolts = e.bossPhase === 2 ? 12 : 8;
            for (let b = 0; b < bolts; b++) {
              const ba = (b / bolts) * Math.PI * 2 + this.elapsedSeconds;
              this.spawnProjectile({
                fromPlayer: false,
                fromAlly: false,
                x: e.x,
                y: e.y,
                vx: Math.cos(ba) * 260,
                vy: Math.sin(ba) * 260,
                r: 7,
                damage: Math.round(e.damage * 0.8),
                isCrit: false,
                color: '#e8524a',
                life: 2.2,
                pierce: 0,
                aoeRadius: 0,
                slowDuration: 0,
              });
            }
          } else if (e.telegraphType === 'slam') {
            this.spawnBurst(e.x, e.y, '#e8524a', 24, 240);
            this.trauma = Math.min(1, this.trauma + 0.35);
            if (Math.hypot(this.px - e.x, this.py - e.y) <= 135) {
              this.damagePlayer(e.damage * 1.2, e.x, e.y);
            }
            for (const a of this.allies) {
              if (Math.hypot(a.x - e.x, a.y - e.y) <= 135) a.hp -= Math.round(e.damage * 1.1);
            }
          }
          e.telegraphType = 'none';
          e.attackCd = e.archetype === 'boss' ? (e.bossPhase === 2 ? 1.5 : 2.1) : 2.2;
        }
        continue;
      }

      // Active bull-rush charge
      if (e.chargeTimer > 0) {
        e.chargeTimer -= dt;
        e.x += e.chargeDirX * 390 * dt;
        e.y += e.chargeDirY * 390 * dt;
        if (Math.hypot(this.px - e.x, this.py - e.y) < e.r + 18) {
          this.damagePlayer(e.damage, e.x, e.y);
          e.chargeTimer = 0;
        }
        for (const a of this.allies) {
          if (Math.hypot(a.x - e.x, a.y - e.y) < e.r + 15) {
            a.hp -= e.damage;
            a.hitFlash = 0.1;
          }
        }
        const res = this.resolveObstacleCollision(e.x, e.y, e.r);
        e.x = res.x;
        e.y = res.y;
        continue;
      }

      // Archetype-distinct movement & attack AI
      if (e.archetype === 'thrall') {
        e.x += (dx / dist) * speed * dt;
        e.y += (dy / dist) * speed * dt;
        if (dist <= e.r + 22 && e.attackCd <= 0) {
          e.attackCd = 1.05;
          if (targetAlly) {
            targetAlly.hp -= e.damage;
            targetAlly.hitFlash = 0.1;
          } else {
            this.damagePlayer(e.damage, e.x, e.y);
          }
        }
      } else if (e.archetype === 'cultist') {
        // Kiter/ranged: maintains 230..300px distance
        if (dist > 290) {
          e.x += (dx / dist) * speed * dt;
          e.y += (dy / dist) * speed * dt;
        } else if (dist < 185) {
          e.x -= (dx / dist) * speed * 0.85 * dt;
          e.y -= (dy / dist) * speed * 0.85 * dt;
        }
        if (dist < 380 && e.attackCd <= 0 && activeAttackers < 4) {
          activeAttackers++;
          e.attackCd = 2.0;
          this.spawnProjectile({
            fromPlayer: false,
            fromAlly: false,
            x: e.x + (dx / dist) * 16,
            y: e.y + (dy / dist) * 16,
            vx: (dx / dist) * 270,
            vy: (dy / dist) * 270,
            r: 6,
            damage: e.damage,
            isCrit: false,
            color: '#f08b3e',
            life: 2.0,
            pierce: 0,
            aoeRadius: 0,
            slowDuration: 0,
          });
        }
      } else if (e.archetype === 'juggernaut') {
        // Line-of-sight Charger
        if (dist < 290 && dist > 80 && e.attackCd <= 0 && activeAttackers < 4) {
          activeAttackers++;
          e.telegraphType = 'charge';
          e.telegraphMax = 0.65;
          e.telegraphTimer = 0.65;
          e.telegraphAngle = angle;
          soundEngine.playTelegraph();
        } else {
          e.x += (dx / dist) * speed * dt;
          e.y += (dy / dist) * speed * dt;
          if (dist <= e.r + 22 && e.attackCd <= 0) {
            e.attackCd = 1.3;
            if (targetAlly) {
              targetAlly.hp -= e.damage;
              targetAlly.hitFlash = 0.1;
            } else {
              this.damagePlayer(e.damage, e.x, e.y);
            }
          }
        }
      } else if (e.archetype === 'stalker') {
        // Orbiter / Flanker
        const tangentX = (-dy / dist) * e.orbitSign;
        const tangentY = (dx / dist) * e.orbitSign;
        const approach = dist > 140 ? 0.7 : dist < 50 ? -0.3 : 0.35;
        e.x += ((dx / dist) * approach + tangentX * 0.75) * speed * dt;
        e.y += ((dy / dist) * approach + tangentY * 0.75) * speed * dt;
        if (dist <= e.r + 22 && e.attackCd <= 0) {
          e.attackCd = 0.95;
          e.orbitSign *= -1;
          if (targetAlly) {
            targetAlly.hp -= e.damage;
            targetAlly.hitFlash = 0.1;
          } else {
            this.damagePlayer(e.damage, e.x, e.y);
          }
        }
      } else if (e.archetype === 'mortar') {
        // Area-denial turret
        if (dist > 390) {
          e.x += (dx / dist) * speed * dt;
          e.y += (dy / dist) * speed * dt;
        }
        if (dist < 460 && e.attackCd <= 0 && activeAttackers < 4) {
          activeAttackers++;
          e.telegraphType = 'mortar';
          e.telegraphMax = 0.45;
          e.telegraphTimer = 0.45;
          e.telegraphTargetX = targetX;
          e.telegraphTargetY = targetY;
          soundEngine.playTelegraph();
        }
      } else if (e.archetype === 'boss') {
        e.x += (dx / dist) * speed * dt;
        e.y += (dy / dist) * speed * dt;
        if (e.attackCd <= 0) {
          const roll = Math.random();
          if (dist < 145 && roll < 0.45) {
            e.telegraphType = 'slam';
            e.telegraphMax = 0.72;
            e.telegraphTimer = 0.72;
            soundEngine.playTelegraph();
          } else if (roll < 0.75) {
            e.telegraphType = 'nova';
            e.telegraphMax = 0.65;
            e.telegraphTimer = 0.65;
            soundEngine.playTelegraph();
          } else {
            e.telegraphType = 'charge';
            e.telegraphMax = 0.7;
            e.telegraphTimer = 0.7;
            e.telegraphAngle = angle;
            soundEngine.playTelegraph();
          }
        }
      }

      // Soft knockback velocity decay & obstacle collision
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= Math.exp(-9 * dt);
      e.vy *= Math.exp(-9 * dt);
      e.walkPhase += speed * dt * 0.05;

      const res = this.resolveObstacleCollision(e.x, e.y, e.r);
      e.x = res.x;
      e.y = res.y;
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < 30 || p.x > WORLD_W - 30 || p.y < 30 || p.y > WORLD_H - 30) {
        p.active = false;
        continue;
      }

      // Obstacle hit
      let hitWall = false;
      for (const obs of this.obstacles) {
        if (Math.hypot(p.x - obs.x, p.y - obs.y) < obs.r + p.r) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        this.spawnBurst(p.x, p.y, p.color, 4, 100);
        p.active = false;
        continue;
      }

      if (p.fromPlayer || p.fromAlly) {
        for (const e of this.enemies) {
          if (e.dying) continue;
          if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r) {
            if (p.aoeRadius > 0) {
              this.spawnBurst(p.x, p.y, p.color, 10, 150);
              for (const other of this.enemies) {
                if (!other.dying && Math.hypot(other.x - p.x, other.y - p.y) <= p.aoeRadius + other.r) {
                  this.damageEnemy(other, p.damage, p.isCrit, p.vx * 0.15, p.vy * 0.15);
                }
              }
            } else {
              this.damageEnemy(e, p.damage, p.isCrit, p.vx * 0.18, p.vy * 0.18);
            }
            if (p.slowDuration > 0) e.slowTimer = Math.max(e.slowTimer, p.slowDuration);
            if (p.pierce > 0) {
              p.pierce--;
            } else {
              p.active = false;
            }
            break;
          }
        }
      } else {
        // Enemy projectile hitting player or allies
        if (Math.hypot(p.x - this.px, p.y - this.py) < 17 + p.r) {
          this.damagePlayer(p.damage, p.x, p.y);
          p.active = false;
          continue;
        }
        for (const a of this.allies) {
          if (Math.hypot(p.x - a.x, p.y - a.y) < 13 + p.r) {
            a.hp -= p.damage;
            a.hitFlash = 0.1;
            p.active = false;
            break;
          }
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (!h.detonated) {
        h.delay -= dt;
        if (h.delay <= 0) {
          h.detonated = true;
          this.spawnBurst(h.x, h.y, h.color, 18, 220);
          if (h.fromPlayer) {
            this.trauma = Math.min(1, this.trauma + 0.25);
            for (const e of this.enemies) {
              if (!e.dying && Math.hypot(e.x - h.x, e.y - h.y) <= h.r + e.r) {
                this.damageEnemy(e, h.damage, Math.random() < this.stats.critChance, 0, 0);
              }
            }
          } else {
            if (Math.hypot(this.px - h.x, this.py - h.y) <= h.r) {
              this.damagePlayer(h.damage, h.x, h.y);
            }
            for (const a of this.allies) {
              if (Math.hypot(a.x - h.x, a.y - h.y) <= h.r) a.hp -= h.damage;
            }
          }
        }
      } else {
        h.linger -= dt;
        // Periodic ticks for lingering player AoEs (Consecrate / Arrow Storm)
        if (h.fromPlayer && (h.kind === 'consecrate' || h.kind === 'arrow_storm')) {
          if (Math.floor((h.linger + dt) * 2.5) !== Math.floor(h.linger * 2.5)) {
            this.spawnBurst(h.x + (Math.random() - 0.5) * h.r, h.y + (Math.random() - 0.5) * h.r, h.color, 4, 90);
            for (const e of this.enemies) {
              if (!e.dying && Math.hypot(e.x - h.x, e.y - h.y) <= h.r + e.r) {
                this.damageEnemy(e, Math.max(4, Math.round(h.damage * 0.45)), false, 0, 0);
              }
            }
          }
        }
        if (h.linger <= 0) this.hazards.splice(i, 1);
      }
    }
  }

  private updateLoot(dt: number): void {
    for (let i = this.loots.length - 1; i >= 0; i--) {
      const l = this.loots[i];
      l.age += dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.vx *= Math.exp(-6 * dt);
      l.vy *= Math.exp(-6 * dt);

      const dx = this.px - l.x;
      const dy = this.py - l.y;
      const d = Math.hypot(dx, dy);

      // Magnetic pickup radius
      const pullRadius = l.kind === 'gold' || l.kind === 'iron' || l.kind === 'orb' ? 140 : 90;
      if (l.age > 0.22 && d < pullRadius) {
        l.x += (dx / (d || 1)) * 340 * dt;
        l.y += (dy / (d || 1)) * 340 * dt;
      }

      if (l.age > 0.22 && d < 28) {
        if (l.kind === 'gold') {
          this.goldEarned += l.amount;
          this.callbacks.onLootCollected({ gold: l.amount });
          soundEngine.playLoot(false);
          this.spawnFloatingText(l.x, l.y - 16, `+${l.amount} Gold`, '#e8c45a', false);
        } else if (l.kind === 'iron') {
          this.ironEarned += l.amount;
          this.callbacks.onLootCollected({ iron: l.amount });
          soundEngine.playLoot(false);
          this.spawnFloatingText(l.x, l.y - 16, `+${l.amount} Iron`, '#9fb3c8', false);
        } else if (l.kind === 'orb') {
          this.pHp = Math.min(this.stats.maxHp, this.pHp + l.amount);
          soundEngine.playLoot(false);
          this.spawnFloatingText(l.x, l.y - 16, `+${l.amount} HP`, '#4eb883', false);
        } else if (l.kind === 'item' && l.item) {
          this.callbacks.onLootCollected({ item: l.item });
          soundEngine.playLoot(l.item.rarity === 'mythic' || l.item.rarity === 'satanic' || l.item.rarity === 'rare');
          this.spawnFloatingText(l.x, l.y - 22, l.item.name, RARITY_COLORS[l.item.rarity].text, true);
        } else if (l.kind === 'waystone' && l.waystone) {
          this.callbacks.onLootCollected({ waystone: l.waystone });
          soundEngine.playLoot(true);
          this.spawnFloatingText(l.x, l.y - 22, l.waystone.name, '#d99b38', true);
        }
        this.loots.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-5 * dt);
      p.vy *= Math.exp(-5 * dt);
    }

    for (const t of this.floatingTexts) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.y += t.vy * dt;
    }

    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }

    for (let i = this.remoteFx.length - 1; i >= 0; i--) {
      this.remoteFx[i].life -= dt;
      if (this.remoteFx[i].life <= 0) this.remoteFx.splice(i, 1);
    }
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.archetype === 'boss' && !e.dying) ?? null;
    const totalRecruited =
      this.progress.army.shieldbearer +
      this.progress.army.siege_archer +
      this.progress.army.battle_mage +
      this.progress.army.war_bannerman;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.pHp),
      maxHp: this.stats.maxHp,
      ghostHp: Math.round(this.pGhostHp),
      mana: Math.round(this.pMana),
      maxMana: this.stats.maxMana,
      wave: this.wave,
      maxWaves: this.maxWaves,
      enemiesRemaining: this.enemies.filter((e) => !e.dying).length + this.wavePendingSpawns,
      alliesAlive: this.allies.length,
      alliesTotal: this.progress.deployArmyInMaps ? totalRecruited : 0,
      boss: boss
        ? {
            name: boss.name,
            hp: Math.round(boss.hp),
            maxHp: boss.maxHp,
            phase: boss.bossPhase,
          }
        : null,
      cooldowns: {
        Q: Number(this.cooldowns.Q.toFixed(1)),
        E: Number(this.cooldowns.E.toFixed(1)),
        R: Number(this.cooldowns.R.toFixed(1)),
        dash: Number(this.cooldowns.dash.toFixed(1)),
        rally: Number(this.cooldowns.rally.toFixed(1)),
        potion: Number(this.cooldowns.potion.toFixed(1)),
      },
      maxCooldowns: { ...this.maxCooldowns },
      activeShrine: this.pShrineFuryTimer > 0 ? `Fury ${Math.ceil(this.pShrineFuryTimer)}s` : null,
      nodeName: this.node.name,
      nodeTier: Math.max(this.node.tier, this.waystone?.tier ?? this.node.tier),
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      bannerMessage: this.bannerMessage,
    });
  }

  // --- Rendering ---
  private render(): void {
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const viewW = this.canvas.width / dpr;
    const viewH = this.canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, viewW, viewH);

    // Camera shake via trauma^2
    const shakeMag = this.trauma * this.trauma * 14;
    const shakeX = (Math.random() - 0.5) * 2 * shakeMag;
    const shakeY = (Math.random() - 0.5) * 2 * shakeMag;

    ctx.translate(Math.round(viewW / 2 - this.camX + shakeX), Math.round(viewH / 2 - this.camY + shakeY));

    // Cached Biome Floor + Pillars
    if (this.floorCanvas) {
      ctx.drawImage(this.floorCanvas, 0, 0);
    }

    // Flickering Iron Siege Braziers atop arena pillars
    const flick = 0.88 + Math.sin(this.elapsedSeconds * 11) * 0.12;
    for (const obs of this.obstacles) {
      ctx.save();
      const glow = ctx.createRadialGradient(obs.x, obs.y, 4, obs.x, obs.y, 82 * flick);
      glow.addColorStop(0, 'rgba(232, 138, 46, 0.34)');
      glow.addColorStop(1, 'rgba(232, 138, 46, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, 82 * flick, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1d1917';
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8782c';
      ctx.beginPath();
      ctx.arc(obs.x, obs.y - 1, 6.5 * flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd573';
      ctx.beginPath();
      ctx.arc(obs.x, obs.y - 2, 3.2 * flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Shrines
    for (const s of this.shrines) {
      const col = s.kind === 'fury' ? '#e8a238' : '#4eb883';
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.strokeStyle = s.used ? '#3d424d' : col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + (s.used ? 0 : Math.sin(s.pulse) * 3), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = s.used ? '#252933' : `${col}33`;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = s.used ? '#565c69' : col;
      ctx.fillRect(-5, -12, 10, 24);
      ctx.fillRect(-10, -4, 20, 8);

      if (!s.used) {
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e8e1d5';
        ctx.fillText(s.kind === 'fury' ? 'Fury Shrine' : 'Mending Shrine', 0, -32);
      }
      ctx.restore();
    }

    // Ground Hazards & Telegraphs
    for (const h of this.hazards) {
      ctx.save();
      const progress = h.detonated ? 1 : 1 - Math.max(0, h.delay / h.maxDelay);
      ctx.fillStyle = h.fromPlayer ? `${h.color}28` : 'rgba(224, 64, 70, 0.18)';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.stroke();

      if (!h.detonated) {
        ctx.fillStyle = h.fromPlayer ? `${h.color}40` : 'rgba(224, 64, 70, 0.32)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r * progress, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Remote VFX rings
    for (const r of this.remoteFx) {
      const ratio = 1 - r.life / r.maxLife;
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (0.35 + ratio * 0.65), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ground Loot Drops with Hero Siege Rarity Beams
    for (const l of this.loots) {
      ctx.save();
      const bob = Math.sin(l.age * 5) * 2.5;
      if (l.kind === 'item' && l.item) {
        const rc = RARITY_COLORS[l.item.rarity];
        const beamGrad = ctx.createLinearGradient(l.x, l.y, l.x, l.y - 68);
        beamGrad.addColorStop(0, `${rc.text}88`);
        beamGrad.addColorStop(1, `${rc.text}00`);
        ctx.fillStyle = beamGrad;
        ctx.fillRect(l.x - 4, l.y - 68, 8, 68);

        ctx.fillStyle = rc.bg;
        ctx.strokeStyle = rc.text;
        ctx.lineWidth = 1.5;
        ctx.fillRect(l.x - 7, l.y - 7 + bob, 14, 14);
        ctx.strokeRect(l.x - 7, l.y - 7 + bob, 14, 14);

        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(l.item.name).width + 12;
        ctx.fillStyle = 'rgba(10, 12, 16, 0.9)';
        ctx.fillRect(l.x - tw / 2, l.y - 29 + bob, tw, 17);
        ctx.strokeStyle = rc.border;
        ctx.lineWidth = 1;
        ctx.strokeRect(l.x - tw / 2, l.y - 29 + bob, tw, 17);
        ctx.fillStyle = rc.text;
        ctx.fillText(l.item.name, l.x, l.y - 17 + bob);
      } else if (l.kind === 'waystone' && l.waystone) {
        const beamGrad = ctx.createLinearGradient(l.x, l.y, l.x, l.y - 74);
        beamGrad.addColorStop(0, '#d99b38aa');
        beamGrad.addColorStop(1, '#d99b3800');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(l.x - 5, l.y - 74, 10, 74);

        ctx.fillStyle = '#d99b38';
        ctx.beginPath();
        ctx.moveTo(l.x, l.y - 9 + bob);
        ctx.lineTo(l.x + 8, l.y + bob);
        ctx.lineTo(l.x, l.y + 9 + bob);
        ctx.lineTo(l.x - 8, l.y + bob);
        ctx.closePath();
        ctx.fill();

        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(l.waystone.name).width + 14;
        ctx.fillStyle = 'rgba(12, 10, 8, 0.92)';
        ctx.fillRect(l.x - tw / 2, l.y - 30 + bob, tw, 18);
        ctx.strokeStyle = '#d99b38';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(l.x - tw / 2, l.y - 30 + bob, tw, 18);
        ctx.fillStyle = '#f2c96b';
        ctx.fillText(l.waystone.name, l.x, l.y - 17 + bob);
      } else if (l.kind === 'gold') {
        ctx.fillStyle = '#e8c45a';
        ctx.beginPath();
        ctx.arc(l.x, l.y + bob, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (l.kind === 'iron') {
        ctx.fillStyle = '#9fb3c8';
        ctx.fillRect(l.x - 4, l.y - 4 + bob, 8, 8);
      } else {
        ctx.fillStyle = '#c93b3b';
        ctx.beginPath();
        ctx.arc(l.x, l.y + bob, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Remote Multiplayer Players (in same Atlas node)
    for (const rp of this.remotePlayers) {
      if (rp.nodeId !== this.node.id) continue;
      this.drawHeroUnit(
        ctx,
        rp.x,
        rp.y,
        rp.facing,
        FACTIONS[rp.faction].accentColor,
        HERO_CLASSES[rp.heroClass].accentColor,
        `${rp.name} · Lv ${rp.level}`,
        rp.hp / Math.max(1, rp.maxHp),
        0,
        1,
        1,
        0
      );
    }

    // Allied Faction Army Regiments
    for (const a of this.allies) {
      ctx.save();
      const bob = Math.sin(a.walkPhase) * 2;
      if (a.unitType === 'war_bannerman') {
        ctx.strokeStyle = `${a.color}44`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 130 + Math.sin(a.auraTimer * 3) * 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(a.x, a.y + 12, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Faction tabard cloak
      ctx.fillStyle = FACTIONS[this.progress.faction].secondaryColor;
      ctx.beginPath();
      ctx.arc(a.x - Math.cos(a.facing) * 3, a.y - Math.sin(a.facing) * 3 + bob, 11, 0, Math.PI * 2);
      ctx.fill();

      // Armored shoulders + helm
      ctx.fillStyle = a.hitFlash > 0 ? '#ffffff' : '#2b313d';
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y + bob, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Iron helm crown
      ctx.fillStyle = a.hitFlash > 0 ? '#ffffff' : a.color;
      ctx.beginPath();
      ctx.arc(a.x, a.y - 2 + bob, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Unit role weapon / banner
      if (a.unitType === 'shieldbearer') {
        ctx.save();
        ctx.translate(a.x, a.y + bob);
        ctx.rotate(a.facing);
        ctx.fillStyle = '#cfd6e0';
        ctx.strokeStyle = '#12151c';
        ctx.lineWidth = 1.2;
        ctx.fillRect(6, -8, 5, 16);
        ctx.strokeRect(6, -8, 5, 16);
        ctx.restore();
      } else if (a.unitType === 'siege_archer') {
        ctx.save();
        ctx.translate(a.x, a.y + bob);
        ctx.rotate(a.facing);
        ctx.strokeStyle = '#d9b57e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(6, 0, 7, -1.0, 1.0);
        ctx.stroke();
        ctx.restore();
      } else if (a.unitType === 'battle_mage') {
        ctx.fillStyle = '#ff9642';
        ctx.beginPath();
        ctx.arc(a.x + Math.cos(a.facing) * 12, a.y + Math.sin(a.facing) * 12 + bob, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (a.unitType === 'war_bannerman') {
        ctx.strokeStyle = '#d99b38';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(a.x + 8, a.y + 8);
        ctx.lineTo(a.x + 8, a.y - 24);
        ctx.stroke();
        ctx.fillStyle = FACTIONS[this.progress.faction].accentColor;
        ctx.beginPath();
        ctx.moveTo(a.x + 8, a.y - 24);
        ctx.lineTo(a.x + 22, a.y - 19);
        ctx.lineTo(a.x + 8, a.y - 13);
        ctx.closePath();
        ctx.fill();
      }

      // Ally mini HP bar
      if (a.hp < a.maxHp) {
        ctx.fillStyle = '#0c0e12';
        ctx.fillRect(a.x - 12, a.y - 19, 24, 4);
        ctx.fillStyle = '#4eb883';
        ctx.fillRect(a.x - 11, a.y - 18, 22 * Math.max(0, a.hp / a.maxHp), 2);
      }
      ctx.restore();
    }

    // Enemies + Attack Telegraphs
    for (const e of this.enemies) {
      ctx.save();
      if (e.dying) {
        ctx.globalAlpha = Math.max(0, e.deathTimer / 0.34);
      }

      // Telegraphs drawn underneath enemy
      if (!e.dying && e.telegraphTimer > 0) {
        const prog = 1 - e.telegraphTimer / e.telegraphMax;
        if (e.telegraphType === 'charge') {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(e.telegraphAngle);
          ctx.fillStyle = `rgba(224, 72, 86, ${0.18 + prog * 0.25})`;
          ctx.fillRect(0, -e.r * 0.8, 250, e.r * 1.6);
          ctx.strokeStyle = '#e8524a';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(0, -e.r * 0.8, 250, e.r * 1.6);
          ctx.restore();
        } else if (e.telegraphType === 'slam' || e.telegraphType === 'nova') {
          const rad = e.telegraphType === 'slam' ? 135 : 95;
          ctx.fillStyle = `rgba(224, 72, 86, ${0.14 + prog * 0.22})`;
          ctx.beginPath();
          ctx.arc(e.x, e.y, rad * prog, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#e8524a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(e.x, e.y, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      const bob = e.dying ? 4 : Math.sin(e.walkPhase) * 2.5;
      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.r * 0.8, e.r * 0.9, e.r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Elite / Boss aura ring
      if (e.isElite && !e.dying) {
        ctx.strokeStyle = e.archetype === 'boss' ? '#e8524a' : '#f0c24b';
        ctx.lineWidth = e.archetype === 'boss' ? 3 : 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Hand-crafted dark-fantasy enemy silhouettes per archetype
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.slowTimer > 0 ? '#5c9ec4' : e.color;
      ctx.strokeStyle = e.accent;
      ctx.lineWidth = 2;

      if (e.archetype === 'juggernaut') {
        // Armored horned siege brute
        ctx.fillRect(e.x - e.r, e.y - e.r * 0.8 + bob, e.r * 2, e.r * 1.6);
        ctx.strokeRect(e.x - e.r, e.y - e.r * 0.8 + bob, e.r * 2, e.r * 1.6);
        // Iron shoulder spikes
        ctx.fillStyle = '#cfd6e0';
        ctx.beginPath();
        ctx.moveTo(e.x - e.r, e.y - e.r * 0.5 + bob);
        ctx.lineTo(e.x - e.r - 7, e.y - e.r - 4 + bob);
        ctx.lineTo(e.x - e.r + 5, e.y - e.r * 0.8 + bob);
        ctx.moveTo(e.x + e.r, e.y - e.r * 0.5 + bob);
        ctx.lineTo(e.x + e.r + 7, e.y - e.r - 4 + bob);
        ctx.lineTo(e.x + e.r - 5, e.y - e.r * 0.8 + bob);
        ctx.fill();
      } else if (e.archetype === 'mortar') {
        // Iron siege mortar chassis + glowing barrel
        ctx.fillRect(e.x - e.r, e.y - e.r * 0.7 + bob, e.r * 2, e.r * 1.4);
        ctx.strokeRect(e.x - e.r, e.y - e.r * 0.7 + bob, e.r * 2, e.r * 1.4);
        ctx.fillStyle = '#14171f';
        ctx.beginPath();
        ctx.arc(e.x, e.y - 2 + bob, e.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f08b3e';
        ctx.stroke();
      } else if (e.archetype === 'cultist' || e.archetype === 'stalker') {
        // Hooded silhouette with mantle
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - e.r - 4 + bob);
        ctx.lineTo(e.x + e.r, e.y + e.r * 0.7 + bob);
        ctx.lineTo(e.x - e.r, e.y + e.r * 0.7 + bob);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.archetype === 'boss') {
        // Crowned Citadel Warlord
        ctx.beginPath();
        ctx.arc(e.x, e.y + bob, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Curved demonic horns & crown
        ctx.fillStyle = '#e8c45a';
        ctx.beginPath();
        ctx.moveTo(e.x - 16, e.y - e.r + 4 + bob);
        ctx.lineTo(e.x - 24, e.y - e.r - 14 + bob);
        ctx.lineTo(e.x - 6, e.y - e.r + bob);
        ctx.moveTo(e.x + 16, e.y - e.r + 4 + bob);
        ctx.lineTo(e.x + 24, e.y - e.r - 14 + bob);
        ctx.lineTo(e.x + 6, e.y - e.r + bob);
        ctx.fill();
      } else {
        // Horned Ash Thrall
        ctx.beginPath();
        ctx.arc(e.x, e.y + bob, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath();
        ctx.moveTo(e.x - 8, e.y - e.r + 2 + bob);
        ctx.lineTo(e.x - 12, e.y - e.r - 7 + bob);
        ctx.lineTo(e.x - 3, e.y - e.r + 1 + bob);
        ctx.moveTo(e.x + 8, e.y - e.r + 2 + bob);
        ctx.lineTo(e.x + 12, e.y - e.r - 7 + bob);
        ctx.lineTo(e.x + 3, e.y - e.r + 1 + bob);
        ctx.fill();
      }

      // Glowing eyes
      if (!e.dying && e.archetype !== 'mortar') {
        ctx.fillStyle = e.archetype === 'boss' ? '#ffcf5c' : '#f7d58b';
        const eyeOff = e.archetype === 'boss' ? 8 : 5;
        const eyeSz = e.archetype === 'boss' ? 4.5 : 3;
        ctx.fillRect(e.x - eyeOff, e.y - 4 + bob, eyeSz, eyeSz);
        ctx.fillRect(e.x + eyeOff - eyeSz, e.y - 4 + bob, eyeSz, eyeSz);
      }

      // Health bar for damaged or elite enemies
      if (!e.dying && (e.hp < e.maxHp || e.isElite) && e.archetype !== 'boss') {
        const bw = e.r * 2 + 8;
        ctx.fillStyle = '#0c0e12';
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 12, bw, 5);
        ctx.fillStyle = e.isElite ? '#f0c24b' : '#c93b3b';
        ctx.fillRect(e.x - bw / 2 + 1, e.y - e.r - 11, (bw - 2) * (e.hp / e.maxHp), 3);
      }
      ctx.restore();
    }

    // Local Player Hero
    this.drawHeroUnit(
      ctx,
      this.px,
      this.py,
      this.pFacing,
      FACTIONS[this.progress.faction].accentColor,
      HERO_CLASSES[this.progress.heroClass].accentColor,
      null,
      this.pHp / this.stats.maxHp,
      this.pHitFlash,
      this.pScaleX,
      this.pScaleY,
      this.pWalkPhase
    );

    // Subtle player aura when Fury or Banner buff active
    if (this.pShrineFuryTimer > 0 || this.pBannerBuffTimer > 0) {
      ctx.save();
      ctx.strokeStyle = this.pShrineFuryTimer > 0 ? '#e8a238' : FACTIONS[this.progress.faction].accentColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(this.px, this.py, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Slash Arcs
    for (const s of this.slashArcs) {
      ctx.save();
      ctx.globalAlpha = s.life / s.maxLife;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 0.72, s.angle - 0.95, s.angle + 0.95);
      ctx.stroke();
      ctx.restore();
    }

    // Projectiles
    for (const p of this.projectiles) {
      if (!p.active) continue;
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5e0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pooled Particles
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Pooled Floating Damage / Loot Numbers
    ctx.textAlign = 'center';
    for (const t of this.floatingTexts) {
      if (!t.active) continue;
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.font = t.big
        ? '700 15px "JetBrains Mono", monospace'
        : '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#0a0b0e';
      ctx.fillText(t.text, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    // Aim reticle cursor in world space
    if (this.hasMouseMoved) {
      const aim = this.screenToWorld(this.mouseClientX, this.mouseClientY);
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 225, 213, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(aim.x - 15, aim.y);
      ctx.lineTo(aim.x - 6, aim.y);
      ctx.moveTo(aim.x + 6, aim.y);
      ctx.lineTo(aim.x + 15, aim.y);
      ctx.moveTo(aim.x, aim.y - 15);
      ctx.lineTo(aim.x, aim.y - 6);
      ctx.moveTo(aim.x, aim.y + 6);
      ctx.lineTo(aim.x, aim.y + 15);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Critical Low HP peripheral red vignette
    if (this.pHp / this.stats.maxHp < 0.3) {
      ctx.save();
      ctx.scale(dpr, dpr);
      const vig = ctx.createRadialGradient(
        viewW / 2,
        viewH / 2,
        viewW * 0.28,
        viewW / 2,
        viewH / 2,
        viewW * 0.62
      );
      vig.addColorStop(0, 'rgba(180, 30, 30, 0)');
      vig.addColorStop(1, 'rgba(180, 30, 30, 0.34)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
  }

  private drawHeroUnit(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    facing: number,
    factionColor: string,
    classColor: string,
    label: string | null,
    hpPct: number,
    hitFlash: number,
    scaleX: number,
    scaleY: number,
    walkPhase: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    const bob = Math.sin(walkPhase) * 2.2;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(scaleX, scaleY);

    // Flowing Faction Cloak
    ctx.save();
    ctx.rotate(facing);
    ctx.fillStyle = factionColor;
    ctx.beginPath();
    ctx.moveTo(-4, -12 + bob * 0.3);
    ctx.lineTo(-20, -9 + bob * 0.3);
    ctx.lineTo(-22, 9 + bob * 0.3);
    ctx.lineTo(-4, 12 + bob * 0.3);
    ctx.closePath();
    ctx.fill();

    // Forged Iron Pauldrons & Chestplate
    ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#323947';
    ctx.strokeStyle = classColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, bob * 0.3, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Armored Helm / Hood
    ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#4a5366';
    ctx.beginPath();
    ctx.arc(2, bob * 0.3, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c0e12';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Visor glint
    ctx.fillStyle = '#f2c96b';
    ctx.fillRect(6, -3 + bob * 0.3, 3, 6);

    // Broadsword / Staff / Bow forward silhouette
    ctx.strokeStyle = '#e8e1d5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10, 6 + bob * 0.3);
    ctx.lineTo(28, 6 + bob * 0.3);
    ctx.stroke();
    ctx.strokeStyle = classColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, 1 + bob * 0.3);
    ctx.lineTo(14, 11 + bob * 0.3);
    ctx.stroke();

    // Off-hand shield/emblem
    ctx.fillStyle = factionColor;
    ctx.strokeStyle = '#e8c45a';
    ctx.lineWidth = 1.5;
    ctx.fillRect(7, -14 + bob * 0.3, 5, 11);
    ctx.strokeRect(7, -14 + bob * 0.3, 5, 11);
    ctx.restore();

    ctx.restore();

    if (label) {
      ctx.save();
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e8e1d5';
      ctx.fillText(label, x, y - 26);
      ctx.fillStyle = '#0c0e12';
      ctx.fillRect(x - 16, y - 22, 32, 4);
      ctx.fillStyle = '#4eb883';
      ctx.fillRect(x - 15, y - 21, 30 * Math.max(0, hpPct), 2);
      ctx.restore();
    }
  }

  private renderMinimap(): void {
    const mm = this.minimapCanvas;
    if (!mm) return;
    const g = mm.getContext('2d');
    if (!g) return;

    const w = mm.width;
    const h = mm.height;
    const sx = w / WORLD_W;
    const sy = h / WORLD_H;

    g.fillStyle = '#0e1117';
    g.fillRect(0, 0, w, h);

    // Obstacles
    g.fillStyle = '#363d4a';
    for (const obs of this.obstacles) {
      g.beginPath();
      g.arc(obs.x * sx, obs.y * sy, Math.max(2, obs.r * sx), 0, Math.PI * 2);
      g.fill();
    }

    // Shrines
    for (const s of this.shrines) {
      if (s.used) continue;
      g.fillStyle = s.kind === 'fury' ? '#e8a238' : '#4eb883';
      g.fillRect(s.x * sx - 2, s.y * sy - 2, 4, 4);
    }

    // Allies
    g.fillStyle = '#5ec492';
    for (const a of this.allies) {
      g.fillRect(a.x * sx - 1.5, a.y * sy - 1.5, 3, 3);
    }

    // Remote Players
    g.fillStyle = '#6bb5ef';
    for (const rp of this.remotePlayers) {
      if (rp.nodeId !== this.node.id) continue;
      g.beginPath();
      g.arc(rp.x * sx, rp.y * sy, 3, 0, Math.PI * 2);
      g.fill();
    }

    // Enemies
    for (const e of this.enemies) {
      if (e.dying) continue;
      g.fillStyle = e.archetype === 'boss' ? '#ffcf5c' : e.isElite ? '#f08b3e' : '#c93b3b';
      const sz = e.archetype === 'boss' ? 4.5 : 2.2;
      g.beginPath();
      g.arc(e.x * sx, e.y * sy, sz, 0, Math.PI * 2);
      g.fill();
    }

    // Local Player
    g.fillStyle = '#f8f3ea';
    g.beginPath();
    g.arc(this.px * sx, this.py * sy, 3.2, 0, Math.PI * 2);
    g.fill();
  }
}
