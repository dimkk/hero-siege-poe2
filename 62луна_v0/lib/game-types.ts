export type FactionId = 'sunward' | 'veil'
export type TerritoryId = 'blackmere' | 'glassfall' | 'old_crown'
export type GameView = 'expedition' | 'atlas' | 'war' | 'armies' | 'relics'

export type GameProfile = {
  heroName: string
  heroClass: string
  level: number
  experience: number
  faction: FactionId
  influence: number
  gold: number
  warTokens: number
  armyMight: number
}

export type WarFront = {
  id: TerritoryId
  territory: string
  sunwardInfluence: number
  veilInfluence: number
}

export type GamePageData = {
  authenticated: boolean
  account: { name: string; email: string } | null
  profile: GameProfile
  fronts: WarFront[]
}
