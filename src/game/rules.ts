import {
  ARMY_UNITS,
  FACTIONS,
  HERO_CLASSES,
  WAYSTONE_MOD_POOL,
} from './data';
import {
  ArmyRoster,
  ArmyUnitType,
  AtlasNode,
  ComputedHeroStats,
  FactionId,
  GearAffix,
  GearItem,
  GearSlot,
  HeroClassId,
  HeroProgress,
  Rarity,
  Waystone,
  WaystoneMod,
} from './types';

export interface WaveBudget {
  enemyCount: number;
  eliteChance: number;
  hpMultiplier: number;
  damageMultiplier: number;
  speedMultiplier: number;
  archetypes: Array<'thrall' | 'cultist' | 'juggernaut' | 'stalker' | 'mortar'>;
  hasBurningGround: boolean;
  isBossWave: boolean;
}

export function createInitialProgress(
  heroName: string,
  heroClass: HeroClassId,
  faction: FactionId
): HeroProgress {
  const starterWeapon: GearItem = {
    id: 'starter-weapon',
    name:
      heroClass === 'paladin'
        ? 'Bastion Broadsword'
        : heroClass === 'pyromancer'
          ? 'Ashen Conduit Staff'
          : 'Ironwood Recurve Bow',
    slot: 'weapon',
    rarity: 'magic',
    tier: 1,
    affixes: [
      { stat: 'damage', label: '+8 Damage', value: 8 },
      { stat: 'critChance', label: '+3% Crit Chance', value: 3 },
    ],
    salvageIron: 12,
    salvageGold: 25,
  };

  const starterRelic: GearItem = {
    id: 'starter-relic',
    name: 'Signet of the First March',
    slot: 'relic',
    rarity: 'rare',
    tier: 1,
    affixes: [
      { stat: 'armyPower', label: '+12% Army Power', value: 12 },
      { stat: 'maxHp', label: '+25 Max Vitality', value: 25 },
    ],
    salvageIron: 20,
    salvageGold: 40,
  };

  const starterWaystone: Waystone = {
    id: 'ws-starter-1',
    name: 'Tier 1 Iron Waystone',
    tier: 1,
    rarity: 'magic',
    mods: [WAYSTONE_MOD_POOL[0]],
    lootRarityBonus: 0.25,
    influenceBonus: 0.2,
  };

  return {
    heroName: heroName.trim() || 'Warden',
    heroClass,
    faction,
    level: 1,
    xp: 0,
    xpToNext: 120,
    skillPoints: 1,
    gold: 260,
    iron: 95,
    factionFavor: 140,
    factionRank: 1,
    potions: 3,
    maxPotions: 3,
    equipped: {
      weapon: starterWeapon,
      relic: starterRelic,
    },
    inventory: [
      {
        id: 'bag-armor-1',
        name: 'Riveted Guardplate',
        slot: 'armor',
        rarity: 'magic',
        tier: 1,
        affixes: [
          { stat: 'maxHp', label: '+35 Max Vitality', value: 35 },
          { stat: 'armor', label: '+10 Armor', value: 10 },
        ],
        salvageIron: 14,
        salvageGold: 30,
      },
    ],
    waystones: [starterWaystone],
    talents: {},
    unlockedPerks: [],
    army: {
      shieldbearer: 2,
      siege_archer: 2,
      battle_mage: 0,
      war_bannerman: 1,
    },
    deployArmyInMaps: true,
    activeNodeId: 'ashen_gate',
    activeWaystoneId: starterWaystone.id,
    totalKills: 0,
    mapsCleared: 0,
  };
}

