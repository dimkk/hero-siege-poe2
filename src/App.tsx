import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasModal } from './components/AtlasModal';
import { FactionArmyModal } from './components/FactionArmyModal';
import { GameHud } from './components/GameHud';
import { InventoryModal } from './components/InventoryModal';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { soundEngine } from './game/audio';
import { createInitialAtlasNodes, FACTIONS } from './game/data';
import { SiegeGameEngine } from './game/engine';
import { WorldNetClient } from './game/net';
import {
  computeHeroStats,
  createInitialProgress,
  grantExperience,
  recruitArmyUnit,
  resolveAtlasConquest,
  rollWaystone,
} from './game/rules';
import {
  ActiveModal,
  ArmyUnitType,
  AtlasNode,
  ChatMessage,
  FactionId,
  GamePhase,
  GearItem,
  HeroClassId,
  HeroProgress,
  HudSnapshot,
  RemotePlayer,
  RunSummary,
  ServerAtlasInfluence,
} from './game/types';

const STORAGE_KEY = 'ironbound_siege_save_v1';

interface SavedBundle {
  progress: HeroProgress;
  atlasUnlocked: string[];
  atlasCleared: string[];
}

function loadSavedBundle(): SavedBundle | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedBundle;
    if (!parsed?.progress?.heroClass || !parsed?.progress?.faction) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createDefaultHud(): HudSnapshot {
  return {
    hp: 220,
    maxHp: 220,
    ghostHp: 220,
    mana: 100,
    maxMana: 100,
    wave: 1,
    maxWaves: 3,
    enemiesRemaining: 0,
    alliesAlive: 0,
    alliesTotal: 0,
    boss: null,
    cooldowns: { Q: 0, E: 0, R: 0, dash: 0, rally: 0, potion: 0 },
    maxCooldowns: { Q: 4.5, E: 8.0, R: 11.0, dash: 2.2, rally: 12.0, potion: 2.5 },
    activeShrine: null,
    nodeName: 'Ashen Gate Outpost',
    nodeTier: 1,
    elapsedSeconds: 0,
    bannerMessage: null,
  };
}

