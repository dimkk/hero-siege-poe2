'use client'

import { useState } from 'react'
import { ArrowUpRight, BadgeCheck, BowArrow, ChevronRight, CircleDollarSign, Flame, Gem, HeartPulse, LockKeyhole, MapPinned, Shield, Sparkles, Swords, Target, Users, WandSparkles } from 'lucide-react'
import { armyUnits, factions, relics, territories } from '@/lib/game-data'
import type { FactionId, GameProfile, TerritoryId, WarFront } from '@/lib/game-types'

function InfluenceBar({ sunward, veil }: { sunward: number; veil: number }) {
  const total = Math.max(1, sunward + veil)
  const sunwardPercent = (sunward / total) * 100
  return (
    <div className="influence-bar" aria-label={`Sunward ${Math.round(sunwardPercent)} percent, Veilbound ${100 - Math.round(sunwardPercent)} percent`}>
      <i className="sunward-fill" style={{ width: `${sunwardPercent}%` }} />
      <i className="veil-fill" style={{ width: `${100 - sunwardPercent}%` }} />
    </div>
  )
}

export function AtlasView({ fronts, onEnter }: { fronts: WarFront[]; onEnter: (front: TerritoryId) => void }) {
  return (
    <section className="endgame-view atlas-view" aria-labelledby="atlas-title">
      <div className="endgame-heading">
        <span className="chapter-mark"><MapPinned aria-hidden="true" /> THE BLACK MARCH</span>
        <h1 id="atlas-title">Choose your next descent.</h1>
        <p>Every cleared ruin feeds the armies holding these roads.</p>
      </div>
      <div className="atlas-map-card">
        <div className="atlas-map-visual" aria-label="Campaign map of the Black March">
          <div className="map-grid" />
          <div className="map-route route-one" />
          <div className="map-route route-two" />
          {territories.map((territory, index) => {
            const front = fronts.find((entry) => entry.id === territory.id)
            const isHeld = front ? front.sunwardInfluence >= front.veilInfluence : false
            return (
              <button
                key={territory.id}
                type="button"
                className={`map-node map-node-${index + 1} ${isHeld ? 'is-sunward' : 'is-veiled'}`}
                onClick={() => onEnter(territory.id)}
                aria-label={`Enter ${territory.name}, ${territory.level}`}
              >
                <span className="map-node-core"><MapPinned aria-hidden="true" /></span>
                <span className="map-node-label">{territory.name}</span>
              </button>
            )
          })}
          <span className="map-compass">N<span>▲</span></span>
          <span className="map-coordinate">MARCH 04 : 19</span>
        </div>
        <div className="map-legend"><span><i className="legend-sun" /> SUNWARD OATH</span><span><i className="legend-veil" /> VEILBOUND</span><span><i className="legend-unclaimed" /> CONTESTED</span></div>
      </div>
      <div className="territory-list">
        {territories.map((territory) => {
          const front = fronts.find((entry) => entry.id === territory.id)
          return (
            <article className="territory-card" key={territory.id}>
              <div className="territory-topline"><span>{territory.subtitle}</span><span className={`danger-level danger-${territory.danger.toLowerCase()}`}>{territory.danger}</span></div>
              <h2>{territory.name}</h2>
              <div className="territory-stats"><span>{territory.level}</span><span>FIRST CLEAR: {territory.reward}</span></div>
              <InfluenceBar sunward={front?.sunwardInfluence ?? 0} veil={front?.veilInfluence ?? 0} />
              <button className="text-action" onClick={() => onEnter(territory.id)} type="button">OPEN EXPEDITION <ChevronRight aria-hidden="true" /></button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function WarView({
  profile,
  fronts,
  authenticated,
  onChooseFaction,
  onDeploy,
}: {
  profile: GameProfile
  fronts: WarFront[]
  authenticated: boolean
  onChooseFaction: (faction: FactionId) => void
  onDeploy: (front: TerritoryId) => void
}) {
  return (
    <section className="endgame-view war-view" aria-labelledby="war-title">
      <div className="endgame-heading">
        <span className="chapter-mark"><Swords aria-hidden="true" /> THE CAMPAIGN NEVER SLEEPS</span>
        <h1 id="war-title">The war has many hands.</h1>
        <p>Choose your banner, then send your army where the line is breaking.</p>
      </div>
      <div className="faction-choice-grid">
        {factions.map((faction) => {
          const selected = profile.faction === faction.id
          return (
            <article className={`faction-card faction-${faction.id} ${selected ? 'is-selected' : ''}`} key={faction.id}>
              <div className="faction-card-top"><span className="faction-sigil">{faction.sigil}</span>{selected && <span className="selected-banner"><BadgeCheck aria-hidden="true" /> YOUR BANNER</span>}</div>
              <span className="faction-title">{faction.title}</span>
              <h2>{faction.name}</h2>
              <p>{faction.description}</p>
              <button className="faction-join" disabled={selected} onClick={() => onChooseFaction(faction.id)} type="button">
                {selected ? 'OATH SWORN' : 'SWEAR THIS OATH'} {!selected && <ChevronRight aria-hidden="true" />}
              </button>
            </article>
          )
        })}
      </div>
      {!authenticated && <div className="campaign-note"><LockKeyhole aria-hidden="true" /> Sign in to preserve your banner and make lasting contributions to the shared campaign.</div>}
      <div className="fronts-heading"><div><span className="eyebrow">THE LIVING FRONT</span><h2>Territories in dispute</h2></div><span className="front-live"><i /> WORLD STATE</span></div>
      <div className="war-front-list">
        {fronts.map((front) => {
          const factionProgress = profile.faction === 'sunward' ? front.sunwardInfluence : front.veilInfluence
          return (
            <article className="war-front-row" key={front.id}>
              <div className="front-pin"><MapPinned aria-hidden="true" /></div>
              <div className="front-copy"><h3>{front.territory}</h3><span>{factionProgress.toLocaleString()} BANNER INFLUENCE</span></div>
              <div className="front-bar-wrap"><InfluenceBar sunward={front.sunwardInfluence} veil={front.veilInfluence} /><span>OATH <b>{Math.round((front.sunwardInfluence / Math.max(1, front.sunwardInfluence + front.veilInfluence)) * 100)}%</b><i> · </i> VEIL <b>{Math.round((front.veilInfluence / Math.max(1, front.sunwardInfluence + front.veilInfluence)) * 100)}%</b></span></div>
              <button className="deploy-compact" onClick={() => onDeploy(front.id)} type="button" aria-label={`Deploy army to ${front.territory}`}><ArrowUpRight aria-hidden="true" /></button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function ArmyView({
  profile,
  fronts,
  onDeploy,
}: {
  profile: GameProfile
  fronts: WarFront[]
  onDeploy: (front: TerritoryId) => void
}) {
  const [selectedFront, setSelectedFront] = useState<TerritoryId>('blackmere')
  return (
    <section className="endgame-view army-view" aria-labelledby="army-title">
      <div className="endgame-heading">
        <span className="chapter-mark"><Users aria-hidden="true" /> THE BANNER RAISED</span>
        <h1 id="army-title">Your army answers.</h1>
        <p>Spend war tokens to reinforce the front. Every deployment shifts the shared campaign.</p>
      </div>
      <div className="army-overview">
        <div className="army-might"><span>TOTAL MUSTER</span><strong>{profile.armyMight.toLocaleString()}</strong><small>ARMY MIGHT</small></div>
        <div className="army-overview-detail"><span>WAR TOKENS <b>{profile.warTokens}</b></span><span>BANNER INFLUENCE <b>{profile.influence.toLocaleString()}</b></span><span>ACTIVE COMPANIES <b>03</b></span></div>
        <div className="army-mark"><Shield aria-hidden="true" /></div>
      </div>
      <div className="unit-heading"><div><span className="eyebrow">YOUR MUSTER</span><h2>Field companies</h2></div><span className="unit-ready"><i /> READY TO MARCH</span></div>
      <div className="unit-list">
        {armyUnits.map((unit, index) => (
          <article className="unit-card" key={unit.id}>
            <div className={`unit-emblem unit-emblem-${index}`}>
              {index === 0 ? <Shield aria-hidden="true" /> : index === 1 ? <BowArrow aria-hidden="true" /> : <HeartPulse aria-hidden="true" />}
            </div>
            <div className="unit-name"><h3>{unit.name}</h3><span>{unit.role}</span></div>
            <div className="unit-count"><strong>{unit.count}</strong><span>FIGHTERS</span></div>
            <div className="unit-power"><strong>{unit.power}</strong><span>POWER</span></div>
            <span className="unit-status"><i /> READY</span>
          </article>
        ))}
      </div>
      <div className="deployment-box">
        <div className="deployment-copy"><span className="eyebrow">ORDERS FROM THE CITADEL</span><h2>Reinforce a warfront</h2><p>A deployment spends one War Token and adds 8 influence to your chosen banner.</p></div>
        <div className="deployment-actions">
          <label className="sr-only" htmlFor="front-select">Choose a warfront</label>
          <select id="front-select" onChange={(event) => setSelectedFront(event.target.value as TerritoryId)} value={selectedFront}>
            {fronts.map((front) => <option key={front.id} value={front.id}>{front.territory}</option>)}
          </select>
          <button className="primary-game-button" disabled={profile.warTokens < 1} onClick={() => onDeploy(selectedFront)} type="button"><ArrowUpRight aria-hidden="true" /> DEPLOY COMPANY</button>
        </div>
      </div>
    </section>
  )
}

export function RelicView({
  onCodex,
  onRelicDetails,
}: {
  onCodex: () => void
  onRelicDetails: (name: string, detail: string) => void
}) {
  return (
    <section className="endgame-view relic-view" aria-labelledby="relic-title">
      <div className="endgame-heading">
        <span className="chapter-mark"><Gem aria-hidden="true" /> RELICS OF THE OLD WORLD</span>
        <h1 id="relic-title">Power asks a price.</h1>
        <p>Rare relics change how your oathbound kit behaves. These are the pieces currently bound to your name.</p>
      </div>
      <div className="relic-build-strip">
        <div className="build-avatar"><span>28</span></div>
        <div><span className="eyebrow">CURRENT LOADOUT</span><h2>Oathbreaker Vanguard</h2><p>2-piece Ashglass set <b>·</b> 1 relic awakened</p></div>
        <div className="build-score"><span>WARD SCORE</span><strong>1,842</strong><small><ArrowUpRight aria-hidden="true" /> +8.4% THIS ACT</small></div>
      </div>
      <div className="relic-grid">
        {relics.map((relic, index) => (
          <article className={`relic-card relic-card-${index}`} key={relic.name}>
            <div className="relic-art"><div className="relic-sigil">{index === 0 ? <Swords aria-hidden="true" /> : index === 1 ? <CircleDollarSign aria-hidden="true" /> : <WandSparkles aria-hidden="true" />}</div><span>{relic.rarity}</span></div>
            <div className="relic-info"><span>{relic.slot}</span><h2>{relic.name}</h2><p>{relic.detail}</p><div className="relic-footer"><span><Sparkles aria-hidden="true" /> ATTUNED</span><button onClick={() => onRelicDetails(relic.name, relic.detail)} type="button" aria-label={`View ${relic.name} details`}><ChevronRight aria-hidden="true" /></button></div></div>
          </article>
        ))}
      </div>
      <div className="relic-note"><Flame aria-hidden="true" /><span>RELICS GAIN NEW AFFIXES IN ENDGAME. Find their echoes in higher Calamity tiers.</span><button onClick={onCodex} type="button">VIEW CODEX <ChevronRight aria-hidden="true" /></button></div>
    </section>
  )
}

export function WorldRail({
  profile,
  fronts,
  authenticated,
  onHelp,
}: {
  profile: GameProfile
  fronts: WarFront[]
  authenticated: boolean
  onHelp: () => void
}) {
  const front = fronts[0]
  const favored = profile.faction === 'sunward' ? 'The Sunward Oath' : 'The Veilbound'
  const rival = profile.faction === 'sunward' ? 'The Veilbound' : 'The Sunward Oath'
  const influence = front
    ? profile.faction === 'sunward' ? front.sunwardInfluence : front.veilInfluence
    : 0
  return (
    <aside className="world-rail" aria-label="Campaign intelligence">
      <div className="rail-header"><span className="eyebrow">FIELD INTELLIGENCE</span><button onClick={onHelp} type="button" aria-label="Field intelligence help"><Target aria-hidden="true" /></button></div>
      <article className="dispatch-card">
        <div className="dispatch-top"><span className="dispatch-tag"><i /> CITADEL DISPATCH</span><span>04:19</span></div>
        <h2>The bell tolls twice.</h2>
        <p>Veilbound scouts were sighted beyond Glassfall. The western road is open—for now.</p>
        <div className="dispatch-byline"><span className="commander-avatar">M</span><span>COMMANDER MAEL<br /><b>WAR COUNCIL</b></span></div>
      </article>
      <section className="rail-section">
        <div className="rail-section-heading"><h2>THE LIVING FRONT</h2><span>04 / 19</span></div>
        <div className="front-mini">
          <div className="front-mini-title"><span className="mini-front-pin"><MapPinned aria-hidden="true" /></span><span><b>{front?.territory ?? 'Blackmere Causeway'}</b><small>CONTESTED TERRITORY</small></span></div>
          <div className="mini-influence-label"><span>{favored}</span><b>{influence.toLocaleString()} INFLUENCE</b></div>
          <InfluenceBar sunward={front?.sunwardInfluence ?? 0} veil={front?.veilInfluence ?? 0} />
          <p>{rival} is pushing the eastern flank.</p>
        </div>
      </section>
      <section className="rail-section order-section">
        <div className="rail-section-heading"><h2>ACTIVE OBJECTIVE</h2><span>01 / 03</span></div>
        <div className="objective-card">
          <div className="objective-icon"><Swords aria-hidden="true" /></div>
          <div className="objective-copy"><span>THE FIRST DESCENT</span><h3>Clear the Ashen Reach</h3><p>Break the host gathering in the lower court.</p></div>
          <div className="objective-progress"><i><em style={{ width: `${Math.min(100, profile.experience)}%` }} /></i><span>{profile.experience} / 100 RENOWN</span></div>
        </div>
      </section>
      <section className="rail-section reward-section">
        <div className="rail-section-heading"><h2>NEXT REWARD</h2><span>36 XP</span></div>
        <div className="reward-preview"><div className="reward-glyph"><Gem aria-hidden="true" /></div><div><span>WAR COUNCIL CACHE</span><b>Unsealed at 100 renown</b><small>One bound relic · 2 War Tokens</small></div><LockKeyhole aria-hidden="true" /></div>
      </section>
      <div className="realm-status"><span><i /> {authenticated ? 'CAMPAIGN SAVED' : 'GUEST SESSION'}</span><span>ASHEN REACH <b>v0.1</b></span></div>
    </aside>
  )
}
