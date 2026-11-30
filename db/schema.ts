import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const heroes = sqliteTable("heroes", {
  account: text("account").primaryKey(),
  publicId: text("public_id").notNull().unique(),
  name: text("name").notNull().default("Varek"),
  faction: text("faction").notNull().default("iron"),
  gold: integer("gold").notNull().default(320),
  experience: integer("experience").notNull().default(0),
  troops: integer("troops").notNull().default(2),
  equipped: text("equipped").notNull().default("watchblade"),
  wins: integer("wins").notNull().default(0),
  seen: integer("seen").notNull(),
  x: real("x").notNull().default(0.5),
  y: real("y").notNull().default(0.62),
  runId: text("run_id"),
  territory: text("territory"),
  wardId: text("ward_id"),
  tier: integer("tier").notNull().default(1),
  started: integer("started").notNull().default(0),
  pulse: integer("pulse").notNull().default(0),
  pulses: integer("pulses").notNull().default(0),
  strikes: integer("strikes").notNull().default(0),
  skill: text("skill").notNull().default("idle"),
  skillAt: integer("skill_at").notNull().default(0),
  seq: integer("seq").notNull().default(-1),
}, table => [
  index("heroes_presence_idx").on(table.seen),
  index("heroes_territory_idx").on(table.territory, table.tier, table.seen),
]);

export const wards = sqliteTable("wards", {
  id: text("id").primaryKey(),
  hp: integer("hp").notNull(),
  maxHp: integer("max_hp").notNull(),
});

export const banners = sqliteTable("banners", {
  territory: text("territory").primaryKey(),
  iron: integer("iron").notNull().default(0),
  cinder: integer("cinder").notNull().default(0),
  hollow: integer("hollow").notNull().default(0),
  victories: integer("victories").notNull().default(0),
});

export const victories = sqliteTable("victories", {
  id: text("id").primaryKey(),
  account: text("account").notNull(),
  territory: text("territory").notNull(),
  faction: text("faction").notNull(),
  gold: integer("gold").notNull(),
  xp: integer("xp").notNull(),
  influence: integer("influence").notNull(),
  item: text("item").notNull(),
});

export const equipment = sqliteTable("equipment", {
  account: text("account").notNull(),
  item: text("item").notNull(),
}, table => [primaryKey({columns:[table.account,table.item]})]);

export const enlistments = sqliteTable("enlistments", {
  account: text("account").notNull(),
  id: text("id").notNull(),
  applied: integer("applied").notNull().default(0),
}, table => [primaryKey({columns:[table.account,table.id]})]);