export function computeHeroStats(progress: HeroProgress): ComputedHeroStats {
  const cls = HERO_CLASSES[progress.heroClass];
  const faction = FACTIONS[progress.faction];
  const levelOffset = Math.max(0, progress.level - 1);

  let maxHp = cls.baseHp + levelOffset * 18;
  let maxMana = cls.baseMana + levelOffset * 6;
  let manaRegen = 11 + levelOffset * 0.6;
  let baseDamage = cls.baseDamage + levelOffset * 4;
  let armor = cls.baseArmor + levelOffset * 2;
  let critChance = cls.baseCrit;
  let moveSpeed = cls.baseMoveSpeed;
  let damagePct = 0;
  let moveSpeedPct = 0;
  let armyPowerPct = 0;
  let lootRarityBonus = 0;
  let cooldownReduction = 0;

  // Faction innate passive
  if (faction.passiveBonus.armorFlat) armor += faction.passiveBonus.armorFlat;
  if (faction.passiveBonus.damagePct) damagePct += faction.passiveBonus.damagePct;
  if (faction.passiveBonus.moveSpeedPct) moveSpeedPct += faction.passiveBonus.moveSpeedPct;
  if (faction.passiveBonus.lootRarityPct) lootRarityBonus += faction.passiveBonus.lootRarityPct;
  if (faction.passiveBonus.armyPowerPct) armyPowerPct += faction.passiveBonus.armyPowerPct;

  // Unlocked faction war perks
  for (const perk of faction.perks) {
    if (progress.unlockedPerks.includes(perk.id)) {
      if (perk.effect.armorFlat) armor += perk.effect.armorFlat;
      if (perk.effect.damagePct) damagePct += perk.effect.damagePct;
      if (perk.effect.armyPowerPct) armyPowerPct += perk.effect.armyPowerPct;
      if (perk.effect.lootRarityPct) lootRarityBonus += perk.effect.lootRarityPct;
      if (perk.effect.moveSpeedPct) moveSpeedPct += perk.effect.moveSpeedPct;
      if (perk.effect.critChance) critChance += perk.effect.critChance;
    }
  }

  // Class talents
  for (const talent of cls.talents) {
    const rank = progress.talents[talent.id] ?? 0;
    if (rank <= 0) continue;
    const total = rank * talent.perRank;
    if (talent.stat === 'damagePct') damagePct += total;
    if (talent.stat === 'maxHpFlat') maxHp += total;
    if (talent.stat === 'critChance') critChance += total;
    if (talent.stat === 'armyPowerPct') armyPowerPct += total;
    if (talent.stat === 'moveSpeedPct') moveSpeedPct += total;
    if (talent.stat === 'cooldownPct') cooldownReduction += total;
  }

  // Equipped gear
  const slots: GearSlot[] = ['weapon', 'armor', 'helm', 'amulet', 'relic'];
  for (const slot of slots) {
    const item = progress.equipped[slot];
    if (!item) continue;
    for (const affix of item.affixes) {
      if (affix.stat === 'damage') baseDamage += affix.value;
      if (affix.stat === 'maxHp') maxHp += affix.value;
      if (affix.stat === 'armor') armor += affix.value;
      if (affix.stat === 'critChance') critChance += affix.value / 100;
      if (affix.stat === 'moveSpeed') moveSpeedPct += affix.value / 100;
      if (affix.stat === 'armyPower') armyPowerPct += affix.value / 100;
      if (affix.stat === 'manaRegen') manaRegen += affix.value;
    }
  }

  return {
    maxHp: Math.round(maxHp),
    maxMana: Math.round(maxMana),
    manaRegen: Number(manaRegen.toFixed(1)),
    damage: Math.round(baseDamage * (1 + damagePct)),
    armor: Math.round(armor),
    critChance: Math.min(0.75, Number(critChance.toFixed(3))),
    moveSpeed: Math.round(moveSpeed * (1 + moveSpeedPct)),
    armyPowerMultiplier: Number((1 + armyPowerPct).toFixed(2)),
    lootRarityBonus: Number(lootRarityBonus.toFixed(2)),
    cooldownReduction: Math.min(0.45, Number(cooldownReduction.toFixed(3))),
  };
}

const SLOT_NAMES: Record<GearSlot, string[]> = {
  weapon: ['Greatsword', 'Halberd', 'Runestaff', 'Warbow', 'Cleaver'],
  armor: ['Brigandine', 'Siege Plate', 'Ash Mantle', 'Shadow Coat'],
  helm: ['Visor', 'Iron Crown', 'Cowl', 'Warhelm'],
  amulet: ['Talisman', 'Medallion', 'Rift Locket', 'Chain'],
  relic: ['War Sigil', 'Banner Seal', 'Ash Idol', 'Citadel Shard'],
};

