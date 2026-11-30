import { boolean, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const gameProfiles = pgTable('game_profiles', {
  userId: text('userId').primaryKey(),
  heroName: text('heroName').notNull().default('Ashbound'),
  heroClass: text('heroClass').notNull().default('Vanguard'),
  level: integer('level').notNull().default(28),
  experience: integer('experience').notNull().default(64),
  faction: text('faction').notNull().default('sunward'),
  influence: integer('influence').notNull().default(0),
  gold: integer('gold').notNull().default(1200),
  warTokens: integer('warTokens').notNull().default(4),
  armyMight: integer('armyMight').notNull().default(720),
  loadout: jsonb('loadout').notNull().default({}),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const warFronts = pgTable('war_fronts', {
  id: text('id').primaryKey(),
  territory: text('territory').notNull(),
  sunwardInfluence: integer('sunwardInfluence').notNull().default(0),
  veilInfluence: integer('veilInfluence').notNull().default(0),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})
