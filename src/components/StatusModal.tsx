import React from 'react';
import { RunSummary } from '../game/types';

interface StatusModalProps {
  mode: 'paused' | 'victory' | 'defeat';
  summary: RunSummary | null;
  onResume?: () => void;
  onRestart: () => void;
  onOpenAtlas: () => void;
  onReturnTitle: () => void;
}

export function StatusModal({
  mode,
  summary,
  onResume,
  onRestart,
  onOpenAtlas,
  onReturnTitle,
}: StatusModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'paused' ? 'Game Paused' : mode === 'victory' ? 'Siege Victory' : 'Hero Fallen'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-[460px] bg-[#141720] border border-[#3d4557] rounded-md p-6 shadow-2xl text-center space-y-5">
        {mode === 'paused' && (
          <>
            <div>
              <h2 className="font-display text-2xl font-bold text-[#f2eadc]">Siege Paused</h2>
              <p className="text-xs text-[#9a9284] mt-1">
                Resume combat, open the Atlas warboard, or restart the current siege
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-2.5 px-4 bg-[#d99b38] hover:bg-[#e5aa46] text-[#111318] font-display font-bold text-sm tracking-wider uppercase rounded cursor-pointer"
              >
                Resume Siege
              </button>
              <button
                type="button"
                onClick={onOpenAtlas}
                className="w-full py-2.5 px-4 bg-[#1c212c] hover:bg-[#262c3a] border border-[#3a4152] text-[#f2eadc] text-xs font-semibold rounded cursor-pointer"
              >
                Open Atlas of Worlds
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 px-4 bg-[#1c212c] hover:bg-[#262c3a] border border-[#3a4152] text-[#c2b8a8] text-xs font-medium rounded cursor-pointer"
              >
                Restart Siege
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full py-2 px-4 text-xs text-[#9a9284] hover:text-[#f2eadc] cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </>
        )}

        {mode === 'victory' && summary && (
          <>
            <div>
              <div className="text-xs font-mono-num text-[#5ec492]">
                {summary.nodeName} · Tier {summary.nodeTier}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#f2c96b] mt-1">
                Territory Conquered
              </h2>
              <p className="text-xs text-[#b5aa98] mt-1">
                +{summary.influenceGained}% Faction Influence · +{summary.favorEarned} Faction Favor
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 bg-[#10131a] border border-[#262c38] rounded">
                <div className="text-[11px] text-[#9a9284]">Clear Time</div>
                <div className="font-mono-num text-base font-bold text-[#f2eadc] mt-0.5">
                  {summary.clearTimeSeconds}s
                </div>
              </div>
              <div className="p-3 bg-[#10131a] border border-[#262c38] rounded">
                <div className="text-[11px] text-[#9a9284]">Foes Slain</div>
                <div className="font-mono-num text-base font-bold text-[#f2eadc] mt-0.5">
                  {summary.enemiesSlain}
                </div>
              </div>
              <div className="p-3 bg-[#10131a] border border-[#262c38] rounded">
                <div className="text-[11px] text-[#9a9284]">Loot Drops</div>
                <div className="font-mono-num text-base font-bold text-[#d99b38] mt-0.5">
                  {summary.lootDropped}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                data-start="true"
                onClick={onOpenAtlas}
                className="flex-1 py-2.5 px-4 bg-[#d99b38] hover:bg-[#e5aa46] text-[#111318] font-display font-bold text-xs tracking-wider uppercase rounded cursor-pointer"
              >
                Next Atlas Map
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="py-2.5 px-4 bg-[#1c212c] hover:bg-[#262c3a] border border-[#3a4152] text-[#f2eadc] text-xs font-semibold rounded cursor-pointer"
              >
                Run Again
              </button>
            </div>
          </>
        )}

        {mode === 'defeat' && summary && (
          <>
            <div>
              <div className="text-xs font-mono-num text-[#e87c82]">
                {summary.nodeName} · Tier {summary.nodeTier}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#e04856] mt-1">
                Siege Failed
              </h2>
              <p className="text-xs text-[#b5aa98] mt-1">
                Your gear, gold, and recruited troops remain safe at the garrison
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 bg-[#10131a] border border-[#262c38] rounded">
                <div className="text-[11px] text-[#9a9284]">Waves</div>
                <div className="font-mono-num text-base font-bold text-[#f2eadc] mt-0.5">
                  {summary.wavesCleared}/{summary.totalWaves}
                </div>
              </div>
              <div className="p-3 bg-[#10131a] border border-[#262c38] rounded">
                <div className="text-[11px] text-[#9a9284]">Foes Slain</div>
                <div className="font-mono-num text-base font-bold text-[#f2eadc] mt-0.5">
                  {summary.enemiesSlain}
                </div>
              </div>
              <div className="p-3 bg-[#10131a] border border-[#262c38] rounded">
                <div className="text-[11px] text-[#9a9284]">Boss Left</div>
                <div className="font-mono-num text-base font-bold text-[#e87c82] mt-0.5">
                  {summary.bossHpRemainingPct > 0 ? `${summary.bossHpRemainingPct}%` : '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="flex-1 py-2.5 px-4 bg-[#d99b38] hover:bg-[#e5aa46] text-[#111318] font-display font-bold text-xs tracking-wider uppercase rounded cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={onOpenAtlas}
                className="py-2.5 px-4 bg-[#1c212c] hover:bg-[#262c3a] border border-[#3a4152] text-[#f2eadc] text-xs font-semibold rounded cursor-pointer"
              >
                Open Atlas
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