const RARITY_PREFIXES: Record<Rarity, string[]> = {
  normal: ['Weathered', 'Forged', 'Iron'],
  magic: ['Tempered', 'Runed', 'Keen', 'Stalwart'],
  rare: ['Bloodforged', 'Bastion', 'Sunspire', 'Dread'],
  mythic: ['Sovereign', 'Cataclysm', 'Riftborn', 'Ashen'],
  satanic: ['Abyssal', 'Malakor’s', 'Hellforged', 'Eternal'],
};

export function rollLootItem(
  tier: number,
  rarityBonus: number,
  rng: () => number = Math.random,
  idPrefix = 'item'
): GearItem {
  const clampedTier = Math.max(1, tier);
  const roll = rng() + rarityBonus * 0.25 + clampedTier * 0.02;

  let rarity: Rarity = 'normal';
  let affixCount = 1;
  let scale = 1;
  if (roll > 1.08) {
    rarity = 'satanic';
    affixCount = 4;
    scale = 1.9;
  } else if (roll > 0.92) {
    rarity = 'mythic';
    affixCount = 3;
    scale = 1.55;
  } else if (roll > 0.68) {
    rarity = 'rare';
    affixCount = 3;
    scale = 1.3;
  } else if (roll > 0.35) {
    rarity = 'magic';
    affixCount = 2;
    scale = 1.1;
  }

  const slots: GearSlot[] = ['weapon', 'armor', 'helm', 'amulet', 'relic'];
  const slot = slots[Math.floor(rng() * slots.length) % slots.length];
  const baseNames = SLOT_NAMES[slot];
  const prefixes = RARITY_PREFIXES[rarity];
  const name = `${prefixes[Math.floor(rng() * prefixes.length) % prefixes.length]} ${
    baseNames[Math.floor(rng() * baseNames.length) % baseNames.length]
  }`;

  const pool: Array<{ stat: GearAffix['stat']; base: number; unit: string; name: string }> = [
    { stat: 'damage', base: 5 + clampedTier * 3, unit: '', name: 'Damage' },
    { stat: 'maxHp', base: 20 + clampedTier * 12, unit: '', name: 'Max Vitality' },
    { stat: 'armor', base: 6 + clampedTier * 3, unit: '', name: 'Armor' },
    { stat: 'critChance', base: 2 + Math.floor(clampedTier * 0.6), unit: '%', name: 'Crit Chance' },
    { stat: 'moveSpeed', base: 3 + Math.floor(clampedTier * 0.5), unit: '%', name: 'Move Speed' },
    { stat: 'armyPower', base: 6 + clampedTier * 2, unit: '%', name: 'Army Power' },
    { stat: 'manaRegen', base: 2 + Math.floor(clampedTier * 0.5), unit: '/s', name: 'Mana Regen' },
  ];

  // Ensure primary slot stat appears first
  const primaryBySlot: Record<GearSlot, GearAffix['stat']> = {
    weapon: 'damage',
    armor: 'maxHp',
    helm: 'armor',
    amulet: 'critChance',
    relic: 'armyPower',
  };

  const chosenStats = new Set<GearAffix['stat']>();
  const affixes: GearAffix[] = [];

  const addStat = (stat: GearAffix['stat']) => {
    const entry = pool.find((p) => p.stat === stat)!;
    const val = Math.max(1, Math.round(entry.base * scale * (0.85 + rng() * 0.35)));
    chosenStats.add(stat);
    affixes.push({
      stat,
      value: val,
      label: `+${val}${entry.unit} ${entry.name}`,
    });
  };

  addStat(primaryBySlot[slot]);
  while (affixes.length < affixCount && chosenStats.size < pool.length) {
    const candidate = pool[Math.floor(rng() * pool.length) % pool.length];
    if (!chosenStats.has(candidate.stat)) {
      addStat(candidate.stat);
    }
  }

  return {
    id: `${idPrefix}-${Math.floor(rng() * 1e9)}`,
    name,
    slot,
    rarity,
    tier: clampedTier,
    affixes,
    salvageIron: Math.round((8 + clampedTier * 4) * scale),
    salvageGold: Math.round((18 + clampedTier * 9) * scale),
  };
}

