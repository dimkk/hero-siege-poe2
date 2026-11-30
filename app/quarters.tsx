"use client";

import type { CSSProperties } from "react";
import { Icon, Sigil } from "./art";
import { abilities, factions, numeral, terrainLore, type Faction, type Hero, type Realm, type Territory } from "./model";
import "./quarters.css";

const banners = Object.keys(factions) as Faction[];
const pins: Record<string, {x:number,y:number,icon:string}> = {
  keep:{x:23,y:53,icon:"gate"}, crossing:{x:52,y:49,icon:"flag"}, spire:{x:81,y:34,icon:"tower"}
};

type WarMapProps = {
  realm:Realm; selected:string | Territory;
  onSelect:(id:string)=>void; onTravel:(id:string)=>void; onFaction:(id:Faction)=>void;
  busy:boolean; active:boolean;
};

export function WarMap({realm,selected,onSelect,onTravel,onFaction,busy,active}:WarMapProps) {
  const selectedId = typeof selected === "string" ? selected : selected.id;
  const front = realm.territories.find(territory=>territory.id===selectedId) ?? realm.territories[0];
  if (!front) return <section className="q-panel q-empty">No territories available.</section>;
  const locked = active || busy;
  return <section className="q-quarters" aria-label="War map">
    <div className="q-panel">
      <div className="q-map">
        <img className="q-map-art" src="/art/war-map.webp" alt="Mountain passes, rivers, and fortress towns of the Ashen March"/>
        {realm.territories.map(territory=>{
          const pin = pins[territory.id];
          if (!pin) return null;
          const current = territory.id===front.id;
          return <button key={territory.id} type="button" className={'q-pin'+(current?' q-chosen':'')} style={{left:pin.x+'%',top:pin.y+'%','--banner':factions[territory.owner].color} as CSSProperties} onClick={()=>onSelect(territory.id)} aria-label={'Inspect '+territory.name} aria-pressed={current}>
            <span className="q-pin-core"><Icon name={pin.icon} size={18}/></span><span className="q-pin-name">{territory.name}</span>
          </button>;
        })}
      </div>
      <div className="q-zone">
        <div className="q-zone-copy"><span className="q-kicker">Siege tier {numeral(front.tier)}</span><h3>{front.name}</h3><p>{terrainLore[front.id]}</p></div>
        <button className="q-button q-primary" type="button" disabled={locked} onClick={()=>onTravel(front.id)}><Icon name="swords" size={17}/>{active?'Siege in progress':'Travel to warfront'}</button>
      </div>
      <div className="q-hold">
        <div className="q-hold-head"><h4>Territory control</h4><span style={{color:factions[front.owner].color}}><Sigil faction={front.owner} size={18}/>{factions[front.owner].name}</span></div>
        <div className="q-control-bar" aria-hidden="true">{banners.map(id=><span key={id} style={{flexGrow:front.influence[id],backgroundColor:factions[id].color}}/>)}</div>
        <div className="q-control-legend">{banners.map(id=><span key={id}><i style={{backgroundColor:factions[id].color}}/>{factions[id].name}<strong>{front.influence[id]}%</strong></span>)}</div>
      </div>
    </div>
    <div className="q-panel q-oaths">
      <div className="q-subhead"><Icon name="flag"/><h3>Faction allegiance</h3></div>
      <p>Your siege victories increase your faction’s influence in the territory.</p>
      <div className="q-banners">{banners.map(id=>{
        const sworn=id===realm.hero.faction;
        return <button type="button" className={'q-banner'+(sworn?' q-sworn':'')} key={id} disabled={sworn||locked} onClick={()=>onFaction(id)} aria-label={sworn?'Sworn to '+factions[id].name:'Swear allegiance to '+factions[id].name} style={{'--banner':factions[id].color} as CSSProperties}>
          <Sigil faction={id} size={31}/><span><b>{factions[id].name}</b><small>{sworn?'Your faction':'Swear allegiance'}</small></span>{sworn&&<Icon name="check" size={14}/>}
        </button>;
      })}</div>
      {active&&<p className="q-note">Return to camp to change allegiance.</p>}
    </div>
  </section>;
}

