import { env } from "cloudflare:workers";
import { earnedLoot, factions, itemInfo, seed, starterItem, territories, type Banner, type HeroRow, type Receipt } from "./campaign";

export const dynamic = "force-dynamic";

type Input = Record<string, unknown>;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const skills = new Set(["attack", "nova", "vortex", "ward", "dash"]);
const presenceWindow = 45_000;
const wardX = 0.62;
const wardY = 0.55;
const wardRadius = 0.20;
const wardDamage:Record<string,number> = {attack:45,nova:70,vortex:60};
const siegeLifetime = 2 * 60 * 60 * 1000;

class RealmFault extends Error {
  constructor(message:string, public status=400) { super(message); }
}

function requireId(input:unknown) {
  if (typeof input !== "string" || !uuidPattern.test(input)) throw new RealmFault("A valid order or siege ID is required.");
  return input;
}

function coordinate(value:unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new RealmFault("A position is required.");
  return Math.max(0,Math.min(1,value));
}

async function identify(request:Request) {
  const user = request.headers.get("oai-authenticated-user-id");
  if (user) return {account:"user:"+user,cookie:null};
  const saved = request.headers.get("cookie")?.match(/(?:^|;\s*)ashen_guest=([0-9a-f-]{36})(?:;|$)/i)?.[1];
  const token = saved && uuidPattern.test(saved) ? saved : crypto.randomUUID();
  if (token !== saved && request.method !== "GET") throw new RealmFault("Enter the realm before sending an order.",409);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  const account = "guest:"+Array.from(digest, byte => byte.toString(16).padStart(2,"0")).join("");
  const attributes = new URL(request.url).protocol === "https:" ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax";
  const cookie = token === saved ? null : "ashen_guest="+token+"; HttpOnly; "+attributes+"; Path=/api/realm; Max-Age=15552000";
  return {account,cookie};
}

function stmt(db:D1Database, sql:string, ...args:(string|number|null)[]) {
  return db.prepare(sql).bind(...args);
}

async function snapshot(db:D1Database, account:string, now:number) {
  const [heroRecords, bannerRecords, ownedRecords, peerRecords, onlineRecords, wardRecords] = await db.batch<Record<string,unknown>>([
    stmt(db,"SELECT * FROM heroes WHERE account=?",account),
    db.prepare("SELECT * FROM banners"),
    stmt(db,"SELECT item FROM equipment WHERE account=? ORDER BY item",account),
    stmt(db,`SELECT p.public_id AS id, p.name, p.faction, p.x, p.y, p.skill AS action,
      p.skill_at AS actionAt, p.seq, p.territory, p.troops
      FROM heroes me JOIN heroes p ON p.ward_id=me.ward_id AND p.territory=me.territory
      WHERE me.account=? AND p.account!=me.account AND p.seen>=?
      ORDER BY p.seen DESC LIMIT 32`,account,now-presenceWindow),
    stmt(db,"SELECT count(*) AS count FROM heroes WHERE seen>=?",now-presenceWindow),
    stmt(db,"SELECT w.id,w.hp,w.max_hp FROM wards w JOIN heroes h ON w.id=h.ward_id WHERE h.account=? AND h.run_id IS NOT NULL",account),
  ]);
  const hero = heroRecords.results[0] as unknown as HeroRow | undefined;
  if (!hero) throw new RealmFault("Enter the realm to create your hero.",409);
  const ward = wardRecords.results[0];
  const activeRun = hero.run_id && hero.territory ? {
    id:hero.run_id,territory:hero.territory,startedAt:hero.started,tier:hero.tier,seed:seed(hero.territory,hero.tier) + (hero.ward_id ? parseInt(hero.ward_id.slice(0,6),16) : 0),
    ward:ward ? {id:ward.id,x:wardX,y:wardY,hp:ward.hp,maxHp:ward.max_hp,open:ward.hp===0} : null,
  }:null;
  return {
    hero:{
      id:hero.public_id,name:hero.name,level:30+Math.floor(hero.experience/1000),
      xp:hero.experience%1000,xpNext:1000,gold:hero.gold,faction:hero.faction,troops:hero.troops,
      equipped:hero.equipped,inventory:[starterItem,...ownedRecords.results.map(row => itemInfo(String(row.item)))],
      wins:hero.wins,maxHp:1000,maxMana:240,
    },
    territories:territories(bannerRecords.results as unknown as Banner[]),players:peerRecords.results,
    online:Number(onlineRecords.results[0]?.count??1),run:activeRun,
  };
}

