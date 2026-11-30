import type { ReactNode } from "react";

const shapes:Record<string,ReactNode> = {
  swords:<><path d="m4 3 4 1 12 13-3 3L4 7zM15 17l5-5M5 21l4-4M6 14l4 4M14 8l5-5 2 1-1 4-4 4"/></>,
  sword:<><path d="m5 19 3-3m-3-3 6 6m-4-5L18 3l3-1-1 4L9 17"/></>,
  map:<><path d="m3 5 6-3 6 3 6-3v16l-6 3-6-3-6 3zM9 2v16m6-13v16"/></>,
  helm:<><path d="m4 11 2-6 6-3 6 3 2 6-2 7-4 3v-7l4-3-6 1-6-1 4 3v7l-4-3z"/><path d="M12 3v6"/></>,
  chest:<><path d="M3 10V7l3-3h12l3 3v12H3zm0 0h18M7 4v15M17 4v15"/><path d="M10 10h4v4h-4z"/></>,
  settings:<><path d="m10 3 1-1h2l1 2 2 1 2-1 2 2-1 2 1 2 2 1v3l-2 1-1 2 1 2-2 2-2-1-2 1-1 2h-2l-1-2-2-1-2 1-2-2 1-2-1-2-2-1v-3l2-1 1-2-1-2 2-2 2 1z" transform="translate(1 0) scale(.91)"/><circle cx="12" cy="12" r="3"/></>,
  sound:<><path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>,
  mute:<><path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/></>,
  flag:<><path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/></>,
  scroll:<><path d="M5 3h13a2 2 0 0 1 2 2v3h-4V5a2 2 0 0 1 2-2M5 3c-2 0-2 2-2 4h3v12c0 3 4 3 4 0v-2h9v2c0 1-1 2-2 2H8m1-13h4m-4 4h4"/></>,
  list:<><path d="M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1"/></>,
  wave:<><path d="m2 13 4-2 3 5 4-12 3 10 2-3h4"/></>,
  keys:<><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m2 0h1m2 0h1m2 0h1m2 0h2M5 12h1m2 0h1m2 0h1m2 0h1m2 0h2M8 15h8"/></>,
  users:<><circle cx="9" cy="8" r="3"/><path d="M2 20v-2c0-6 14-6 14 0v2M16 5c5 0 5 6 0 6m2 3c4 0 4 4 4 6"/></>,
  cross:<path d="m5 5 14 14M19 5 5 19"/>,
  full:<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>,
  crown:<><path d="m2 6 6 4 4-7 4 7 6-4-3 12H5zM5 21h14"/></>,
  coin:<><path d="m12 2 8 5v10l-8 5-8-5V7z"/><path d="m12 6 4 3v6l-4 3-4-3V9z"/></>,
  shield:<><path d="m12 2 8 3v7c0 5-5 8-8 10-3-2-8-5-8-10V5z"/><path d="m8 11 3 3 5-6"/></>,
  gate:<><path d="M3 21V6h4V3h3v3h4V3h3v3h4v15H3ZM9 21v-6l3-3 3 3v6"/></>,
  chevron:<path d="m6 9 6 6 6-6"/>,
  plus:<path d="M12 4v16M4 12h16"/>,
  star:<path d="m12 2 3 6 6 4-6 3-3 7-3-7-6-3 6-4z"/>,
  tower:<><path d="m5 22 3-15h8l3 15zM6 7l6-6 6 6zM10 22v-5l2-2 2 2v5M12 8v4"/></>,
  check:<path d="m4 13 5 5L20 5"/>,
  compass:<><circle cx="12" cy="12" r="9"/><path d="m15 7-1 7-6 3 2-7z"/></>,
  mouse:<><rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 2v7M5 10h14"/></>,
  crystal:<><path d="m12 2 7 7-7 13L5 9zM5 9h14M12 2v20"/></>,
};
export function Icon({name,size=18,className=""}:{name:string,size?:number,className?:string}) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]||shapes.star}</svg>;
}
const coats:Record<string,string> = {
  iron:"M4 3l7 4 2-4 3 7 3-7 2 4 7-4-2 13-10 13L6 16zm4 7 6 9v-6zm16 0-6 3v6z",
  cinder:"M16 1l2 9 5-5-1 8 6-3-3 12-9 8-9-8L4 10l6 3-1-8 5 5zm0 13-4 7 4 5 4-5z",
  hollow:"M16 1l12 14-4 7-3-4-3 5-2 8-2-8-3-5-3 4-4-7zm0 6-5 8 5 3 5-3z"
};
export function Sigil({faction,size=26}:{faction:string,size?:number}){
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={'sigil sigil-'+faction}><path d={coats[faction]||coats.iron} fill="currentColor" fillRule="evenodd"/></svg>;
}
export function Brand(){return <div className="brand"><img src="/favicon.svg" width="42" height="46" alt=""/><span>ASHEN<span className="brand-second">FRONT</span></span></div>}
