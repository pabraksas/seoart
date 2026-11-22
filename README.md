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