async function presence(db:D1Database, account:string, input:Input, now:number) {
  const x = coordinate(input.x), y = coordinate(input.y);
  if (!input.runId) {
    await stmt(db,"UPDATE heroes SET seen=?,x=?,y=? WHERE account=? AND run_id IS NULL",now,x,y,account).run();
    return;
  }
  const runId = requireId(input.runId);
  const skill = typeof input.skill === "string" && skills.has(input.skill) ? input.skill : null;
  const seq = typeof input.seq === "number" && Number.isSafeInteger(input.seq) && input.seq >= 0 ? input.seq : -1;
  const updates:D1PreparedStatement[] = [];
  const damage = skill ? (wardDamage[skill] ?? 0) : 0;
  if (damage > 0 && Math.hypot(x-wardX,y-wardY)<=wardRadius) {
    updates.push(stmt(db,`UPDATE wards SET hp=MAX(0,hp-?) WHERE hp>0 AND id=(
      SELECT ward_id FROM heroes WHERE account=? AND run_id=? AND seq<? AND skill_at<=?)`,
      damage,account,runId,seq,now-450));
  }
  updates.push(stmt(db,`UPDATE heroes SET seen=?,x=?,y=?,
    pulses=pulses+CASE WHEN pulse<=? THEN 1 ELSE 0 END,
    pulse=CASE WHEN pulse<=? THEN ? ELSE pulse END,
    strikes=strikes+CASE WHEN ? IS NOT NULL AND ?>seq AND ?!='dash' THEN 1 ELSE 0 END,
    skill_at=CASE WHEN ? IS NOT NULL AND ?>seq THEN ? ELSE skill_at END,
    skill=CASE WHEN ? IS NOT NULL AND ?>seq THEN ? ELSE skill END,
    seq=CASE WHEN ? IS NOT NULL AND ?>seq THEN ? ELSE seq END
    WHERE account=? AND run_id=?`,
    now,x,y,now-700,now-700,now,skill,seq,skill,skill,seq,now,skill,seq,skill,skill,seq,seq,account,runId));
  await db.batch(updates);
}

async function begin(db:D1Database, account:string, input:Input, now:number) {
  const front = territories((await db.prepare("SELECT * FROM banners").all<Banner>()).results).find(zone => zone.id===input.territory);
  if (!front) throw new RealmFault("Choose a campaign territory.");
  const runId = crypto.randomUUID();
  const wardHp = 240+20*front.tier;
  await db.batch([
    stmt(db,`UPDATE heroes SET run_id=?, territory=?, tier=?, started=?, seen=?, pulse=0, pulses=0, strikes=0,
      seq=-1,skill='idle',skill_at=0,x=0.5,y=0.62,ward_id=COALESCE((
        SELECT h.ward_id FROM heroes h WHERE h.territory=? AND h.tier=? AND h.ward_id IS NOT NULL
        AND h.run_id IS NOT NULL AND h.seen>=? AND h.started>=? ORDER BY h.seen DESC LIMIT 1),?)
      WHERE account=? AND (run_id IS NULL OR started<?)`,
      runId,front.id,front.tier,now,now,front.id,front.tier,now-presenceWindow,now-siegeLifetime,crypto.randomUUID(),account,now-siegeLifetime),
    stmt(db,"INSERT OR IGNORE INTO wards(id,hp,max_hp) SELECT ward_id,?,? FROM heroes WHERE account=? AND run_id=?",
      wardHp,wardHp,account,runId),
  ]);
  const row = await stmt(db,"SELECT territory FROM heroes WHERE account=?",account).first<{territory:string}>();
  if (row?.territory!==front.id) throw new RealmFault("Retreat from your current siege first.",409);
}

