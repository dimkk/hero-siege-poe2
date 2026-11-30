import React, { useEffect } from 'react';
import { FACTIONS, HERO_CLASSES, TITLE_BG_URL } from '../game/data';
import { FactionId, HeroClassId } from '../game/types';
import { FactionCrestSvg, TitleEmblemSvg } from './Icons';

interface TitleScreenProps {
  heroName: string;
  heroClass: HeroClassId;
  faction: FactionId;
  hasSavedProgress: boolean;
  onHeroNameChange: (name: string) => void;
  onSelectClass: (cls: HeroClassId) => void;
  onSelectFaction: (faction: FactionId) => void;
  onStart: () => void;
  onResetSave: () => void;
}

export function TitleScreen({
  heroName,
  heroClass,
  faction,
  hasSavedProgress,
  onHeroNameChange,
  onSelectClass,
  onSelectFaction,
  onStart,
  onResetSave,
}: TitleScreenProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Enter') {
          e.preventDefault();
          onStart();
        }
        return;
      }
      if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStart]);

  const classList: HeroClassId[] = ['paladin', 'pyromancer', 'marksman'];
  const factionList: FactionId[] = ['iron_legion', 'cinder_covenant', 'pale_wardens'];
  const selectedClass = HERO_CLASSES[heroClass];
  const selectedFaction = FACTIONS[faction];

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0c0e12] select-none">
      {/* Illustrated Key-Art Backdrop */}
      <img
        src={TITLE_BG_URL}
        alt="Ironbound Citadel under siege by marching armies at dusk"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-right"
      />
      {/* Measured left-third contrast scrim keeping right-side citadel clear */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(10,12,16,0.96) 0%, rgba(10,12,16,0.88) 38%, rgba(10,12,16,0.34) 68%, rgba(10,12,16,0.12) 100%)',
        }}
      />

      {/* Left-third negative space composition */}
      <div className="relative z-10 h-full flex flex-col justify-between px-6 sm:px-10 lg:px-14 py-7">
        <div className="flex flex-col gap-5 max-w-[560px]">
          <TitleEmblemSvg className="w-[310px] sm:w-[350px] h-auto -ml-2" />

          {/* Hero Name Input */}
          <div className="flex flex-col gap-1.5 max-w-[380px]">
            <label htmlFor="hero-name-input" className="text-xs font-medium text-[#b5aa98]">
              Hero Name
            </label>
            <input
              id="hero-name-input"
              type="text"
              maxLength={20}
              value={heroName}
              onChange={(e) => onHeroNameChange(e.target.value)}
              placeholder="Enter hero name"
              className="w-full px-3.5 py-2 text-sm bg-[#14171f] border border-[#343b4a] text-[#f2eadc] placeholder:text-[#6f6a60] rounded focus:outline-none focus:border-[#d99b38]"
            />
          </div>

          {/* Class Selection */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[#b5aa98]">Select Class</span>
            <div className="grid grid-cols-3 gap-3">
              {classList.map((cid) => {
                const cls = HERO_CLASSES[cid];
                const active = cid === heroClass;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => onSelectClass(cid)}
                    aria-pressed={active}
                    className={`group text-left rounded border transition-colors overflow-hidden focus-visible:outline-2 focus-visible:outline-[#d99b38] cursor-pointer ${
                      active
                        ? 'border-[#d99b38] bg-[#1e222b]'
                        : 'border-[#2c3240] bg-[#13161d] hover:border-[#4b5366]'
                    }`}
                  >
                    <div className="aspect-square w-full overflow-hidden bg-[#0e1015]">
                      <img
                        src={cls.portraitUrl}
                        alt={cls.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="text-[12px] font-semibold text-[#f2eadc] whitespace-nowrap">
                        {cls.name}
                      </div>
                      <div className="text-[11px] text-[#9a9284] whitespace-nowrap">
                        {cls.title}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#c2b8a8] leading-relaxed">{selectedClass.summary}</p>
          </div>

          {/* Faction Allegiance */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[#b5aa98]">Pledge Faction Allegiance</span>
            <div className="grid grid-cols-3 gap-2.5">
              {factionList.map((fid) => {
                const fac = FACTIONS[fid];
                const active = fid === faction;
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => onSelectFaction(fid)}
                    aria-pressed={active}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded border text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#d99b38] cursor-pointer ${
                      active
                        ? 'border-[#d99b38] bg-[#1e222b] text-[#f2eadc]'
                        : 'border-[#2c3240] bg-[#13161d] text-[#b5aa98] hover:border-[#4b5366]'
                    }`}
                  >
                    <FactionCrestSvg faction={fid} className="w-5 h-5 shrink-0" />
                    <span className="text-xs font-medium whitespace-nowrap">
                      {fac.name.replace('The ', '')}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="text-xs text-[#9a9284]">
              {selectedFaction.name} · {selectedFaction.passiveLabel}
            </div>
          </div>

          {/* Primary Start Action */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-7 py-3 bg-[#d99b38] hover:bg-[#e5aa46] active:bg-[#c48a2d] text-[#111318] font-display font-bold text-sm tracking-wider uppercase rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c96b]"
            >
              {hasSavedProgress ? 'Continue Siege' : 'Enter World'}
            </button>
            {hasSavedProgress && (
              <button
                type="button"
                onClick={onResetSave}
                className="px-4 py-3 text-xs font-medium text-[#b5aa98] hover:text-[#f2eadc] border border-[#2c3240] hover:border-[#4c5569] bg-[#13161d] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                New Campaign
              </button>
            )}
          </div>
        </div>

        {/* Single flat borderless control hint line */}
        <p className="text-xs text-[#9a9284] whitespace-nowrap">
          WASD Move · LMB Attack · Q/E/R Skills · Space Dash · G Rally Army · Tab Atlas · Esc Pause
        </p>
      </div>
    </main>
  );
}
