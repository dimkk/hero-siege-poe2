import type { CSSProperties, ReactNode } from "react";
import { Icon, Sigil } from "./art";
import { factions, type CombatState, type Faction, type Hero, type Territory } from "./model";
import "./panels.css";

type PanelProps = {
  hero: Hero;
  territory: Territory;
  combat: CombatState;
  onMap: () => void;
  onArmory: () => void;
  active?: boolean | string;
};

const factionKeys: Faction[] = ["iron", "cinder", "hollow"];
const integer = new Intl.NumberFormat("en-US");
const limit = (n: number, max: number) => Math.min(Math.max(0, n), max);

function PanelTitle({ name, children }: { name: string; children: ReactNode }) {
  return <h2 className="af-panel-title"><Icon name={name} size={15}/>{children}</h2>;
}

function ResourceBar({ name, value, max, kind }: { name: string; value: number; max: number; kind: string }) {
  const current = limit(Math.round(value), max);
  return <div className={'af-resource af-resource-' + kind}>
    <div className="af-resource-line">
      <span>{name}</span><span>{integer.format(current)} <span className="af-resource-slash">/</span> {integer.format(max)}</span>
    </div>
    <div className="af-resource-track" role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={max} aria-valuenow={current}>
      <i style={{ width: (100 * current / Math.max(1, max)) + "%" }}/>
    </div>
  </div>;
}

function Order({ name, goal, current, total, onClick, disabled = false }: { name: string; goal: string; current: number; total: number; onClick: () => void; disabled?: boolean }) {
  const done = current >= total;
  return <button className={'af-order' + (done ? ' af-order-done' : '')} onClick={onClick} disabled={disabled || done}
    title={done ? 'Order fulfilled' : goal}>
    <span className="af-order-symbol" aria-hidden="true">{done ? <Icon name="check" size={9}/> : <i/>}</span>
    <span className="af-order-copy"><strong>{name}</strong><small>{goal}</small></span>
    <span className="af-order-count">{limit(current, total)}<span>/</span>{total}</span>
  </button>;
}

export function Panels({ hero, territory, combat, onArmory, onMap }: PanelProps) {
  const completedWaves = combat.phase === "won" || hero.wins > 0 ? combat.waves : Math.max(0, combat.wave - 1);
  return <aside className="af-panels" aria-label="Champion and campaign status">
    <section className="af-panel af-champion">
      <PanelTitle name="helm">Champion</PanelTitle>
      <div className="af-panel-body">
        <div className="af-identity">
          <span className="af-portrait"><img src="/art/portrait.webp" alt=""/></span>
          <div><h3>{hero.name}</h3><p><span>Lv. {hero.level}</span><i aria-hidden="true"/>Vanguard</p></div>
        </div>
        <ResourceBar name="Health" value={combat.hp} max={combat.maxHp} kind="hp"/>
        <ResourceBar name="Mana" value={combat.mana} max={combat.maxMana} kind="mp"/>
        <ResourceBar name="Experience" value={hero.xp} max={hero.xpNext} kind="xp"/>
      </div>
    </section>
    <section className="af-panel af-control">
      <PanelTitle name="flag">Faction control</PanelTitle>
      <div className="af-panel-body" aria-label={'Influence in ' + territory.name}>
        {factionKeys.map(id => <div className="af-faction" key={id} style={{'--af-faction-color': factions[id].color} as CSSProperties}>
          <span className="af-emblem"><Sigil faction={id} size={28}/></span>
          <div className="af-faction-core">
            <div className="af-faction-line"><span>{factions[id].name}</span><b>{territory.influence[id]}%</b></div>
            <div className="af-influence-track"><i style={{width: territory.influence[id] + "%"}}/></div>
          </div>
        </div>)}
      </div>
    </section>
    <section className="af-panel af-orders">
      <PanelTitle name="scroll">Field orders</PanelTitle>
      <div className="af-panel-body">
        <Order name="Break the siege" goal="Repel all three waves." current={completedWaves} total={combat.waves} onClick={onMap} disabled={combat.phase === "active"}/>
        <Order name="Rally the ranks" goal="Recruit a third soldier." current={hero.troops} total={3} onClick={onArmory} disabled={combat.phase === "active"}/>
      </div>
    </section>
  </aside>;
}

// The floor plan is projected onto the same screen-space axes as combat.
const mapFloor = "M-9 39 6 31 8 27 16 23 25 27 37 21 37 17 48 11 55 15 69 7 77 11 89 4 112 16 117 30 103 38 104 46 86 55 90 58 77 66 73 64 61 70 62 74 45 84 36 79 22 86 8 78 12 71-2 63 3 60-12 51Z";
const city = [
  "M-3 36 14 27 22 31 5 41Z","M4 46 24 35 32 40 13 51Z","M19 25 33 18 37 21 24 28Z",
  "M30 31 44 23 49 26 35 34Z","M41 18 48 14 54 17 60 14 64 17 50 24Z","M57 12 69 6 76 10 65 17Z",
  "M70 19 89 9 99 14 81 25Z","M83 28 102 18 110 22 91 33Z","M93 37 108 29 115 33 99 42Z",
  "M68 49 84 40 96 46 81 55Z","M50 60 65 52 76 58 61 66Z","M32 70 47 62 57 68 42 77Z",
  "M11 73 24 65 32 70 20 77Z","M-6 47 6 54 1 57-9 51Z","M4 60 11 56 23 62 15 67Z"
];
const radarPoint = (x: number, y: number) => ({x: 5 + limit(x, 1) * 93, y: 10 + limit(y, 1) * 62});

export function MiniMap({combat, territory}: Pick<PanelProps, "combat" | "territory">) {
  const player = radarPoint(combat.x, combat.y);
  return <div className="af-minimap" role="img" aria-label={territory.name + " minimap, champion and nearby enemies"}>
    <svg viewBox="0 0 104 83" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="af-map-hatch" width="5" height="3" patternUnits="userSpaceOnUse"><path d="M0 2.5l5-2" stroke="#666052" strokeWidth=".45" opacity=".43"/></pattern>
      </defs>
      <rect width="104" height="83" fill="#171719"/>
      <g shapeRendering="crispEdges">
        <path d={mapFloor} fill="#302e28" stroke="#716854" strokeWidth="1"/>
        <path d={mapFloor} fill="url(#af-map-hatch)"/>
        <g fill="#222222" stroke="#776c55" strokeWidth=".9">{city.map((d,i)=><path d={d} key={i}/>)}</g>
        <g fill="none" stroke="#776951" strokeWidth=".55" opacity=".7">
          <path d="m-6 45 70-38m-62 48 87-47m-67 70 88-47m-60 52 63-35M17 24l81 45M33 15l79 42M-7 45l72 40"/>
        </g>
        {combat.enemies.map((enemy,i) => {
          const p=radarPoint(enemy.x,enemy.y);
          return <rect key={i} x={p.x-1.2} y={p.y-1.2} width="2.6" height="2.6" fill="#ed7561" stroke="#421d19" strokeWidth=".45"/>;
        })}
        <path transform={'translate(' + player.x + ' ' + player.y + ')'} d="m0-3 3 3-3 3-3-3z" fill="#f4d588" stroke="#352a1e" strokeWidth="1"/>
      </g>
      <rect x="88" y="1" width="14" height="15" fill="#171719" opacity=".85"/>
      <text x="95" y="11" textAnchor="middle" fill="#d0bc92" fontFamily="monospace" fontWeight="bold" fontSize="9">N</text>
    </svg>
  </div>;
}
