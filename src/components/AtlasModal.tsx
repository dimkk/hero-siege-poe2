import React, { useState } from 'react';
import { Check, Lock, Shield, Sparkles, Swords, X } from 'lucide-react';
import { BIOME_VISUALS, FACTIONS, RARITY_COLORS } from '../game/data';
import { getAdjacentTowerBonus, getTotalArmyUnits } from '../game/rules';
import { AtlasNode, FactionId, HeroProgress, Waystone } from '../game/types';
import { FactionCrestSvg } from './Icons';

interface AtlasModalProps {
  nodes: AtlasNode[];
  progress: HeroProgress;
  onSelectWaystone: (waystoneId: string | null) => void;
  onToggleDeployArmy: (deploy: boolean) => void;
  onForgeWaystone: (tier: number) => void;
  onLaunchNode: (nodeId: string) => void;
  onClose: () => void;
}

export function AtlasModal({
  nodes,
  progress,
  onSelectWaystone,
  onToggleDeployArmy,
  onForgeWaystone,
  onLaunchNode,
  onClose,
}: AtlasModalProps) {
  const [selectedId, setSelectedId] = useState<string>(progress.activeNodeId);
  const selected = nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const activeWaystone: Waystone | null =
    progress.waystones.find((w) => w.id === progress.activeWaystoneId) ?? null;

  const towerBonus = getAdjacentTowerBonus(nodes, selected.id);
  const totalArmy = getTotalArmyUnits(progress.army);
  const effectiveTier = Math.max(selected.tier, activeWaystone?.tier ?? selected.tier);
  const forgeCostGold = 75 + selected.tier * 20;

  // Deduplicate edges
  const edges: Array<{ a: AtlasNode; b: AtlasNode; key: string }> = [];
  const seen = new Set<string>();
  for (const n of nodes) {
    for (const nbId of n.neighbors) {
      const key = [n.id, nbId].sort().join('--');
      if (seen.has(key)) continue;
      const nb = nodes.find((x) => x.id === nbId);
      if (nb) {
        seen.add(key);
        edges.push({ a: n, b: nb, key });
      }
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Atlas of Worlds Endgame Warboard"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-[1160px] h-[min(86vh,720px)] bg-[#13161e] border border-[#3a4152] rounded-md shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#262c38]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#f2eadc]">Atlas of Worlds</h2>
            <p className="text-xs text-[#9a9284] mt-0.5">
              Conquer connected siege maps, fortify Watchtowers, and breach Faction Citadels
            </p>
          </div>
          <div className="flex items-center gap-5">
            <div className="text-xs font-mono-num text-[#b5aa98]">
              <span className="text-[#e8c45a]">{progress.gold} Gold</span>
              <span className="mx-2 text-[#525866]">·</span>
              <span className="text-[#9fb3c8]">{progress.iron} Iron</span>
              <span className="mx-2 text-[#525866]">·</span>
              <span className="text-[#5ec492]">{totalArmy} Troops Ready</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Atlas"
              className="p-2 text-[#9a9284] hover:text-[#f2eadc] bg-[#1a1f2a] border border-[#2f3644] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Interactive Node Graph — Right Node & Waystone Inspector */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* Interactive SVG Atlas Map */}
          <div className="flex-1 relative bg-[#0e1016] overflow-hidden border-b lg:border-b-0 lg:border-r border-[#262c38]">
            <svg viewBox="0 0 1000 600" className="w-full h-full">
              {/* Subtle cartographic grid lines */}
              <defs>
                <pattern id="atlasGrid" width="60" height="60" patternUnits="userSpaceOnUse">
                  <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#181c26" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="1000" height="600" fill="url(#atlasGrid)" />

              {/* Cartographic Biome Regions */}
              <g opacity="0.55" pointerEvents="none">
                <ellipse cx="215" cy="260" rx="145" ry="155" fill="#2a1d17" fillOpacity="0.45" stroke="#472d20" strokeWidth="1" strokeDasharray="3 6" />
                <text x="145" y="132" fill="#8c6d56" fontSize="10" fontFamily="Cinzel, serif" letterSpacing="2">ASHEN STEPPES</text>

                <ellipse cx="425" cy="450" rx="155" ry="125" fill="#162426" fillOpacity="0.5" stroke="#294447" strokeWidth="1" strokeDasharray="3 6" />
                <text x="345" y="562" fill="#63878a" fontSize="10" fontFamily="Cinzel, serif" letterSpacing="2">DREAD CRYPTS</text>

                <ellipse cx="480" cy="200" rx="130" ry="120" fill="#292316" fillOpacity="0.45" stroke="#544425" strokeWidth="1" strokeDasharray="3 6" />
                <text x="415" y="72" fill="#9c8657" fontSize="10" fontFamily="Cinzel, serif" letterSpacing="2">SUNSPIRE RUINS</text>

                <ellipse cx="680" cy="315" rx="98" ry="165" fill="#1a202c" fillOpacity="0.5" stroke="#343f54" strokeWidth="1" strokeDasharray="3 6" />
                <text x="622" y="138" fill="#7c8da8" fontSize="10" fontFamily="Cinzel, serif" letterSpacing="2">IRON BASTION</text>

                <ellipse cx="870" cy="315" rx="95" ry="185" fill="#261620" fillOpacity="0.55" stroke="#632b3c" strokeWidth="1" strokeDasharray="3 6" />
                <text x="802" y="118" fill="#ba687a" fontSize="10" fontFamily="Cinzel, serif" letterSpacing="2">ABYSSAL CITADEL</text>
              </g>

              {/* Connections */}
              {edges.map(({ a, b, key }) => {
                const active = a.unlocked && b.unlocked;
                return (
                  <line
                    key={key}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={active ? '#5c667d' : '#252a36'}
                    strokeWidth={active ? 2.5 : 1.5}
                    strokeDasharray={active ? undefined : '5 5'}
                  />
                );
              })}

              {/* Atlas Nodes */}
              {nodes.map((node) => {
                const isSelected = node.id === selected.id;
                const isCurrent = node.id === progress.activeNodeId;
                const facColor = FACTIONS[node.controllingFaction].accentColor;
                const radius = node.kind === 'citadel' ? 28 : node.kind === 'tower' ? 22 : 19;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => setSelectedId(node.id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.name} Tier ${node.tier} ${node.unlocked ? 'Unlocked' : 'Locked'}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(node.id);
                      }
                    }}
                  >
                    {/* Selection halo */}
                    {isSelected && (
                      <circle
                        r={radius + 8}
                        fill="none"
                        stroke="#d99b38"
                        strokeWidth="2.5"
                      />
                    )}
                    {/* Current location dashed ring */}
                    {isCurrent && (
                      <circle
                        r={radius + 13}
                        fill="none"
                        stroke="#f2eadc"
                        strokeWidth="1.2"
                        strokeDasharray="4 4"
                      />
                    )}

                    {/* Node shape */}
                    {node.kind === 'citadel' ? (
                      <polygon
                        points="0,-28 24,-14 24,14 0,28 -24,14 -24,-14"
                        fill={node.unlocked ? '#241820' : '#161922'}
                        stroke={node.unlocked ? facColor : '#3a4152'}
                        strokeWidth="3"
                      />
                    ) : node.kind === 'tower' ? (
                      <rect
                        x={-18}
                        y={-18}
                        width={36}
                        height={36}
                        rx={4}
                        fill={node.unlocked ? '#1a222b' : '#161922'}
                        stroke={node.unlocked ? facColor : '#3a4152'}
                        strokeWidth="2.5"
                      />
                    ) : (
                      <circle
                        r={radius}
                        fill={node.unlocked ? '#1a1f29' : '#151820'}
                        stroke={node.unlocked ? facColor : '#353c4d'}
                        strokeWidth="2.5"
                      />
                    )}

                    {/* Tier label inside node */}
                    <text
                      y={4}
                      textAnchor="middle"
                      fill={node.unlocked ? '#f2eadc' : '#6f7787'}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="12"
                      fontWeight="700"
                    >
                      T{node.tier}
                    </text>

                    {/* Cleared checkmark dot */}
                    {node.cleared && (
                      <circle cx={radius - 2} cy={-radius + 2} r={6} fill="#3b9e6d" stroke="#0e1016" strokeWidth="1.5" />
                    )}

                    {/* Node name below */}
                    <text
                      y={radius + 17}
                      textAnchor="middle"
                      fill={isSelected ? '#f2c96b' : node.unlocked ? '#d6d0c4' : '#6f7787'}
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      fontSize="11"
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {node.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Bottom Map Legend */}
            <div className="absolute bottom-3 left-4 flex items-center gap-4 text-[11px] text-[#9a9284] bg-[#11141ce6] border border-[#262c38] rounded px-3 py-1.5">
              <span>Hexagon: Citadel Boss</span>
              <span aria-hidden="true">·</span>
              <span>Square: Watchtower (+25% Adjacent Bonus)</span>
              <span aria-hidden="true">·</span>
              <span>Border Color: Controlling Faction</span>
            </div>
          </div>

          {/* Right Inspector Drawer */}
          <div className="w-full lg:w-[370px] flex flex-col justify-between p-5 overflow-y-auto iron-scroll bg-[#141720]">
            <div className="space-y-4">
              {/* Node Header */}
              <div>
                <div className="text-xs text-[#9a9284]">
                  {BIOME_VISUALS[selected.biome].label} · Tier {selected.tier} ·{' '}
                  {selected.kind === 'citadel'
                    ? 'Citadel Boss'
                    : selected.kind === 'tower'
                      ? 'Watchtower'
                      : 'Siege Map'}
                </div>
                <h3 className="font-display text-lg font-bold text-[#f2eadc] mt-0.5">
                  {selected.name}
                </h3>
                <div className="text-xs text-[#c2b8a8] mt-1">
                  Boss: <span className="text-[#e899a0] font-medium">{selected.bossName}</span> ·{' '}
                  <span className="font-mono-num">{selected.waves} Waves</span>
                </div>
              </div>

              {/* Faction Territory Influence Breakdown */}
              <div className="pt-3 border-t border-[#262c38] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9a9284]">Territory Control</span>
                  <span className="flex items-center gap-1.5 font-medium text-[#f2eadc]">
                    <FactionCrestSvg faction={selected.controllingFaction} className="w-3.5 h-3.5" />
                    {FACTIONS[selected.controllingFaction].name}
                  </span>
                </div>
                <div className="h-2 w-full rounded-sm overflow-hidden flex bg-[#0c0e12]">
                  {(['iron_legion', 'cinder_covenant', 'pale_wardens'] as FactionId[]).map((fid) => (
                    <div
                      key={fid}
                      style={{
                        width: `${selected.influence[fid]}%`,
                        backgroundColor: FACTIONS[fid].accentColor,
                      }}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[11px] font-mono-num text-[#9a9284]">
                  <span>Iron {selected.influence.iron_legion}%</span>
                  <span>Cinder {selected.influence.cinder_covenant}%</span>
                  <span>Pale {selected.influence.pale_wardens}%</span>
                </div>
              </div>

              {/* Watchtower Adjacency Buff */}
              {towerBonus > 0 && (
                <div className="px-3 py-2 bg-[#18221e] border border-[#2f5744] rounded text-xs text-[#8de0b5] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    Watchtower Overwatch: +{Math.round(towerBonus * 100)}% Loot Rarity &amp; Faction Influence
                  </span>
                </div>
              )}

              {/* Waystone Socketing (PoE 2 Endgame) */}
              <div className="pt-3 border-t border-[#262c38] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#e8e1d5]">Socket Waystone</span>
                  <button
                    type="button"
                    onClick={() => onForgeWaystone(selected.tier)}
                    disabled={progress.gold < forgeCostGold}
                    className="text-[11px] font-medium text-[#d99b38] hover:text-[#f2c96b] disabled:text-[#5c6270] cursor-pointer disabled:cursor-not-allowed"
                  >
                    Forge T{selected.tier} ({forgeCostGold}G)
                  </button>
                </div>

                <div className="space-y-1.5 max-h-[155px] overflow-y-auto iron-scroll pr-1">
                  <button
                    type="button"
                    onClick={() => onSelectWaystone(null)}
                    className={`w-full text-left px-3 py-2 rounded border text-xs transition-colors cursor-pointer ${
                      progress.activeWaystoneId === null
                        ? 'border-[#d99b38] bg-[#1e232e] text-[#f2eadc]'
                        : 'border-[#262c38] bg-[#11141c] text-[#9a9284] hover:border-[#41495c]'
                    }`}
                  >
                    Standard Entry (No Waystone Modifiers)
                  </button>
                  {progress.waystones.map((ws) => {
                    const isPicked = progress.activeWaystoneId === ws.id;
                    const rc = RARITY_COLORS[ws.rarity];
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => onSelectWaystone(ws.id)}
                        className={`w-full text-left px-3 py-2 rounded border transition-colors cursor-pointer ${
                          isPicked
                            ? 'border-[#d99b38] bg-[#212530]'
                            : 'border-[#262c38] bg-[#11141c] hover:border-[#41495c]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span style={{ color: rc.text }}>{ws.name}</span>
                          <span className="font-mono-num text-[11px] text-[#b5aa98]">
                            +{Math.round(ws.lootRarityBonus * 100)}% Rarity
                          </span>
                        </div>
                        <div className="mt-1 space-y-0.5 text-[11px] text-[#9a9284]">
                          {ws.mods.map((m) => (
                            <div key={m.id}>{m.label}</div>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Army Deployment Toggle */}
              <div className="pt-3 border-t border-[#262c38] flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#e8e1d5]">Deploy Faction Army</div>
                  <div className="text-[11px] text-[#9a9284]">
                    {totalArmy} recruited troops march beside you
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={progress.deployArmyInMaps}
                  onClick={() => onToggleDeployArmy(!progress.deployArmyInMaps)}
                  className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    progress.deployArmyInMaps
                      ? 'bg-[#1c382c] border-[#3b9e6d] text-[#a6e3c2]'
                      : 'bg-[#171b24] border-[#343b4a] text-[#9a9284]'
                  }`}
                >
                  {progress.deployArmyInMaps ? 'Deployed' : 'Standby'}
                </button>
              </div>
            </div>

            {/* Primary Launch CTA */}
            <div className="pt-4 mt-4 border-t border-[#262c38]">
              {selected.unlocked ? (
                <button
                  type="button"
                  onClick={() => onLaunchNode(selected.id)}
                  className="w-full py-3 px-4 bg-[#d99b38] hover:bg-[#e6aa47] text-[#111318] font-display font-bold text-sm tracking-wider uppercase rounded flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>Launch Siege · Tier {effectiveTier}</span>
                </button>
              ) : (
                <div className="w-full py-3 px-4 bg-[#191d26] border border-[#2d3442] text-[#848a96] text-xs font-medium rounded flex items-center justify-center gap-2">
                  <Lock className="w-4 h-4" />
                  <span>Clear an adjacent Atlas node to unlock</span>
                </div>
              )}
              {selected.cleared && (
                <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#5ec492]">
                  <Check className="w-3.5 h-3.5" />
                  <span>Node Conquered · Replayable for Faction Influence &amp; Loot</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
