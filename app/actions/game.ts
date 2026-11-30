'use server'

import { and, eq, gt, sql } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { gameProfiles, warFronts } from '@/lib/db/schema'
import { defaultGuestProfile, defaultWarFronts } from '@/lib/game-data'
import type { FactionId, GamePageData, GameProfile, TerritoryId, WarFront } from '@/lib/game-types'

type ProfileRow = typeof gameProfiles.$inferSelect

function toProfile(row: ProfileRow): GameProfile {
  return {
    heroName: row.heroName,
    heroClass: row.heroClass,
    level: row.level,
    experience: row.experience,
    faction: row.faction === 'veil' ? 'veil' : 'sunward',
    influence: row.influence,
    gold: row.gold,
    warTokens: row.warTokens,
    armyMight: row.armyMight,
  }
}

function toWarFront(row: typeof warFronts.$inferSelect): WarFront {
  return {
    id: row.id as TerritoryId,
    territory: row.territory,
    sunwardInfluence: row.sunwardInfluence,
    veilInfluence: row.veilInfluence,
  }
}

async function getSessionUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

export async function getGameData(): Promise<GamePageData> {
  const sessionUser = await getSessionUser()
  if (!sessionUser) {
    return {
      authenticated: false,
      account: null,
      profile: defaultGuestProfile,
      fronts: defaultWarFronts,
    }
  }

  const cleanName = sessionUser.name
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .slice(0, 18)

  await db
    .insert(gameProfiles)
    .values({ userId: sessionUser.id, heroName: cleanName || 'Ashbound' })
    .onConflictDoNothing({ target: gameProfiles.userId })

  const [profileRow] = await db
    .select()
    .from(gameProfiles)
    .where(eq(gameProfiles.userId, sessionUser.id))
    .limit(1)

  const rows = await db.select().from(warFronts).orderBy(warFronts.id)

  return {
    authenticated: true,
    account: { name: sessionUser.name, email: sessionUser.email },
    profile: profileRow ? toProfile(profileRow) : defaultGuestProfile,
    fronts: rows.length ? rows.map(toWarFront) : defaultWarFronts,
  }
}

export async function chooseFaction(faction: FactionId) {
  if (faction !== 'sunward' && faction !== 'veil') return null
  const sessionUser = await getSessionUser()
  if (!sessionUser) return null

  const [row] = await db
    .update(gameProfiles)
    .set({ faction, updatedAt: new Date() })
    .where(eq(gameProfiles.userId, sessionUser.id))
    .returning()

  return row ? toProfile(row) : null
}

export async function reportExpeditionClear() {
  const sessionUser = await getSessionUser()
  if (!sessionUser) return null

  const [row] = await db
    .update(gameProfiles)
    .set({
      experience: sql`CASE WHEN ${gameProfiles.experience} + 36 >= 100 THEN ${gameProfiles.experience} + 36 - 100 ELSE ${gameProfiles.experience} + 36 END`,
      level: sql`${gameProfiles.level} + CASE WHEN ${gameProfiles.experience} + 36 >= 100 THEN 1 ELSE 0 END`,
      gold: sql`${gameProfiles.gold} + 120`,
      influence: sql`${gameProfiles.influence} + 5`,
      warTokens: sql`${gameProfiles.warTokens} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(gameProfiles.userId, sessionUser.id))
    .returning()

  return row ? toProfile(row) : null
}

export async function deployArmy(frontId: TerritoryId) {
  const validFront = defaultWarFronts.some((front) => front.id === frontId)
  if (!validFront) throw new Error('Unknown war front.')

  const sessionUser = await getSessionUser()
  if (!sessionUser) return null

  return db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(gameProfiles)
      .where(eq(gameProfiles.userId, sessionUser.id))
      .limit(1)

    if (!profile) throw new Error('Character profile not found.')
    if (profile.warTokens < 1) throw new Error('You need a war token before deploying a unit.')

    const [updatedProfile] = await tx
      .update(gameProfiles)
      .set({
        warTokens: sql`${gameProfiles.warTokens} - 1`,
        armyMight: sql`${gameProfiles.armyMight} + 24`,
        influence: sql`${gameProfiles.influence} + 8`,
        updatedAt: new Date(),
      })
      .where(and(eq(gameProfiles.userId, sessionUser.id), gt(gameProfiles.warTokens, 0)))
      .returning()

    if (!updatedProfile) throw new Error('Your war token could not be spent.')

    const [updatedFront] =
      profile.faction === 'veil'
        ? await tx
            .update(warFronts)
            .set({
              veilInfluence: sql`${warFronts.veilInfluence} + 8`,
              updatedAt: new Date(),
            })
            .where(eq(warFronts.id, frontId))
            .returning()
        : await tx
            .update(warFronts)
            .set({
              sunwardInfluence: sql`${warFronts.sunwardInfluence} + 8`,
              updatedAt: new Date(),
            })
            .where(eq(warFronts.id, frontId))
            .returning()

    if (!updatedFront) throw new Error('That front is no longer available.')

    return {
      profile: toProfile(updatedProfile),
      front: toWarFront(updatedFront),
    }
  })
}
