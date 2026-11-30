import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=mkdtempSync(path.join(os.tmpdir(),'mournvale-')),pause=ms=>new Promise(r=>setTimeout(r,ms));
let proc,base;
async function start(){
 proc=spawn(process.execPath,['server.js'],{cwd:new URL('.',import.meta.url),env:{...process.env,PORT:'0',DATA_DIR:dir}});
 const port=await new Promise((resolve,reject)=>{proc.stdout.once('data',x=>resolve(String(x).trim().split(' ').at(-1)));proc.once('error',reject);proc.once('exit',c=>{if(c)reject(Error('Server exited '+c))})});
 base='http://127.0.0.1:'+port;
}
async function stop(){if(proc&&proc.exitCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill();await done}}
async function api(route,token,body){const res=await fetch(base+'/api/'+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const data=await res.json();assert.ok(res.ok,JSON.stringify(data));return data}
try{
 await start();const a=await api('new','',{}),b=await api('new','',{}),tokens=[a.token,b.token];
 await api('action',a.token,{op:'faction',faction:'Sunvein'});
 await api('action',b.token,{op:'recruit'});
 let s=await api('state',b.token);assert.equal(s.match.actors.length,2);assert.equal(s.me.troops,4);
 const id=s.match.id;let first=true;
 for(let i=0;i<420&&s.match.phase!=='won';i++){
   const enemy=s.match.foes[0];await Promise.all(tokens.map(t=>api('action',t,{op:'input',target:{x:enemy.x,y:enemy.y},attack:true,pulse:true,command:first})));first=false;
   await pause(100);s=await api('state',b.token);
 }
 assert.equal(s.match.phase,'won');assert.equal(s.match.kills,10);assert.equal(s.lands[0].tier,2);
 for(const t of tokens){
   const before=(await api('state',t)).me;assert.equal(before.victories,1);assert.ok(before.xp&&before.gear);
   for(let j=0;j<2;j++)assert.deepEqual((await api('action',t,{op:'claim',battle:id})).me,before);
 }
 const saved=s.me,owner=s.lands[0].owner;
 assert.equal((await api('action',a.token,{op:'travel',land:0,again:true})).match.tier,2);
 await stop();await start();s=await api('state',b.token);assert.deepEqual(s.me,saved);assert.equal(s.lands[0].owner,owner);assert.equal(s.match.tier,2);
 for(const land of [1,2])assert.equal((await api('action',a.token,{op:'travel',land})).match.land,land);
 console.log('PASS: two champions, faction and recruitment, three waves, boss loot, safe repeated receipts, next tier, travel and restart persistence.');
}finally{await stop();rmSync(dir,{recursive:true,force:true})}
