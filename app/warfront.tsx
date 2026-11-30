"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createCombat } from "./combat-engine";
import { Brand, Icon } from "./art";
import { abilities, factions, grounds, initialHero, numeral, ready, type CombatController, type CombatState, type Faction, type LogLine, type Realm, type Run, type Stance } from "./model";
import { Panels, MiniMap } from "./panels";
import { Armory, WarMap } from "./quarters";

type Tab="Warfront"|"War Map"|"Armory";
type Dialog="controls"|"settings"|"skill"|"outcome"|"retreat"|null;
type Presence={x:number,y:number,action:string,seq:number};
type Outcome={victory:boolean,kills:number,waves:number,elapsed:number,retreated?:boolean};
const tabs:[Tab,string][]=[["Warfront","swords"],["War Map","map"],["Armory","chest"]];
const seedRealm:Realm={hero:initialHero,territories:grounds,players:[],online:0,run:null};
const controls=[["W A S D","Move"],["Click / tap","Move or attack a target"],["Space","Basic attack"],["1 – 4","Use an ability"],["Shift","Dash"],["Esc","Close a panel"]];
let nextLog=0;
const seconds=(n:number)=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");

function makeLine(type:string,text:string):LogLine {
  return {id:++nextLog,stamp:new Date().toLocaleTimeString("en-GB",{hour12:false}),type,text};
}

