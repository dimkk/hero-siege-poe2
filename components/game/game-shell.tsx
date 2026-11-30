'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, BookOpen, ChevronDown, Flame, LogOut, Map, Shield, Swords, Users, Zap } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { chooseFaction, deployArmy, reportExpeditionClear } from '@/app/actions/game'
import { defaultGuestProfile, defaultWarFronts, factions, territories } from '@/lib/game-data'
import type { FactionId, GamePageData, GameProfile, GameView, TerritoryId, WarFront } from '@/lib/game-types'
import { ExpeditionView } from './expedition-view'
import { ArmyView, AtlasView, RelicView, WarView, WorldRail } from './world-views'

const navItems: Array<{ id: GameView; label: string; icon: typeof Flame }> = [
  { id: 'expedition', label: 'Expedition', icon: Swords },
  { id: 'atlas', label: 'Atlas', icon: Map },
  { id: 'war', label: 'Warfront', icon: Shield },
  { id: 'armies', label: 'Armies', icon: Users },
  { id: 'relics', label: 'Relics', icon: BookOpen },
]

const initialMessages = ['The wind carries a warning from the old road.', 'Three hostiles remain in the lower court.']

export function GameShell({ initialData }: { initialData: GamePageData }) {
  const router = useRouter()
  const [profile, setProfile] = useState<GameProfile>(initialData.profile)
  const [fronts, setFronts] = useState<WarFront[]>(initialData.fronts.length ? initialData.fronts : defaultWarFronts)
  const [authenticated, setAuthenticated] = useState(initialData.authenticated)
  const [accountName, setAccountName] = useState(initialData.account?.name ?? '')
  const [view, setView] = useState<GameView>('expedition')
  const [regionId, setRegionId] = useState<TerritoryId>('blackmere')
  const [inEncounter, setInEncounter] = useState(false)
  const [runComplete, setRunComplete] = useState(false)
  const [kills, setKills] = useState(0)
  const [targetIndex, setTargetIndex] = useState(0)
  const [enemyHealth, setEnemyHealth] = useState(4)
  const [heroPosition, setHeroPosition] = useState({ x: 52, y: 65 })
  const [mana, setMana] = useState(100)
  const [ward, setWard] = useState(false)
  const [messages, setMessages] = useState(initialMessages)
  const [toast, setToast] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const region = territories.find((entry) => entry.id === regionId)?.name ?? territories[0].name

  const pushMessage = useCallback((message: string) => {
    setMessages((current) => [...current.slice(-3), message])
  }, [])

  const showToast = useCallback((message: string) => {
    setToast(message)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(null), 2500)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const startEncounter = useCallback(() => {
    setInEncounter(true)
    setRunComplete(false)
    setKills(0)
    setTargetIndex(0)
    setEnemyHealth(4)
    setMana(100)
    setMessages(['The old gate gives way.', 'The host has found you. Hold the court.'])
    showToast('The host is upon you.')
  }, [showToast])

  const completeRun = useCallback(async () => {
    setRunComplete(true)
    pushMessage('The lower court is clear. The war council has been notified.')
    if (authenticated) {
      setIsSaving(true)
      try {
        const updated = await reportExpeditionClear()
        if (updated) {
          setProfile(updated)
          showToast('Expedition recorded. Your war council cache is updated.')
        }
      } catch {
        showToast('The clear could not sync. Your campaign is still playable.')
      } finally {
        setIsSaving(false)
      }
    } else {
      setProfile((current) => ({
        ...current,
        experience: Math.min(100, current.experience + 36),
        gold: current.gold + 120,
        warTokens: current.warTokens + 1,
        influence: current.influence + 5,
      }))
      showToast('Guest clear recorded for this session. Sign in to keep it.')
    }
  }, [authenticated, pushMessage, showToast])

  const attack = useCallback((damage = 1) => {
    if (!inEncounter || runComplete || enemyHealth <= 0) return
    const remaining = Math.max(0, enemyHealth - damage)
    setEnemyHealth(remaining)
    if (remaining > 0) {
      pushMessage(`Cinder Cut strikes for ${damage * 34} damage.`)
      return
    }

    const nextKills = kills + 1
    setKills(nextKills)
    pushMessage(nextKills === 3 ? 'The Ash Herald falls. The road is yours.' : 'Hostile felled. The warfront is one step closer.')
    if (nextKills >= 3) {
      void completeRun()
      return
    }
    setTargetIndex(nextKills)
    setEnemyHealth(4 + nextKills)
  }, [completeRun, enemyHealth, inEncounter, kills, pushMessage, runComplete])

  const castNova = useCallback(() => {
    if (mana < 28 || !inEncounter || runComplete) return
    setMana((current) => Math.max(0, current - 28))
    pushMessage('Ashen Wave tears through the court.')
    attack(2)
  }, [attack, inEncounter, mana, pushMessage, runComplete])

  const castWard = useCallback(() => {
    if (mana < 20 || !inEncounter || runComplete) return
    setMana((current) => Math.max(0, current - 20))
    setWard(true)
    window.setTimeout(() => setWard(false), 1600)
    pushMessage('Iron Vow hardens your guard.')
    showToast('Iron Vow · ward raised')
  }, [inEncounter, mana, pushMessage, runComplete, showToast])

  const moveHero = useCallback((point: { x: number; y: number }) => {
    setHeroPosition({
      x: Math.min(92, Math.max(8, point.x)),
      y: Math.min(82, Math.max(30, point.y)),
    })
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')) return
      const key = event.key.toLowerCase()
      if (event.code === 'Space') {
        event.preventDefault()
        attack()
      } else if (key === 'q') {
        castNova()
      } else if (key === 'e') {
        castWard()
      } else if (['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(key)) {
        event.preventDefault()
        const delta = event.shiftKey ? 8 : 4
        setHeroPosition((current) => ({
          x: Math.min(92, Math.max(8, current.x + (key === 'a' || key === 'arrowleft' ? -delta : key === 'd' || key === 'arrowright' ? delta : 0))),
          y: Math.min(82, Math.max(30, current.y + (key === 'w' || key === 'arrowup' ? -delta : key === 's' || key === 'arrowdown' ? delta : 0))),
        }))
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [attack, castNova, castWard])

  async function enlist(faction: FactionId) {
    setProfile((current) => ({ ...current, faction }))
    if (!authenticated) {
      showToast('Banner chosen for this guest session.')
      return
    }
    try {
      const updated = await chooseFaction(faction)
      if (updated) setProfile(updated)
      showToast(`You have sworn to ${factions.find((item) => item.id === faction)?.name}.`)
    } catch {
      showToast('Your banner could not be saved. Try again shortly.')
    }
  }

  async function deploy(frontId: TerritoryId) {
    if (profile.warTokens < 1) {
      showToast('No War Tokens remain. Clear another expedition to earn one.')
      return
    }

    if (!authenticated) {
      setProfile((current) => ({ ...current, warTokens: current.warTokens - 1, armyMight: current.armyMight + 24, influence: current.influence + 8 }))
      setFronts((current) => current.map((front) => front.id !== frontId ? front : {
        ...front,
        sunwardInfluence: front.sunwardInfluence + (profile.faction === 'sunward' ? 8 : 0),
        veilInfluence: front.veilInfluence + (profile.faction === 'veil' ? 8 : 0),
      }))
      showToast('Guest deployment issued. Sign in to add it to the shared front.')
      return
    }

    try {
      const result = await deployArmy(frontId)
      if (result) {
        setProfile(result.profile)
        setFronts((current) => current.map((front) => front.id === result.front.id ? result.front : front))
        showToast(`${result.front.territory} reinforced. +8 ${profile.faction === 'sunward' ? 'Oath' : 'Veil'} influence.`)
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'The deployment could not be recorded.')
    }
  }

  async function signOut() {
    await authClient.signOut()
    setAuthenticated(false)
    setAccountName('')
    setProfile(defaultGuestProfile)
    setFronts(defaultWarFronts)
    setView('expedition')
    router.refresh()
  }

  function enterTerritory(frontId: TerritoryId) {
    setRegionId(frontId)
    setView('expedition')
    setInEncounter(false)
    setRunComplete(false)
  }

  function extract() {
    setView('atlas')
    setRunComplete(false)
    setInEncounter(false)
    setKills(0)
    setEnemyHealth(4)
  }

  const navTitle: Record<GameView, string> = {
    expedition: 'The Ashen Reach',
    atlas: 'The March',
    war: 'The War Council',
    armies: 'The Muster',
    relics: 'The Reliquary',
  }

  return (
    <div className="game-app">
      <header className="game-header">
        <Link className="game-brand" href="/" aria-label="Ashen Reach home">
          <span className="brand-emblem"><Flame aria-hidden="true" /></span>
          <span className="brand-type"><b>ASHEN</b><small>REACH</small></span>
        </Link>
        <div className="season-label"><span>SEASON 01</span><i /> THE BLACK MARCH</div>
        <nav className="game-nav" aria-label="Game areas">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button className={`nav-item ${view === item.id ? 'is-active' : ''}`} key={item.id} onClick={() => setView(item.id)} type="button" aria-label={item.label} aria-current={view === item.id ? 'page' : undefined}>
                <Icon aria-hidden="true" /><span>{item.label}</span>
              </button>
            )
          })}
        </nav>
        <div className="header-account">
          {authenticated ? (
            <>
              <span className="account-presence"><i /> CAMPAIGN SAVED</span>
              <div className="account-menu">
                <span className="account-monogram">{accountName.slice(0, 1).toUpperCase() || 'A'}</span>
                <span className="account-name">{accountName || profile.heroName}<small>LEVEL {profile.level}</small></span>
                <button className="signout-button" onClick={signOut} type="button" aria-label="Sign out"><LogOut aria-hidden="true" /></button>
              </div>
            </>
          ) : (
            <Link className="account-save-link" href="/sign-up" aria-label="Create an account to save your campaign"><span className="save-link-icon"><Zap aria-hidden="true" /></span><span>SAVE YOUR RUN<small>CREATE ACCOUNT</small></span><ArrowUpRight aria-hidden="true" /></Link>
          )}
        </div>
      </header>

      <main className="game-layout">
        <aside className="character-rail" aria-label="Character profile">
          <div className="character-heading"><span className="eyebrow">CHARACTER</span><button onClick={() => setView('relics')} type="button" aria-label="Open character loadout"><ChevronDown aria-hidden="true" /></button></div>
          <div className="character-card">
            <div className="character-art"><div className="character-art-orbit" /><span className="character-silhouette"><i /><b /><em /></span><span className="character-level">{profile.level}</span><span className="character-rank">VANGUARD</span></div>
            <div className="character-identity"><h1>{profile.heroName}</h1><span>{profile.heroClass}</span></div>
            <div className="character-xp"><div><span>RENOWN</span><b>{profile.experience}<small> / 100</small></b></div><i><em style={{ width: `${Math.min(100, profile.experience)}%` }} /></i></div>
            <div className="character-stats">
              <div className="character-stat"><span className="stat-icon stat-heart"><Flame aria-hidden="true" /></span><span><b>2,840</b><small>VITALITY</small></span><em>+12</em></div>
              <div className="character-stat"><span className="stat-icon stat-ward"><Shield aria-hidden="true" /></span><span><b>1,620</b><small>WARD</small></span><em>+8</em></div>
              <div className="character-stat"><span className="stat-icon stat-damage"><Swords aria-hidden="true" /></span><span><b>3,410</b><small>STRIKE</small></span><em>+18</em></div>
            </div>
          </div>

          <section className="rail-mini-section">
            <div className="mini-section-heading"><span>OATHBOUND</span><span>1 / 4</span></div>
            <div className="companion-card"><span className="companion-mark">M</span><span><b>Maelin of Ash</b><small>EMBER WARDEN · LV. 24</small></span><i /></div>
            <button className="invite-companion" type="button" onClick={() => showToast('Companion enlistment arrives in a later build.')}><span>+</span> RECRUIT A COMPANION</button>
          </section>

          <section className="rail-mini-section inventory-mini">
            <div className="mini-section-heading"><span>FIELD PACK</span><span>04 / 24</span></div>
            <div className="resource-list"><span><i className="resource-coin">C</i> Crowns</span><b>{profile.gold.toLocaleString()}</b></div>
            <div className="resource-list"><span><i className="resource-writ">W</i> War Tokens</span><b>{profile.warTokens}</b></div>
            <div className="resource-list"><span><i className="resource-relic">R</i> Relic Dust</span><b>36</b></div>
          </section>
          <div className="character-rail-foot"><span><i className="green-dot" /> {authenticated ? 'SAVE SYNCED' : 'GUEST PLAYTEST'}</span><span>BUILD 0.1.4</span></div>
        </aside>

        <section className="main-stage" aria-label={navTitle[view]}>
          <div className="stage-heading">
            <div><span className="eyebrow">ACT I <b>·</b> THE LAST FLAME</span><h1>{navTitle[view]}</h1></div>
            <div className="realm-chip"><span className="realm-dot" /> REALM <b>BLACKMERE</b><span className="realm-divider" /> <span>CALAMITY I</span></div>
          </div>
          {view === 'expedition' && (
            <ExpeditionView
              region={region}
              heroName={profile.heroName}
              inEncounter={inEncounter}
              runComplete={runComplete}
              kills={kills}
              targetIndex={targetIndex}
              enemyHealth={enemyHealth}
              heroPosition={heroPosition}
              messages={messages}
              toast={isSaving ? 'Recording expedition…' : toast}
              mana={mana}
              onLaunch={startEncounter}
              onAttack={() => attack(1)}
              onNova={castNova}
              onWard={castWard}
              onMove={moveHero}
              onExtract={extract}
            />
          )}
          {view === 'atlas' && <AtlasView fronts={fronts} onEnter={enterTerritory} />}
          {view === 'war' && <WarView profile={profile} fronts={fronts} authenticated={authenticated} onChooseFaction={enlist} onDeploy={deploy} />}
          {view === 'armies' && <ArmyView profile={profile} fronts={fronts} onDeploy={deploy} />}
          {view === 'relics' && (
            <RelicView
              onCodex={() => showToast('The Codex is sealed for this build.')}
              onRelicDetails={(name, detail) => showToast(`${name} · ${detail}`)}
            />
          )}
        </section>

        <WorldRail
          profile={profile}
          fronts={fronts}
          authenticated={authenticated}
          onHelp={() => showToast('Deploy companies from the Muster to add influence to a warfront.')}
        />
      </main>
      {view !== 'expedition' && toast && <div className="game-toast" role="status">{toast}</div>}
      {ward && <div className="ward-flash" aria-live="polite"><Shield aria-hidden="true" /> IRON VOW · WARD RAISED</div>}
      <div className="game-footer"><span><i /> BUILD 0.1.4 <b>·</b> PLAYABLE SLICE</span><span>ASH FALLS. OATHS HOLD.</span></div>
    </div>
  )
}