export function rollWaystone(
  tier: number,
  rng: () => number = Math.random,
  idPrefix = 'ws'
): Waystone {
  const clampedTier = Math.max(1, Math.min(15, Math.round(tier)));
  const modCount = clampedTier >= 8 ? 3 : clampedTier >= 4 ? 2 : 1;
  const rarity: Rarity = modCount === 3 ? 'mythic' : modCount === 2 ? 'rare' : 'magic';

  const picked: WaystoneMod[] = [];
  const used = new Set<string>();
  while (picked.length < modCount && used.size < WAYSTONE_MOD_POOL.length) {
    const mod = WAYSTONE_MOD_POOL[Math.floor(rng() * WAYSTONE_MOD_POOL.length) % WAYSTONE_MOD_POOL.length];
    if (!used.has(mod.id)) {
      used.add(mod.id);
      picked.push(mod);
    }
  }

  const lootRarityBonus = Number(
    (clampedTier * 0.06 + picked.reduce((acc, m) => acc + m.lootRarityPct, 0)).toFixed(2)
  );
  const influenceBonus = Number(
    (clampedTier * 0.05 + picked.reduce((acc, m) => acc + m.influenceBonusPct, 0)).toFixed(2)
  );

  return {
    id: `${idPrefix}-${Math.floor(rng() * 1e9)}`,
    name: `Tier ${clampedTier} ${rarity === 'mythic' ? 'Warlord' : rarity === 'rare' ? 'Siege' : 'Iron'} Waystone`,
    tier: clampedTier,
    rarity,
    mods: picked,
    lootRarityBonus,
    influenceBonus,
  };
}

export function calculateWaveBudget(
  nodeTier: number,
  wave: number,
  maxWaves: number,
  waystone: Waystone | null
): WaveBudget {
  const effectiveTier = Math.max(nodeTier, waystone?.tier ?? nodeTier);
  let densityMult = 1;
  let hpMod = 0;
  let dmgMod = 0;
  let extraElites = 0;
  let speedMod = 0;
  let hasBurningGround = false;

  if (waystone) {
    for (const mod of waystone.mods) {
      densityMult += mod.enemyDensityPct;
      hpMod += mod.enemyHpPct;
      dmgMod += mod.enemyDamagePct;
      if (mod.hazard === 'extra_elites') extraElites += 0.2;
      if (mod.hazard === 'swift_hordes') speedMod += 0.14;
      if (mod.hazard === 'burning_ground') hasBurningGround = true;
    }
  }

  const isBossWave = wave >= maxWaves;
  // Opening wave is approachable so player survives easily without panic
  const baseCount = wave === 1 ? 6 : 6 + wave * 3 + Math.floor(effectiveTier * 0.9);
  const enemyCount = Math.min(28, Math.round(baseCount * densityMult * (isBossWave ? 0.65 : 1)));

  const archetypes: WaveBudget['archetypes'] = ['thrall', 'cultist'];
  if (wave >= 2 || effectiveTier >= 2) archetypes.push('juggernaut');
  if (wave >= 2 || effectiveTier >= 3) archetypes.push('stalker');
  if (wave >= 3 || effectiveTier >= 4) archetypes.push('mortar');

  return {
    enemyCount,
    eliteChance: Math.min(0.55, 0.08 + wave * 0.05 + effectiveTier * 0.02 + extraElites),
    hpMultiplier: Number(((1 + (effectiveTier - 1) * 0.24 + (wave - 1) * 0.12) * (1 + hpMod)).toFixed(2)),
    damageMultiplier: Number(((1 + (effectiveTier - 1) * 0.16 + (wave - 1) * 0.08) * (1 + dmgMod)).toFixed(2)),
    speedMultiplier: Number((1 + Math.min(0.25, (effectiveTier - 1) * 0.02) + speedMod).toFixed(2)),
    archetypes,
    hasBurningGround,
    isBossWave,
  };
}

export function getAdjacentTowerBonus(nodes: AtlasNode[], nodeId: string): number {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return 0;
  let clearedTowers = 0;
  for (const neighborId of node.neighbors) {
    const neighbor = nodes.find((n) => n.id === neighborId);
    if (neighbor && neighbor.kind === 'tower' && neighbor.cleared) {
      clearedTowers += 1;
    }
  }
  return clearedTowers * 0.25; // +25% loot & influence per cleared adjacent watchtower
}

