import { GameShell } from '@/components/game/game-shell'
import { getGameData } from '@/app/actions/game'

export default async function Page() {
  const initialData = await getGameData()
  return <GameShell initialData={initialData} />
}
