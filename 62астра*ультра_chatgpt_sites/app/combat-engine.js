// The simulation uses a 1000 × 620 world. Its projection fits the available stage.
const WORLD_W = 1000, WORLD_H = 620, WAVES = 3;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pickNearest = (a, group) => group.reduce((best, b) => (!best || dist(a, b) < dist(a, best)) ? b : best, null);
const STANCES = new Set(['assault','guard','focus']);
const ABILITIES = [
  {name: 'Cleave', action: 'attack', mana: 0, cd: .64},
  {name: 'Cinder Nova', action: 'nova', mana: 44, cd: 5.8},
  {name: 'Rift Vortex', action: 'vortex', mana: 60, cd: 9.5},
  {name: 'Aegis Ward', action: 'ward', mana: 34, cd: 11},
];
const FOES = {
  revenant: {hp:126, damage:17, speed:44, reach:33, period:1.65, size:.88, name:'Hollow Guard'},
  imp: {hp:86, damage:13, speed:65, reach:27, period:1.3, size:.78, name:'Cinder Fiend'},
  archer: {hp:101, damage:24, speed:37, reach:180, period:2.65, size:.88, name:'Ashbow'},
  warden: {hp:540, damage:48, speed:34, reach:49, period:2.2, size:1.4, name:'Siege Warden'},
};
function randomStream(seed) {
  let s = 2166136261;
  for (const c of String(seed ?? 1729)) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => { s += 0x6d2b79f5; let t = Math.imul(s ^ s >>> 15, 1 | s); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const NORTH=[[40,433],[190,367],[440,282],[680,244],[950,282]];
const SOUTH=[[40,459],[180,522],[340,582],[550,582],[755,496],[950,401]];
const GROUNDS={
  keep:[NORTH,SOUTH],
  crossing:[[[40,248],[180,222],[600,231],[950,287]],[[40,318],[180,368],[445,465],[690,565],[800,536],[950,434]]],
  spire:[[[40,278],[225,231],[500,218],[780,225],[950,275]],[[40,454],[200,542],[420,584],[720,579],[950,465]]],
};
function boundary(x, points) {
  for(let i=1;i<points.length;i++) if(x<=points[i][0]) return lerp(points[i-1][1],points[i][1],(x-points[i-1][0])/(points[i][0]-points[i-1][0]));
  return points[points.length-1][1];
}
function countTroops(troops) {
  if(typeof troops==='number') return Math.max(0,troops|0);
  if(Array.isArray(troops)) return troops.reduce((total,unit)=>total+(typeof unit==='number'?unit:Number(unit?.count??1)),0);
  if(troops && typeof troops==='object') return Object.values(troops).reduce((total,v)=>total+(Number(v?.count??v)||0),0);
  return 0;
}

export function createCombat(canvas, callbacks={}) {
  const ctx=canvas.getContext('2d',{alpha:true});
  const {onUpdate,onEvent,onPresence,onComplete}=callbacks;
  const art=new Map(), keys=new Set(), peers=new Map();
  const envArt={hero:'hero',peer:'hero',soldier:'soldier',revenant:'raider',warden:'boss',imp:'imp',archer:'archer'};
  let alive=true;
  for(const [kind,name] of Object.entries(envArt)) {
    const img=new Image();
    img.onload=()=>{ if(alive) art.set(kind,img); };
    img.src='/art/'+name+'.png';
  }
  let settings={territory:'keep',tier:1,troops:2,power:0,maxHp:1000,maxMana:240,seed:1729};
  function onGround(a) {
    a.x=clamp(a.x,44,945);
    const edges=GROUNDS[settings.territory]||GROUNDS.keep;
    a.y=clamp(a.y,boundary(a.x,edges[0]),boundary(a.x,edges[1]));
    return a;
  }
  function stepToward(a,b,amount) {
    const d=dist(a,b); if(d<.3) return false;
    const step=Math.min(amount,d);
    a.x+=(b.x-a.x)*step/d;a.y+=(b.y-a.y)*step/d;
    if(Math.abs(b.x-a.x)>2) a.facing=b.x<a.x?-1:1;
    onGround(a);return true;
  }

  let rng=randomStream(settings.seed), phase='ready', elapsed=0, wave=1, kills=0,total=0, waitWave=0;
  let t=0, lastTime=performance.now(), lastHud=-1,lastBeat=-1, anim=0, sequence=Date.now(), paused=false;
  let width=1,height=1,unit=1, sx=1,sy=1;
  let enemies=[], army=[], effects=[], shots=[], loose=[], rifts=[];
  let target=null, goal=null, hover=null, cursor=null, dashCD=0, ward=0, hurtFlash=0, shake=0;
  let stance='assault',focusTarget=null;
  let hero={}, cds=[0,0,0,0];
  const embers=Array.from({length:35},(_,i)=>{const r=randomStream(811+i);return {x:r(),y:r(),v:5+r()*13,age:r()*9,life:3+r()*7,size:.8+r()*1.5};});
  const event=(type,text,extra={})=>onEvent?.({type,text,...extra});
  const sound=(kind)=>{if(typeof callbacks.sound==='function')callbacks.sound(kind);};
  const waveSize=n=>n*2+4;
  const setSize=()=>{
    const box=canvas.getBoundingClientRect();
    width=Math.max(1,box.width);height=Math.max(1,box.height);
    const dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(width*dpr); canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.imageSmoothingEnabled=false;
    sx=width/WORLD_W;sy=height/WORLD_H;
    unit=clamp(Math.min(width/940,height/510),.50,1.7);
  };
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(setSize):null;
  ro?.observe(canvas);window.addEventListener('resize',setSize);setSize();
  const readState=()=>({
    phase,stance,hp:Math.ceil(Math.max(0,hero.hp)),maxHp:hero.maxHp,mana:Math.floor(hero.mana),maxMana:hero.maxMana,
    wave,waves:WAVES,kills,total,enemiesLeft:enemies.length,cooldowns:cds.map((v,i)=>clamp(v/ABILITIES[i].cd,0,1)),
    cooldownSeconds:cds.map(v=>Math.ceil(Math.max(0,v))),elapsed:Math.floor(elapsed),
    x:hero.x/WORLD_W,y:hero.y/WORLD_H,enemies:enemies.map(e=>({x:e.x/WORLD_W,y:e.y/WORLD_H,boss:e.kind==='warden'})),
  });
  const pushHud=()=>{lastHud=t;onUpdate?.(readState());};
  const announceAction=(action,immediate=true)=>{
    if(phase!=='active')return;
    if(immediate) sequence++;
    lastBeat=t;
    onPresence?.({x:hero.x/WORLD_W,y:hero.y/WORLD_H,action,seq:sequence});
  };
  function spawnEnemy(kind,x,y) {
    const tier=clamp(Number(settings.tier)||1,1,24), stats=FOES[kind];
    const hp=Math.round(stats.hp*(1+.11*(tier-1))*(1+(wave-1)*.085));
    const enemy=onGround({kind,x,y,hp,maxHp:hp,damage:stats.damage*(1+.065*(tier-1)),
      speed:stats.speed,reach:stats.reach,period:stats.period,size:stats.size,offset:rng()*10,
      facing:x>hero.x?-1:1,counter:1.1+rng()*1.35,windup:0,attackTimer:0,flash:0,walk:0,walking:false,
      stagger:0,stomp:5,mark:null,shotType:'',elite:kind==='warden'});
    enemies.push(enemy);
    return enemy;
  }
  function spawnWave(preview=false) {
    const starts=[[265,391],[683,306],[758,397],[365,501],[657,467],[500,306],[215,445],[813,332],[477,520],[587,360]];
    for(let i=0;i<waveSize(wave);i++) {
      const xy=starts[i%starts.length], jitter=preview?0:15;
      const kind=wave===WAVES && i===waveSize(wave)-1?'warden':
        (settings.territory==='crossing'?['archer','revenant','imp','archer','revenant','archer','revenant']:
          settings.territory==='spire'?['imp','archer','revenant','imp','archer','imp','revenant']:
          ['revenant','archer','revenant','imp','imp','revenant','archer'])[(i+(wave-1)*2)%7];
      spawnEnemy(kind,xy[0]+(rng()-.5)*jitter,xy[1]+(rng()-.5)*jitter);
    }
  }
  function reset(options={},preview=true) {
    settings={...settings,...options};rng=randomStream(settings.seed??settings.territory);
    if(STANCES.has(options.stance))stance=options.stance;
    focusTarget=null;
    const maxHp=Math.max(100,Number(settings.maxHp)||1000), maxMana=Math.max(50,Number(settings.maxMana)||240);
    hero=onGround({kind:'hero',x:495,y:410,hp:maxHp,maxHp,mana:maxMana,maxMana,
      power:clamp(Number(settings.power)||0,0,150),facing:-1,walk:0,walking:false,flash:0,attackTimer:0,offset:0,size:1.06});
    phase=preview?'ready':'active';elapsed=0;wave=1;kills=0;total=waveSize(1)+waveSize(2)+waveSize(3);
    target=null;goal=null;hover=null;cursor=null;dashCD=0;ward=0;hurtFlash=0;shake=0;waitWave=0;lastBeat=-1;
    enemies=[];army=[];effects=[];shots=[];loose=[];rifts=[];cds=[0,0,0,0];keys.clear();
    const troops=clamp(countTroops(settings.troops),0,12),count=Math.min(troops,5);
    for(let i=0;i<count;i++){
      const x=hero.x-53-(i%2)*36+(i>2?93:0),y=hero.y+19+Math.floor(i/2)*28;
      const soldiers=1+Math.floor((troops-i-1)/count), hp=180*soldiers;
      army.push(onGround({kind:'soldier',x,y,hp,maxHp:hp,soldiers,slot:i,facing:1,walk:0,walking:false,
        counter:i*.41+.5,attackTimer:0,flash:0,size:.79,offset:rng()*10}));
    }
    spawnWave(preview);
    pushHud();
  }
  const addFx=(type,x,y,options={})=>effects.push({type,x,y,age:0,life:.5,...options});
  function spray(x,y,color,n=9,force=1) {
    for(let i=0;i<n;i++){
      const angle=rng()*Math.PI*2,speed=(16+rng()*67)*force;
      addFx('spark',x,y,{color,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed*.6-22,life:.24+rng()*.35,size:1+rng()*2});
    }
  }
  function hurtEnemy(e,damage,critical=false,source=hero) {
    if(!e || e.hp<=0 || phase!=='active') return;
    if(siegeWard?.open)damage*=1.2;
    e.hp=Math.max(0,e.hp-damage);e.flash=.15;e.stagger=e.elite?.04:.14;
    if(e.windup>0 && !e.elite && critical)e.windup=0;
    const d=dist(source,e)||1,knock=e.elite?2:critical?11:4;
    e.x+=(e.x-source.x)/d*knock;e.y+=(e.y-source.y)/d*knock;onGround(e);
    spray(e.x,e.y-20,critical?'#ffd889':'#bf785d',critical?10:4);
    addFx('number',e.x+(rng()-.5)*14,e.y-40,{value:String(Math.round(damage)),color:critical?'#ffe292':'#ece3d4',life:.65,big:critical});
    if(e.hp>0)return;
    kills++;if(target===e)target=null;
    if(focusTarget===e)focusTarget=null;
    addFx('fallen',e.x,e.y,{kind:e.kind,facing:e.facing,size:e.size,life:2.7});
    spray(e.x,e.y-13,e.elite?'#ffd780':'#b9623c',e.elite?28:8);
    if(e.elite||rng()<.34)loose.push({x:e.x,y:e.y,age:0,heal:e.elite?65:24});
    if(e.elite)event('boss','Siege Warden defeated.');
  }
  function hurtAlly(a,value) {
    if(!a || a.hp<=0)return;
    let damage=value;
    if(a===hero) {
      if(hero.invul>0)return;
      if(ward>0){damage*=.23;spray(a.x,a.y-24,'#9ecfff',5);}
      if(stance==='guard'){
        const guard=pickNearest(hero,army.filter(soldier=>soldier.hp>0));
        if(guard&&dist(hero,guard)<92){
          const blocked=Math.min(guard.hp,damage*.35);
          damage-=blocked;hurtAlly(guard,blocked);
          spray(guard.x,guard.y-19,'#9bb7b6',3);
        }
      }
      hurtFlash=.45;
    }
    a.hp=Math.max(0,a.hp-damage);a.flash=.22;
    addFx('number',a.x,a.y-44,{value:'−'+Math.round(damage),color:'#ff9990',life:.7});
    if(a===hero && a.hp<=0)finish(false);
    else if(a!==hero && a.hp<=0)addFx('fallen',a.x,a.y,{kind:'soldier',facing:a.facing,size:a.size,life:2.4});
  }
  function slash(source,angle,color='#f2c897',reach=65) {
    source.attackTimer=.34;
    addFx('slash',source.x,source.y,{angle,color,reach,life:.32});
  }
  function cast(slot) {
    if(phase!=='active'||paused)return false;
    const skill=ABILITIES[slot];if(!skill)return false;
    if(cds[slot]>.01)return false;
    if(hero.mana<skill.mana){
      if(t-(hero.manaMessage??-2)>1.2){event('warning','Mana is recovering.');hero.manaMessage=t;}
      return false;
    }
    hero.mana-=skill.mana;cds[slot]=skill.cd;
    const live=enemies.filter(e=>e.hp>0),nearest=target?.hp>0?target:pickNearest(hero,live);
    if(nearest && slot!==3)hero.facing=nearest.x<hero.x?-1:1;
    const angle=nearest?Math.atan2(nearest.y-hero.y,nearest.x-hero.x):(hero.facing>0?0:Math.PI);
    const strength=1+hero.power*.012+(Math.max(1,Number(settings.tier)||1)-1)*.027;
    if(slot===0){
      slash(hero,angle,'#ffe6af',76);
      for(const e of live) if(dist(hero,e)<85) {
        const relative=Math.atan2(Math.sin(Math.atan2(e.y-hero.y,e.x-hero.x)-angle),Math.cos(Math.atan2(e.y-hero.y,e.x-hero.x)-angle));
        if(Math.abs(relative)<1.95 || dist(hero,e)<32) {const crit=rng()<.17;hurtEnemy(e,(42+rng()*15)*strength*(crit?1.6:1),crit);}
      }
    } else if(slot===1){
      shake=3.0;hero.attackTimer=.4;
      addFx('nova',hero.x,hero.y,{reach:178,life:.58,color:'#ff9a51'});spray(hero.x,hero.y-4,'#ffd278',32,2.3);
      for(const e of live) if(dist(hero,e)<178)hurtEnemy(e,(83+rng()*13)*strength,true);
    } else if(slot===2){
      hero.attackTimer=.4;
      let where=nearest&&dist(hero,nearest)<245?nearest:hero;
      rifts.push({x:where.x,y:where.y,age:0,duration:2.85,tick:0,power:strength});
      addFx('nova',where.x,where.y,{reach:107,life:.5,color:'#b899ff'});
    } else {
      ward=4.8;hero.hp=Math.min(hero.maxHp,hero.hp+hero.maxHp*.095);
      addFx('nova',hero.x,hero.y,{reach:89,life:.5,color:'#91bbdf'});
      addFx('number',hero.x,hero.y-47,{value:'WARD',color:'#b7dbf1',life:.9});
      for(const a of army)if(a.hp>0 && dist(hero,a)<120)a.hp=Math.min(a.maxHp,a.hp+49);
    }
    announceAction(skill.action);sound(skill.action);pushHud();return true;
  }
  function dash() {
    if(phase!=='active'||paused||dashCD>0)return;
    let dx=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0);
    let dy=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);
    if(!dx && !dy && (goal||cursor)){const dir=goal||cursor;dx=dir.x-hero.x;dy=dir.y-hero.y;}
    if(!dx && !dy)dx=hero.facing;
    const m=Math.hypot(dx,dy)||1,orig={x:hero.x,y:hero.y};
    hero.x+=dx/m*99;hero.y+=dy/m*99;onGround(hero);
    if(dx)hero.facing=dx<0?-1:1;
    for(let i=0;i<7;i++)spray(lerp(orig.x,hero.x,i/7),lerp(orig.y,hero.y,i/7),'#c29d79',3,.65);
    hero.invul=.31;dashCD=3.2;goal=null;announceAction('dash');sound('dash');
  }
  function finish(victory,reason) {
    if(phase!=='active')return;
    phase=reason==='retreated'?'retreated':victory?'won':'lost';keys.clear();goal=null;target=null;
    shots=[];rifts=[];hero.walking=false;ward=0;
    for(const a of [...army,...enemies]){a.walking=false;a.windup=0;}
    sound(victory?'victory':reason==='retreated'?'retreat':'death');
    pushHud();onComplete?.({victory,reason:reason??(victory?'victory':'defeat'),kills,waves:victory?WAVES:Math.max(0,wave-1),elapsed:Math.floor(elapsed)});
  }
  let siegeWard=null;
  function setWard(w) {
    if(!w){siegeWard=null;return;}
    const prev=siegeWard;
    siegeWard={x:(Number(w.x)||.62)*WORLD_W,y:(Number(w.y)||.55)*WORLD_H,
      hp:Math.max(0,Number(w.hp)||0),maxHp:Math.max(1,Number(w.maxHp)||300),open:!!w.open||Number(w.hp)===0,cycleId:w.cycleId};
    if(prev&&!prev.open&&siegeWard.open){
      addFx('nova',siegeWard.x,siegeWard.y,{color:'#f9c17d',reach:136,life:.9});
      spray(siegeWard.x,siegeWard.y-20,'#e7a961',28,1.7);
      event('ward','Siege ward shattered. Party damage increased by 20%.');
    }else if(prev&&prev.hp>siegeWard.hp)spray(siegeWard.x,siegeWard.y-27,'#ed915c',7);
  }
  function remoteAction(a,action) {
    if(phase!=='active'||!action)return;
    const live=enemies.filter(e=>e.hp>0);
    a.attackTimer=.32;
    if(action==='attack'){
      const victim=pickNearest(a,live);
      const angle=victim?Math.atan2(victim.y-a.y,victim.x-a.x):0;
      slash(a,angle,'#a7d8dc',62);
      if(victim&&dist(a,victim)<80)hurtEnemy(victim,29,false,a);
    }else if(action==='nova'||action==='vortex'){
      const radius=action==='nova'?145:108,color=action==='nova'?'#f5a267':'#b293f1';
      addFx('nova',a.x,a.y,{color,reach:radius,life:.55});
      for(const e of live)if(dist(a,e)<radius)hurtEnemy(e,action==='nova'?48:36,false,a);
    }else if(action==='ward'){
      addFx('nova',a.x,a.y,{color:'#98cbef',reach:103,life:.65});
      if(dist(hero,a)<106){ward=Math.max(ward,2.6);hero.hp=Math.min(hero.maxHp,hero.hp+40);}
    }else if(action==='dash')spray(a.x,a.y-3,'#aacedd',9);
  }
  function setPeers(list=[]) {
    const seen=new Set();
    for(const entry of list||[]){
      if(!entry?.id || !Number.isFinite(Number(entry.x)) || !Number.isFinite(Number(entry.y)))continue;
      const id=String(entry.id),x=clamp(Number(entry.x),0,1)*WORLD_W,y=clamp(Number(entry.y),0,1)*WORLD_H;
      seen.add(id);
      const old=peers.get(id),token=entry.actionAt??entry.seq;
      if(!old) {
        peers.set(id,{id,kind:'peer',x,y,tx:x,ty:y,name:String(entry.name||'Ally').slice(0,22),
          facing:-1,hp:100,maxHp:100,offset:0,size:1,walk:0,attackTimer:0,flash:0,walking:false,token});
      } else {
        old.tx=x;old.ty=y;
        if(token!=null && token!==old.token){old.token=token;remoteAction(old,entry.action??entry.skill);}
      }
    }
    for(const id of peers.keys())if(!seen.has(id))peers.delete(id);
  }
  function updateHero(dt) {
    hero.invul=Math.max(0,(hero.invul||0)-dt);dashCD=Math.max(0,dashCD-dt);ward=Math.max(0,ward-dt);
    for(let i=0;i<cds.length;i++)cds[i]=Math.max(0,cds[i]-dt);
    hero.mana=Math.min(hero.maxMana,hero.mana+dt*8.2);
    let dx=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0);
    let dy=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);
    hero.walking=false;
    if(dx||dy) {
      goal=null;target=null;
      const m=Math.hypot(dx,dy);
      hero.x+=dx/m*dt*135;hero.y+=dy/m*dt*135;onGround(hero);hero.walking=true;
      if(dx)hero.facing=dx<0?-1:1;
    }else if(target?.hp>0){
      if(dist(hero,target)>57)hero.walking=stepToward(hero,target,dt*135);
      else cast(0);
    }else if(goal){
      if(siegeWard&&!siegeWard.open && goal.ward && dist(hero,siegeWard)<63)cast(0);
      else if(dist(hero,goal)>3)hero.walking=stepToward(hero,goal,dt*135);
      else goal=null;
    }
    if(keys.has(' '))cast(0);
    if(t-lastBeat>=.95)announceAction(hero.walking?'move':'idle',false);
  }
  function setStance(order) {
    if(!STANCES.has(order))return false;
    if(stance===order)return true;
    stance=order;
    if(order==='focus'&&target?.hp>0)focusTarget=target;
    pushHud();
    return true;
  }
  function updateArmy(dt) {
    const live=enemies.filter(e=>e.hp>0), squad=army.filter(a=>a.hp>0);
    const threats=stance==='guard'?live.filter(e=>dist(hero,e)<96):live;
    const focus=stance==='focus'?(focusTarget?.hp>0?focusTarget:pickNearest(hero,live)):null;
    for(const a of squad){
      a.counter-=dt;a.walking=false;
      const candidate=focus?.hp>0?focus:pickNearest(a,threats.filter(e=>e.hp>0));
      if(candidate && (stance!=='guard'||dist(a,hero)<128)){
        if(dist(a,candidate)>39)a.walking=stepToward(a,candidate,dt*(stance==='guard'?91:76));
        else if(a.counter<=0){
          a.counter=1.8 + a.slot*.044;
          slash(a,Math.atan2(candidate.y-a.y,candidate.x-a.x),'#d1d0b6',41);
          hurtEnemy(candidate,(10.5 + (Number(settings.tier)||1)*1.3)*a.soldiers,false,a);
        }
      }else{
        const angle=a.slot*2.4-.65;
        const dest=onGround({x:hero.x+Math.cos(angle)*43,y:hero.y+Math.sin(angle)*37});
        if(dist(a,dest)>6)a.walking=stepToward(a,dest,dt*(stance==='guard'?132:93));
      }
    }
    return squad;
  }
  function updateFoes(dt,squad) {
    const friends=[hero,...squad];
    for(const e of enemies){
      if(e.hp<=0)continue;
      e.walking=false;e.counter-=dt;e.stagger=Math.max(0,e.stagger-dt);e.stomp-=dt;
      if(e.stagger>0)continue;
      if(e.windup>0) {
        e.windup-=dt;
        if(e.windup<=0 && e.mark?.hp>0){
          const mark=e.mark,a=Math.atan2(mark.y-e.y,mark.x-e.x);
          if(e.shotType==='stomp'){
            addFx('nova',e.x,e.y,{color:'#d87549',reach:113,life:.55});
            for(const f of friends)if(f.hp>0 && dist(e,f)<112)hurtAlly(f,e.damage*1.65);
            shake=3;
          }else if(e.kind==='archer'){
            e.attackTimer=.3;
            const d=dist(e,mark)||1;
            shots.push({x:e.x,y:e.y-9,vx:(mark.x-e.x)/d*205,vy:(mark.y-e.y)/d*205,life:1.75,damage:e.damage});
          }else{
            slash(e,a,'#d49378',e.reach+7);
            if(dist(e,mark)<e.reach+19)hurtAlly(mark,e.damage);
          }
          e.counter=e.period*(.88+rng()*.28);
        }
        continue;
      }
      const mark=pickNearest(e,friends.filter(f=>f.hp>0));
      if(!mark||phase!=='active')continue;
      const d=dist(e,mark);
      e.facing=mark.x<e.x?-1:1;
      if(e.elite && e.stomp<=0 && d<115){
        e.mark=mark;e.shotType='stomp';e.windup=1.05;e.stomp=6.2;
        addFx('danger',e.x,e.y,{reach:113,life:1.05,color:'#ec805f'});continue;
      }
      if(d>e.reach) e.walking=stepToward(e,mark,e.speed*dt);
      else if(e.counter<=0){
        e.mark=mark;e.shotType=e.kind==='archer'?'ranged':'melee';e.windup=e.kind==='archer'?.65:e.elite?.68:.32;
        if(e.kind==='archer')addFx('glint',e.x,e.y-37,{life:.65,color:'#f69967'});
      }
    }
    // Keep silhouettes apart, so a crowded melee remains readable.
    const bodies=[...enemies.filter(e=>e.hp>0),...squad,hero];
    for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
      const a=bodies[i],b=bodies[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),gap=a.elite||b.elite?29:20;
      if(d<gap && d>.01){
        const f=(gap-d)*Math.min(.37,dt*9)/d;
        if(a!==hero){a.x-=dx*f;a.y-=dy*f;onGround(a);}
        if(b!==hero){b.x+=dx*f;b.y+=dy*f;onGround(b);}
      }
    }
  }
  function updateFields(dt) {
    for(const r of rifts){
      r.age+=dt;r.tick-=dt;
      for(const e of enemies)if(e.hp>0&&dist(e,r)<139){
        if(dist(e,r)>18)stepToward(e,r,dt*(e.elite?14:41));
        if(r.tick<=0)hurtEnemy(e,(17+rng()*6)*r.power,false,r);
      }
      if(r.tick<=0)r.tick=.46;
    }
    rifts=rifts.filter(r=>r.age<r.duration);
    for(const s of shots){
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
      for(const a of [hero,...army])if(a.hp>0&&dist(s,a)<17){
        hurtAlly(a,s.damage);s.life=0;break;
      }
    }
    shots=shots.filter(s=>s.life>0);
    for(const gem of loose){
      gem.age+=dt;
      const d=dist(hero,gem);
      if(d<84&&gem.age>.3)stepToward(gem,hero,dt*160);
      if(d<18&&gem.age>.3){
        const heal=Math.min(gem.heal,hero.maxHp-hero.hp);hero.hp+=heal;hero.mana=Math.min(hero.maxMana,hero.mana+8);
        gem.collected=true;spray(hero.x,hero.y-4,'#e5a572',4);
        if(heal>3)addFx('number',hero.x,hero.y-30,{value:'+'+Math.round(heal),color:'#a6c58e',life:.64});
      }
    }
    loose=loose.filter(g=>!g.collected&&g.age<16);
  }
  function tick(dt) {
    t+=dt;
    for(const a of [hero,...army,...enemies,...peers.values()]){
      a.flash=Math.max(0,(a.flash||0)-dt);a.attackTimer=Math.max(0,(a.attackTimer||0)-dt);
      if(a.walking)a.walk=(a.walk||0)+dt*8;
    }
    for(const a of peers.values()){
      a.walking=Math.abs(a.tx-a.x)+Math.abs(a.ty-a.y)>3;
      if(Math.abs(a.tx-a.x)>3)a.facing=a.tx<a.x?-1:1;
      a.x=lerp(a.x,a.tx,Math.min(1,dt*6));a.y=lerp(a.y,a.ty,Math.min(1,dt*6));
    }
    for(const f of effects)f.age+=dt;
    effects=effects.filter(f=>f.age<f.life);shake=Math.max(0,shake-dt*12);hurtFlash=Math.max(0,hurtFlash-dt);
    if(phase!=='active'||paused)return;
    elapsed+=dt;updateHero(dt);
    const squad=updateArmy(dt);updateFoes(dt,squad);
    if(phase!=='active')return;
    updateFields(dt);
    enemies=enemies.filter(e=>e.hp>0);
    if(!enemies.length) {
      if(wave===WAVES){finish(true);return;}
      waitWave+=dt;
      if(waitWave>=2.1){
        wave++;waitWave=0;spawnWave();hero.hp=Math.min(hero.maxHp,hero.hp+hero.maxHp*.12);
        hero.mana=Math.min(hero.maxMana,hero.mana+43);
        event('wave',wave===WAVES?'The Siege Warden has entered the field.':'Reinforcements at the breach.',{wave});
      }
    }
    if(t-lastHud>=.12)pushHud();
  }
  function ellipse(x,y,rx,ry,fill,stroke,line=1) {
    ctx.beginPath();ctx.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,Math.PI*2);
    if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=line;ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function segment(x,y,dx,dy,color,lw=1){
    ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(dx,dy);ctx.stroke();
  }
  function groundGlow(x,y,r,color) {
    ctx.save();ctx.translate(x,y);ctx.scale(1,.45);
    const grad=ctx.createRadialGradient(0,0,0,0,0,r);grad.addColorStop(0,color);grad.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=grad;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore();
  }
  function label(text,x,y,color,big=false) {
    ctx.save();ctx.textAlign='center';ctx.textBaseline='bottom';
    ctx.font='bold '+Math.max(10,Math.round((big?16:12)*unit))+'px Georgia,serif';
    ctx.lineWidth=Math.max(2,2.7*unit);ctx.lineJoin='round';ctx.strokeStyle='#221b20';ctx.strokeText(text,x,y);
    ctx.fillStyle=color;ctx.fillText(text,x,y);ctx.restore();
  }
  function actorSize(a) {
    const depth=.9+.22*a.y/WORLD_H;
    return 78*unit*(a.size||1)*depth;
  }
  function drawActor(a,dead=false) {
    if(a.hp<=0&&!dead&&a!==hero)return;
    const kind=a.kind,own=kind==='hero',ally=kind==='soldier',peer=kind==='peer';
    const down=dead||(own&&phase==='lost'), selected=hover===a||target===a||(stance==='focus'&&focusTarget===a);
    const x=a.x*sx,y=a.y*sy,base=actorSize(a);
    const walking=a.walking&&!down&&!paused,hit=a.attackTimer>0&&!down,
      fallTime=dead?a.fade??0:0;
    const bounce=(walking?Math.abs(Math.sin(a.walk||0))*2.8:Math.max(0,.45*Math.sin(t*2.3+(a.offset||0))))*unit;
    const image=art.get(kind)||art.get(kind==='peer'?'hero':'revenant');
    if(!image)return;
    const h=base,w=h*image.width/image.height;
    const radius=(own?24:kind==='warden'?23:17)*unit*(a.size||1);
    ellipse(x,y,radius*1.02,radius*.34,'rgba(12,8,13,.48)');
    if(own&&!down){
      groundGlow(x,y,36*unit,'rgba(236,177,70,.18)');
      ellipse(x,y,25*unit,8.4*unit,null,'rgba(242,202,120,.8)',1.15*unit);
      // Four small burnished corners distinguish the player at a glance.
      for(let i=0;i<4;i++){
        const angle=Math.PI/4+i*Math.PI/2,px=x+Math.cos(angle)*25*unit,py=y+Math.sin(angle)*8.4*unit;
        ctx.fillStyle='#f3cb83';ctx.fillRect(px-unit,py-unit,2*unit,2*unit);
      }
    }else if(selected&&!down)ellipse(x,y,radius*1.2,radius*.44,null,'#c97c68',1.15*unit);
    if(own&&ward>0){
      const glow=.28+.12*Math.cos(t*5);ellipse(x,y-3*unit,28*unit,10*unit,'rgba(125,184,232,'+glow*.3+')','rgba(159,212,245,'+(glow+.2)+')',1.6*unit);
      ctx.save();ctx.strokeStyle='rgba(154,215,244,'+glow+')';ctx.lineWidth=1.5*unit;ctx.beginPath();ctx.ellipse(x,y-h*.44,30*unit,h*.52,0,Math.PI,Math.PI*2);ctx.stroke();ctx.restore();
    }
    ctx.save();ctx.translate(Math.round(x),Math.round(y-bounce));
    // The drawn knight and the raider asset face left at rest.
    const nativeDirection=kind==='hero'||kind==='peer'?-1:1;
    ctx.scale(a.facing===nativeDirection?1:-1,1);
    if(down) {ctx.globalAlpha=.74*(1-fallTime*.93);ctx.scale(1,.46);ctx.rotate((a.facing||1)*.99);}
    else if(walking)ctx.rotate(Math.sin(a.walk)*.023);
    else if(hit){const s=Math.sin(Math.min(1,a.attackTimer/.34)*Math.PI);ctx.translate((a.facing===nativeDirection?1:-1)*s*3*unit,0);ctx.rotate(s*.065);}
    if(a.flash>0)ctx.filter='brightness('+(1+a.flash*3.9)+') saturate(.8)';
    else if(peer)ctx.filter='hue-rotate(150deg) saturate(.75)';
    ctx.drawImage(image,-w*.5,-h,w,h);
    ctx.restore();
    if(down)return;
    const by=y-h-6*unit;
    if(!own && (!ally || a.hp<a.maxHp)){
      const bw=(kind==='warden'?54:peer?33:ally?24:30)*unit,bh=Math.max(2,3*unit);
      ctx.fillStyle='rgba(16,13,17,.92)';ctx.fillRect(Math.round(x-bw/2-1),Math.round(by-1),Math.ceil(bw+2),Math.ceil(bh+2));
      ctx.fillStyle=ally||peer?'#78a093':kind==='warden'?'#cc774c':'#a44442';
      ctx.fillRect(Math.round(x-bw/2),Math.round(by),Math.ceil(bw*clamp(a.hp/a.maxHp,0,1)),Math.ceil(bh));
      if(selected)label(FOES[kind]?.name||a.name||'Infantry',x,by-4*unit,'#ecd4b1');
      else if(peer)label(a.name,x,by-3*unit,'#b5d8d0');
    }else if(own){
      const cy=by-1.5*unit;
      ctx.fillStyle='#3d2b25';ctx.beginPath();ctx.moveTo(x-6*unit,cy-5*unit);ctx.lineTo(x+6*unit,cy-5*unit);ctx.lineTo(x,cy+2*unit);ctx.closePath();ctx.fill();
      ctx.fillStyle='#f5c575';ctx.beginPath();ctx.moveTo(x-4.3*unit,cy-4.4*unit);ctx.lineTo(x+4.3*unit,cy-4.4*unit);ctx.lineTo(x,cy+.1*unit);ctx.closePath();ctx.fill();
    }
  }
  function drawWard(){
    if(!siegeWard||phase==='ready')return;
    const w=siegeWard,x=w.x*sx,y=w.y*sy,z=unit,open=w.open;
    ctx.save();ctx.translate(x,y);ctx.scale(z,z);
    groundGlow(0,0,open?20:38,open?'rgba(126,107,79,.14)':'rgba(230,93,68,.38)');
    for(let i=0;i<2;i++)ellipse(0,0,19+i*4,7+i*1.8,null,open?'#746456':'#b86551',1);
    ctx.fillStyle='#342c30';ctx.beginPath();ctx.moveTo(-13,0);ctx.lineTo(-7,-8);ctx.lineTo(7,-9);ctx.lineTo(14,0);ctx.lineTo(5,3);ctx.lineTo(-7,3);ctx.closePath();ctx.fill();
    if(!open){
      const rise=-20+Math.sin(t*2.6)*2;
      ctx.translate(0,rise);
      ctx.fillStyle='#612c34';ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(8,0);ctx.lineTo(0,13);ctx.lineTo(-8,0);ctx.closePath();ctx.fill();
      ctx.fillStyle='#e27f65';ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(0,8);ctx.lineTo(-6,0);ctx.closePath();ctx.fill();
      segment(0,-13,5,0,'#f6ae86',1.5);
      ctx.fillStyle='#211a1b';ctx.fillRect(-20,-25,40,4);ctx.fillStyle='#df8d64';ctx.fillRect(-19,-24,38*w.hp/w.maxHp,2);
    }ctx.restore();
    if(cursor&&Math.hypot(cursor.x-w.x,cursor.y-w.y)<49)label(open?'Siege ward shattered':'Siege ward · '+Math.ceil(w.hp)+' / '+w.maxHp,x,y-52*z,'#f1cf9d');
  }
  function drawEffect(f) {
    const u=f.age/f.life,fade=1-u,x=f.x*sx,y=f.y*sy,reach=f.reach||60;
    ctx.save();
    if(f.type==='number'){
      ctx.globalAlpha=Math.min(1,fade*3);label(f.value,x,y-u*23*unit,f.color,f.big);
    }else if(f.type==='spark'){
      const px=x+(f.vx||0)*f.age*sx,py=y+((f.vy||0)*f.age+(f.age*f.age*45))*sy;
      ctx.globalAlpha=fade;ctx.fillStyle=f.color;ctx.fillRect(Math.round(px),Math.round(py),Math.max(1,f.size*unit),Math.max(1,f.size*unit));
    }else if(f.type==='slash'){
      ctx.translate(x,y-16*unit);ctx.scale(sx,sy*.82);ctx.rotate(f.angle);ctx.globalAlpha=fade;
      const arc=(offset,lw,color)=>{ctx.beginPath();ctx.arc(0,0,reach+offset,-1.1+u*1.5,.2+u*1.46);ctx.lineWidth=lw;ctx.strokeStyle=color;ctx.stroke();};
      arc(-1,5.2,f.color);arc(-6,1.8,'#f1e8c9');
    }else if(f.type==='nova'||f.type==='danger'){
      const danger=f.type==='danger',r=reach*(danger?1:(.17+.83*(1-(1-u)**2)));
      ctx.globalAlpha=danger?.42+u*.40:fade;ctx.setLineDash(danger?[4*unit,4*unit]:[]);
      ellipse(x,y,r*sx,r*sy*.64,danger?'rgba(196,75,48,.14)':null,f.color,Math.max(1,2.7*unit*fade));
      if(!danger){ctx.globalAlpha=fade*.45;ellipse(x,y,r*sx*.86,r*sy*.55,null,f.color,1.2*unit);}
    }else if(f.type==='glint'){
      const size=1+u*5;segment(x-size*unit,y,x+size*unit,y,f.color,1.4*unit);
      segment(x,y-size*unit,x,y+size*unit,f.color,1.4*unit);
    }else if(f.type==='target'){
      ctx.globalAlpha=fade;ellipse(x,y,(4+u*11)*unit,(2+u*4.5)*unit,null,f.color,1.5*unit);
    }
    ctx.restore();
  }
  function draw() {
    ctx.clearRect(0,0,width,height);ctx.save();
    if(shake>.3)ctx.translate(Math.sin(t*85)*shake*unit,Math.cos(t*77)*shake*unit*.55);
    for(const r of rifts){
      const fade=clamp((r.duration-r.age)*2,0,1);
      ctx.save();ctx.globalAlpha=fade;const x=r.x*sx,y=r.y*sy;
      groundGlow(x,y,95*unit,'rgba(104,61,162,.43)');
      for(let i=0;i<3;i++){
        ctx.strokeStyle=i%2?'#a98bc3':'#80609e';ctx.lineWidth=(2-i*.35)*unit;
        ctx.beginPath();ctx.ellipse(x,y,(38+i*16)*unit,(12+i*5)*unit,0,t*3+i*2,t*3+i*2+3.1);ctx.stroke();
      }ctx.restore();
    }
    for(const f of effects)if(f.type==='danger'||f.type==='target')drawEffect(f);
    drawWard();
    for(const g of loose){
      const x=g.x*sx,y=g.y*sy;groundGlow(x,y,10*unit,'rgba(239,160,96,.34)');
      ctx.save();ctx.translate(x,y-4*unit+Math.sin(t*4+g.x)*unit);ctx.rotate(Math.PI/4);ctx.fillStyle='#ce7151';ctx.fillRect(-2.7*unit,-2.7*unit,5.4*unit,5.4*unit);
      ctx.fillStyle='#f3b183';ctx.fillRect(-2.3*unit,-2.3*unit,2*unit,2*unit);ctx.restore();
    }
    const order=[...army,...enemies,hero,...peers.values(),...effects.filter(f=>f.type==='fallen').map(f=>({...f,fade:f.age/f.life,hp:0}))];
    order.sort((a,b)=>a.y-b.y);
    for(const a of order)drawActor(a,a.type==='fallen');
    for(const s of shots) {
      const x=s.x*sx,y=s.y*sy-13*unit,angle=Math.atan2(s.vy*sy,s.vx*sx);
      segment(x-Math.cos(angle)*10*unit,y-Math.sin(angle)*10*unit,x,y,'#d0ae7b',1.8*unit);
      ctx.fillStyle='#f8d397';ctx.fillRect(x-unit,y-unit,2*unit,2*unit);
    }
    for(const f of effects)if(f.type!=='fallen'&&f.type!=='danger'&&f.type!=='target')drawEffect(f);
    for(const e of embers){
      const age=(t+e.age)%e.life,alpha=Math.sin(Math.PI*age/e.life)*.65;
      const x=e.x*width+(Math.sin(age*.9+e.y*10)*5+age*2)*unit;
      const y=e.y*height-age*e.v*unit;
      if(y<0)continue;
      ctx.globalAlpha=alpha;ctx.fillStyle=e.x>.55?'#efac78':'#f3a15b';
      ctx.fillRect(Math.round(x),Math.round(y),e.size*unit,e.size*unit);
    }
    ctx.globalAlpha=1;
    if(hurtFlash>.05){
      const grad=ctx.createRadialGradient(width*.5,height*.6,width*.17,width*.5,height*.6,width*.65);
      grad.addColorStop(0,'rgba(86,18,18,0)');grad.addColorStop(1,'rgba(124,29,27,'+(hurtFlash*.52)+')');
      ctx.fillStyle=grad;ctx.fillRect(0,0,width,height);
    }
    ctx.restore();
  }
  function location(e){
    const box=canvas.getBoundingClientRect();return {x:(e.clientX-box.left)/Math.max(1,box.width)*WORLD_W,y:(e.clientY-box.top)/Math.max(1,box.height)*WORLD_H};
  }
  function hitTest(q) {
    const px=q.x*sx,py=q.y*sy;
    for(const e of [...enemies].sort((a,b)=>b.y-a.y)){
      const h=actorSize(e),rx=Math.max(14,h*.37),ry=Math.max(15,h*.53),dx=(px-e.x*sx)/rx,dy=(py-e.y*sy+h*.48)/ry;
      if(e.hp>0 && dx*dx+dy*dy<=1)return e;
    }return null;
  }
  function pointerMove(e){cursor=location(e);hover=hitTest(cursor);canvas.style.cursor=hover?'crosshair':'default';}
  function pointerLeave(){cursor=null;hover=null;}
  function pointerDown(e){
    if(e.button!==0&&e.button!==2)return;
    if(phase!=='active'||paused)return;
    e.preventDefault();canvas.focus({preventScroll:true});
    cursor=location(e);hover=hitTest(cursor);target=hover;
    const aimingWard=siegeWard&&!siegeWard.open&&Math.hypot(cursor.x-siegeWard.x,cursor.y-siegeWard.y+16)<40;
    if(target){
      focusTarget=target;
      goal=null;
      if(dist(hero,target)<80)cast(0);
      else addFx('target',target.x,target.y,{color:'#e9a184',life:.45});
    }else{
      goal=aimingWard?{x:siegeWard.x,y:siegeWard.y,ward:true}:onGround({...cursor});
      addFx('target',goal.x,goal.y,{color:aimingWard?'#f0a882':'#e2bd7d',life:.55});
      if(aimingWard && dist(hero,siegeWard)<78)cast(0);
    }
  }
  function keyDown(e) {
    const el=e.target;
    if(phase!=='active'||paused||e.ctrlKey||e.metaKey||e.altKey||el?.closest?.('input,textarea,select,[contenteditable=true],[role=dialog],dialog'))return;
    const k=e.key.toLowerCase(),slot=['1','2','3','4'].indexOf(k);
    if(slot>=0){e.preventDefault();if(!e.repeat)cast(slot);return;}
    if(k==='shift'){if(!e.repeat)dash();return;}
    if(['a','s','d','w','arrowleft','arrowright','arrowup','arrowdown',' '].includes(k)){
      if(k===' ' && el?.tagName==='BUTTON')return;
      e.preventDefault();keys.add(k);
      if(k===' '&&!e.repeat)cast(0);
    }
  }
  const keyUp=e=>keys.delete(e.key.toLowerCase());
  const blur=()=>keys.clear();
  const context=e=>{if(phase==='active')e.preventDefault();};
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);
  canvas.addEventListener('pointerleave',pointerLeave);canvas.addEventListener('contextmenu',context);
  canvas.style.touchAction='none';if(!canvas.hasAttribute('tabindex'))canvas.tabIndex=0;
  window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);window.addEventListener('blur',blur);
  function frame(now){
    if(!alive)return;
    const dt=Math.min(.054,Math.max(0,(now-lastTime)/1000));lastTime=now;
    if(!document.hidden){tick(dt);draw();}
    anim=requestAnimationFrame(frame);
  }
  reset({},true);draw();anim=requestAnimationFrame(frame);
  return {
    start(options={}){if(phase==='active')return false;paused=false;setWard(null);reset(options,false);setWard(options.ward);canvas.focus({preventScroll:true});announceAction('idle',false);return true;},
    setPreview(options={}){if(phase==='active')return false;setWard(null);reset(options,true);return true;},
    retreat(){if(phase!=='active')return false;finish(false,'retreated');return true;},
    cast,dash,setPeers,setWard,setStance,
    setPaused(value){paused=!!value;keys.clear();},
    getState:readState,
    destroy(){
      alive=false;cancelAnimationFrame(anim);ro?.disconnect();window.removeEventListener('resize',setSize);
      window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',blur);
      canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);
      canvas.removeEventListener('pointerleave',pointerLeave);canvas.removeEventListener('contextmenu',context);
    },
  };
}