type ArmoryProps = {hero:Hero; onRecruit:()=>void; onEquip:(id:string)=>void; busy:boolean; active:boolean};

export function Armory({hero,onRecruit,onEquip,busy,active}:ArmoryProps){
  const equipped = hero.inventory.find(item=>item.id===hero.equipped);
  const full = hero.troops>=12, affordable = hero.gold>=100;
  return <section className="q-quarters" aria-label="Armory">
    <div className="q-panel">
      <section className="q-hero-intro">
        <img className="q-portrait" src="/art/portrait.webp" alt="Portrait of your vanguard"/>
        <div className="q-hero-name"><span className="q-kicker">Level {hero.level} vanguard</span><h3>{hero.name}</h3><span className="q-affiliation" style={{color:factions[hero.faction].color}}><Sigil faction={hero.faction} size={19}/>{factions[hero.faction].name}</span></div>
        <div className="q-victories"><Icon name="crown" size={20}/><strong>{hero.wins}</strong><span>Sieges won</span></div>
      </section>
      <div className="q-gear">
        <div className="q-subhead"><Icon name="sword"/><h3>Weapon inventory</h3><span className="q-count">{hero.inventory.length} {hero.inventory.length===1?'item':'items'}</span></div>
        {hero.inventory.length ? <ul className="q-items">{hero.inventory.map(item=>{
          const wearing=equipped?.id===item.id;
          return <li key={item.id}>
            <div className={'q-item-art q-rarity-'+item.rarity.toLowerCase()}><img src="/art/cleave.webp" alt=""/></div>
            <div className="q-item-copy"><small className={'q-rarity-text-'+item.rarity.toLowerCase()}>{item.rarity}</small><h4>{item.name}</h4><span>+{item.bonus} attack</span></div>
            {wearing?<span className="q-equipped"><Icon name="check" size={15}/>Equipped</span>:<button type="button" className="q-button q-small" disabled={busy||active} onClick={()=>onEquip(item.id)}>Equip</button>}
          </li>;
        })}</ul>:<p className="q-note">Win a siege to earn a weapon.</p>}
      </div>
    </div>
    <div className="q-panel q-company">
      <div className="q-subhead"><Icon name="users"/><h3>Warband</h3><span className="q-count">{hero.troops} / 12 troops</span></div>
      <p>Recruited troops fight beside you during every siege.</p>
      <div className="q-troop-grid" aria-label={hero.troops+' of 12 troop slots filled'}>{Array.from({length:12},(_,i)=><div key={i} className={'q-troop-slot'+(i<hero.troops?' q-filled':'')} aria-hidden="true">{i<hero.troops?<img src="/art/soldier.png" alt=""/>:<Icon name="plus" size={13}/>}</div>)}</div>
      <div className="q-muster"><span className="q-gold"><Icon name="coin" size={18}/>{hero.gold.toLocaleString()} gold</span><button type="button" className="q-button q-primary" disabled={active||busy||full||!affordable} onClick={onRecruit}><Icon name="plus" size={16}/>{full?'Warband full':'Recruit troop'}{!full&&<span>100 gold</span>}</button></div>
      {(active||(!full&&!affordable))&&<p className="q-note">{active?'Return to camp to change equipment or recruit troops.':'You need 100 gold to recruit a troop.'}</p>}
    </div>
    <div className="q-panel q-skills"><div className="q-subhead"><Icon name="crystal"/><h3>Combat abilities</h3></div><div className="q-skills-grid">{abilities.map(ability=><div key={ability.name}><img src={'/art/'+ability.img+'.webp'} alt=""/><span><b>{ability.name}</b><small>{ability.desc}</small></span></div>)}</div></div>
  </section>;
}
