import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialAtlasNodes } from './data';
import {
  calculateWaveBudget,
  computeFactionTerritoryShare,
  computeHeroStats,
  createInitialProgress,
  getAdjacentTowerBonus,
  getTotalArmyUnits,
  grantExperience,
  recruitArmyUnit,
  resolveAtlasConquest,
  rollLootItem,
  rollWaystone,
} from './rules';

function seededRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('computeHeroStats aggregates class base, gear affixes, talents, and faction passives', () => {
  const base = createInitialProgress('Aldric', 'paladin', 'iron_legion');
  const stats1 = computeHeroStats(base);
  assert.ok(stats1.maxHp > 220, 'should include starter relic HP');
  assert.ok(stats1.damage > 28, 'should include starter weapon damage');
  assert.ok(stats1.armor >= 44, 'should include Paladin armor + Iron Legion passive');

  const upgraded = {
    ...base,
    talents: { pal_might: 3, pal_marshal: 2 },
    unlockedPerks: ['iron_fortify'],
  };
  const stats2 = computeHeroStats(upgraded);
  assert.ok(stats2.damage > stats1.damage, 'talent ranks increase damage');
  assert.ok(stats2.armor > stats1.armor, 'faction perk increases armor');
  assert.ok(stats2.armyPowerMultiplier > stats1.armyPowerMultiplier, 'marshal & perk boost army power');
});

test('rollLootItem produces valid gear with slot-appropriate primary affix', () => {
  const rng = seededRng(101);
  for (let i = 0; i < 20; i++) {
    const item = rollLootItem(5, 0.4, rng);
    assert.ok(item.id.length > 0);
    assert.ok(item.affixes.length >= 1);
    assert.ok(item.salvageGold > 0 && item.salvageIron > 0);
  }
});

test('rollWaystone scales modifiers with tier', () => {
  const rng = seededRng(77);
  const t1 = rollWaystone(1, rng);
  const t5 = rollWaystone(5, rng);
  const t10 = rollWaystone(10, rng);
  assert.equal(t1.mods.length, 1);
  assert.equal(t5.mods.length, 2);
  assert.equal(t10.mods.length, 3);
  assert.ok(t10.lootRarityBonus > t1.lootRarityBonus);
});

test('calculateWaveBudget ramps difficulty across waves and waystone mods', () => {
  const rng = seededRng(9);
  const ws = rollWaystone(6, rng);
  const w1 = calculateWaveBudget(1, 1, 4, null);
  const w3 = calculateWaveBudget(4, 3, 4, ws);
  const boss = calculateWaveBudget(4, 4, 4, ws);

  assert.equal(w1.isBossWave, false);
  assert.equal(boss.isBossWave, true);
  assert.ok(w3.hpMultiplier > w1.hpMultiplier);
  assert.ok(w3.archetypes.length >= 4, 'later waves unlock >=4 distinct enemy archetypes');
});

test('resolveAtlasConquest unlocks neighbors, flips territory control, and applies tower bonuses', () => {
  const nodes = createInitialAtlasNodes();
  const afterCinder = resolveAtlasConquest(nodes, 'cinder_trench', 'iron_legion', 40);

  const cinder = afterCinder.find((n) => n.id === 'cinder_trench')!;
  const watchtower = afterCinder.find((n) => n.id === 'watchtower_north')!;
  assert.equal(cinder.cleared, true);
  assert.equal(cinder.controllingFaction, 'iron_legion');
  assert.equal(watchtower.unlocked, true, 'clearing node unlocks adjacent Atlas nodes');

  const afterTower = resolveAtlasConquest(afterCinder, 'watchtower_north', 'iron_legion', 35);
  const bonus = getAdjacentTowerBonus(afterTower, 'sunspire_courtyard');
  assert.equal(bonus, 0.25, 'cleared adjacent watchtower grants +25% bonus');

  const share = computeFactionTerritoryShare(afterTower);
  assert.ok(share.iron_legion > 0);
});

test('recruitArmyUnit validates resources and capacity limits', () => {
  const p = createInitialProgress('Sera', 'marksman', 'pale_wardens');
  const initialTotal = getTotalArmyUnits(p.army);
  const res = recruitArmyUnit(p, 'shieldbearer');
  assert.equal(res.ok, true);
  assert.equal(getTotalArmyUnits(res.nextProgress.army), initialTotal + 1);
  assert.ok(res.nextProgress.gold < p.gold);

  const broke = { ...p, gold: 0, iron: 0 };
  const fail = recruitArmyUnit(broke, 'battle_mage');
  assert.equal(fail.ok, false);
});

test('grantExperience handles multi-level ups and awards skill points', () => {
  const p = createInitialProgress('Kael', 'pyromancer', 'cinder_covenant');
  const { nextProgress, leveledUp } = grantExperience(p, 350);
  assert.equal(leveledUp, true);
  assert.ok(nextProgress.level >= 3);
  assert.equal(nextProgress.skillPoints, p.skillPoints + (nextProgress.level - p.level));
});
