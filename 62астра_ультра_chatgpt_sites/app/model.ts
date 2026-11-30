export const factions = {
  iron:{name:"Iron Covenant",color:"#c5574d",desc:"The sworn defenders of the March."},
  cinder:{name:"Cinder Pact",color:"#c39956",desc:"Free companies bound by fire and coin."},
  hollow:{name:"Hollow Veil",color:"#9582be",desc:"The last oathkeepers of the Veiled Spire."},
};
export type Faction = keyof typeof factions;
export type Item = {id:string,name:string,bonus:number,rarity:string};
export type Territory = {id:string,name:string,owner:Faction,influence:Record<Faction,number>,tier:number};
export type Hero = {id:string,name:string,level:number,xp:number,xpNext:number,gold:number,faction:Faction,troops:number,equipped:string,inventory:Item[],wins:number};
export type Ward = {id:string,x:number,y:number,hp:number,maxHp:number,open:boolean};
export type Run = {id:string,territory:string,startedAt:number,tier:number,seed:number,ward?:Ward};
export type Realm = {hero:Hero,territories:Territory[],players:Peer[],online:number,run:Run|null,reward?:{gold:number,xp:number,item?:Item,influence:number}};
export type Peer = {id:string,name:string,faction:string,x:number,y:number,action:string,seq:number,actionAt:number};
export const initialHero:Hero={id:"",name:"Varek",level:30,xp:0,xpNext:1000,gold:320,faction:"iron",troops:2,equipped:"",inventory:[],wins:0};
export const grounds:Territory[]=[
  {id:"keep",name:"Cinderwatch Keep",owner:"cinder",tier:1,influence:{iron:38,cinder:42,hollow:20}},
  {id:"crossing",name:"Sable Crossing",owner:"iron",tier:2,influence:{iron:39,cinder:27,hollow:34}},
  {id:"spire",name:"The Hollow Spire",owner:"hollow",tier:3,influence:{iron:31,cinder:23,hollow:46}}
];
export const terrainLore:Record<string,string>={keep:"Hold the ruined battlements against the Cinderwatch garrison.",crossing:"Break the companies blockading the old river road.",spire:"Dislodge the host that holds the Veil’s ruined watchtower."};
export const abilities=[
  {name:"Cleave",img:"cleave",desc:"Sweep your blade through enemies in front of you."},
  {name:"Cinder Nova",img:"eruption",desc:"Ignite a ring of fire around your champion."},
  {name:"Rift Vortex",img:"vortex",desc:"Draw nearby enemies into a damaging rift."},
  {name:"Aegis Ward",img:"ward",desc:"Raise a protective ward against incoming blows."}
];
export const numeral=(n:number)=>["","I","II","III","IV","V","VI","VII","VIII","IX","X"][n]||String(n);
export type Stance="assault"|"guard"|"focus";
export type Phase="ready"|"active"|"won"|"lost"|"retreated";
export type CombatState={phase:Phase,hp:number,maxHp:number,mana:number,maxMana:number,wave:number,waves:number,kills:number,total:number,enemiesLeft:number,cooldowns:number[],cooldownSeconds:number[],elapsed:number,x:number,y:number,enemies:{x:number,y:number}[]};
export const ready:CombatState={phase:"ready",hp:1000,maxHp:1000,mana:240,maxMana:240,wave:0,waves:3,kills:0,total:0,enemiesLeft:0,cooldowns:[0,0,0,0],cooldownSeconds:[0,0,0,0],elapsed:0,x:.52,y:.68,enemies:[]};
export type CombatController = {start:(o:object)=>void,setStance:(s:Stance)=>boolean,retreat:()=>void,cast:(n:number)=>void,setPeers:(p:Peer[])=>void,setWard:(w?:Ward)=>void,setPreview:(o:object)=>void,setPaused:(b:boolean)=>void,destroy:()=>void};
export type LogLine={id:number,stamp:string,text:string,type:string};