async function requestRealm(payload?:Record<string,unknown>): Promise<Realm>{
  const response=await fetch("/api/realm",payload?{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{cache:"no-store",credentials:"same-origin"});
  if(!response.headers.get("content-type")?.includes("json")) throw new Error("The realm connection was interrupted.");
  const data=await response.json() as Realm & {error?:string};
  if(!response.ok) throw new Error(data.error||"The realm could not complete that order.");
  return data;
}

export default function Warfront(){
  const [tab,setTab]=useState<Tab>("Warfront");
  const [realm,setRealm]=useState<Realm>(seedRealm);
  const [connection,setConnection]=useState<"linking"|"online"|"offline">("linking");
  const [selected,setSelected]=useState("keep");
  const [combat,setCombat]=useState<CombatState>(ready);
  const [loaded,setLoaded]=useState(false);
  const [busy,setBusy]=useState(false);
  const [modal,setModal]=useState<Dialog>(null);
  const [skill,setSkill]=useState(0);
  const [stance,setStance]=useState<Stance>("assault");
  const [championName,setChampionName]=useState("");
  const [nameError,setNameError]=useState("");
  const [outcome,setOutcome]=useState<Outcome|null>(null);
  const [reward,setReward]=useState<Realm["reward"]>(undefined);
  const [claimError,setClaimError]=useState("");
  const [logs,setLogs]=useState<LogLine[]>([]);
  const [logFilter,setLogFilter]=useState("All events");
  const [sound,setSound]=useState(false);
  const [showMap,setShowMap]=useState(true);
  const [notice,setNotice]=useState("");
  const [expanded,setExpanded]=useState(false);
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const game=useRef<CombatController|null>(null);
  const live=useRef(seedRealm);
  const run=useRef<Run|null>(null);
  const liveCombat=useRef(ready);
  const pos=useRef<Presence>({x:.52,y:.68,action:"idle",seq:0});
  const lastAction=useRef<Presence|null>(null);
  const pulse=useRef<Promise<void>|null>(null);
  const gated=useRef(false);
  const settling=useRef(false);
  const volume=useRef(false);
  const audioCtx=useRef<AudioContext|null>(null);
  const modalRef=useRef<HTMLDialogElement>(null);
  const logView=useRef<HTMLDivElement>(null);
  const outcomeCallback=useRef<(result:Outcome)=>void>(()=>{});
  const pulseCallback=useRef<()=>Promise<void>>(async()=>{});
  const held=useRef(false);
  const realmSync=useRef(0);
  const consentedRun=useRef<string|null>(null);
  const active=combat.phase==="active";
  const territory=realm.territories.find(t=>t.id===selected)||grounds[0];
  const hero=realm.hero;
  const log=useCallback((type:string,text:string)=>setLogs(old=>[...old.slice(-79),makeLine(type,text)]),[]);
  const message=useCallback((text:string)=>setNotice(text),[]);

  const playTone=useCallback((action:string)=>{
    if(!volume.current)return;
    try{
      const ctx=audioCtx.current||(audioCtx.current=new AudioContext());
      if(ctx.state==="suspended")void ctx.resume();
      const voices:Record<string,[number,number,OscillatorType]>={attack:[95,42,"sawtooth"],nova:[175,42,"triangle"],vortex:[125,340,"sine"],ward:[290,610,"sine"],dash:[160,70,"triangle"],start:[156,235,"triangle"],victory:[390,620,"sine"],ui:[260,220,"sine"]};
      const spec=voices[action]||voices.ui;
      const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime;
      osc.type=spec[2];osc.frequency.setValueAtTime(spec[0],t);osc.frequency.exponentialRampToValueAtTime(spec[1],t+.19);
      gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.045,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+.23);osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.24);
    }catch{}
  },[]);

  function applySnapshot(data:Realm){
    live.current=data;run.current=data.run;setRealm(data);setConnection("online");
    game.current?.setPeers(data.players);game.current?.setWard(data.run?.ward);
  }
  async function reload(){
    const version=++realmSync.current;
    try{
      const data=await requestRealm();
      if(version!==realmSync.current)return;
      applySnapshot(data);
      if(data.run&&!consentedRun.current)setSelected(data.run.territory);
      return data;
    }catch{
      if(version===realmSync.current)setConnection("offline");
    }
  }
  async function order(payload:Record<string,unknown>){
    if(gated.current)return;
    gated.current=true;setBusy(true);
    ++realmSync.current;
    try{
      if(pulse.current)await pulse.current;
      const data=await requestRealm(payload);applySnapshot(data);return data;
    }catch(e){message(e instanceof Error?e.message:"Order failed.");}
    finally{gated.current=false;setBusy(false);}
  }
  async function sendPulse(){
    if(pulse.current)return pulse.current;
    if(!live.current.hero.id||gated.current||document.hidden)return;
    const r=run.current, moving=liveCombat.current.phase==="active"||settling.current;
    if(!moving&&r)return;
    const p=pos.current, a=lastAction.current;
    const payload:Record<string,unknown>={action:"presence",x:p.x,y:p.y};
    if(moving&&r)Object.assign(payload,{runId:r.id,skill:a?.action||"idle",seq:a?.seq??0});
    const version=realmSync.current;
    const task=(async()=>{
      try{
        const data=await requestRealm(payload);
        if(version===realmSync.current&&!gated.current&&data.run?.id===r?.id)applySnapshot(data);
      }catch{setConnection("offline");}
    })();
    pulse.current=task;
    try{await task;}finally{if(pulse.current===task)pulse.current=null;}
  }
  pulseCallback.current=sendPulse;
  useEffect(()=>{
    volume.current=localStorage.getItem("ashen-sound")==="on";
    setSound(volume.current);setShowMap(localStorage.getItem("ashen-map")!=="off");
    let mounted=true;
    void reload().then(data=>{
      if(!data||!mounted)return;
      const t=data.territories.find(x=>x.id===(data.run?.territory||"keep"))||grounds[0];
      setLogs([makeLine("Realm","Connected to the Ashen March."),makeLine("Faction",factions[t.owner].name+" holds "+t.name+"."),makeLine("Siege",data.run?"An unfinished siege awaits your return.":"Your warband is ready to deploy.")]);
    });
    let count=0;
    const timer=window.setInterval(()=>{
      count++;
      if(document.hidden||gated.current||settling.current)return;
      if(!live.current.hero.id){if(count%5===0)void reload();return;}
      if(liveCombat.current.phase==="active"||count%10===0)void pulseCallback.current();
    },1000);
    return ()=>{mounted=false;clearInterval(timer);};
  },[]);
  useEffect(()=>{
    if(!canvas.current)return;
    try{
      game.current=createCombat(canvas.current,{
        onUpdate:(next:CombatState)=>{liveCombat.current=next;setCombat(next);},
        onEvent:(event:{type:string,text:string})=>{if(event.text)log(event.type==="loot"?"Loot":"Siege",event.text);},
        onPresence:(p:Presence)=>{
          pos.current=p;
          if(["attack","nova","vortex","ward","dash"].includes(p.action)){
            if(lastAction.current?.seq!==p.seq||lastAction.current?.action!==p.action)playTone(p.action);
            lastAction.current=p;
          }
        },
        onComplete:(e:Outcome)=>outcomeCallback.current(e),
      });
      const saved=localStorage.getItem("ashen-stance") as Stance;
      if(saved&&game.current.setStance(saved))setStance(saved);
      setLoaded(true);
    }catch{message("The battlefield could not load. Refresh to reconnect.");}
    return()=>{game.current?.destroy();game.current=null;};
  },[log,message,playTone]);
  useEffect(()=>{
    if(!loaded||liveCombat.current.phase==="active"||settling.current)return;
    game.current?.setPreview({territory:selected,tier:territory.tier,troops:hero.troops,name:hero.name,faction:hero.faction,maxHp:1000,maxMana:240});
  },[selected,loaded,hero.troops,hero.name,hero.faction,territory.tier]);
  useEffect(()=>{
    if(!notice)return;
    const t=setTimeout(()=>setNotice(""),4600);return()=>clearTimeout(t);
  },[notice]);
  useEffect(()=>{if(logView.current)logView.current.scrollTop=logView.current.scrollHeight;},[logs,logFilter]);
  useEffect(()=>{
    const d=modalRef.current;
    if(modal==="settings"){setChampionName(live.current.hero.name);setNameError("");}
    if(modal&&!d?.open)d?.showModal();
    if(!modal&&d?.open)d.close();
    game.current?.setPaused(Boolean(modal)&&liveCombat.current.phase==="active");
  },[modal]);
  useEffect(()=>{
    function onFullscreen(){if(!document.fullscreenElement)setExpanded(false);}
    document.addEventListener("fullscreenchange",onFullscreen);return()=>document.removeEventListener("fullscreenchange",onFullscreen);
  },[]);
  async function begin(){
    if(!game.current||settling.current)return;
    const data=await order({action:"begin",territory:selected});
    if(!data?.run)return;
    const r=data.run;run.current=r;consentedRun.current=r.id;
    pos.current={x:.52,y:.68,action:"idle",seq:0};lastAction.current=null;
    setOutcome(null);setReward(undefined);setClaimError("");
    const power=data.hero.inventory.find(i=>i.id===data.hero.equipped)?.bonus||0;
    game.current.setStance(stance);
    game.current.start({territory:r.territory,tier:r.tier,seed:r.seed,ward:r.ward,troops:data.hero.troops,power,maxHp:1000,maxMana:240,name:data.hero.name,faction:data.hero.faction});
    log("Siege","Entered "+territory.name+" with "+data.hero.troops+" soldiers.");
    playTone("start");canvas.current?.focus({preventScroll:true});
  }
  async function claim(){
    const r=run.current;
    if(!r||held.current)return;
    held.current=true;settling.current=true;setClaimError("");setBusy(true);
    try{
      if(pulse.current)await pulse.current;
      await sendPulse();
      const data=await requestRealm({action:"finish",runId:r.id});
      ++realmSync.current;applySnapshot(data);setReward(data.reward);consentedRun.current=null;
      if(data.reward)log("Loot","Earned "+data.reward.gold+" gold, "+data.reward.xp+" XP and "+(data.reward.item?.name||"a relic")+".");
      playTone("victory");
    }catch(e){setClaimError(e instanceof Error?e.message:"Reward delivery was interrupted.");}
    finally{held.current=false;settling.current=false;setBusy(false);}
  }
  outcomeCallback.current=(result)=>{
    if(liveCombat.current.phase==="retreated")result={...result,retreated:true};
    setOutcome(result);setModal("outcome");
    log("Siege",result.victory?"Siege won. The garrison has fallen.":result.retreated?"Your warband returned to camp.":"Your champion fell in battle.");
    if(result.victory)void claim();
    else if(run.current)void order({action:"retreat",runId:run.current.id}).then(data=>{if(data)consentedRun.current=null;});
  };
  function backToCamp(){
    if(busy||held.current)return;
    if(outcome?.victory&&!reward&&run.current){setModal("outcome");return;}
    setModal(null);setOutcome(null);
    game.current?.setPreview({territory:selected,tier:territory.tier,troops:hero.troops,name:hero.name,faction:hero.faction});
  }
  function changeTab(next:Tab){
    if(active&&next!=="Warfront"){message("Finish the siege or retreat to camp to travel.");return;}
    setTab(next);playTone("ui");
  }
  async function chooseFaction(faction:Faction){
    const data=await order({action:"faction",faction});
    if(data)log("Faction","Swore allegiance to the "+factions[faction].name+".");
  }
  async function recruit(){
    const data=await order({action:"recruit",requestId:crypto.randomUUID()});
    if(data){log("Faction","A soldier joined your warband.");message("Soldier recruited · "+data.hero.troops+" in your warband");}
  }
  async function equip(item:string){
    const data=await order({action:"equip",item});
    if(data){const name=data.hero.inventory.find(i=>i.id===item)?.name;log("Loot","Equipped "+name+".");message(name+" equipped");}
  }
  const orderStance=(next:Stance)=>{
    if(game.current?.setStance(next)){
      setStance(next);localStorage.setItem("ashen-stance",next);
      log("Siege","Warband orders: "+({assault:"engage nearby enemies.",guard:"guard the champion.",focus:"attack the marked target."})[next]);
    }
  };
  async function rename(){
    const name=championName.trim();
    if(name.length<2||name.length>20){setNameError("Use a name between 2 and 20 characters.");return;}
    const data=await order({action:"rename",name});
    if(data){setNameError("");setChampionName(data.hero.name);message("Champion name saved.");}
    else setNameError("Use 2–20 letters, numbers, spaces, apostrophes, or dashes.");
  }
  function switchSound(){
    const v=!volume.current;volume.current=v;setSound(v);localStorage.setItem("ashen-sound",v?"on":"off");if(v)playTone("ui");
  }
  function switchMap(){setShowMap(!showMap);localStorage.setItem("ashen-map",showMap?"off":"on");}
  async function fullscreen(){
    if(expanded){if(document.fullscreenElement)await document.exitFullscreen();setExpanded(false);return;}
    if(stage.current?.requestFullscreen){try{await stage.current.requestFullscreen();}catch{}}
    setExpanded(true);
  }
  function closeDialog(){
    if(modal==="outcome"){backToCamp();return;}
    setModal(null);if(active)canvas.current?.focus({preventScroll:true});
  }
  const visibleLogs=logs.filter(line=>logFilter==="All events"||line.type===logFilter);
  return <div className="app-shell">
    <header className="topbar">
      <div className="bar-inner">
        <button className="home-mark" onClick={()=>changeTab("Warfront")} aria-label="Ashen Front home"><Brand/></button>
        <nav className="main-nav" aria-label="Realm navigation">{tabs.map(([t,i])=><button key={t} className={t===tab?"nav-on":""} onClick={()=>changeTab(t)} aria-current={tab===t?"page":undefined}><Icon name={i} size={17}/><span>{t}</span></button>)}</nav>
        <div className="utilities"><span className={'connection '+connection}><i/>{connection==="online"?"Realm online":connection==="linking"?"Connecting":"Reconnecting"}</span><span className="utility-divider"/><button className="icon-button" title={sound?"Mute audio":"Enable audio"} aria-label={sound?"Mute audio":"Enable audio"} aria-pressed={sound} onClick={switchSound}><Icon name={sound?"sound":"mute"}/></button><button className="icon-button" title="Settings" aria-label="Settings" onClick={()=>setModal("settings")}><Icon name="settings"/></button></div>
      </div>
    </header>
    <main className="main-wrap">
      <section className="page-heading"><div><div className="kicker"><i/> {tab==="Warfront"?"ENDGAME CAMPAIGN":tab==="War Map"?"TERRITORIAL CAMPAIGN":"WAR CAMP"}</div><h1>{tab==="Warfront"?"The Warfront":tab==="War Map"?"War Map":"The Armory"}</h1></div>
        {tab==="Warfront"?<button className={'command '+(active?"withdraw":"")} disabled={busy||!loaded||!hero.id} onClick={()=>active?setModal("retreat"):outcome?setModal("outcome"):begin()}><Icon name={active?"flag":"swords"} size={18}/>{busy?"Sending order…":active?"Retreat":outcome?"Siege results":realm.run?"Resume siege":"Enter siege"}</button>:<div className="treasury"><Icon name="coin" size={18}/>{hero.gold.toLocaleString()} <span>gold</span></div>}
      </section>
      <div className="world-layout">
        <div className="main-column">
          <div className="warfront-view" hidden={tab!=="Warfront"}>
            <div ref={stage} className={'game-frame '+(expanded?"expanded":"")} onKeyDown={e=>{if(e.key==="Escape"&&expanded&&!document.fullscreenElement)setExpanded(false);}}>
              <div className={'arena arena-'+selected} style={{backgroundImage:'url("/art/'+selected+'.webp")'}}>
                <canvas ref={canvas} tabIndex={0} className="combat-canvas" aria-label="Siege battlefield. Use WASD to move, Space to attack and keys 1 through 4 to cast abilities."/>
                <div className="location"><span className="zone-label"><span/>THE ASHEN MARCH</span><h2>{territory.name}</h2><div className="zone-info"><span>Tier {numeral(territory.tier)}</span><b>·</b> Siege encounter</div></div>
                {showMap&&<MiniMap combat={combat} territory={territory}/>}
                <div className={'phase-tag '+(active?"fighting":"")}><i/>{active?"WAVE "+combat.wave+" / "+combat.waves:combat.phase==="won"?"SIEGE CLEARED":combat.phase==="lost"?"DEFEATED":"STAGING GROUND"}</div>
                <button className="enlarge" aria-label={expanded?"Exit fullscreen":"Fullscreen battlefield"} title={expanded?"Exit fullscreen":"Fullscreen battlefield"} onClick={fullscreen}><Icon name="full" size={16}/></button>
                <div className="corner c-tl"/><div className="corner c-tr"/><div className="corner c-bl"/><div className="corner c-br"/>
              </div>
              <div className="action-tray"><div className="tray-label"><Icon name="swords" size={19}/><span>Ability bar</span></div>
                <div className="ability-group">{abilities.map((a,i)=><button key={a.name} className={'ability ability-'+i} aria-label={a.name+", key "+(i+1)} title={a.name+" ["+(i+1)+"] · "+a.desc} onClick={()=>{if(active){game.current?.cast(i);canvas.current?.focus({preventScroll:true});}else{setSkill(i);setModal("skill");}}}><img src={'/art/'+a.img+'.webp'} alt=""/>{active&&combat.cooldowns?.[i]>0&&<span className="cooldown">{Math.ceil(combat.cooldownSeconds[i])}</span>}<kbd>{i+1}</kbd></button>)}</div>
                <label className="army-stance" title="Assault pursues enemies. Guard protects you. Focus attacks your marked target."><Icon name="users" size={17}/><span><small>Warband</small><select aria-label="Warband orders" value={stance} onChange={e=>orderStance(e.target.value as Stance)}><option value="assault">Assault</option><option value="guard">Guard</option><option value="focus">Focus</option></select></span><Icon name="chevron" size={11}/></label>
                <span className="tray-space"/><button className="control-link" onClick={()=>setModal("controls")}><Icon name="keys" size={18}/><span>Controls</span></button>
              </div>
            </div>
            <section className="battle-log"><div className="log-head"><h2><Icon name="list" size={17}/> Battle log</h2><div className="filter"><select aria-label="Filter battle log" value={logFilter} onChange={e=>setLogFilter(e.target.value)}>{["All events","Realm","Faction","Siege","Loot"].map(item=><option key={item}>{item}</option>)}</select><Icon name="chevron" size={12}/></div></div>
              <div className="log-lines" ref={logView} role="log" aria-label="Battle events">{(visibleLogs.length?visibleLogs:[]).map(l=><div className={'log-line type-'+l.type} key={l.id}><time>{l.stamp}</time><strong>{l.type}</strong><span>{l.text}</span></div>)}{!visibleLogs.length&&<p className="empty-log">{logs.length?"No "+logFilter.toLowerCase()+" events yet.":connection==="offline"?"Waiting for the realm connection.":"Opening the realm channel…"}</p>}</div>
            </section>
          </div>
          {tab==="War Map"&&<WarMap realm={realm} selected={selected} onSelect={setSelected} onTravel={id=>{setSelected(id);changeTab("Warfront");log("Realm","Travelled to "+realm.territories.find(t=>t.id===id)?.name+".");}} onFaction={chooseFaction} active={Boolean(realm.run)} busy={busy}/>}
          {tab==="Armory"&&<Armory hero={hero} onRecruit={recruit} onEquip={equip} active={Boolean(realm.run)} busy={busy}/>}
        </div>
        <Panels hero={hero} territory={territory} combat={combat} onMap={()=>changeTab("War Map")} onArmory={()=>changeTab("Armory")} active={active}/>
      </div>

    </main>
    <dialog ref={modalRef} aria-label={modal==="outcome"?"Siege results":modal==="controls"?"Combat controls":modal==="settings"?"Settings":modal==="retreat"?"Retreat order":"Ability details"} className="game-dialog" onCancel={e=>{e.preventDefault();closeDialog();}} onClick={e=>{if(e.target===e.currentTarget)closeDialog();}}>
      <div className="dialog-body"><button className="dialog-close icon-button" aria-label="Close panel" onClick={closeDialog}><Icon name="cross"/></button>
        {modal==="controls"&&<><div className="kicker"><i/>FIELD MANUAL</div><h2>Combat controls</h2><div className="control-list">{controls.map(([key,action])=><div key={key}><span>{action}</span><kbd>{key}</kbd></div>)}</div><p>Clear all three waves to increase your faction’s influence here. Break the siege ward with nearby attacks for bonus spoils.</p><p>Order your warband to assault enemies, guard you, or focus on the enemy you click.</p></>}
        {modal==="settings"&&<><div className="kicker"><i/>PREFERENCES</div><h2>Settings</h2><form className="name-form" onSubmit={e=>{e.preventDefault();void rename();}}><label htmlFor="champion-name">Champion name</label><div><input id="champion-name" value={championName} onChange={e=>{setChampionName(e.target.value);setNameError("");}} minLength={2} maxLength={20} autoComplete="off" disabled={Boolean(realm.run)}/><button className="quiet-btn" disabled={busy||Boolean(realm.run)||championName.trim()===hero.name}>Save</button></div>{nameError&&<small role="alert">{nameError}</small>}{realm.run&&<small>Return to camp to rename your champion.</small>}</form><div className="setting-line"><span>Combat audio</span><button className={'switch '+(sound?"on":"")} onClick={switchSound} role="switch" aria-checked={sound} aria-label="Combat audio"><i/></button></div><div className="setting-line"><span>Show minimap</span><button className={'switch '+(showMap?"on":"")} role="switch" aria-checked={showMap} onClick={switchMap} aria-label="Show minimap"><i/></button></div><button className="quiet-btn" onClick={()=>setModal("controls")}><Icon name="keys"/> Combat controls</button></>}
        {modal==="skill"&&<><div className="kicker"><i/>VANGUARD ABILITY</div><div className="skill-info"><img src={'/art/'+abilities[skill].img+'.webp'} alt=""/><div><h2>{abilities[skill].name}</h2><kbd>Key {skill+1}</kbd></div></div><p>{abilities[skill].desc}</p><button className="quiet-btn" onClick={closeDialog}>Return to battlefield</button></>}
        {modal==="retreat"&&<><div className="kicker"><i/>BATTLE ORDER</div><h2>Return to camp?</h2><p>Retreating ends this siege. Your champion and recruited soldiers return to camp.</p><div className="dialog-actions"><button className="quiet-btn" onClick={closeDialog}>Keep fighting</button><button className="command" onClick={()=>{setModal(null);game.current?.retreat();}}>Retreat</button></div></>}
        {modal==="outcome"&&outcome&&<><div className="kicker"><i/>{territory.name.toUpperCase()}</div><h2>{outcome.victory?"Siege victorious":outcome.retreated?"Warband recalled":"Champion fallen"}</h2><div className="result-stats"><div><strong>{outcome.kills}</strong><small>Enemies slain</small></div><div><strong>{seconds(outcome.elapsed)}</strong><small>Time in battle</small></div></div>{reward&&<><h3>Siege spoils</h3><p className="spoils"><Icon name="coin"/> {reward.gold} gold <span>+{reward.xp} XP</span></p>{reward.item&&<p>{reward.item.name} added to your armory.</p>}</>}{claimError&&<p role="alert">{claimError}</p>}{outcome.victory&&!reward&&<button className="command" disabled={busy} onClick={claim}>{busy?"Claiming spoils…":"Claim spoils"}</button>}{(!outcome.victory||reward)&&<button disabled={busy} className="command" onClick={backToCamp}>Return to camp</button>}</>}
      </div>
    </dialog>
    {notice&&<div className="notice" role="status"><Icon name="scroll" size={16}/>{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss message"><Icon name="cross" size={14}/></button></div>}
  </div>;
}
