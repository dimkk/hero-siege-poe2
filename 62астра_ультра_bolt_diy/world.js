import {randomUUID} from 'node:crypto';

export const lands = [
  {name:'Bellgrave Gate', zone:'The Fallen Reach', boss:'The Bell Widow', relic:'Widowglass Edge'},
  {name:'Sablefen Watch', zone:'The Drowned Reach', boss:'The Fen Oracle', relic:'Marshlight Edge'},
  {name:'Cinder Choir', zone:'The Ember Reach', boss:'The Ash Cantor', relic:'Canticle Edge'}
];
const banners = ['Gloamward','Sunvein'];
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function toward(a,b,speed,dt) {
  const d=distance(a,b);
  if(d<1) return;
  const k=Math.min(1,speed*dt/d);
  a.x+=k*(b.x-a.x); a.y+=k*(b.y-a.y);
}
export function createWorld(db,save){
  const matches=new Map(), online=new Map();
  function character() {
    const token=randomUUID();
    db.people[token]={id:randomUUID().slice(0,8), faction:banners[0], gold:24, xp:0, troops:3, gear:0, relics:[], victories:0};
    save(); return token;
  }
  function enlist(m,kind,index=0){
    const boss=kind==='boss', level=m.tier-1;
    const hp=boss?145+level*30:23+level*6+(kind==='seer'?6:0);
    const x=boss?295:135+(index*91+m.wave*41)%255;
    const y=boss?155:140+(index*29+m.wave*15)%58;
    m.foes.push({id:++m.serial,kind,land:m.land,x,y,hp,max:hp,cd:0,wind:0,face:1,hit:0});
  }
  function wave(m){
    m.wave++;
    if(m.wave===3) enlist(m,'boss');
    else for(let i=0;i<(m.wave===1?4:5);i++) enlist(m,(i+m.wave)%3===0?'seer':'husk',i);
  }
  function fresh(land){
    const m={id:randomUUID(),land,tier:db.lands[land].tier,phase:'ready',wave:0,kills:0,serial:0,foes:[],actors:new Map(),scores:new Map(),votes:{Gloamward:0,Sunvein:0},clock:0,events:[],seq:0};
    wave(m); matches.set(land,m); return m;
  }
  function join(token,land=0,again=false){
    const c=db.people[token];
    let m=matches.get(land);
    if(!m || (again && m.phase==='won')) m=fresh(land);
    const prev=online.get(token);
    if(prev&&prev!==m) prev.actors.delete(token);
    online.set(token,m);
    if(!m.actors.has(token)){
      const x=247+m.actors.size*18,y=228;
      const max=100+5*Math.floor(c.xp/60);
      const a={id:c.id,x,y,hp:max,max,face:1,cd:0,pulse:0,hit:0,mode:'guard',faction:c.faction,units:[],input:{},stamp:Date.now(),active:Date.now(),down:0};
      for(let i=0;i<c.troops;i++) a.units.push({x:x+(i-1)*18,y:y+9+Math.abs(i-1)*3,cd:i*.12,face:1,hit:0});
      m.actors.set(token,a);
    }
    if(!m.scores.has(token)) m.scores.set(token,0);
    m.actors.get(token).active=Date.now();
    return m;
  }
  function effect(m,kind,x,y,face=1){
    m.events.push({n:++m.seq,kind,x,y,face,t:m.clock});
    if(m.events.length>32)m.events.shift();
  }
  function reward(m){
    m.phase='won';
    for(const [token,score] of m.scores) if(score>0){
      const c=db.people[token];
      const xp=45+m.tier*20,gold=16+m.tier*5;
      c.xp+=xp;c.gold+=gold;c.victories++;c.gear=Math.max(c.gear,m.tier);
      const loot=lands[m.land].relic+' +'+m.tier;
      if(!c.relics.includes(loot)) c.relics.push(loot);
      c.last={battle:m.id,xp,gold,loot};
    }
    const winner=m.votes.Sunvein>m.votes.Gloamward?'Sunvein':'Gloamward';
    db.lands[m.land]={owner:winner,tier:m.tier+1};
    m.winner=winner; save();
  }
  function strike(m,token,e,power){
    if(!e||e.hp<=0)return;
    const amount=Math.min(e.hp,power); e.hp-=amount;e.hit=.18;
    m.scores.set(token,(m.scores.get(token)||0)+amount);
    m.votes[db.people[token].faction]+=amount;
  }
  function nearest(a,es){let t=null,d=Infinity;for(const e of es){if(e.hp<=0)continue;const n=distance(a,e);if(n<d){d=n;t=e}}return t}
  function input(token,v){
    const m=online.get(token); if(!m)return;
    const a=m.actors.get(token); if(!a)return;
    a.active=Date.now();
    if(m.phase==='won')return;
    const dx=clamp(Number(v.dx)||0,-1,1),dy=clamp(Number(v.dy)||0,-1,1);
    let target=v.target&&Number.isFinite(v.target.x)&&Number.isFinite(v.target.y)?{x:clamp(v.target.x,15,497),y:clamp(v.target.y,131,277)}:null;
    if(m.phase==='ready'&&(dx||dy||v.attack||v.pulse||target||v.command))m.phase='fight';
    a.input={dx,dy,attack:!!v.attack};a.stamp=Date.now();
    if(dx||dy)a.target=null;
    if(target)a.target=target;
    if(v.command)a.mode=a.mode==='guard'?'advance':'guard';
    if(v.pulse&&a.pulse<=0&&a.hp>0&&m.phase==='fight'){
      a.pulse=4.5;effect(m,'pulse',a.x,a.y);
      for(const e of m.foes) if(distance(a,e)<85)strike(m,token,e,26+db.people[token].gear*2);
    }
  }
  function tick(dt){
    for(const m of matches.values()){
      for(const [t,a] of m.actors) if(Date.now()-a.active>14000){m.actors.delete(t);online.delete(t)}
      if(m.phase!=='fight'||!m.actors.size)continue;
      m.clock+=dt;
      for(const [token,a] of m.actors){
        const c=db.people[token];
        a.cd=Math.max(0,a.cd-dt);a.pulse=Math.max(0,a.pulse-dt);a.hit=Math.max(0,a.hit-dt);
        if(a.hp<=0){
          a.down-=dt;
          if(a.down<=0){a.hp=a.max;a.x=248;a.y=239;effect(m,'revive',a.x,a.y)}
          continue;
        }
        let {dx=0,dy=0,attack=false}=Date.now()-a.stamp<650?a.input:{};
        if(dx||dy){const len=Math.max(1,Math.hypot(dx,dy));a.x+=dx/len*62*dt;a.y+=dy/len*62*dt;if(dx)a.face=Math.sign(dx)}
        else if(a.target){toward(a,a.target,64,dt);if(distance(a,a.target)<2)a.target=null;}
        a.x=clamp(a.x,15,497);a.y=clamp(a.y,131,277);
        const foe=nearest(a,m.foes);
        if(foe&&distance(a,foe)<35&&(attack||a.target)&&a.cd<=0){
          a.face=foe.x>=a.x?1:-1;a.cd=.38;effect(m,'slash',a.x,a.y,a.face);
          for(const e of m.foes)if(distance(a,e)<36)strike(m,token,e,13+c.gear*2);
        } else if(attack&&a.cd<=0){a.cd=.38;effect(m,'slash',a.x,a.y,a.face)}
        for(let i=0;i<a.units.length;i++){
          const u=a.units[i],foe=nearest(u,m.foes);u.cd-=dt;u.hit=Math.max(0,u.hit-dt);
          const chase=foe&&(a.mode==='advance'||distance(foe,a)<49);
          const dest=chase?foe:{x:a.x+Math.cos((i+.5)*2.4)*21,y:a.y+Math.sin((i+.5)*2.4)*12+9};
          if(chase && distance(u,foe)<13){
            if(u.cd<=0){u.face=foe.x>u.x?1:-1;u.cd=1.15;u.hit=.22;strike(m,token,foe,3+c.gear*.5)}
          }else {if(Math.abs(dest.x-u.x)>2)u.face=Math.sign(dest.x-u.x);toward(u,dest,44,dt)}
        }
      }
      for(const e of m.foes){
        if(e.hp<=0)continue;
        e.hit=Math.max(0,e.hit-dt);e.cd-=dt;
        const a=nearest(e,m.actors.values());if(!a)continue;
        const boss=e.kind==='boss',range=boss?[27,47,33][m.land]:e.kind==='seer'?53:13;
        if(e.wind>0){
          e.wind-=dt;
          if(e.wind<=0){effect(m,boss?'boom':'lash',e.x,e.y,e.face);for(const p of m.actors.values())if(p.hp>0&&distance(p,e)<range+8){p.hp=Math.max(0,p.hp-(boss?17:4));p.hit=.2;if(!p.hp){p.down=2.6;p.target=null}}}
        }else if(distance(e,a)>range){e.face=a.x>e.x?1:-1;toward(e,a,boss?[19,15,25][m.land]:22,dt)}
        else if(e.cd<=0){e.wind=boss?[.8,1,.6][m.land]:.48;e.cd=boss?[2.4,2.8,2.1][m.land]:1.8;}
      }
      const dead=m.foes.filter(e=>e.hp<=0);
      for(const e of dead){effect(m,'fall',e.x,e.y);m.kills++}
      m.foes=m.foes.filter(e=>e.hp>0);
      if(!m.foes.length){if(m.wave===3)reward(m);else wave(m)}
    }
  }
  function action(token,body){
    let m=online.get(token)||join(token);
    const c=db.people[token]; const a=m.actors.get(token);
    if(body.op==='travel'&&Number.isInteger(body.land)&&lands[body.land])m=join(token,body.land,!!body.again);
    if(body.op==='faction'&&banners.includes(body.faction)){
      if(m.phase==='fight')throw Error('Finish this siege to change your banner.');
      c.faction=a.faction=body.faction;save();
    }
    if(body.op==='recruit'){
      if(c.troops>=7)throw Error('Warband is at full strength.');
      if(c.gold<12)throw Error('A retainer costs 12 silver.');
      c.gold-=12;c.troops++;a.units.push({x:a.x+7,y:a.y+4,face:1,cd:0,hit:0});save();
    }
    if(body.op==='input')input(token,body);
    // Settlement occurs only when the simulation transitions to victory. Claim is a receipt read.
    if(body.op==='claim'&&c.last?.battle!==body.battle)throw Error('There is no reward receipt for this siege.');
    return snapshot(token);
  }
  function snapshot(token){
    const m=online.get(token)||join(token),a=m.actors.get(token);a.active=Date.now();
    return {me:db.people[token],lands:db.lands,match:{id:m.id,land:m.land,tier:m.tier,phase:m.phase,wave:m.wave,kills:m.kills,winner:m.winner,foes:m.foes,actors:[...m.actors.values()].map(({input,stamp,active,target,...p})=>p),events:m.events,clock:m.clock}};
  }
  return {character,join,action,tick,snapshot};
}
