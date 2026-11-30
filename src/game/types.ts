export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type HeroClassId = 'paladin' | 'pyromancer' | 'marksman';

export type FactionId = 'iron_legion' | 'cinder_covenant' | 'pale_wardens';

export type Rarity = 'normal' | 'magic' | 'rare' | 'mythic' | 'satanic';

export type GearSlot = 'weapon' | 'armor' | 'helm' | 'amulet' | 'relic';

export type BiomeId =
  | 'ashen_steppes'
  | 'dread_crypts'
  | 'sunspire_ruins'
  | 'iron_bastion'
  | 'abyssal_citadel';

export type ArmyUnitType =
  | 'shieldbearer'
  | 'siege_archer'
  | 'battle_mage'
  | 'war_bannerman';

export type ActiveModal = 'none' | 'atlas' | 'factions' | 'inventory';

export interface SkillDefinition {
  key: 'LMB' | 'Q' | 'E' | 'R';
  name: string;
  role: string;
  cooldown: number;
  manaCost: number;
  damageMultiplier: number;
  range: number;
  color: string;
}

export interface TalentDefinition {
  id: string;
  name: string;
  description: string;
  maxRank: number;
  stat: 'damagePct' | 'maxHpFlat' | 'critChance' | 'armyPowerPct' | 'moveSpeedPct' | 'cooldownPct';
  perRank: number;
}

export interface HeroClassDefinition {
  id: HeroClassId;
  name: string;
  title: string;
  summary: string;
  portraitUrl: string;
  accentColor: string;
  baseHp: number;
  baseMana: number;
  baseDamage: number;
  baseArmor: number;
  baseMoveSpeed: number;
  baseCrit: number;
  skills: SkillDefinition[];
  talents: TalentDefinition[];
}

export interface FactionPerk {
  id: string;
  name: string;
  description: string;
  costFavor: number;
  effect: {
    armorFlat?: number;
    damagePct?: number;
    armyPowerPct?: number;
    lootRarityPct?: number;
    moveSpeedPct?: number;
    critChance?: number;
  };
}

export interface FactionDefinition {
  id: FactionId;
  name: string;
  motto: string;
  accentColor: string;
  secondaryColor: string;
  passiveLabel: string;
  passiveBonus: {
    armorFlat?: number;
    damagePct?: number;
    moveSpeedPct?: number;
    lootRarityPct?: number;
    armyPowerPct?: number;
  };
  perks: FactionPerk[];
}

export interface ArmyUnitDefinition {
  type: ArmyUnitType;
  name: string;
  role: string;
  goldCost: number;
  ironCost: number;
  maxCount: number;
  hp: number;
  damage: number;
  range: number;
  speed: number;
  color: string;
}

export interface GearAffix {
  stat: 'damage' | 'maxHp' | 'armor' | 'critChance' | 'moveSpeed' | 'armyPower' | 'manaRegen';
  label: string;
  value: number;
}

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  tier: number;
  affixes: GearAffix[];
  salvageIron: number;
  salvageGold: number;
}

export interface WaystoneMod {
  id: string;
  label: string;
  enemyHpPct: number;
  enemyDamagePct: number;
  enemyDensityPct: number;
  lootRarityPct: number;
  influenceBonusPct: number;
  hazard?: 'burning_ground' | 'extra_elites' | 'swift_hordes';
}

export interface Waystone {
  id: string;
  name: string;
  tier: number;
  rarity: Rarity;
  mods: WaystoneMod[];
  lootRarityBonus: number;
  influenceBonus: number;
}

export interface AtlasNode {
  id: string;
  name: string;
  biome: BiomeId;
  tier: number;
  x: number; // Normalized 0..1000 SVG canvas coordinates
  y: number; // Normalized 0..600 SVG canvas coordinates
  neighbors: string[];
  kind: 'sanctuary' | 'skirmish' | 'tower' | 'citadel';
  bossName: string;
  waves: number;
  unlocked: boolean;
  cleared: boolean;
  controllingFaction: FactionId;
  influence: Record<FactionId, number>;
}

export interface ArmyRoster {
  shieldbearer: number;
  siege_archer: number;
  battle_mage: number;
  war_bannerman: number;
}

export interface HeroProgress {
  heroName: string;
  heroClass: HeroClassId;
  faction: FactionId;
  level: number;
  xp: number;
  xpToNext: number;
  skillPoints: number;
  gold: number;
  iron: number;
  factionFavor: number;
  factionRank: number;
  potions: number;
  maxPotions: number;
  equipped: Partial<Record<GearSlot, GearItem>>;
  inventory: GearItem[];
  waystones: Waystone[];
  talents: Record<string, number>;
  unlockedPerks: string[];
  army: ArmyRoster;
  deployArmyInMaps: boolean;
  activeNodeId: string;
  activeWaystoneId: string | null;
  totalKills: number;
  mapsCleared: number;
}

export interface ComputedHeroStats {
  maxHp: number;
  maxMana: number;
  manaRegen: number;
  damage: number;
  armor: number;
  critChance: number; // 0..0.75
  moveSpeed: number;
  armyPowerMultiplier: number;
  lootRarityBonus: number;
  cooldownReduction: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  ghostHp: number;
  mana: number;
  maxMana: number;
  wave: number;
  maxWaves: number;
  enemiesRemaining: number;
  alliesAlive: number;
  alliesTotal: number;
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    phase: number;
  } | null;
  cooldowns: {
    Q: number;
    E: number;
    R: number;
    dash: number;
    rally: number;
    potion: number;
  };
  maxCooldowns: {
    Q: number;
    E: number;
    R: number;
    dash: number;
    rally: number;
    potion: number;
  };
  activeShrine: string | null;
  nodeName: string;
  nodeTier: number;
  elapsedSeconds: number;
  bannerMessage: string | null;
}

export interface RunSummary {
  victory: boolean;
  nodeId: string;
  nodeName: string;
  nodeTier: number;
  wavesCleared: number;
  totalWaves: number;
  enemiesSlain: number;
  clearTimeSeconds: number;
  goldEarned: number;
  ironEarned: number;
  favorEarned: number;
  influenceGained: number;
  bossHpRemainingPct: number;
  lootDropped: number;
}

export interface RemotePlayer {
  id: string;
  name: string;
  heroClass: HeroClassId;
  faction: FactionId;
  nodeId: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  hp: number;
  maxHp: number;
  level: number;
  facing: number;
}

export interface ChatMessage {
  id: string;
  sender: string;
  faction: FactionId | 'system';
  channel: 'world' | 'war';
  text: string;
  timestamp: number;
}

export interface ServerAtlasInfluence {
  nodeId: string;
  controllingFaction: FactionId;
  influence: Record<FactionId, number>;
}
