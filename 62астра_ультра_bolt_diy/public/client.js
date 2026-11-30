import {paint,thumbnail,portrait} from './art.js';
const $=id=>document.getElementById(id),canvas=$('game');
const names=['Bellgrave Gate','Sablefen Watch','Cinder Choir'],zones=['The Fallen Reach','The Drowned Reach','The Ember Reach'],bosses=['Bell Widow','Fen Oracle','Ash Cantor'];
const descriptions=['At the edge of the fallen kingdom, the last gate still stands.','Beneath the black reeds, the old marsh-wardens stir.','Ash falls like snow where the mountain choir once sang.'];
const roman=n=>n<10?['','I','II','III','IV','V','VI','VII','VIII','IX'][n]:String(n);
let token=localStorage.getItem('mournvale.warden'),state=null,lastPortrait='',busy=false,pending=[],target=null,auto=false,held=false,flash,sound=false,audio=null,lastEvt=0,lastMatch='',strikeOnce=false,pulseOnce=false,commandOnce=false,lastInput=0;
const keys=new Set(),cards=document.querySelector('.cards');
function toast(msg){$('toast').textContent=msg;$('toast').style.opacity=1;clearTimeout(flash);flash=setTimeout(()=>$('toast').style.opacity=0,2700)}
function chime(freq=220,shape='triangle'){
 if(!sound||!audio)return;const osc=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime;
 osc.type=shape;osc.frequency.setValueAtTime(freq,at);osc.frequency.exponentialRampToValueAtTime(freq*.55,at+.12);
 gain.gain.setValueAtTime(.045,at);gain.gain.exponentialRampToValueAtTime(.001,at+.16);osc.connect(gain).connect(audio.destination);osc.start(at);osc.stop(at+.17);
}
async function req(url,body){
 const response=await fetch('/api/'+url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const data=await response.json();if(!response.ok){const e=Error(data.error||'Connection interrupted');e.status=response.status;throw e}return data;
}
function queue(op,more={},after){pending.push({payload:{op,...more},after});cycle()}
function update(s){
 state=s;const m=s.match,c=s.me,land=m.land,mine=m.actors.find(a=>a.id===c.id);if(!mine)return;
 if(lastMatch!==m.id){lastMatch=m.id;lastEvt=m.events.at(-1)?.n||0;auto=false;target=null}
 const event=m.events.at(-1);if(event&&event.n>lastEvt){lastEvt=event.n;if(event.kind==='pulse')chime(390);if(event.kind==='slash')chime(110,'sawtooth');if(event.kind==='fall')chime(165)}
 $('online').textContent=m.actors.length+' online';$('landTitle').textContent=names[land];$('flavour').textContent=descriptions[land];$('tier').textContent=roman(m.tier);
 $('zone').textContent=zones[land].toUpperCase();$('phase').textContent={ready:'MUSTERING',fight:'SIEGE LIVE',won:'SECURED'}[m.phase];$('wave').textContent='WAVE 0'+m.wave+' / 03';
 $('hp').textContent=mine.hp>0?Math.ceil(mine.hp):'RISING';$('hpbar').style.width=100*mine.hp/mine.max+'%';
 $('order').textContent=mine.mode==='guard'?'Advance':'Regroup';$('command').title='Warband order: '+mine.mode;
 $('pulse').disabled=mine.pulse>.1||m.phase==='won';$('pulse').querySelector('span').textContent=mine.pulse>.1?mine.pulse.toFixed(1)+'s':'Vesper pulse';
 $('objective').textContent=m.phase==='won'?'Hold the standard':m.wave===3?'Slay the '+bosses[land]:['Breach the gate','Take the watch','Silence the choir'][land];
 $('objectiveText').textContent=m.phase==='won'?m.winner+' now holds this territory.':m.wave===3?'Watch the red wind-up. Close in after its strike.':'Break the defending host and draw out the '+bosses[land]+'.';
 const boss=m.wave===3&&m.foes[0];$('objectiveCount').textContent=boss?'Boss vitality':'Defenders fallen';$('kills').textContent=boss?Math.ceil(boss.hp)+' / '+boss.max:Math.min(9,m.kills)+' / 9';
 $('progress').style.width=(boss?100*boss.hp/boss.max:100*Math.min(9,m.kills)/9)+'%';
 $('rank').textContent='Level '+(1+Math.floor(c.xp/60))+' · Vanguard';$('xp').textContent=c.xp%60+' / 60';$('xpbar').style.width=(c.xp%60)/60*100+'%';
 $('troops').innerHTML=c.troops+' <small>/ 7</small>';$('gold').textContent=c.gold;$('faction').textContent=c.faction;$('recruit').disabled=c.troops>=7||c.gold<12;
 if(lastPortrait!==c.faction){portrait($('portrait'),c.faction);lastPortrait=c.faction}
 $('victory').hidden=m.phase!=='won';if(m.phase==='won'){$('receipt').textContent=c.last?.battle===m.id?c.last.loot+' · +'+c.last.xp+' XP · +'+c.last.gold+' silver':m.winner+' has claimed '+names[land]+'.';}
 [...cards.children].forEach((card,i)=>{card.classList.toggle('active',land===i);card.setAttribute('aria-pressed',String(land===i));card.querySelector('em').textContent=(s.lands[i].owner||'Unclaimed')+' · Tier '+roman(s.lands[i].tier);card.querySelector('.arrow').textContent=land===i?'◆':'↗'});
}
async function cycle(){
 if(busy||!state)return;busy=true;
 try{
   const item=pending.shift();
   if(item){update(await req('action',item.payload));item.after?.()}
   else{
    const dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
    const attack=keys.has(' ')||held||strikeOnce||auto;
    const payload={op:'input',dx,dy,attack,pulse:pulseOnce,command:commandOnce,target};
    const sending=dx||dy||attack||pulseOnce||commandOnce||target||lastInput;
    lastInput=dx||dy||attack;target=null;strikeOnce=pulseOnce=commandOnce=false;
    update(sending?await req('action',payload):await req('state'));
   }
 }catch(e){if(e.status)toast(e.message);else $('online').textContent='Reconnecting'}finally{busy=false}
}
async function boot(){
 try{
   if(token){try{update(await req('state'))}catch(e){if(e.status!==401)throw e;token=null}}
   if(!token){const s=await req('new',{});token=s.token;localStorage.setItem('mournvale.warden',token);update(s)}
 }catch{ $('online').textContent='Reconnecting';setTimeout(boot,1000) }
}
for(let i=0;i<3;i++){
 const b=document.createElement('button');b.innerHTML='<canvas width="140" height="65"></canvas><span class="cardInfo"><small>REGION '+roman(i+1)+'</small><strong>'+names[i]+'</strong><em>Unclaimed · Tier I</em></span><span class="arrow">↗</span>';b.setAttribute('aria-label','Travel to '+names[i]);cards.append(b);thumbnail(b.querySelector('canvas'),i);
 b.onclick=()=>{auto=false;queue('travel',{land:i},()=>{canvas.scrollIntoView({block:'nearest'});canvas.focus({preventScroll:true})})};
}
function draw(t){if(state)paint(canvas,state,matchMedia('(prefers-reduced-motion: reduce)').matches?0:t/1000);requestAnimationFrame(draw)}
function resetInput(){keys.clear();held=false;auto=false;target=null}
addEventListener('blur',resetInput);
const controls=['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright',' ','q','e'];
addEventListener('keydown',e=>{
 const key=e.key.toLowerCase();if($('dialog').open||!controls.includes(key)||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.target.closest?.('button,a')&&(key===' '||key.startsWith('arrow')))return;
 e.preventDefault();keys.add(key);if(key!==' ')auto=false;
 if(!e.repeat){if(key==='q')pulseOnce=true;if(key==='e')commandOnce=true;if(key===' ')strikeOnce=true;cycle()}
});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function aim(e){const rect=canvas.getBoundingClientRect();target={x:(e.clientX-rect.left)/rect.width*512,y:(e.clientY-rect.top)/rect.height*288};auto=true;cycle()}
canvas.addEventListener('pointerdown',e=>{canvas.focus();canvas.setPointerCapture(e.pointerId);aim(e)});
canvas.addEventListener('pointermove',e=>{if(canvas.hasPointerCapture(e.pointerId))aim(e)});
$('attack').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);held=strikeOnce=true;cycle()};
$('attack').onpointerup=$('attack').onpointercancel=()=>held=false;$('attack').onclick=()=>{strikeOnce=true;cycle()};
$('pulse').onclick=()=>{pulseOnce=true;cycle()};$('command').onclick=()=>{commandOnce=true;cycle()};
$('again').onclick=()=>queue('travel',{land:state.match.land,again:true},()=>toast('A new siege gathers.'));
$('recruit').onclick=()=>queue('recruit',{},()=>toast('A retainer joins your warband.'));
function modal(html){resetInput();$('modalbody').innerHTML=html;$('dialog').showModal()}
document.querySelector('.close').onclick=()=>$('dialog').close();
$('dialog').addEventListener('click',e=>{if(e.target===$('dialog'))$('dialog').close()});
$('guide').onclick=()=>modal('<div class="eyebrow">THE CHRONICLE</div><h2>Field guide</h2><p>Two hosts guard each territory. Break them to summon its sovereign.</p><ul><li><b>WASD / arrows</b> to move. Hold <b>Space</b> to strike nearby foes.</li><li><b>Tap or drag</b> on the ground to march and keep striking. The gold chevron marks your warden.</li><li><b>Q · Vesper pulse</b> hits a wide circle. <b>E · Advance</b> sends retainers out. Regroup brings them back.</li><li>Defeat the sovereign to take its relic, silver and XP. Your strongest relic equips automatically.</li><li>The banner dealing the most damage claims the land. Its next siege rises one tier.</li></ul><p><b>Equipped relic</b> · '+(state?.me.relics.find(r=>r.endsWith('+'+state.me.gear))||'Warden’s iron')+'</p>');
$('banner').onclick=()=>{if(!state)return;if(state.match.phase==='fight')return toast('Finish this siege to change your banner.');modal('<div class="eyebrow">ALLEGIANCE</div><h2>Choose a banner</h2><p>Your damage and your retainers’ damage count toward your banner’s claim.</p>'+['Gloamward','Sunvein'].map(f=>'<button class="modalaction '+(f===state.me.faction?'chosen':'')+'" data-f="'+f+'">'+f+(f===state.me.faction?' · pledged':'')+'</button>').join(''));document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>queue('faction',{faction:b.dataset.f},()=>{$('dialog').close();toast('Pledged to '+b.dataset.f+'.')}))};
$('sound').onclick=()=>{sound=!sound;if(sound){audio??=new AudioContext();audio.resume();chime(330)}$('sound').setAttribute('aria-label',sound?'Mute sound':'Enable sound');$('sound').querySelector('path').setAttribute('d',sound?'M3 8h3l4-4v12l-4-4H3zm10-2q4 4 0 8m2-10q6 6 0 12':'M3 8h3l4-4v12l-4-4H3zm10-1 4 6m0-6-4 6')};
boot();setInterval(cycle,105);requestAnimationFrame(draw);
