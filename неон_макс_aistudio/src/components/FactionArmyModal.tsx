import React from 'react';
import { Check, Plus, Shield, X } from 'lucide-react';
import { ARMY_UNITS, FACTIONS } from '../game/data';
import { computeFactionTerritoryShare, getTotalArmyUnits } from '../game/rules';
import { ArmyUnitType, AtlasNode, FactionId, HeroProgress } from '../game/types';
import { FactionCrestSvg } from './Icons';

interface FactionArmyModalProps {
  progress: HeroProgress;
  atlasNodes: AtlasNode[];
  onSwitchFaction: (faction: FactionId) => void;
  onRecruitUnit: (unitType: ArmyUnitType) => void;
  onUnlockPerk: (perkId: string) => void;
  onClose: () => void;
}

export function FactionArmyModal({
  progress,
  atlasNodes,
  onSwitchFaction,
  onRecruitUnit,
  onUnlockPerk,
  onClose,
}: FactionArmyModalProps) {
  const faction = FACTIONS[progress.faction];
  const shares = computeFactionTerritoryShare(atlasNodes);
  const totalUnits = getTotalArmyUnits(progress.army);
  const unitList: ArmyUnitType[] = ['shieldbearer', 'siege_archer', 'battle_mage', 'war_bannerman'];
  const factionList: FactionId[] = ['iron_legion', 'cinder_covenant', 'pale_wardens'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Armies and Factions Command"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-[1060px] h-[min(86vh,700px)] bg-[#13161e] border border-[#3a4152] rounded-md shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#262c38]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#f2eadc]">Armies &amp; Factions</h2>
            <p className="text-xs text-[#9a9284] mt-0.5">
              Recruit siege regiments, unlock Atlas War Perks, and contest realm-wide territory control
            </p>
          </div>
          <div className="flex items-center gap-5">
            <div className="text-xs font-mono-num">
              <span className="text-[#e8c45a]">{progress.gold} Gold</span>
              <span className="mx-2 text-[#525866]">·</span>
              <span className="text-[#9fb3c8]">{progress.iron} Iron</span>
              <span className="mx-2 text-[#525866]">·</span>
              <span className="text-[#d99b38]">{progress.factionFavor} Favor</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Armies and Factions"
              className="p-2 text-[#9a9284] hover:text-[#f2eadc] bg-[#1a1f2a] border border-[#2f3644] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Realm-Wide Territory War Strip */}
        <div className="px-6 py-3.5 bg-[#0f1218] border-b border-[#262c38]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <span className="text-xs font-semibold text-[#e8e1d5]">Realm Atlas Territory Share</span>
            <div className="flex items-center gap-4 text-xs font-mono-num">
              {factionList.map((fid) => (
                <span key={fid} className="flex items-center gap-1.5 text-[#c2b8a8]">
                  <FactionCrestSvg faction={fid} className="w-4 h-4" />
                  <span>{FACTIONS[fid].name.replace('The ', '')}</span>
                  <span style={{ color: FACTIONS[fid].accentColor }}>{shares[fid]}%</span>
                </span>
              ))}
            </div>
          </div>
          <div className="h-2.5 w-full rounded-sm overflow-hidden flex bg-[#1b202b]">
            {factionList.map((fid) => (
              <div
                key={fid}
                style={{
                  width: `${shares[fid]}%`,
                  backgroundColor: FACTIONS[fid].accentColor,
                }}
              />
            ))}
          </div>
        </div>

        {/* Main 2-Column Content */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-y-auto iron-scroll">
          {/* Left: Recruitable Army Regiments */}
          <div className="lg:col-span-7 p-6 border-b lg:border-b-0 lg:border-r border-[#262c38] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#f2eadc]">
                  Active Siege Regiments
                </h3>
                <p className="text-xs text-[#9a9284]">
                  Troops spawn beside you in Atlas maps and respond to Rally Horn (G)
                </p>
              </div>
              <span className="font-mono-num text-sm font-bold text-[#5ec492]">
                {totalUnits} / 18 Troops
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {unitList.map((ut) => {
                const def = ARMY_UNITS[ut];
                const count = progress.army[ut];
                const atMax = count >= def.maxCount;
                const canAfford = progress.gold >= def.goldCost && progress.iron >= def.ironCost;

                return (
                  <div
                    key={ut}
                    className="p-4 bg-[#171b24] border border-[#2c3342] rounded flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#f2eadc]">{def.name}</span>
                        <span className="font-mono-num text-xs font-bold" style={{ color: def.color }}>
                          {count}/{def.maxCount}
                        </span>
                      </div>
                      <p className="text-xs text-[#9a9284] mt-1">{def.role}</p>
                      <div className="text-[11px] font-mono-num text-[#b5aa98] mt-2">
                        HP {def.hp} · DMG {def.damage} · Range {def.range}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#262c38]">
                      <span className="text-xs font-mono-num text-[#c2b8a8]">
                        <span className="text-[#e8c45a]">{def.goldCost}G</span> ·{' '}
                        <span className="text-[#9fb3c8]">{def.ironCost} Iron</span>
                      </span>
                      <button
                        type="button"
                        disabled={atMax || !canAfford}
                        onClick={() => onRecruitUnit(ut)}
                        aria-label={`Recruit ${def.name}`}
                        className="flex items-center gap-1 px-3 py-1.5 rounded text-xs font-semibold bg-[#d99b38] hover:bg-[#e5aa46] text-[#111318] disabled:bg-[#232833] disabled:text-[#666d7a] transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{atMax ? 'Full' : 'Recruit'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Faction Allegiance & Atlas War Perks */}
          <div className="lg:col-span-5 p-6 space-y-5 bg-[#141720]">
            {/* Switch Allegiance */}
            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-[#f2eadc]">Faction Allegiance</h3>
              <div className="grid grid-cols-3 gap-2">
                {factionList.map((fid) => {
                  const active = fid === progress.faction;
                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => onSwitchFaction(fid)}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1.5 p-2.5 rounded border text-center transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d99b38] bg-[#1e232e] text-[#f2eadc]'
                          : 'border-[#262c38] bg-[#11141c] text-[#9a9284] hover:border-[#424b5e]'
                      }`}
                    >
                      <FactionCrestSvg faction={fid} className="w-6 h-6" />
                      <span className="text-[11px] font-medium">
                        {FACTIONS[fid].name.replace('The ', '')}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="text-xs text-[#c2b8a8] pt-1">
                <span className="font-semibold text-[#f2eadc]">{faction.name}:</span>{' '}
                {faction.passiveLabel}
              </div>
            </div>

            {/* Unlockable Faction Perks */}
            <div className="space-y-2.5 pt-3 border-t border-[#262c38]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#f2eadc]">Atlas War Perks</h3>
                <span className="font-mono-num text-xs text-[#d99b38]">
                  {progress.factionFavor} Favor Available
                </span>
              </div>

              <div className="space-y-2.5">
                {faction.perks.map((perk) => {
                  const unlocked = progress.unlockedPerks.includes(perk.id);
                  const canBuy = !unlocked && progress.factionFavor >= perk.costFavor;
                  return (
                    <div
                      key={perk.id}
                      className={`p-3.5 rounded border ${
                        unlocked
                          ? 'bg-[#18221e] border-[#315c48]'
                          : 'bg-[#171b24] border-[#2c3342]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f2eadc]">{perk.name}</span>
                        {unlocked ? (
                          <span className="flex items-center gap-1 text-[11px] font-medium text-[#5ec492]">
                            <Check className="w-3.5 h-3.5" /> Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canBuy}
                            onClick={() => onUnlockPerk(perk.id)}
                            className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#d99b38] hover:bg-[#e5aa46] text-[#111318] disabled:bg-[#232833] disabled:text-[#666d7a] cursor-pointer disabled:cursor-not-allowed"
                          >
                            Unlock · {perk.costFavor} Favor
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#9a9284] mt-1">{perk.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