async function finish(db:D1Database, account:string, input:Input, now:number) {
  const runId = requireId(input.runId);
  const receipt = stmt(db,"SELECT gold,xp,item,influence FROM victories WHERE account=? AND id=?",account,runId);
  let paid = await receipt.first<Receipt>();
  if (!paid) {
    const hero = await stmt(db,"SELECT * FROM heroes WHERE account=? AND run_id=?",account,runId).first<HeroRow>();
    if (!hero || !hero.territory) {
      const concurrentReceipt = await receipt.first<Receipt>();
      if (concurrentReceipt) return {...concurrentReceipt,item:itemInfo(concurrentReceipt.item)};
      throw new RealmFault("This siege is no longer active.",409);
    }
    const armyParticipation = hero.troops > 0 && hero.pulses >= 12 && now >= hero.started+16000;
    if (now < hero.started+8000 || now > hero.started+siegeLifetime || hero.pulses<4 || (hero.strikes<1 && !armyParticipation)) {
      throw new RealmFault("The realm has not yet recorded enough combat in this siege.",409);
    }
    const award = earnedLoot(runId,hero.tier);
    const guard = "EXISTS (SELECT 1 FROM heroes WHERE account=? AND run_id=?)";
    const influence = factions.map(faction => faction===hero.faction ? award.influence : 0);
    // D1 batches commit atomically. Clearing run_id last makes each grant conditional on a single active siege.
    await db.batch([
      stmt(db,`INSERT INTO victories(id,account,territory,faction,gold,xp,influence,item)
        SELECT ?,h.account,h.territory,h.faction,
          ?+CASE WHEN w.hp=0 THEN 45 ELSE 0 END,?+CASE WHEN w.hp=0 THEN 100 ELSE 0 END,?,?
        FROM heroes h LEFT JOIN wards w ON w.id=h.ward_id WHERE h.account=? AND h.run_id=?`,
        runId,award.gold,award.xp,award.influence,award.item,account,runId),
      stmt(db,`INSERT INTO banners(territory,iron,cinder,hollow,victories) SELECT ?,?,?,?,1 WHERE ${guard}
        ON CONFLICT(territory) DO UPDATE SET iron=iron+excluded.iron,cinder=cinder+excluded.cinder,hollow=hollow+excluded.hollow,victories=victories+1`,
        hero.territory,...influence,account,runId),
      stmt(db,`INSERT OR IGNORE INTO equipment(account,item) SELECT ?,? WHERE ${guard}`,account,award.item,account,runId),
      stmt(db,`UPDATE heroes SET gold=gold+(SELECT gold FROM victories WHERE id=?),experience=experience+(SELECT xp FROM victories WHERE id=?),
        wins=wins+1,run_id=NULL,territory=NULL,ward_id=NULL,seen=? WHERE account=? AND run_id=?`,runId,runId,now,account,runId),
    ]);
    paid = await receipt.first<Receipt>();
    if (!paid) throw new RealmFault("The siege ended before this order reached the realm.",409);
  }
  return {...paid,item:itemInfo(paid.item)};
}

async function recruit(db:D1Database, account:string, input:Input) {
  const id = requireId(input.requestId);
  await db.batch([
    stmt(db,`INSERT OR IGNORE INTO enlistments(account,id) SELECT account,? FROM heroes
      WHERE account=? AND gold>=100 AND troops<12 AND run_id IS NULL`,id,account),
    stmt(db,`UPDATE heroes SET gold=gold-100,troops=troops+1 WHERE account=? AND EXISTS
      (SELECT 1 FROM enlistments WHERE account=? AND id=? AND applied=0)`,account,account,id),
    stmt(db,"UPDATE enlistments SET applied=1 WHERE account=? AND id=? AND applied=0",account,id),
  ]);
  const order = await stmt(db,"SELECT applied FROM enlistments WHERE account=? AND id=?",account,id).first();
  if (!order) throw new RealmFault("Recruit at camp with 100 gold and an open troop slot (maximum 12).",409);
}

