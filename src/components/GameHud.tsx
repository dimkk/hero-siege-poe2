import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Flag,
  Map as MapIcon,
  MessageSquare,
  Pause,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FACTIONS, HERO_CLASSES } from '../game/data';
import { ChatMessage, HeroProgress, HudSnapshot } from '../game/types';
import { FactionCrestSvg, SkillIconSvg } from './Icons';

interface GameHudProps {
  progress: HeroProgress;
  hud: HudSnapshot;
  muted: boolean;
  onlineCount: number;
  connected: boolean;
  chatMessages: ChatMessage[];
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onOpenAtlas: () => void;
  onOpenFactions: () => void;
  onOpenInventory: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onTriggerSkill: (key: 'Q' | 'E' | 'R' | 'dash' | 'rally' | 'potion') => void;
  onSendChat: (text: string) => void;
}

export function GameHud({
  progress,
  hud,
  muted,
  onlineCount,
  connected,
  chatMessages,
  minimapRef,
  onOpenAtlas,
  onOpenFactions,
  onOpenInventory,
  onToggleMute,
  onPause,
  onTriggerSkill,
  onSendChat,
}: GameHudProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const cls = HERO_CLASSES[progress.heroClass];
  const faction = FACTIONS[progress.faction];

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / Math.max(1, hud.maxHp)) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));
  const xpPct = Math.max(0, Math.min(100, (progress.xp / Math.max(1, progress.xpToNext)) * 100));

  useEffect(() => {
    if (chatOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatOpen]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput);
    setChatInput('');
  };

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-3.5 select-none">
      {/* Top Row: Left Hero Cluster — Center Boss / Banner — Right Minimap & Controls */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Compact Cluster */}
        <div className="pointer-events-auto flex items-start gap-2.5 bg-[#12151ce6] border border-[#2f3644] rounded px-3 py-2.5 shadow-lg">
          <div className="relative w-11 h-11 rounded overflow-hidden border border-[#574832] shrink-0 bg-[#0c0e12]">
            <img
              src={cls.portraitUrl}
              alt={cls.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-[205px]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <FactionCrestSvg faction={progress.faction} className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold text-[#f2eadc] truncate">
                  {progress.heroName}
                </span>
              </div>
              <span className="text-[11px] font-mono-num text-[#d99b38] shrink-0">
                Lv {progress.level}
              </span>
            </div>

            {/* Vitality Bar with Delayed Trailing Damage Ghost */}
            <div className="relative h-3.5 w-full bg-[#1a1012] border border-[#4a262c] rounded-sm overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#e8a238]/65 transition-all duration-150"
                style={{ width: `${ghostPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#c93b3b]"
                style={{ width: `${hpPct}%` }}
              />
              <div className="relative z-10 flex items-center justify-between px-1.5 text-[10px] leading-[14px] font-mono-num text-[#f8f3ea] hud-stroke">
                <span>HP</span>
                <span>
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
            </div>

            {/* Mana Bar */}
            <div className="relative h-3 w-full bg-[#0f1724] border border-[#243d5c] rounded-sm overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#3e7cb1]"
                style={{ width: `${manaPct}%` }}
              />
              <div className="relative z-10 flex items-center justify-between px-1.5 text-[10px] leading-[12px] font-mono-num text-[#e8f0f8] hud-stroke">
                <span>MP</span>
                <span>
                  {hud.mana}/{hud.maxMana}
                </span>
              </div>
            </div>

            {/* Quiet inline resource & wave readout */}
            <div className="flex items-center gap-2 text-[11px] font-mono-num text-[#b5aa98] pt-0.5">
              <span className="text-[#e8c45a]">{progress.gold}G</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#9fb3c8]">{progress.iron} Iron</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#5ec492]">
                Army {hud.alliesAlive}/{hud.alliesTotal}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Center: Active Wave / Boss Bar / Banner */}
        <div className="flex flex-col items-center gap-2 max-w-[440px] flex-1">
          <div className="bg-[#12151ce6] border border-[#2f3644] rounded px-4 py-1.5 flex items-center gap-3 text-xs">
            <span className="font-display font-semibold text-[#f2eadc] whitespace-nowrap">
              {hud.nodeName}
            </span>
            <span className="text-[#6f6a60]" aria-hidden="true">
              /
            </span>
            <span className="font-mono-num text-[#d99b38] whitespace-nowrap">T{hud.nodeTier}</span>
            <span className="text-[#6f6a60]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num text-[#e8e1d5] whitespace-nowrap">
              Wave {hud.wave}/{hud.maxWaves}
            </span>
            <span className="text-[#6f6a60]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num text-[#c96060] whitespace-nowrap">
              Foes {hud.enemiesRemaining}
            </span>
          </div>

          {hud.boss && (
            <div className="w-full max-w-[400px] bg-[#161218f0] border border-[#78313b] rounded px-3 py-2 shadow-lg">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-display font-bold text-[#f2d0d4]">
                  {hud.boss.name}
                  {hud.boss.phase > 1 ? ' · Phase II' : ''}
                </span>
                <span className="font-mono-num text-[#e899a0]">
                  {hud.boss.hp}/{hud.boss.maxHp}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#241216] rounded-sm overflow-hidden">
                <div
                  className="h-full bg-[#d13b4b] transition-all duration-100"
                  style={{ width: `${Math.max(0, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {hud.bannerMessage && (
            <div className="font-display text-sm font-bold text-[#f2c96b] hud-stroke tracking-wide">
              {hud.bannerMessage}
            </div>
          )}
        </div>

        {/* Top-Right Compact Cluster: Minimap & Utility Buttons */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenAtlas();
              }}
              aria-label="Open Atlas of Worlds (Tab)"
              className="flex items-center gap-1.5 px-2.5 py-2 bg-[#14171fe6] hover:bg-[#1e232e] border border-[#473c2a] hover:border-[#d99b38] text-xs font-medium text-[#f2eadc] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="w-3.5 h-3.5 text-[#d99b38]" />
              <span>Atlas</span>
              <span className="text-[10px] font-mono-num text-[#9a9284]">Tab</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenFactions();
              }}
              aria-label="Open Armies and Factions (F)"
              className="flex items-center gap-1.5 px-2.5 py-2 bg-[#14171fe6] hover:bg-[#1e232e] border border-[#2f3644] hover:border-[#5ec492] text-xs font-medium text-[#f2eadc] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5 text-[#5ec492]" />
              <span>Armies</span>
              <span className="text-[10px] font-mono-num text-[#9a9284]">F</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenInventory();
              }}
              aria-label="Open Gear and Talents (I)"
              className="relative flex items-center gap-1.5 px-2.5 py-2 bg-[#14171fe6] hover:bg-[#1e232e] border border-[#2f3644] hover:border-[#6bb5ef] text-xs font-medium text-[#f2eadc] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Backpack className="w-3.5 h-3.5 text-[#6bb5ef]" />
              <span>Gear</span>
              {progress.skillPoints > 0 && (
                <span className="font-mono-num text-[10px] font-bold text-[#d99b38]">
                  +{progress.skillPoints}
                </span>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              className="p-2 bg-[#14171fe6] hover:bg-[#1e232e] border border-[#2f3644] text-[#c2b8a8] hover:text-[#f2eadc] rounded transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause game (P or Escape)"
              className="p-2 bg-[#14171fe6] hover:bg-[#1e232e] border border-[#2f3644] text-[#c2b8a8] hover:text-[#f2eadc] rounded transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Live Minimap */}
          <div className="bg-[#10131ae6] border border-[#2f3644] rounded p-1 shadow-lg">
            <canvas
              ref={minimapRef}
              width={148}
              height={96}
              className="block rounded-sm"
              aria-label="Battlefield minimap"
            />
          </div>
        </div>
      </div>

      {/* Bottom Row: Collapsible World Chat + Action Skill Bar */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left World & War Chat */}
        <div className="pointer-events-auto flex flex-col gap-1.5 w-[290px]">
          {chatOpen ? (
            <div className="bg-[#11141bf0] border border-[#2f3644] rounded overflow-hidden shadow-lg">
              <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#252b38] text-[11px]">
                <span className="font-medium text-[#e8e1d5]">
                  Realm Chat · {connected ? `${Math.max(1, onlineCount)} Online` : 'Local'}
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setChatOpen(false)}
                  className="text-[#9a9284] hover:text-[#f2eadc] cursor-pointer"
                >
                  Hide
                </button>
              </div>
              <div
                ref={chatScrollRef}
                className="h-32 overflow-y-auto iron-scroll px-2.5 py-2 space-y-1.5 text-[11px] leading-snug"
              >
                {chatMessages.slice(-18).map((m) => (
                  <div key={m.id}>
                    <span
                      className="font-semibold"
                      style={{
                        color:
                          m.faction === 'system'
                            ? '#d99b38'
                            : FACTIONS[m.faction].accentColor,
                      }}
                    >
                      {m.sender}:{' '}
                    </span>
                    <span className="text-[#d6d0c4]">{m.text}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={handleChatSubmit} className="flex border-t border-[#252b38]">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Message realm..."
                  aria-label="Send realm chat message"
                  className="flex-1 px-2.5 py-1.5 text-xs bg-[#0c0e12] text-[#f2eadc] placeholder:text-[#6f6a60] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="px-2.5 bg-[#1b202b] hover:bg-[#272e3d] text-[#d99b38] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setChatOpen(true);
              }}
              aria-label="Open Realm Chat"
              className="self-start flex items-center gap-2 px-3 py-1.5 bg-[#12151ce6] hover:bg-[#1b202b] border border-[#2f3644] rounded text-xs text-[#c2b8a8] hover:text-[#f2eadc] cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#d99b38]" />
              <span>Chat</span>
              <span className="text-[#6f6a60]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-[11px] text-[#9a9284]">
                {Math.max(1, onlineCount)} in Realm
              </span>
            </button>
          )}
        </div>

        {/* Bottom-Center Compact Skill & Army Action Dock */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          {/* Thin XP Progress Strip */}
          <div className="w-full h-1.5 bg-[#151820] border border-[#2a303d] rounded-sm overflow-hidden">
            <div className="h-full bg-[#d99b38]" style={{ width: `${xpPct}%` }} />
          </div>

          <div className="flex items-center gap-1.5 bg-[#12151cf0] border border-[#343b4a] rounded px-2.5 py-2 shadow-xl">
            {/* Primary LMB indicator */}
            <div
              className="relative w-12 h-12 rounded bg-[#1a1f29] border border-[#3e4656] flex flex-col items-center justify-center"
              title={`${cls.skills[0].name} — ${cls.skills[0].role}`}
            >
              <SkillIconSvg kind="LMB" color={cls.skills[0].color} className="w-5 h-5" />
              <span className="text-[9px] font-mono-num text-[#b5aa98] mt-0.5">LMB</span>
            </div>

            {/* Q / E / R Skills */}
            {(['Q', 'E', 'R'] as const).map((slotKey, i) => {
              const skill = cls.skills[i + 1];
              const cd = hud.cooldowns[slotKey];
              const maxCd = Math.max(0.1, hud.maxCooldowns[slotKey]);
              const lowMana = hud.mana < skill.manaCost;
              return (
                <button
                  key={slotKey}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTriggerSkill(slotKey);
                  }}
                  title={`${skill.name} (${skill.manaCost} MP) — ${skill.role}`}
                  aria-label={`Cast ${skill.name} (${slotKey})`}
                  className={`relative w-12 h-12 rounded border flex flex-col items-center justify-center overflow-hidden transition-colors cursor-pointer ${
                    cd > 0 || lowMana
                      ? 'bg-[#14171f] border-[#2a303d] opacity-75'
                      : 'bg-[#1c212c] border-[#4d5669] hover:border-[#d99b38]'
                  }`}
                >
                  {cd > 0 && (
                    <div
                      className="absolute inset-x-0 bottom-0 bg-black/65"
                      style={{ height: `${Math.min(100, (cd / maxCd) * 100)}%` }}
                    />
                  )}
                  <SkillIconSvg kind={slotKey} color={skill.color} className="w-5 h-5 relative z-10" />
                  <span className="text-[9px] font-mono-num text-[#e8e1d5] relative z-10 mt-0.5">
                    {cd > 0 ? cd.toFixed(1) : slotKey}
                  </span>
                </button>
              );
            })}

            <div className="w-px h-8 bg-[#2d3340] mx-0.5" aria-hidden="true" />

            {/* Dash [Space] */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerSkill('dash');
              }}
              title="Evade Dash — Brief Invulnerability"
              aria-label="Dash (Space)"
              className="relative w-12 h-12 rounded bg-[#1c212c] border border-[#404859] hover:border-[#e8e1d5] flex flex-col items-center justify-center overflow-hidden cursor-pointer"
            >
              {hud.cooldowns.dash > 0 && (
                <div
                  className="absolute inset-x-0 bottom-0 bg-black/65"
                  style={{
                    height: `${Math.min(100, (hud.cooldowns.dash / Math.max(0.1, hud.maxCooldowns.dash)) * 100)}%`,
                  }}
                />
              )}
              <SkillIconSvg kind="dash" color="#e8e1d5" className="w-5 h-5 relative z-10" />
              <span className="text-[9px] font-mono-num text-[#c2b8a8] relative z-10 mt-0.5">
                {hud.cooldowns.dash > 0 ? hud.cooldowns.dash.toFixed(1) : 'SPC'}
              </span>
            </button>

            {/* Rally Army [G] */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerSkill('rally');
              }}
              title={`Rally ${faction.name} Army — Heal troops, reinforce 2 units & +20% Damage`}
              aria-label="Rally Army (G)"
              className="relative w-12 h-12 rounded bg-[#1c212c] border border-[#5c4c30] hover:border-[#d99b38] flex flex-col items-center justify-center overflow-hidden cursor-pointer"
            >
              {hud.cooldowns.rally > 0 && (
                <div
                  className="absolute inset-x-0 bottom-0 bg-black/65"
                  style={{
                    height: `${Math.min(100, (hud.cooldowns.rally / Math.max(0.1, hud.maxCooldowns.rally)) * 100)}%`,
                  }}
                />
              )}
              <SkillIconSvg kind="rally" color={faction.accentColor} className="w-5 h-5 relative z-10" />
              <span className="text-[9px] font-mono-num text-[#e8c45a] relative z-10 mt-0.5">
                {hud.cooldowns.rally > 0 ? hud.cooldowns.rally.toFixed(0) : 'G'}
              </span>
            </button>

            {/* Vitality Flask [H] */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerSkill('potion');
              }}
              title="Vitality Flask — Restores 48% HP & 30% MP"
              aria-label={`Use Vitality Flask (${progress.potions} left) (H)`}
              className="relative w-12 h-12 rounded bg-[#1c1619] border border-[#5e2a32] hover:border-[#c93b3b] flex flex-col items-center justify-center overflow-hidden cursor-pointer"
            >
              <SkillIconSvg kind="potion" color="#c93b3b" className="w-5 h-5 relative z-10" />
              <span className="text-[9px] font-mono-num text-[#f2eadc] relative z-10 mt-0.5">
                H · {progress.potions}
              </span>
            </button>
          </div>
        </div>

        {/* Spacer balancing bottom-left chat */}
        <div className="w-[290px] hidden lg:flex justify-end items-end">
          {hud.activeShrine && (
            <div className="px-3 py-1.5 bg-[#1b1912e6] border border-[#735c2c] rounded text-xs font-mono-num text-[#f2c96b]">
              Active Shrine · {hud.activeShrine}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