export default function App() {
  const initialSaved = useMemo(() => loadSavedBundle(), []);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [hasSaved, setHasSaved] = useState<boolean>(Boolean(initialSaved));

  const [progress, setProgress] = useState<HeroProgress>(() =>
    initialSaved
      ? initialSaved.progress
      : createInitialProgress('Aldric', 'paladin', 'iron_legion')
  );

  const [atlasNodes, setAtlasNodes] = useState<AtlasNode[]>(() => {
    const base = createInitialAtlasNodes();
    if (!initialSaved) return base;
    const unlockedSet = new Set(initialSaved.atlasUnlocked ?? []);
    const clearedSet = new Set(initialSaved.atlasCleared ?? []);
    return base.map((n) => ({
      ...n,
      unlocked: n.unlocked || unlockedSet.has(n.id),
      cleared: n.cleared || clearedSet.has(n.id),
    }));
  });

  const [hud, setHud] = useState<HudSnapshot>(() => createDefaultHud());
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [muted, setMuted] = useState<boolean>(false);

  // Live Multiplayer State
  const [connected, setConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'local-welcome',
      sender: 'War Herald',
      faction: 'system',
      channel: 'war',
      text: 'Deploy your Faction Army and clear Atlas nodes to shift realm territory control.',
      timestamp: Date.now(),
    },
  ]);

  const stats = useMemo(() => computeHeroStats(progress), [progress]);

  // Refs for decoupled 60Hz canvas engine & WebSocket
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SiegeGameEngine | null>(null);
  const netRef = useRef<WorldNetClient | null>(null);
  const remotePlayersRef = useRef<Map<string, RemotePlayer>>(new Map());
  const progressRef = useRef(progress);
  const statsRef = useRef(stats);
  const atlasRef = useRef(atlasNodes);
  const phaseRef = useRef(phase);
  const modalRef = useRef(activeModal);

  progressRef.current = progress;
  statsRef.current = stats;
  atlasRef.current = atlasNodes;
  phaseRef.current = phase;
  modalRef.current = activeModal;

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Persist save bundle on key progress changes
  useEffect(() => {
    if (phase === 'title' && !hasSaved) return;
    try {
      const bundle: SavedBundle = {
        progress,
        atlasUnlocked: atlasNodes.filter((n) => n.unlocked).map((n) => n.id),
        atlasCleared: atlasNodes.filter((n) => n.cleared).map((n) => n.id),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
      setHasSaved(true);
    } catch {
      // Ignore storage quota errors
    }
  }, [progress, atlasNodes, phase, hasSaved]);

  // Sync updated hero stats into running engine without resetting arena
  useEffect(() => {
    if (engineRef.current && phase !== 'title') {
      engineRef.current.updateHeroStats(progress, stats);
    }
  }, [progress, stats, phase]);

  // Pause engine whenever paused, gameover, title, or an overlay modal is open
  useEffect(() => {
    const shouldPause = phase !== 'playing' || activeModal !== 'none';
    engineRef.current?.setPaused(shouldPause);
  }, [phase, activeModal]);

  const syncRemoteListToEngine = useCallback(() => {
    const list = Array.from(remotePlayersRef.current.values());
    engineRef.current?.setRemotePlayers(list);
    setOnlineCount(list.length + 1);
  }, []);

  const mergeServerAtlas = useCallback((updates: ServerAtlasInfluence[]) => {
    const map = new Map(updates.map((u) => [u.nodeId, u]));
    setAtlasNodes((prev) =>
      prev.map((n) => {
        const u = map.get(n.id);
        if (!u) return n;
        return {
          ...n,
          controllingFaction: u.controllingFaction,
          influence: u.influence,
        };
      })
    );
  }, []);

  // Mount Canvas Engine & WebSocket Client ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new SiegeGameEngine(canvas, {
      onHudUpdate: (snap) => setHud(snap),
      onLootCollected: (ev) => {
        setProgress((prev) => {
          let next = { ...prev };
          if (ev.gold) next.gold += ev.gold;
          if (ev.iron) next.iron += ev.iron;
          if (ev.kill) next.totalKills += 1;
          if (ev.item) {
            next.inventory = [ev.item, ...next.inventory].slice(0, 32);
          }
          if (ev.waystone) {
            next.waystones = [ev.waystone, ...next.waystones].slice(0, 18);
          }
          if (ev.xp) {
            const leveled = grantExperience(next, ev.xp);
            next = leveled.nextProgress;
            if (leveled.leveledUp) {
              soundEngine.playLevelUp();
            }
          }
          return next;
        });
      },
      onUsePotion: () => {
        if (progressRef.current.potions <= 0) return false;
        setProgress((prev) => ({ ...prev, potions: Math.max(0, prev.potions - 1) }));
        return true;
      },
      onRunEnd: (summary) => {
        setRunSummary(summary);
        setPhase('gameover');
        setProgress((prev) => ({
          ...prev,
          factionFavor: prev.factionFavor + summary.favorEarned,
          potions: prev.maxPotions,
          mapsCleared: summary.victory ? prev.mapsCleared + 1 : prev.mapsCleared,
        }));
        if (summary.victory) {
          setAtlasNodes((prev) =>
            resolveAtlasConquest(prev, summary.nodeId, progressRef.current.faction, summary.influenceGained)
          );
          netRef.current?.sendConquest(
            summary.nodeId,
            progressRef.current.faction,
            summary.influenceGained,
            summary.nodeName
          );
        }
      },
      onPlayerSync: (pos) => {
        netRef.current?.sendMove({
          ...pos,
          level: progressRef.current.level,
          faction: progressRef.current.faction,
          heroClass: progressRef.current.heroClass,
          name: progressRef.current.heroName,
        });
      },
      onCastFx: (fx) => {
        netRef.current?.sendFx(fx);
      },
    });
    engineRef.current = engine;

    const net = new WorldNetClient({
      onInit: (payload) => {
        remotePlayersRef.current.clear();
        for (const p of payload.players) {
          remotePlayersRef.current.set(p.id, { ...p, targetX: p.x, targetY: p.y });
        }
        syncRemoteListToEngine();
        if (payload.chat.length > 0) setChatMessages(payload.chat);
        if (payload.atlas.length > 0) mergeServerAtlas(payload.atlas);
      },
      onPlayerJoin: (p) => {
        if (!remotePlayersRef.current.has(p.id)) {
          remotePlayersRef.current.set(p.id, { ...p, targetX: p.x, targetY: p.y });
          syncRemoteListToEngine();
        }
      },
      onPlayerMove: (p) => {
        const existing = remotePlayersRef.current.get(p.id);
        if (existing) {
          existing.nodeId = p.nodeId;
          existing.targetX = p.x;
          existing.targetY = p.y;
          existing.hp = p.hp;
          existing.maxHp = p.maxHp;
          existing.facing = p.facing;
          existing.level = p.level;
          existing.faction = p.faction;
          existing.heroClass = p.heroClass;
          existing.name = p.name;
        } else {
          remotePlayersRef.current.set(p.id, {
            ...p,
            targetX: p.x,
            targetY: p.y,
          });
          syncRemoteListToEngine();
        }
      },
      onPlayerLeave: (id) => {
        if (remotePlayersRef.current.delete(id)) {
          syncRemoteListToEngine();
        }
      },
      onChat: (msg) => {
        setChatMessages((prev) => {
          if (prev.some((x) => x.id === msg.id)) return prev;
          return [...prev.slice(-39), msg];
        });
      },
      onAtlasUpdate: (nodes) => mergeServerAtlas(nodes),
      onRemoteFx: (fx) => {
        if (fx.nodeId === progressRef.current.activeNodeId) {
          engineRef.current?.pushRemoteFx(fx.x, fx.y, fx.color, fx.radius);
        }
      },
      onConnectionChange: (isConn) => setConnected(isConn),
    });
    netRef.current = net;

    return () => {
      engine.destroy();
      net.disconnect();
      engineRef.current = null;
      netRef.current = null;
    };
  }, [syncRemoteListToEngine, mergeServerAtlas]);

  // Attach minimap canvas whenever playing HUD mounts
  useEffect(() => {
    if (phase !== 'title') {
      engineRef.current?.setMinimapCanvas(minimapRef.current);
    }
  }, [phase]);

  const launchMap = useCallback((nodeId: string, customProgress?: HeroProgress) => {
    const curProg = customProgress ?? progressRef.current;
    const node = atlasRef.current.find((n) => n.id === nodeId) ?? atlasRef.current[0];
    const waystone = curProg.waystones.find((w) => w.id === curProg.activeWaystoneId) ?? null;

    const refreshed: HeroProgress = {
      ...curProg,
      activeNodeId: node.id,
      potions: curProg.maxPotions,
    };
    const computed = computeHeroStats(refreshed);

    setProgress(refreshed);
    setRunSummary(null);
    setActiveModal('none');
    setPhase('playing');
    document.body.dataset.state = 'playing';

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    netRef.current?.connect({
      name: refreshed.heroName,
      heroClass: refreshed.heroClass,
      faction: refreshed.faction,
      nodeId: node.id,
      level: refreshed.level,
    });

    engineRef.current?.startSession(refreshed, computed, node, atlasRef.current, waystone);
    canvasRef.current?.focus();
  }, []);

  // Support ?autostart=1 for immediate gameplay entry
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      launchMap(progressRef.current.activeNodeId);
    }
  }, [launchMap]);

  // Global Hotkeys (Escape/P Pause, Tab Atlas, F Armies, I Gear, M Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (phaseRef.current === 'title') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (modalRef.current !== 'none') {
          setActiveModal('none');
        } else if (phaseRef.current === 'playing') {
          setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          setPhase('playing');
        }
        return;
      }

      if (e.code === 'KeyP' && modalRef.current === 'none') {
        e.preventDefault();
        if (phaseRef.current === 'playing') setPhase('paused');
        else if (phaseRef.current === 'paused') setPhase('playing');
        return;
      }

      if (e.code === 'Tab' && phaseRef.current !== 'gameover') {
        e.preventDefault();
        setPhase('playing');
        setActiveModal((m) => (m === 'atlas' ? 'none' : 'atlas'));
        return;
      }

      if (e.code === 'KeyF' && phaseRef.current === 'playing') {
        e.preventDefault();
        setActiveModal((m) => (m === 'factions' ? 'none' : 'factions'));
        return;
      }

      if ((e.code === 'KeyI' || e.code === 'KeyC') && phaseRef.current === 'playing') {
        e.preventDefault();
        setActiveModal((m) => (m === 'inventory' ? 'none' : 'inventory'));
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        const nextMuted = soundEngine.toggleMute();
        setMuted(nextMuted);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // --- User Actions ---
  const handleStartFromTitle = useCallback(() => {
    launchMap(progressRef.current.activeNodeId);
  }, [launchMap]);

  const handleResetSave = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    const fresh = createInitialProgress(
      progressRef.current.heroName,
      progressRef.current.heroClass,
      progressRef.current.faction
    );
    setProgress(fresh);
    setAtlasNodes(createInitialAtlasNodes());
    setHasSaved(false);
  }, []);

  const handleSelectClassOnTitle = useCallback((heroClass: HeroClassId) => {
    setProgress((prev) => {
      if (hasSaved) return { ...prev, heroClass };
      return createInitialProgress(prev.heroName, heroClass, prev.faction);
    });
  }, [hasSaved]);

  const handleSelectFaction = useCallback((faction: FactionId) => {
    setProgress((prev) => ({ ...prev, faction }));
  }, []);

  const handleRecruitUnit = useCallback((unitType: ArmyUnitType) => {
    setProgress((prev) => {
      const res = recruitArmyUnit(prev, unitType);
      if (res.ok) {
        soundEngine.playLoot(false);
        engineRef.current?.reinforceUnitOnField(unitType);
        return res.nextProgress;
      }
      return prev;
    });
  }, []);

  const handleUnlockPerk = useCallback((perkId: string) => {
    setProgress((prev) => {
      const fac = FACTIONS[prev.faction];
      const perk = fac.perks.find((p) => p.id === perkId);
      if (!perk || prev.unlockedPerks.includes(perkId) || prev.factionFavor < perk.costFavor) {
        return prev;
      }
      soundEngine.playLevelUp();
      return {
        ...prev,
        factionFavor: prev.factionFavor - perk.costFavor,
        unlockedPerks: [...prev.unlockedPerks, perkId],
      };
    });
  }, []);

  const handleEquipItem = useCallback((item: GearItem) => {
    setProgress((prev) => {
      const prevEquipped = prev.equipped[item.slot];
      const remaining = prev.inventory.filter((x) => x.id !== item.id);
      if (prevEquipped) remaining.unshift(prevEquipped);
      soundEngine.playLoot(false);
      return {
        ...prev,
        equipped: {
          ...prev.equipped,
          [item.slot]: item,
        },
        inventory: remaining,
      };
    });
  }, []);

  const handleSalvageItem = useCallback((itemId: string) => {
    setProgress((prev) => {
      const item = prev.inventory.find((x) => x.id === itemId);
      if (!item) return prev;
      soundEngine.playLoot(false);
      return {
        ...prev,
        gold: prev.gold + item.salvageGold,
        iron: prev.iron + item.salvageIron,
        inventory: prev.inventory.filter((x) => x.id !== itemId),
      };
    });
  }, []);

  const handleUpgradeTalent = useCallback((talentId: string) => {
    setProgress((prev) => {
      if (prev.skillPoints <= 0) return prev;
      const cur = prev.talents[talentId] ?? 0;
      if (cur >= 5) return prev;
      soundEngine.playLevelUp();
      return {
        ...prev,
        skillPoints: prev.skillPoints - 1,
        talents: {
          ...prev.talents,
          [talentId]: cur + 1,
        },
      };
    });
  }, []);

  const handleForgeWaystone = useCallback((tier: number) => {
    const cost = 75 + tier * 20;
    setProgress((prev) => {
      if (prev.gold < cost) return prev;
      const ws = rollWaystone(tier);
      soundEngine.playLoot(true);
      return {
        ...prev,
        gold: prev.gold - cost,
        waystones: [ws, ...prev.waystones].slice(0, 18),
        activeWaystoneId: ws.id,
      };
    });
  }, []);

  const handleSendChat = useCallback((text: string) => {
    if (connected && netRef.current) {
      netRef.current.sendChat(text, 'world');
    } else {
      setChatMessages((prev) => [
        ...prev.slice(-39),
        {
          id: `local-${Date.now()}`,
          sender: progressRef.current.heroName,
          faction: progressRef.current.faction,
          channel: 'world',
          text,
          timestamp: Date.now(),
        },
      ]);
    }
  }, [connected]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0c0e12]">
      {/* Isolated Full-Viewport 2D Siege Canvas (Mounted Once) */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          data-testid="siege-canvas"
          tabIndex={0}
          className="block w-full h-full outline-none cursor-crosshair"
        />
      </div>

      {/* Title Screen */}
      {phase === 'title' && (
        <div className="absolute inset-0 z-30">
          <TitleScreen
            heroName={progress.heroName}
            heroClass={progress.heroClass}
            faction={progress.faction}
            hasSavedProgress={hasSaved}
            onHeroNameChange={(heroName) => setProgress((p) => ({ ...p, heroName }))}
            onSelectClass={handleSelectClassOnTitle}
            onSelectFaction={handleSelectFaction}
            onStart={handleStartFromTitle}
            onResetSave={handleResetSave}
          />
        </div>
      )}

      {/* Active Gameplay HUD */}
      {phase !== 'title' && (
        <GameHud
          progress={progress}
          hud={hud}
          muted={muted}
          onlineCount={onlineCount}
          connected={connected}
          chatMessages={chatMessages}
          minimapRef={minimapRef}
          onOpenAtlas={() => {
            setPhase('playing');
            setActiveModal('atlas');
          }}
          onOpenFactions={() => {
            setPhase('playing');
            setActiveModal('factions');
          }}
          onOpenInventory={() => {
            setPhase('playing');
            setActiveModal('inventory');
          }}
          onToggleMute={() => setMuted(soundEngine.toggleMute())}
          onPause={() => {
            setActiveModal('none');
            setPhase((p) => (p === 'paused' ? 'playing' : 'paused'));
          }}
          onTriggerSkill={(key) => engineRef.current?.triggerSkillFromUi(key)}
          onSendChat={handleSendChat}
        />
      )}

      {/* Atlas of Worlds Modal (PoE 2 Endgame) */}
      {phase !== 'title' && activeModal === 'atlas' && (
        <AtlasModal
          nodes={atlasNodes}
          progress={progress}
          onSelectWaystone={(id) => setProgress((p) => ({ ...p, activeWaystoneId: id }))}
          onToggleDeployArmy={(deploy) => setProgress((p) => ({ ...p, deployArmyInMaps: deploy }))}
          onForgeWaystone={handleForgeWaystone}
          onLaunchNode={(nodeId) => launchMap(nodeId)}
          onClose={() => setActiveModal('none')}
        />
      )}

      {/* Armies & Factions Command Modal */}
      {phase !== 'title' && activeModal === 'factions' && (
        <FactionArmyModal
          progress={progress}
          atlasNodes={atlasNodes}
          onSwitchFaction={handleSelectFaction}
          onRecruitUnit={handleRecruitUnit}
          onUnlockPerk={handleUnlockPerk}
          onClose={() => setActiveModal('none')}
        />
      )}

      {/* Gear, Loot & Mastery Talents Modal */}
      {phase !== 'title' && activeModal === 'inventory' && (
        <InventoryModal
          progress={progress}
          stats={stats}
          onEquipItem={handleEquipItem}
          onSalvageItem={handleSalvageItem}
          onUpgradeTalent={handleUpgradeTalent}
          onClose={() => setActiveModal('none')}
        />
      )}

      {/* Pause / Victory / Defeat Status Modals */}
      {phase === 'paused' && activeModal === 'none' && (
        <StatusModal
          mode="paused"
          summary={null}
          onResume={() => setPhase('playing')}
          onRestart={() => launchMap(progress.activeNodeId)}
          onOpenAtlas={() => {
            setPhase('playing');
            setActiveModal('atlas');
          }}
          onReturnTitle={() => {
            setActiveModal('none');
            setPhase('title');
          }}
        />
      )}

      {phase === 'gameover' && activeModal === 'none' && runSummary && (
        <StatusModal
          mode={runSummary.victory ? 'victory' : 'defeat'}
          summary={runSummary}
          onRestart={() => launchMap(progress.activeNodeId)}
          onOpenAtlas={() => {
            setPhase('playing');
            setActiveModal('atlas');
          }}
          onReturnTitle={() => {
            setActiveModal('none');
            setPhase('title');
          }}
        />
      )}
    </div>
  );
}