export function resolveAtlasConquest(
  nodes: AtlasNode[],
  nodeId: string,
  faction: FactionId,
  influenceGain: number
): AtlasNode[] {
  const target = nodes.find((n) => n.id === nodeId);
  if (!target) return nodes;

  const neighborSet = new Set(target.neighbors);

  return nodes.map((node) => {
    if (node.id === nodeId) {
      const nextInf = { ...node.influence };
      nextInf[faction] = Math.min(100, (nextInf[faction] ?? 0) + influenceGain);
      const otherFactions = (Object.keys(nextInf) as FactionId[]).filter((f) => f !== faction);
      const total = nextInf.iron_legion + nextInf.cinder_covenant + nextInf.pale_wardens;
      if (total > 100) {
        const overflow = total - 100;
        for (const other of otherFactions) {
          nextInf[other] = Math.max(0, Math.round(nextInf[other] - overflow / otherFactions.length));
        }
      }
      // Normalize rounding to 100
      const sum = nextInf.iron_legion + nextInf.cinder_covenant + nextInf.pale_wardens;
      if (sum !== 100) {
        nextInf[faction] = Math.max(0, nextInf[faction] + (100 - sum));
      }

      let leader: FactionId = faction;
      let maxVal = -1;
      for (const f of ['iron_legion', 'cinder_covenant', 'pale_wardens'] as FactionId[]) {
        if (nextInf[f] > maxVal) {
          maxVal = nextInf[f];
          leader = f;
        }
      }

      return {
        ...node,
        cleared: true,
        unlocked: true,
        controllingFaction: leader,
        influence: nextInf,
      };
    }

    if (neighborSet.has(node.id) && !node.unlocked) {
      return {
        ...node,
        unlocked: true,
      };
    }

    return node;
  });
}

export function getTotalArmyUnits(roster: ArmyRoster): number {
  return roster.shieldbearer + roster.siege_archer + roster.battle_mage + roster.war_bannerman;
}

export function recruitArmyUnit(
  progress: HeroProgress,
  unitType: ArmyUnitType
): { ok: boolean; reason?: string; nextProgress: HeroProgress } {
  const def = ARMY_UNITS[unitType];
  const currentCount = progress.army[unitType];
  if (currentCount >= def.maxCount) {
    return { ok: false, reason: `${def.name} regiment is at maximum capacity.`, nextProgress: progress };
  }
  if (progress.gold < def.goldCost || progress.iron < def.ironCost) {
    return { ok: false, reason: 'Not enough Gold or Iron Supplies.', nextProgress: progress };
  }

  return {
    ok: true,
    nextProgress: {
      ...progress,
      gold: progress.gold - def.goldCost,
      iron: progress.iron - def.ironCost,
      army: {
        ...progress.army,
        [unitType]: currentCount + 1,
      },
    },
  };
}

export function grantExperience(progress: HeroProgress, xpGain: number): {
  nextProgress: HeroProgress;
  leveledUp: boolean;
} {
  let xp = progress.xp + Math.max(0, Math.round(xpGain));
  let level = progress.level;
  let xpToNext = progress.xpToNext;
  let skillPoints = progress.skillPoints;
  let leveledUp = false;

  while (xp >= xpToNext) {
    xp -= xpToNext;
    level += 1;
    skillPoints += 1;
    xpToNext = Math.round(120 * Math.pow(1.28, level - 1));
    leveledUp = true;
  }

  return {
    leveledUp,
    nextProgress: {
      ...progress,
      xp,
      level,
      xpToNext,
      skillPoints,
    },
  };
}

export function computeFactionTerritoryShare(nodes: AtlasNode[]): Record<FactionId, number> {
  const counts: Record<FactionId, number> = {
    iron_legion: 0,
    cinder_covenant: 0,
    pale_wardens: 0,
  };
  if (nodes.length === 0) return counts;
  for (const node of nodes) {
    counts[node.controllingFaction] += 1;
  }
  const iron = Math.round((counts.iron_legion / nodes.length) * 100);
  const cinder = Math.round((counts.cinder_covenant / nodes.length) * 100);
  const pale = Math.max(0, 100 - iron - cinder);
  return {
    iron_legion: iron,
    cinder_covenant: cinder,
    pale_wardens: pale,
  };
}
