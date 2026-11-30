const W=512,H=288;
const themes=[
 ['#201c31','#5d4050','#b36a63','#e5a771','#ffd991','#4e354b','#483647','#493e44','#63504e','#786054','#91816b','#974c57'],
 ['#192933','#364b53','#648178','#cab893','#e8e7b5','#394c52','#323e43','#394c47','#4e6054','#697560','#889983','#527e75'],
 ['#301e29','#673642','#b65545','#e78452','#ffc379','#5e3540','#49353f','#55403e','#714e44','#926752','#b5916b','#c3533f']
];
function rand(seed){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
function pen(ctx){
  const rect=(c,x,y,w,h)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
  const poly=(c,points)=>{ctx.fillStyle=c;ctx.beginPath();for(let i=0;i<points.length;i+=2){const x=Math.round(points[i]),y=Math.round(points[i+1]);if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.closePath();ctx.fill()};
  const line=(c,x,y,xx,yy,size=1)=>{const steps=Math.max(Math.abs(xx-x),Math.abs(yy-y),1);for(let i=0;i<=steps;i++)rect(c,x+(xx-x)*i/steps,y+(yy-y)*i/steps,size,size)};
  return {rect,poly,line};
}
const cache=[];
function landscape(land){
  if(cache[land])return cache[land];
  const s=document.createElement('canvas');s.width=W;s.height=H;
  const c=s.getContext('2d'),{rect:r,poly:p,line:l}=pen(c),t=themes[land],g=rand(936+land*33);
  const sky=c.createLinearGradient(0,0,0,135);[0,.35,.7,1].forEach((n,i)=>sky.addColorStop(n,t[i]));r(sky,0,0,W,H);
  for(let i=0;i<65;i++){const x=g()*W,y=g()*74;r(i%4?'#b28e89':'#f7d8b0',x,y,1,1);if(i%11===0){r('#ae9187',x-1,y,3,1);r('#ae9187',x,y-1,1,3)}}
  const mx=[340,372,334][land],my=44,mr=[27,20,31][land];
  const glow=c.createRadialGradient(mx,my,8,mx,my,69);glow.addColorStop(0,'#ffc77755');glow.addColorStop(1,'#fbb67c00');r(glow,mx-70,my-70,140,140);
  for(let y=-mr;y<=mr;y++){const dx=Math.floor(Math.sqrt(mr*mr-y*y));r(y>14?t[3]:t[4],mx-dx,my+y,dx*2,1)}
  for(let i=0;i<19;i++){const x=mx+(g()-.5)*mr*1.4,y=my+(g()-.5)*mr*1.4;r(t[3],x,y,g()*5+1,1)}
  for(let i=0;i<48;i++){const x=g()*W,y=10+g()*85;const ink=y<40?t[1]:t[2];r(ink+'9a',x,y,5+g()*48,1);if(i%4===0)r(ink+'78',x+8,y-2,9+g()*22,2)}
  function ridge(base,amp,col,step){
    let points=[-2,155,-2,base],prev=base;
    for(let x=-2;x<W+step;x+=step){let next=base-g()*amp;points.push(x-step/2,(prev+next)/2+g()*4-2,x,next);prev=next}
    points.push(W+2,155);p(col,points);
  }
  ridge(111,47,t[2],13);ridge(119,42,t[5],11);ridge(128,30,t[6],8);
  function pine(x,y,h,ink,bright){
    r(ink,x-1,y-h*.65,2,h*.65);
    for(let i=0;i<4;i++){const top=y-h+h*i*.16,ww=h*(.08+i*.053);p(ink,[x,top,x+ww,top+h*.41,x+ww*.45,top+h*.38,x+ww*.64,top+h*.43,x-ww,top+h*.41]);if(bright)p(bright,[x,top+2,x-ww,top+h*.4,x-ww*.4,top+h*.33])}
  }
  for(let i=0;i<110;i++)pine(g()*W,120+g()*10,5+g()*15,t[6]);
  // The ruined abbey. Slender lancet windows, buttresses and split spires.
  function spire(x,ground,h,w,near=false){
    const ink=near?'#272632':t[6],light=near?'#55424a':t[5],roof=near?'#292535':t[6],y=ground-h;
    r(ink,x-w/2,y+h*.3,w,h*.7);r(light,x-w/2+1,y+h*.34,2,h*.62);
    p(roof,[x-w*.65,y+h*.32,x-w*.31,y+h*.22,x,y,x+w*.27,y+h*.22,x+w*.68,y+h*.32]);
    l(light,x-w*.62,y+h*.31,x,y,1);r(ink,x,y-5,1,8);r(ink,x-2,y-2,5,1);
    r(light,x-w*.62,y+h*.34,w*1.24,2);
    for(let q=0;q<3;q++)r(ink,x-w*.5+q*w*.43,y+h*.3-3,2,5);
    for(let i=0;i<2;i++) {const yy=y+h*(.43+i*.21);r('#252331',x-2,yy,4,6);r(near?t[3]:t[2],x-1,yy+1,1,4);r(light,x-3,yy+6,6,1)}
  }
  const shift=[2,-50,39][land];c.save();c.translate(shift,0);
  spire(176,128,62,9);spire(220,123,80,13);spire(240,130,56,10);
  p('#38323e',[142,131,143,103,163,103,168,84,171,78,174,86,183,93,194,93,197,75,202,85,207,88,208,126]);
  for(let i=0;i<4;i++){r(t[3],169+i*8,105-i%2*5,2,7)}
  if(land===0){
    p('#38313b',[155,132,155,103,164,95,172,82,187,100,190,129]);
    l('#756064',156,101,172,82);r('#51414a',158,105,25,23);
    for(let i=0;i<3;i++){const x=161+i*7;r('#23232c',x,106,4,12);p('#282630',[x,107,x+2,102,x+4,107]);r(t[3],x+1,107,1,8)}
  }
  spire(150,132,77,15,true);spire(204,135,99,19,true);spire(185,136,60,13,true);spire(229,136,53,14,true);
  c.restore();
  r(t[7],0,133,W,H-133);
  p(t[8],[0,130,90,126,185,133,270,126,354,132,440,125,512,138,512,162,429,151,375,161,276,154,187,160,108,149,0,158]);
  function track(y){return 259+(y-130)*.28+Math.sin(y*.045+land)*14}
  for(let y=130;y<H;y++){
    const hw=5+(y-130)*.38,xx=track(y);
    r(t[8],xx-hw+g()*3,y,hw*2,1);
    if(y%3===0)r(t[9],xx-hw+g()*hw*1.5,y,3+g()*hw*.4,1);
  }
  for(let i=0;i<170;i++){
    const x=g()*W,y=142+g()*148;if(Math.abs(x-track(y))<30)continue;
    const width=4+g()*22;p(t[8]+'77',[x,y,x+width*.4,y-2,x+width,y-1,x+width+3,y,x+3,y+2]);
  }
  for(let i=0;i<2600;i++){
    const x=g()*W,y=131+g()*156,road=Math.abs(x-track(y))<(y-130)*.35+5;
    const ink=road?(i%3?t[9]:t[7]):(i%5?t[8]:t[9]);r(ink,x,y,g()*5+1,1);
    if(!road&&i%11===0){r(t[6],x,y-2,1,3);r(t[9],x+2,y-1,1,2)}
  }
  if(land===1){
    // Irregular marsh pools, reflected light and sedge clumps.
    for(const [x,y,wide] of [[87,174,44],[424,227,49],[104,258,65],[336,146,30]]){
      for(let row=-7;row<=7;row++){
        const hw=Math.floor(Math.sqrt(1-(row/8)**2)*wide),off=Math.sin(row*.5)*3;
        r('#313f46',x-hw+off,y+row,hw*2,1);
        if(row%3===0)r('#737f71',x-hw+off+g()*hw,y+row,hw*(.3+g()*.5),1);
      }
      for(let a=0;a<13;a++){const xx=x-wide+g()*wide*2,yy=y+7+g()*3;l('#303d3c',xx,yy,xx-2,yy-7);l('#8b9277',xx,yy,xx+2,yy-5)}
    }
  }
  if(land===2){
    // Hot cracks in the cooling basalt flow.
    for(const [sx,sy,dir] of [[395,153,1],[87,176,-1],[370,228,1],[148,241,-1]]){
      let x=sx,y=sy;
      for(let n=0;n<10;n++){const xx=x+dir*(g()*10-2),yy=y+2+g()*4;l('#3b2b35',x-1,y,xx-1,yy,4);l('#aa5748',x,y,xx,yy,2);if(n%2)l('#e39061',x,y,xx,yy);x=xx;y=yy}
    }
  }
  function stone(x,y,w,h){
    const ink='#353039',mid=t[9],lit=t[10];
    p(ink,[x-3,y+1,x+w,y-1,x+w+4,y+2,x+4,y+4]);p(mid,[x,y,x+1,y-h+2,x+w*.65,y-h,x+w,y-h+3,x+w-1,y]);
    r(lit,x+1,y-h+2,2,h-3);r(t[8],x+w-2,y-h+3,2,h-3);r(t[6],x+3,y-h+4,w-5,1);
  }
  function wall(start,end,y){
    for(let x=start;x<end;x+=11){const rise=Math.floor(g()*4);stone(x,y+g()*2,12,10+rise);if((x-start)%22===0)stone(x,y-10,6,7)}
  }
  wall(17,159,142);wall(341,490,143);
  function tower(x,y){
    const w=21,h=38;
    r(t[6],x-13,y-3,31,6);r('#3b3640',x-9,y-h,w,h);r(t[9],x-9,y-h,4,h);
    for(let i=0;i<4;i++)r(t[7],x-9,y-h+7*i,w,1);
    r(t[10],x-12,y-h-3,26,3);r(t[6],x-12,y-h,26,2);
    for(let i=0;i<4;i++){r(t[8],x-11+i*7,y-h-7,5,5);r(t[10],x-11+i*7,y-h-7,5,1)}
    r('#25232b',x,y-27,4,13);r(t[3],x+1,y-25,1,7);stone(x-12,y+2,5,13);
  }
  tower(159+shift*.3,142);tower(341+shift*.3,143);
  if(land===1){
    function willow(x,y,scale){
      c.save();c.translate(x,y);c.scale(scale,scale);
      p('#363b42',[-5,1,-3,-18,-7,-41,-1,-52,0,-33,5,-36,11,-45,7,-29,2,-20,3,-2,8,0]);
      for(let n=0;n<90;n++){const dx=(g()-.5)*39,dy=-44+Math.abs(dx)*.44+g()*7;r(n%4?'#354449':'#485a54',dx,dy,3+g()*4,3+g()*9);if(n%3===0)r('#455550',dx,dy+5,1,8+g()*11)}
      c.restore();
    }willow(89,156,1.05);willow(422,158,1.32);
  }
  if(land===2){
    for(const [x,y,h] of [[88,163,34],[109,157,39],[405,153,36],[423,160,41]]){
      p('#39323a',[x-5,y,x-3,y-h+8,x+1,y-h,x+3,y-h+4,x+5,y]);l('#aa7360',x-3,y-h+8,x+1,y-h);r('#b98065',x-1,y-h+12,1,7);
    }
    for(let i=0;i<8;i++){let x=416+Math.sin(i*.7)*5;r(t[5]+'aa',x,90-i*5,7+i*2,3+i*.5)}
  }
  function banner(x,y,h){
    r('#31262e',x,y-h,2,h);r(t[10],x,y-h-4,1,h+3);r('#e5c28b',x-1,y-h-3,3,3);
    p(t[11],[x+2,y-h+2,x+17,y-h+4,x+16,y-h+22,x+10,y-h+18,x+3,y-h+21]);
    r('#d59b78',x+4,y-h+4,1,13);p('#dfb78b',[x+10,y-h+6,x+13,y-h+11,x+10,y-h+15,x+7,y-h+11]);
  }
  banner(123,160,40);banner(373,164,46);
  for(let i=0;i<29;i++){let x=g()*W,y=150+g()*127;if(Math.abs(x-260)<90)continue;stone(x,y,3+g()*8,2+g()*4)}
  for(const [x,y] of [[41,186],[70,161],[419,199],[461,157],[88,240],[407,260]]){stone(x,y,8,11);r(t[6],x+3,y-11,2,7);r(t[6],x+1,y-9,6,1)}
  function brazier(x,y){stone(x-5,y,11,6);r('#312c33',x-2,y-15,4,10);p('#26232c',[x-6,y-17,x+6,y-17,x+3,y-12,x-3,y-12]);r(t[10],x-6,y-17,12,1)}
  brazier(154,183);brazier(361,185);
  const dark='#25242d',lit='#39333c';
  for(const [x,y,h] of [[-2,160,72],[12,174,70],[32,151,52],[490,159,61],[506,179,89],[18,216,77],[-3,247,91],[491,227,65],[509,271,98],[-4,290,89],[30,291,43],[483,293,58]])pine(x,y,h,dark,lit);
  for(let i=0;i<38;i++){const x=g()*W,y=285+g()*15;pine(x,y,5+g()*9,dark)}
  cache[land]=s;return s;
}
export function thumbnail(canvas,land){
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(landscape(land),75,12,365,136,0,0,canvas.width,canvas.height);
}
function knight(c,a,kind,now,local){
 const {rect:r,poly:p,line:l}=pen(c);const hero=kind==='hero',foe=kind==='husk'||kind==='seer',boss=kind==='boss';
 const body=hero?1.24:boss?1.72:kind==='guard'?.80:.94;
 const outline='#211e2a',cloth=foe||boss?'#783d4d':a.faction==='Sunvein'?'#98633d':'#436279',shadow=foe||boss?'#442d3d':'#344052';
 const metal=foe||boss?'#a39788':'#c5c4ad',shine=foe||boss?'#d9b58e':'#eee3c5';
 c.save();c.translate(Math.round(a.x),Math.round(a.y));
 p('#211e2a90',[-11,0,-6,-2,7,-2,12,1,5,3,-8,3]);
 c.scale(body*(a.face||1),body);
 const bob=Math.sin(now*3+a.x)*.58;c.translate(0,Math.round(bob));if(a.hp<=0){c.rotate(-1.25);c.scale(.85,.85)}
 // Split cloak and feet, articulated shield arm, weathered plate and crested helm.
 p(outline,[-5,-18,3,-18,5,-10,6,-3,2,-4,-1,-2,-6,-2,-8,-3]);
 p(shadow,[-4,-17,3,-17,2,-10,4,-5,0,-6,-2,-4,-7,-4]);
 p(cloth,[-4,-17,0,-17,-2,-10,-6,-5,-6,-8]);r(outline,-4,-4,3,4);r(outline,2,-5,3,5);
 r(metal,-4,-5,2,3);r(metal,2,-5,2,3);r('#86664e',-4,-3,2,2);r('#86664e',2,-3,2,2);
 p(outline,[-5,-17,-2,-19,4,-18,6,-15,4,-8,1,-6,-4,-8]);
 p(metal,[-4,-16,-1,-18,3,-17,4,-14,2,-10,-2,-10]);r(shine,-3,-16,4,2);r(shadow,1,-14,3,3);r('#c99867',-3,-10,7,2);
 p(cloth,[-3,-8,3,-8,3,-3,0,-5,-3,-3]);r('#d8ad75',0,-8,1,4);
 if(local||hero){p('#6f3650',[-4,-23,-8,-25,-10,-23,-12,-22,-9,-21,-6,-22,-2,-20]);r('#bf7c77',-9,-24,5,1)}
 p(outline,[-4,-23,-1,-25,3,-24,5,-22,4,-17,0,-16,-4,-18]);
 p(metal,[-3,-22,0,-24,3,-23,4,-20,2,-17,-2,-18]);r(shine,-2,-22,4,2);r(outline,0,-20,5,2);r(foe||boss?'#ef996f':'#c4e7d3',1,-20,2,1);r(metal,3,-20,1,3);
 if(boss||foe){l(shine,-3,-22,-6,-26);l(metal,-6,-26,-5,-29);l(shine,2,-23,5,-26);r(shadow,5,-29,1,4)}
 if(boss){
   const hue=['#856477','#648b80','#a45d4d'][a.land];
   p(hue,[-5,-22,-2,-25,3,-25,5,-22,4,-18,7,-14,4,-11,0,-16,-4,-16,-7,-12,-8,-15]);
   r('#211f2a',-1,-21,5,4);r('#ffe0a6',0,-20,1,1);r('#ffe0a6',3,-20,1,1);
   if(a.land===0){for(const dx of [-6,-3,1,4]){l('#c9aa86',dx,-23,dx-2,-30+Math.abs(dx));r('#c5a884',dx-2,-30+Math.abs(dx),2,2)}}
   if(a.land===1){l('#b8b9a1',-3,-23,-6,-32);l('#b8b9a1',-5,-28,-9,-30);l('#b8b9a1',3,-23,7,-30);l('#b8b9a1',6,-28,10,-29)}
   if(a.land===2){p('#d88552',[-5,-23,-5,-30,-2,-26,0,-34,3,-26,6,-29,5,-22]);r('#ffd08a',0,-29,2,5)}
 }
 if(kind==='seer'||boss){l('#b29b7a',6,-1,10,-23,2);p('#f1a161',[8,-24,10,-29,12,-25,11,-21]);r('#ffe0a0',10,-25,1,3)}
 else {l(outline,5,-11,12,-24,3);l(metal,6,-12,13,-25,2);l(shine,7,-14,13,-25);l('#d7ab6f',3,-15,9,-11);r('#7c5c48',4,-12,2,3)}
 p(outline,[-7,-16,-1,-15,-1,-9,-4,-6,-8,-10]);p(cloth,[-6,-15,-2,-14,-2,-10,-4,-8,-7,-11]);l('#d7ba87',-6,-14,-5,-10);r('#d5b47f',-5,-13,3,1);
 if(a.hit>0)r('#ffdea5',1,-15,3,3);
 c.restore();
}
export function paint(canvas,state,time){
 const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
 const {rect:r,poly:p}=pen(c),m=state.match,land=m.land;
 c.drawImage(landscape(land),0,0);
 for(const [x,y] of [[154,166],[361,168]]){
   const n=Math.floor(time*7+x)%4;
   const glow=c.createRadialGradient(x,y,1,x,y,13);glow.addColorStop(0,'#f2a45952');glow.addColorStop(1,'#f2a45900');r(glow,x-13,y-13,26,26);
   p('#d55e40',[x-4,y,x-3,y-5,x-1,y-3,x+n-2,y-11,x+2,y-6,x+4,y-4,x+3,y]);p('#ffd287',[x-2,y,x,y-6,x+2,y]);
 }
 const list=[];
 for(const a of m.actors){for(const u of a.units)list.push([{...u,faction:a.faction},'guard']);list.push([a,'hero'])}
 for(const e of m.foes)list.push([e,e.kind]);
 list.sort((a,b)=>a[0].y-b[0].y);
 for(const [a,k] of list){
   const own=a.id===state.me.id;
   if(own){c.strokeStyle='#e6c387';c.lineWidth=1;c.beginPath();c.ellipse(a.x,a.y+1,13,4,0,0,Math.PI*2);c.stroke()}
   if(a.wind>0){c.strokeStyle='#e38667';c.beginPath();c.ellipse(a.x,a.y, k==='boss'?32:15,k==='boss'?12:6,0,0,Math.PI*2);c.stroke()}
   knight(c,a,k,time,own);
   if(own){const y=a.y-38;p('#f5d697',[a.x-3,y-2,a.x+3,y-2,a.x,y+1]);}
   if(a.max&&a.hp<a.max&&a.hp>0){const y=a.y-(k==='boss'?53:k==='hero'?35:30);r('#29232c',a.x-8,y,16,2);r(k==='hero'?'#a9cbb2':'#dd8472',a.x-8,y,16*a.hp/a.max,1)}
 }
 for(const e of m.events){const age=m.clock-e.t;if(age<0||age>.42)continue;const k=age/.42;
   c.save();c.globalAlpha=1-k;
   if(e.kind==='pulse'||e.kind==='boom'||e.kind==='revive'){c.strokeStyle=e.kind==='boom'?'#ec9874':'#f7dbaa';c.lineWidth=2;c.beginPath();c.ellipse(e.x,e.y,Math.max(1,k*(e.kind==='pulse'?83:32)),Math.max(1,k*19),0,0,Math.PI*2);c.stroke()}
   else if(e.kind==='slash'){c.translate(e.x,e.y-10);c.scale(e.face,1);p('#fce6ad',[5,-16,17,-12,23,-6,25,2,21,-3,14,-10])}
   else for(let i=0;i<5;i++)r('#dba177',e.x+Math.cos(i*2)*k*13,e.y-5-k*9+Math.sin(i)*4,2,2);
   c.restore();
 }
 for(let i=0;i<15;i++){const x=(i*71+time*(3+i%3))%W,y=135+((i*31-time*(3+i%4))%135+135)%135;r(i%3?'#bd8b6277':'#ddb27b',x,y,1,1)}
}
export function portrait(canvas,faction){
 const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
 const bg=c.createLinearGradient(0,0,48,48);bg.addColorStop(0,'#625248');bg.addColorStop(1,'#35333c');c.fillStyle=bg;c.fillRect(0,0,48,48);
 c.save();c.scale(2.5,2.5);knight(c,{x:10,y:31,face:1,faction},'hero',0,false);c.restore();
}
