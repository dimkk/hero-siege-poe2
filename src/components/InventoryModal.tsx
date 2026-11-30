import React, { useState } from 'react';
import { Hammer, Plus, ShieldCheck, X } from 'lucide-react';
import { HERO_CLASSES, RARITY_COLORS } from '../game/data';
import { ComputedHeroStats, GearItem, GearSlot, HeroProgress } from '../game/types';

interface InventoryModalProps {
  progress: HeroProgress;
  stats: ComputedHeroStats;
  onEquipItem: (item: GearItem) => void;
  onSalvageItem: (itemId: string) => void;
  onUpgradeTalent: (talentId: string) => void;
  onClose: () => void;
}

const SLOT_LABELS: Record<GearSlot, string> = {
  weapon: 'Weapon',
  armor: 'Chest Armor',
  helm: 'Helm',
  amulet: 'Amulet',
  relic: 'War Relic',
};

export function InventoryModal({
  progress,
  stats,
  onEquipItem,
  onSalvageItem,
  onUpgradeTalent,
  onClose,
}: InventoryModalProps) {
  const [tab, setTab] = useState<'gear' | 'talents'>('gear');
  const cls = HERO_CLASSES[progress.heroClass];
  const slots: GearSlot[] = ['weapon', 'armor', 'helm', 'amulet', 'relic'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hero Gear and Talents"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-[1020px] h-[min(86vh,680px)] bg-[#13161e] border border-[#3a4152] rounded-md shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#262c38]">
          <div className="flex items-center gap-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#f2eadc]">
                {progress.heroName} · Lv {progress.level} {cls.name}
              </h2>
              <p className="text-xs text-[#9a9284] mt-0.5">
                Equip dropped Hero Siege relics, salvage spare gear for Iron, and allocate class talents
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0e1016] border border-[#262c38] rounded">
              <button
                type="button"
                onClick={() => setTab('gear')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  tab === 'gear'
                    ? 'bg-[#252b38] text-[#f2eadc]'
                    : 'text-[#9a9284] hover:text-[#e8e1d5]'
                }`}
              >
                Gear &amp; Loot ({progress.inventory.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('talents')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  tab === 'talents'
                    ? 'bg-[#252b38] text-[#f2eadc]'
                    : 'text-[#9a9284] hover:text-[#e8e1d5]'
                }`}
              >
                Talents {progress.skillPoints > 0 ? `(+${progress.skillPoints})` : ''}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Gear and Talents"
            className="p-2 text-[#9a9284] hover:text-[#f2eadc] bg-[#1a1f2a] border border-[#2f3644] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-y-auto iron-scroll">
          {/* Left Column: Hero Combat Stats & Equipped Slots */}
          <div className="lg:col-span-5 p-6 border-b lg:border-b-0 lg:border-r border-[#262c38] space-y-5 bg-[#11141c]">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs pb-4 border-b border-[#262c38]">
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Damage</span>
                <span className="font-mono-num font-bold text-[#f2eadc]">{stats.damage}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Max Vitality</span>
                <span className="font-mono-num font-bold text-[#e87c82]">{stats.maxHp}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Armor</span>
                <span className="font-mono-num font-bold text-[#9fb3c8]">{stats.armor}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Crit Chance</span>
                <span className="font-mono-num font-bold text-[#e8c45a]">
                  {Math.round(stats.critChance * 100)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Move Speed</span>
                <span className="font-mono-num font-bold text-[#f2eadc]">{stats.moveSpeed}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Army Power</span>
                <span className="font-mono-num font-bold text-[#5ec492]">
                  {Math.round(stats.armyPowerMultiplier * 100)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Item Rarity</span>
                <span className="font-mono-num font-bold text-[#d99b38]">
                  +{Math.round(stats.lootRarityBonus * 100)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9a9284]">Cooldown Rec.</span>
                <span className="font-mono-num font-bold text-[#6bb5ef]">
                  {Math.round(stats.cooldownReduction * 100)}%
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#c2b8a8]">Equipped Gear</h3>
              {slots.map((slot) => {
                const item = progress.equipped[slot];
                const rc = item ? RARITY_COLORS[item.rarity] : null;
                return (
                  <div
                    key={slot}
                    className="px-3 py-2.5 rounded border bg-[#161a24]"
                    style={{ borderColor: rc ? rc.border : '#262c38' }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#9a9284]">{SLOT_LABELS[slot]}</span>
                      {item ? (
                        <span className="font-semibold" style={{ color: rc!.text }}>
                          {item.name} · T{item.tier}
                        </span>
                      ) : (
                        <span className="text-[#596070]">Empty</span>
                      )}
                    </div>
                    {item && (
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono-num text-[#c2b8a8]">
                        {item.affixes.map((a, idx) => (
                          <span key={idx}>{a.label}</span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Loot Bag or Class Talents */}
          <div className="lg:col-span-7 p-6">
            {tab === 'gear' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#f2eadc]">Loot Stash</h3>
                  <span className="text-xs font-mono-num text-[#9a9284]">
                    {progress.gold}G · {progress.iron} Iron
                  </span>
                </div>

                {progress.inventory.length === 0 ? (
                  <div className="py-16 text-center text-xs text-[#888f9e] border border-dashed border-[#2c3342] rounded">
                    Your stash is empty. Defeat elite enemies and siege bosses to collect gear and relics.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {progress.inventory.map((item) => {
                      const rc = RARITY_COLORS[item.rarity];
                      return (
                        <div
                          key={item.id}
                          className="p-3.5 rounded border flex flex-col justify-between gap-2.5"
                          style={{ backgroundColor: rc.bg, borderColor: rc.border }}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold" style={{ color: rc.text }}>
                                {item.name}
                              </span>
                              <span className="text-[11px] font-mono-num text-[#b5aa98]">
                                T{item.tier}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#9a9284] mt-0.5">
                              {rc.label} · {SLOT_LABELS[item.slot]}
                            </div>
                            <div className="mt-2 space-y-0.5 text-xs font-mono-num text-[#e8e1d5]">
                              {item.affixes.map((a, idx) => (
                                <div key={idx}>{a.label}</div>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                            <button
                              type="button"
                              onClick={() => onEquipItem(item)}
                              aria-label={`Equip ${item.name}`}
                              className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2.5 bg-[#d99b38] hover:bg-[#e5aa46] text-[#111318] text-xs font-semibold rounded cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Equip</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSalvageItem(item.id)}
                              aria-label={`Salvage ${item.name}`}
                              className="flex items-center gap-1 py-1.5 px-2.5 bg-[#1b202b] hover:bg-[#272e3d] border border-[#3a4254] text-xs text-[#c2b8a8] rounded cursor-pointer"
                            >
                              <Hammer className="w-3.5 h-3.5" />
                              <span>+{item.salvageIron} Iron</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#f2eadc]">
                      {cls.name} Mastery Talents
                    </h3>
                    <p className="text-xs text-[#9a9284]">
                      Earn 1 Skill Point every hero level to specialize your build and army
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-[#d99b38]">
                    {progress.skillPoints} Points
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {cls.talents.map((t) => {
                    const rank = progress.talents[t.id] ?? 0;
                    const maxed = rank >= t.maxRank;
                    return (
                      <div
                        key={t.id}
                        className="p-4 bg-[#171b24] border border-[#2c3342] rounded flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-[#f2eadc]">{t.name}</span>
                            <span className="font-mono-num text-xs text-[#d99b38]">
                              {rank}/{t.maxRank}
                            </span>
                          </div>
                          <p className="text-xs text-[#9a9284] mt-1">{t.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={maxed || progress.skillPoints <= 0}
                          onClick={() => onUpgradeTalent(t.id)}
                          aria-label={`Allocate point to ${t.name}`}
                          className="w-full py-1.5 px-3 rounded text-xs font-semibold bg-[#d99b38] hover:bg-[#e5aa46] text-[#111318] disabled:bg-[#232833] disabled:text-[#666d7a] flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{maxed ? 'Maxed' : 'Allocate Point'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
