import type { FactionId, GameProfile, TerritoryId, WarFront } from './game-types'

export const defaultGuestProfile: GameProfile = {
  heroName: 'Ashbound',
  heroClass: 'Oathbreaker Vanguard',
  level: 28,
  experience: 64,
  faction: 'sunward',
  influence: 120,
  gold: 1200,
  warTokens: 4,
  armyMight: 720,
}

export const defaultWarFronts: WarFront[] = [
  { id: 'blackmere', territory: 'Blackmere Causeway', sunwardInfluence: 68, veilInfluence: 32 },
  { id: 'glassfall', territory: 'Glassfall Citadel', sunwardInfluence: 44, veilInfluence: 56 },
  { id: 'old_crown', territory: 'The Old Crown', sunwardInfluence: 27, veilInfluence: 73 },
]

export const factions: Array<{
  id: FactionId
  name: string
  title: string
  description: string
  color: string
  sigil: string
}> = [
  {
    id: 'sunward',
    name: 'The Sunward Oath',
    title: 'Keepers of the Last Flame',
    description: 'Hold the line. Rally the living beneath one unbroken banner.',
    color: '#d6a862',
    sigil: 'SUN',
  },
  {
    id: 'veil',
    name: 'The Veilbound',
    title: 'The Quiet Crown',
    description: 'Turn the old powers against themselves. Let the dead march first.',
    color: '#a18ae0',
    sigil: 'VEIL',
  },
]

export const territories: Array<{
  id: TerritoryId
  name: string
  subtitle: string
  level: string
  danger: string
  reward: string
}> = [
  { id: 'blackmere', name: 'Blackmere Causeway', subtitle: 'THE FLOODED MARCH', level: 'Lv. 28–34', danger: 'EXPOSED', reward: 'Cinder Sigil' },
  { id: 'glassfall', name: 'Glassfall Citadel', subtitle: 'THE SHATTERED SEAT', level: 'Lv. 35–42', danger: 'SEVERE', reward: 'Glassheart Core' },
  { id: 'old_crown', name: 'The Old Crown', subtitle: 'THE LAST APPROACH', level: 'Lv. 43–50', danger: 'FATAL', reward: 'Crown Fragment' },
]

export const armyUnits = [
  { id: 'wardens', name: 'Ashen Wardens', role: 'Vanguard infantry', count: 86, power: 240, icon: 'shield' },
  { id: 'longbows', name: 'Cinder Longbows', role: 'Ranged support', count: 42, power: 180, icon: 'arrow' },
  { id: 'keepers', name: 'Grave-Keepers', role: 'Field medics', count: 18, power: 120, icon: 'sun' },
]

export const relics = [
  { name: 'Mourning Star', slot: 'TWO-HANDED MACE', rarity: 'LEGENDARY', detail: 'Heavy attacks echo once for 34% damage.', icon: 'weapon' },
  { name: 'Ashglass Signet', slot: 'RING', rarity: 'RARE', detail: '+12% cinder damage · +8% ward recovery', icon: 'ring' },
  { name: 'Oath of the Unlit', slot: 'CHARM', rarity: 'RELIC', detail: 'A fallen ally returns as a wisp for one encounter.', icon: 'charm' },
]
