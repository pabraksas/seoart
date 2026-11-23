# seobot — AI-агент для SEO-блога (аналог SEObot)

SaaS: клиент вводит URL своего сайта — продукт краулит сайт, собирает идеи и ключевые слова, строит контент-план и генерирует SEO-статьи, которые клиент забирает через REST API. Детали — в [`docs/design/mvp-design.md`](docs/design/mvp-design.md), термины — в [`CONTEXT.md`](CONTEXT.md), архитектурные решения — в [`docs/adr/`](docs/adr/).

Стек: TypeScript-монорепо (Next.js + BullMQ + PostgreSQL + Redis), pnpm-workspaces.

## Железное правило

На хост ничего не ставится: запрещены `npm i -g`, `pnpm install` на хосте и появление `node_modules` на хостовой файловой системе. Всё — в Docker-контейнерах.

## Быстрый старт

Все команды — pnpm-скрипты корня, под капотом `docker compose -f docker-compose.dev.yml`:

```bash
pnpm setup      # установка зависимостей в контейнере (docker volume)
pnpm up         # поднять postgres, redis, mailpit, web, worker, scheduler
pnpm ps         # статус сервисов
pnpm logs       # логи (tail 100)
pnpm typecheck  # проверка типов во всех пакетах
pnpm lint
pnpm test
pnpm down       # остановить и удалить контейнеры
```

Порты dev: web `3000`, postgres `5432`, redis `6379`, Mailpit UI `8025`, Mailpit SMTP `1025`.

Письма (верификация email, сброс пароля) смотрятся в Mailpit: <http://localhost:8025>.

## Нажал Generate now — где результат?

Кнопка «Сгенерировать сейчас» на странице проекта (`/app/projects/:id`) не
генерирует ничего сама: она обновляет `next_run_at` проекта и редиректит
обратно с баннером «Задача поставлена». Дальше работают **два отдельных
процесса**:

- **scheduler** — каждые `SCHEDULER_TICK_MS` (по умолчанию 15 минут) ищет
  проекты с наступившим `next_run_at` и кладёт задачу в Redis-очередь BullMQ;
- **worker** — снимает задачи из очереди и прогоняет пайплайн (идеи, ключевые
  слова, статья) на бесплатных моделях OpenRouter.

Без этих двух процессов задача просто висит в Redis — очередь не обрабатывается
и статья не появится. `pnpm up` поднимает их из compose, но **без LLM-ключа** в
`.env`, поэтому для живого прогона запускайте их отдельно с `-e`, как ниже.

```bash
# Ключ — только через -e на время команды, в .env и логи не записывать.
docker compose -f docker-compose.dev.yml run -d --name seobot-worker \
  -e OPENROUTER_API_KEY=... worker pnpm --filter @seobot/worker dev

# Dev-тик 60 секунд, чтобы не ждать 15 минут по умолчанию.
docker compose -f docker-compose.dev.yml run -d --name seobot-scheduler \
  -e OPENROUTER_API_KEY=... -e SCHEDULER_TICK_MS=60000 \
  scheduler pnpm --filter @seobot/worker scheduler
```

Модели уже прописаны в `.env` (`OPENROUTER_MODEL_STRONG`/`OPENROUTER_MODEL_FAST`
— бесплатные), `OPENAI_API_KEY` в dev не передавать: шаг обложек тогда
пропускается и прогон стоит 0.

### Где смотреть результат

- `/app/projects/:id` → «Контент-план»: идеи из пайплайна;
- `/app/projects/:id` → «Статьи»: статусы `planned → generating → review`;
  «Одобрить» переводит статью в `ready`, после чего она видна снаружи;
- публичный API `GET /api/v1/articles` с заголовком `x-api-key` — только
  готовые статьи; ключ создаётся в `/app/settings` и показывается **один раз**
  (в модалке);
- логи: `docker logs seobot-worker` и `docker logs seobot-scheduler`
  (или `pnpm logs`).

### Куда статья НЕ попадает

На сайт клиента статья **не публикуется автоматически** — это pull-модель:
ваш клиент (сайт, CMS) сам опрашивает `/api/v1/articles` и показывает статьи
сам. Пример такого клиента — `examples/nextjs-client`. Push-адаптеры CMS — в
roadmap (этап M4).

### Быстрая проверка по БД

```bash
docker compose -f docker-compose.dev.yml exec postgres psql -U seobot -d seobot \
  -c "SELECT status, COUNT(*) FROM articles GROUP BY status ORDER BY status;"
```
