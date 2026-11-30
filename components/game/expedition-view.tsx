'use client'

import type { CSSProperties, MouseEvent } from 'react'
import { Axe, ChevronRight, Flame, Heart, Shield, Skull, Sparkles, Swords, Zap } from 'lucide-react'

const encounterEnemies = [
  { name: 'Cinderbound', epithet: 'HOLLOW WRETCH', className: 'enemy-wretch', left: 34, top: 50 },
  { name: 'Gloam Guard', epithet: 'OATHLESS SENTINEL', className: 'enemy-guard', left: 68, top: 42 },
  { name: 'The Ash Herald', epithet: 'WAR-FORGED ELITE', className: 'enemy-herald', left: 53, top: 61 },
]

type Point = { x: number; y: number }

type ExpeditionViewProps = {
  region: string
  heroName: string
  inEncounter: boolean
  runComplete: boolean
  kills: number
  targetIndex: number
  enemyHealth: number
  heroPosition: Point
  messages: string[]
  toast: string | null
  mana: number
  onLaunch: () => void
  onAttack: () => void
  onNova: () => void
  onWard: () => void
  onMove: (point: Point) => void
  onExtract: () => void
}

export function ExpeditionView({
  region,
  heroName,
  inEncounter,
  runComplete,
  kills,
  targetIndex,
  enemyHealth,
  heroPosition,
  messages,
  toast,
  mana,
  onLaunch,
  onAttack,
  onNova,
  onWard,
  onMove,
  onExtract,
}: ExpeditionViewProps) {
  const enemy = encounterEnemies[targetIndex] ?? encounterEnemies[0]
  const heroStyle: CSSProperties = { left: `${heroPosition.x}%`, top: `${heroPosition.y}%` }

  function moveOnScene(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button, .hero-sprite, .scene-hud')) return
    const bounds = event.currentTarget.getBoundingClientRect()
    onMove({
      x: Math.min(91, Math.max(9, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.min(82, Math.max(28, ((event.clientY - bounds.top) / bounds.height) * 100)),
    })
  }

  return (
    <section className="expedition-screen" aria-label="Expedition combat">
      <div className="expedition-toolbar">
        <div className="expedition-location">
          <span className="chapter-mark">ACT I <span>—</span> THE BLACK MARCH</span>
          <h1>{region}</h1>
        </div>
        <div className="expedition-meta">
          <span className="difficulty-tag"><Flame aria-hidden="true" /> CALAMITY I</span>
          <span className="party-tag"><UsersMini /> SOLO EXPEDITION</span>
        </div>
      </div>

      <div className="arena-frame">
        <div className="arena-scene" onClick={moveOnScene}>
          <div className="scene-vignette" />
          <div className="scene-hud scene-hud-left">
            <span className="scene-live"><i /> LIVE ENCOUNTER</span>
            <span className="scene-area">ASHEN REACH <b>·</b> DEPTH 04</span>
          </div>
          <div className="scene-hud scene-hud-right">
            <div className="party-count"><UsersMini /> <span>1 / 4</span></div>
            <span className="ping-mark"><i /> REGION STABLE</span>
          </div>

          {inEncounter && !runComplete && (
            <button
              className={`enemy-marker ${enemy.className} ${enemyHealth > 0 ? '' : 'is-felled'}`}
              style={{ left: `${enemy.left}%`, top: `${enemy.top}%` }}
              type="button"
              aria-label={`Target ${enemy.name}, ${enemyHealth} health remaining`}
              onClick={onAttack}
            >
              <span className="enemy-rune"><Skull aria-hidden="true" /></span>
              <span className="enemy-caption">{enemy.epithet}</span>
              <span className="enemy-health-track"><i style={{ width: `${Math.max(0, enemyHealth) * 25}%` }} /></span>
              {enemyHealth > 0 && <span className="enemy-alert" />}
            </button>
          )}

          {inEncounter && (
            <div className="hero-sprite" style={heroStyle} role="img" aria-label={`${heroName}, the player character`}>
              <span className="hero-shadow" />
              <span className="hero-cape" />
              <span className="hero-body"><i /><b /></span>
              <span className="hero-head" />
              <span className="hero-blade" />
              <span className="hero-glow" />
            </div>
          )}

          {!inEncounter && (
            <div className="scene-intro">
              <span className="intro-overline"><Sparkles aria-hidden="true" /> THE MARCH IS NOT YET LOST</span>
              <h2>Walk into the ash.</h2>
              <p>Three threats stand between the ruin and the warfront.</p>
              <button className="primary-game-button" onClick={onLaunch} type="button">
                <Swords aria-hidden="true" /> ENTER THE RUIN <ChevronRight aria-hidden="true" />
              </button>
            </div>
          )}

          {runComplete && (
            <div className="clear-overlay" role="status">
              <div className="clear-seal"><Shield aria-hidden="true" /></div>
              <span className="chapter-mark">EXPEDITION COMPLETE</span>
              <h2>The road is clear.</h2>
              <p>Your strike reaches the war beyond these walls.</p>
              <div className="reward-row"><span>+36 XP</span><span>+120 CROWNS</span><span>+1 WAR TOKEN</span></div>
              <button className="primary-game-button" onClick={onExtract} type="button">
                RETURN TO CITADEL <ChevronRight aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="scene-toast" aria-live="polite">{toast}</div>
          {inEncounter && !runComplete && (
            <div className="battle-progress"><span>HOSTILES</span><b>{Math.max(0, 3 - kills)} REMAIN</b><i><em style={{ width: `${(kills / 3) * 100}%` }} /></i></div>
          )}
          <span className="scene-cursor-help"><span className="move-hint-desktop">CLICK GROUND TO MOVE <i>·</i> WASD</span><span className="move-hint-mobile">TAP GROUND TO MOVE</span></span>
        </div>

        <div className="arena-lower">
          <div className="encounter-log" aria-live="polite" aria-label="Encounter log">
            {messages.slice(-3).map((message, index) => <p key={`${message}-${index}`}>{message}</p>)}
          </div>
          <div className="hotbar" aria-label="Combat abilities">
            <button className="skill-key skill-basic" disabled={!inEncounter || runComplete} onClick={onAttack} type="button" aria-label="Cinder Cut basic attack, Space">
              <span className="keycap">SPACE</span><span className="skill-icon"><Axe aria-hidden="true" /></span><span className="skill-label">CINDER CUT</span>
            </button>
            <button className="skill-key" disabled={!inEncounter || runComplete || mana < 28} onClick={onNova} type="button" aria-label="Ashen Wave, Q, costs 28 mana">
              <span className="keycap">Q</span><span className="skill-icon violet"><Zap aria-hidden="true" /></span><span className="skill-label">ASHEN WAVE</span>
            </button>
            <button className="skill-key" disabled={!inEncounter || runComplete || mana < 20} onClick={onWard} type="button" aria-label="Iron Vow, E, costs 20 mana">
              <span className="keycap">E</span><span className="skill-icon gold"><Shield aria-hidden="true" /></span><span className="skill-label">IRON VOW</span>
            </button>
          </div>
          <div className="battle-resource"><span>RESERVE</span><b>{mana}<small> / 100</small></b><i><em style={{ width: `${mana}%` }} /></i><span className="resource-label"><Heart aria-hidden="true" /> 100%</span></div>
        </div>
      </div>
    </section>
  )
}

function UsersMini() {
  return <span className="users-mini" aria-hidden="true"><i /><i /><i /></span>
}
