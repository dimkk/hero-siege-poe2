# Hero Siege · три версии игры

Три реализации одного игрового задания: изометрическая action RPG с осадами, армиями и фракционной борьбой за территории. Каждая реализация запускается из своей папки.

| Версия | Папка | Исходники |
| --- | --- | --- |
| AI Studio — Ironbound Siege | [`неон*макс_aistudio`](./неон%2Aмакс_aistudio/) | Снимок прежней `main`, [`0013fb2`](https://github.com/dimkk/hero-siege-poe2/commit/0013fb22e9c909dc164a214651d899c96ad96f64) |
| ChatGPT Sites — Ashen Front | [`62астра*ультра_chatgpt_sites`](./62астра%2Aультра_chatgpt_sites/) | Ветка [`ashen-front`](https://github.com/dimkk/hero-siege-poe2/tree/ashen-front), [`8fb81e1`](https://github.com/dimkk/hero-siege-poe2/commit/8fb81e199dc4ff48ceafda412d5f52cb425394c0) |
| v0 | [`62луна_v0`](./62луна_v0/) | Папка зарезервирована. Импорт исходников из [v0 Git](https://git.v0.app/dimkks-projects-757b242b/mmorpg-hero-siege-clone.git) ожидает доступа. |

## Ironbound Siege · AI Studio

Три класса героев, фракционные армии и атлас. Один процесс запускает клиент Vite и сервер Express с WebSocket-соединением для игроков и чата.

Из корня репозитория, используя Bun:

```sh
cd './неон*макс_aistudio'
bun install --frozen-lockfile
bun run dev
```

Откройте [localhost:3000](http://localhost:3000). Порт задаётся переменной `PORT`. Точка входа сервера — `server.ts`, игровая логика — `src/game/`.

## Ashen Front · ChatGPT Sites

В начале кампании у героя 30-й уровень и два солдата. Осады приносят снаряжение и меняют влияние трёх фракций. Сервер хранит героев, добычу и результаты кампании в D1. Игроки в одной осаде могут вместе разрушать защитную печать.

Для запуска нужны Node.js 22.13+ и npm. Из корня репозитория:

```sh
cd './62астра*ультра_chatgpt_sites'
npm ci
npm run build
```

Перед первым запуском примените миграции к новой локальной базе. Команда останавливается при первой ошибке. При обновлении существующей базы применяйте только новые миграции.

```sh
for migration in drizzle/[0-9]*.sql; do
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js \
    d1 execute DB --local --config dist/server/wrangler.json \
    --persist-to .wrangler/state --file "$migration" || break
done
```

Запустите `npm run dev` и откройте адрес из терминала. Боевой движок — `app/combat-engine.js`, сервер кампании — `app/api/realm/route.ts`.
