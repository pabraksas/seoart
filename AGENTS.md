# AGENTS.md — правила работы в этом репозитории

## Железное правило: ничего не ставить в систему

Всё, что нужно проекту, живёт в Docker-контейнерах. Хост-машина остаётся чистой.

- **Запрещено** ставить на хост пакеты через `apt`, `npm i -g`, `pip install`, `cargo install`,
  `corepack`-подготовки и любые другие установщики.
- **Запрещено** запускать `pnpm install` / `npm install` / `node` / `next` / `tsc` на хосте:
  `node_modules` не должны появляться на хостовой файловой системе.
- Все команды проекта выполняются внутри контейнеров:

  ```bash
  docker compose -f docker-compose.dev.yml run --rm web pnpm typecheck
  docker compose -f docker-compose.dev.yml run --rm web pnpm test
  docker compose -f docker-compose.dev.yml exec web sh          # интерактивная оболочка
  ```

- Инфраструктура (postgres, redis, mailpit) — только через `docker compose -f docker-compose.dev.yml`.
- Исключение: `git` и `docker` на хосте уже есть, их используем как есть.
- Если для задачи нужен новый инструмент — он добавляется в `docker/dev.Dockerfile`
  или в `package.json` как зависимость, а не ставится на хост.

## Две тонкости pnpm 12 (не «исправляй» их)

- В `package.json` **нет** поля `packageManager`. При его наличии pnpm 12 дописывает
  в `pnpm-lock.yaml` второй YAML-документ со своими собственными зависимостями,
  и lockfile перестаёт быть валидным одним документом. Версия pnpm зафиксирована
  в `docker/dev.Dockerfile`.
- `allowBuilds: { esbuild: true }` в `pnpm-workspace.yaml` — разрешение на postinstall
  для esbuild (нужен tsx и drizzle-kit). В pnpm 12 настройка называется именно так
  и принимает отображение «пакет → true/false», а не список.

## Модели и ключи в dev-среде

- В разработке и в живых прогонах использовать **только бесплатные модели OpenRouter**. Платные модели и генерацию обложек через OpenAI запускать **только с явного разрешения пользователя**.
- Значения по умолчанию для dev: `OPENROUTER_MODEL_STRONG=baidu/ernie-5.5-flash-preview:free`, `OPENROUTER_MODEL_FAST=particle-ai/particle-1:free`. Не использовать `openrouter/free`, `google/gemma-*-free`, `inclusionai/ling-3.2-flash:free` и `liquid/lfm-3-1.7b:free`: на живом прогоне они вернули пустой ответ или 429 из-за общего пула провайдера. Запасные рабочие модели: `recursive/flint-v1.0:free`, `nvidia/nemotron-3.5-super-vl:free`.
- Бесплатные модели делят общий лимит провайдера: при 429 повторить запрос позже, не меняя модель на платную.
- `OPENAI_API_KEY` в контейнер dev не передавать — шаг `cover-image` тогда пропускается автоматически, и прогон стоит 0.
- Ключи передавать только на время команды через `docker compose ... run -e OPENROUTER_API_KEY=...`; в `.env`, исходники и логи их не писать.
- Если бесплатная модель не справилась со структурированным ответом, сообщить об этом и запросить решение, а не переключаться на платную молча.

## Где что лежит

- `CONTEXT.md` — глоссарий предметной области. Новый термин сначала попадает туда, потом в код.
- `docs/design/mvp-design.md` — дизайн MVP: схема БД, пайплайн, этапы M0–M5.
- `docs/adr/` — принятые архитектурные решения. Менять решение = писать новый ADR.
- `apps/web` — Next.js: сайт, приложение, REST API.
- `apps/worker` — BullMQ-воркер и планировщик.
- `packages/db` — схема Drizzle, миграции, клиент.
- `packages/agents` — шаги пайплайна и провайдеры (LLM, SERP, storage, mail).
- `packages/shared` — типы, zod-схемы, константы, ошибки.

## Соглашения по коду

- TypeScript strict, без `any` на публичных границах; входы валидируются zod.
- Ранние выходы вместо вложенных условий.
- Типизированные ошибки (`AppError` с кодом) вместо строк.
- `web` и `worker` не содержат доменной логики — только оркестрация; правила живут в `packages/*`.
- Миграции только через drizzle-kit, руками схему в БД не правим.
- Имена сущностей — как в `CONTEXT.md`.

## Проверки перед отчётом о готовности

```bash
docker compose -f docker-compose.dev.yml run --rm web pnpm typecheck
docker compose -f docker-compose.dev.yml run --rm web pnpm lint
docker compose -f docker-compose.dev.yml run --rm web pnpm test
```

Все три должны быть зелёными. «Работает у меня» без вывода команды не считается.
