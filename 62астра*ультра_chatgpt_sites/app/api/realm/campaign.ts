export const factions = ["iron", "cinder", "hollow"] as const;
export type Faction = typeof factions[number];

const fronts = [
  {id:"keep", name:"Cinderwatch Keep", tier:1, iron:38, cinder:42, hollow:20},
  {id:"crossing", name:"Sable Crossing", tier:2, iron:39, cinder:27, hollow:34},
  {id:"spire", name:"The Hollow Spire", tier:3, iron:31, cinder:23, hollow:46},
] as const;

export type Banner = {territory:string, iron:number, cinder:number, hollow:number, victories:number};

export function territories(banners: Banner[]) {
  return fronts.map(front => {
    const conquest = banners.find(banner => banner.territory === front.id);
    const points = {iron:front.iron + (conquest?.iron ?? 0), cinder:front.cinder + (conquest?.cinder ?? 0), hollow:front.hollow + (conquest?.hollow ?? 0)};
    const owner = factions.reduce((best, faction) => points[faction] > points[best] ? faction : best, factions[0] as Faction);
    const total = points.iron + points.cinder + points.hollow;
    const influence = {iron:0,cinder:0,hollow:0};
    const shares = factions.map(faction => {
      const share = 100 * points[faction] / total;
      influence[faction] = Math.floor(share);
      return {faction, fraction:share - influence[faction]};
    }).sort((a,b) => b.fraction - a.fraction);
    const remainder = 100 - influence.iron - influence.cinder - influence.hollow;
    for (const {faction} of shares.slice(0,remainder)) influence[faction]++;
    return {id:front.id, name:front.name, owner, influence, tier:Math.min(10, front.tier + Math.floor((conquest?.victories ?? 0) / 4))};
  });
}

export const starterItem = {id:"watchblade",name:"Watchguard Blade",bonus:4,rarity:"Common"};

const relics = [
  {id:"ember-edge",name:"Ember Edge"},
  {id:"duskwake",name:"Duskwake Maul"},
  {id:"oathbreaker",name:"Oathbreaker Lance"},
  {id:"sunken-star",name:"Sunken Star"},
  {id:"vigil",name:"Blade of the Last Vigil"},
] as const;

export function itemInfo(id:string) {
  const [key, rank] = id.split(".");
  const relic = relics.find(item => item.id === key);
  if (!relic) return starterItem;
  const tier = Number(rank) || 1;
  const index = relics.indexOf(relic);
  return {id, name:relic.name + (tier > 1 ? " +" + tier : ""), bonus:6 + 3*tier + index, rarity:tier > 4 ? "Legendary" : tier > 1 || index > 2 ? "Epic" : "Rare"};
}

export interface HeroRow {
  account:string; public_id:string; name:string; faction:Faction; gold:number; experience:number; troops:number;
  equipped:string; wins:number; run_id:string|null; territory:string|null; tier:number; started:number;
  pulses:number; strikes:number; x:number; y:number; ward_id:string|null;
}

export interface Receipt {gold:number; xp:number; item:string; influence:number}

export function earnedLoot(runId:string, tier:number) {
  const index = parseInt(runId.slice(0,8),16) % relics.length;
  return {gold:125+35*tier, xp:250+90*tier, influence:10+tier*2, item:relics[index].id+"."+tier};
}

export function seed(zone:string, tier:number) {
  return (fronts.findIndex(front => front.id === zone)+1)*7927 + tier*457;
}