async function handle(request:Request) {
  try {
    const db = env.DB;
    if (!db) throw new RealmFault("The realm database is unavailable.",503);
    const identity = await identify(request);
    const {account} = identity;
    const now = Date.now();
    let reward;
    if (request.method==="GET") {
      await db.batch([
        stmt(db,"INSERT OR IGNORE INTO heroes(account,public_id,seen) VALUES(?,?,?)",account,crypto.randomUUID(),now),
        stmt(db,`UPDATE heroes SET run_id=NULL,territory=NULL,ward_id=NULL WHERE account=? AND run_id IS NOT NULL AND (started<? OR ward_id IS NULL)`,account,now-siegeLifetime),
        stmt(db,"UPDATE heroes SET seen=? WHERE account=? AND seen<?",now,account,now-5000),
      ]);
    } else {
      if (!request.headers.get("content-type")?.includes("application/json") || request.headers.get("sec-fetch-site")==="cross-site") {
        throw new RealmFault("Send a same-origin JSON order.",403);
      }
      const input = await request.json().catch(()=>null) as Input|null;
      if (!input || typeof input!=="object" || Array.isArray(input)) throw new RealmFault("Invalid realm order.");
      switch (input.action) {
        case "presence": await presence(db,account,input,now); break;
        case "begin": await begin(db,account,input,now); break;
        case "finish": reward=await finish(db,account,input,now); break;
        case "retreat": {
          await stmt(db,"UPDATE heroes SET run_id=NULL,territory=NULL,ward_id=NULL,seen=? WHERE account=? AND run_id=?",now,account,requireId(input.runId)).run();
          break;
        }
        case "recruit": await recruit(db,account,input); break;
        case "rename": {
          const rawName = input.name;
          if (typeof rawName !== "string" || rawName.length > 128) throw new RealmFault("Enter a champion name of 2–20 characters.");
          const name = rawName.normalize("NFKC").replace(/\p{Zs}+/gu," ").trim();
          const length = Array.from(name).length;
          if (length < 2 || length > 20 || !/^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}]|[ '’‐-](?=[\p{L}\p{N}]))*$/u.test(name)) {
            throw new RealmFault("Use 2–20 letters, numbers, spaces, hyphens or apostrophes.");
          }
          const result = await stmt(db,"UPDATE heroes SET name=? WHERE account=? AND run_id IS NULL",name,account).run();
          if (!result.meta.changes) throw new RealmFault("Return to camp before renaming your champion.",409);
          break;
        }
        case "faction": {
          const faction = factions.find(f => f===input.faction);
          if (!faction) throw new RealmFault("Choose a faction.");
          const result = await stmt(db,"UPDATE heroes SET faction=? WHERE account=? AND run_id IS NULL",faction,account).run();
          if (!result.meta.changes) throw new RealmFault("Return to camp before changing your allegiance.",409);
          break;
        }
        case "equip": {
          if (typeof input.item!=="string") throw new RealmFault("Choose an owned relic.");
          const result = await stmt(db,`UPDATE heroes SET equipped=? WHERE account=? AND run_id IS NULL AND
            (?=? OR EXISTS (SELECT 1 FROM equipment WHERE account=? AND item=?))`,input.item,account,input.item,starterItem.id,account,input.item).run();
          if (!result.meta.changes) throw new RealmFault("Equip an owned relic while at camp.",409);
          break;
        }
        default: throw new RealmFault("Unknown realm order.");
      }
    }
    const headers = new Headers({"cache-control":"private, no-store"});
    if (identity.cookie) headers.set("set-cookie",identity.cookie);
    return Response.json({...await snapshot(db,account,now),...(reward?{reward}:{})},{headers});
  } catch (error) {
    if (!(error instanceof RealmFault)) console.error("Realm request failed",error);
    return Response.json({error:error instanceof RealmFault ? error.message : "The realm could not process this order. Try again."},
      {status:error instanceof RealmFault?error.status:503,headers:{"cache-control":"no-store"}});
  }
}

export async function GET(request:Request) { return handle(request); }
export async function POST(request:Request) { return handle(request); }
