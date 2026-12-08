# TODO: доводка seoart после деплоя на Vercel

Источник: отчёт агента, который развернул стенд (`https://seoart-khaki.vercel.app`),
плюс три замечания коллеги по витрине.

Правила работы: всё делаем локально в docker-контейнерах (`docker compose -f docker-compose.dev.yml`),
на хост ничего не ставим. Каждый пункт по интерфейсу проверяем через `browse` на
`http://localhost:3000`, а не «по коду». Прод-стенд трогаем после зелёных локальных
проверок.

---

## 0. Решения, которые нужны до начала

- [ ] **Масштаб переименования (уровень B).** Уровень A (видимый бренд) сделан.
      Осталось решить про технические идентификаторы: scope пакетов `@seobot/*`,
      cookie `seobot_session`/`seobot_locale`, имя очереди BullMQ, заголовок вебхука
      `x-seobot-signature`, имя compose-проекта, дефолты `POSTGRES_*`. Это ~230 файлов
      и разлогин всех сессий после деплоя. Рекомендация: отдельный PR, пока клиентов нет.
- [ ] **Где живёт воркер.** Railway / Fly.io / свой VPS. Vercel для этого не годится:
      генерация — 8 шагов пайплайна, дольше лимита serverless-функции.
- [ ] **SMTP-провайдер для боевых писем.** Resend / Postmark / собственный домен.

Тестовый аккаунт `qa-probe-1796732706@example.com` в Neon **пока оставляем** (решение
пользователя), чистим после приёмки.

---

## 1. Витрина (замечания коллеги)

### 1.1 Убрать кнопку «Смотреть тарифы» с лендинга — готово

Причина: «Тарифы» уже есть в шапке (`layout.tsx`), кнопка дублировала навигацию.

- [x] `apps/web/src/app/page.tsx` — hero больше не ведёт на `/pricing`: у гостя кнопка
      «Создать аккаунт» (`/register`), у авторизованного — «Открыть кабинет» (`/app`).
- [x] Удалён ключ `home.cta` из `apps/web/src/lib/i18n/ru.ts` и `en.ts`
      (тип `Dictionary` требует одинаковый набор ключей).
- [x] Финальный CTA (`home.finalCta.primary`) — «Создать аккаунт» / «Create account»
      вместо «Смотреть тарифы».
- [x] Дубль-ссылка «Открыть кабинет» под hero удалена (кнопка уже ведёт в кабинет).

### 1.2 «Войти» и «Создать аккаунт» в шапке — готово

- [x] `apps/web/src/app/layout.tsx` — у гостя в шапке: «Войти» (текстовая ссылка) и
      «Создать аккаунт» (тёмная кнопка). У авторизованного — по-прежнему «Выйти».
- [x] `apps/web/src/app/page.tsx` — удалён дублирующий блок Login/Register из hero.
- [x] Проверено на узком экране (360 px): шапка переносится в три строки (логотип /
      меню / язык + вход), всё читается и нажимается. Мобильное меню-бургер не нужно.
      Если появится шестой пункт меню — решать тогда.

### 1.3 Переименовать seobot → seoart

Уровень A (видимый бренд) — готово:

- [x] `apps/web/src/lib/i18n/ru.ts`, `en.ts` — `meta.title`, `product.name`,
      `footer.rights` → «SEOArt».
- [x] `apps/web/src/lib/tools-copy.ts` — placeholder «Бренд»/«Brand» → «SEOArt».
- [x] `packages/agents/src/mail/templates.ts` — тема и текст писем («The SEOArt team»),
      ожидания в `templates.test.ts` поправлены.
- [x] `packages/agents/src/serp/types.ts`, `pipeline/netGuard.ts` — User-Agent краулера
      `SEOArtBot/0.1; +https://seoart.local/bot`.
- [x] `examples/nextjs-client/**` и `docs/integration.md` — `SEOBOT_URL`/`SEOBOT_API_KEY`
      → `SEOART_*`, прозаические упоминания продукта.
- [x] `.env.example` — `MAIL_FROM=no-reply@seoart.local`.
- [x] **Не трогали намеренно:** `docs/design/seobot-parity-plan.md`, `docs/design/mvp-design.md`,
      `docs/design/roadmap.md`, `docs/adr/*` — там SEObot/seobotai.com это конкурент-референс,
      а не наш бренд. Так же оставлен заголовок вебхука `x-seobot-signature`
      (это протокол, меняется вместе с кодом в уровне B).

Уровень B (отдельный PR, после решения):

- [ ] Scope пакетов `@seobot/*` → `@seoart/*` (~133 импорта `@seobot/shared`,
      ~117 `@seobot/db`), `package.json` всех пяти пакетов, `pnpm-lock.yaml`
      перегенерировать в контейнере.
- [ ] Cookie `seobot_session` (`packages/auth/src/sessions.ts`) и `seobot_locale`
      (`apps/web/src/components/locale-switcher.tsx`) — после деплоя всех разлогинит.
- [ ] Имя очереди `seobot:article.generate` (`apps/worker/src/scheduler.ts`) — старые
      задачи в Redis осиротеют.
- [ ] Заголовок вебхука `x-seobot-signature` (`apps/web/src/lib/webhook-delivery.ts`)
      + `docs/integration.md`.
- [ ] `docker-compose.dev.yml`: `name: seobot`, образ `seobot-dev:local`, имена
      контейнеров `seobot-worker`/`seobot-scheduler`, дефолты `POSTGRES_USER/DB`.
- [ ] `package.json` корня (`"name": "seobot"`), `eslint.config.mjs`, имя файла
      `docs/design/seobot-parity-plan.md`.
- [ ] Чего не трогаем: имя базы в Neon, домены, реальные почтовые адреса.

---

## 2. Инфраструктура: чтобы генерация реально работала

### 2.1 Реальный Redis

- [ ] Поднять Upstash (или Redis на хосте воркера), получить `rediss://`-URL.
- [ ] `REDIS_URL` на Vercel сейчас плейсхолдер `redis://localhost:6379`: валидацию
      проходит, но ведёт в никуда. Убрать плейсхолдер.
- [ ] `packages/shared/src/env.ts` — `REDIS_URL` обязателен для всех процессов, хотя web
      очередь не использует (`api/projects/[id]/generate/route.ts` только двигает
      `next_run_at`). Разделить схему на базовую и worker-скую (или сделать переменную
      необязательной и требовать в воркере), чтобы web не нуждался в фиктивном значении.

### 2.2 Воркер и планировщик на always-on хосте

- [ ] Добавить `docker/prod.Dockerfile` (сейчас есть только `dev.Dockerfile`) и два
      сервиса: `worker` (`pnpm --filter @seobot/worker start`) и `scheduler`
      (`pnpm --filter @seobot/worker scheduler`). Ровно по одной реплике каждого.
- [ ] Healthcheck + автоперезапуск; логи в панель хостинга.
- [ ] `SCHEDULER_TICK_MS` для прода (например, 5 минут).
- [ ] Секреты воркера: `DATABASE_URL` (та же Neon), `REDIS_URL`, `OPENROUTER_API_KEY`,
      `SMTP_*`, `APP_URL`/`PUBLIC_URL`, `SESSION_SECRET`.

### 2.3 Ключ LLM

- [ ] `OPENROUTER_API_KEY` в окружение воркера (только бесплатные модели:
      `baidu/ernie-5.5-flash-preview:free`, `particle-ai/particle-1:free`).
- [ ] Живой прогон: проект → «Сгенерировать сейчас» → тик планировщика → задача в Redis
      → статья в статусе `ready`.

### 2.4 Медиа и обложки

- [ ] Обложки пишутся на локальный диск процесса (`packages/agents/src/storage/local.ts`),
      публичный URL собирается как `${APP_URL}/media/<key>`, но route `/media/*` в
      `apps/web` **отсутствует** — картинки не отдаются даже в dev. На Vercel хуже:
      у serverless нет постоянного диска, а писать будет другой хост. Нужен S3/R2-бакет
      либо раздача статики с хоста воркера.
- [ ] После этого проверить, что обложка открывается по URL из ответа API.

### 2.5 SMTP

- [ ] Заменить Ethereal на боевой провайдер, `MAIL_FROM` на своём домене, SPF/DKIM.
- [ ] Пароль Ethereal засветился в переписке — считать скомпрометированным,
      перевыпустить/удалить аккаунт.

### 2.6 Деплой и автодеплой

- [ ] Подключить Vercel GitHub App к `pabraksas/seoart` (сейчас `vercel git connect`
      падает — включается в дашборде Vercel).
- [ ] Зафиксировать конфигурацию в репозитории: «миграции применяются build-шагом»
      нигде в коде не описано (`apps/web/package.json` build = `next build`).
      Добавить `vercel.json` (rootDirectory `apps/web`, install/build) или скрипт сборки
      с `pnpm --filter @seobot/db migrate`.
- [ ] Миграции не должны выполняться на preview-деплоях против прод-базы.
- [x] `.vercel/` добавлен в `.gitignore`.

### 2.7 Гигиена стенда

- [ ] Удалить тестовый аккаунт `qa-probe-1796732706@example.com` **после приёмки**
      (сейчас оставлен сознательно).
- [x] `.env` не в коммитах: `git ls-files` показывает только `.env.example`,
      `.vercel/` теперь в `.gitignore`.

---

## 3. Проверка (Definition of Done)

Сделано после правок витрины (блок 1):

- [x] `docker compose -f docker-compose.dev.yml run --rm web pnpm -r typecheck` — зелёный
- [x] `docker compose -f docker-compose.dev.yml run --rm web pnpm -r lint` — зелёный
- [x] `docker compose -f docker-compose.dev.yml run --rm web pnpm -r test` — 898 тестов, зелёные
- [x] `browse` на `http://localhost:3000`: гость видит в шапке «Войти» + «Создать аккаунт»,
      hero ведёт на `/register`, в hero и финальном CTA «Смотреть тарифы» больше нет,
      бренд везде «SEOArt», EN/RU переключаются.
- [x] Прокликаны **все** ссылки лендинга (шапка, hero, секции, карточки статей, футер):
      `/pricing`, `/blog`, `/news`, `/faq`, `/login`, `/register`, `/tools`, `/referral`,
      `/terms`, `/privacy`, статья блога — все открываются, ошибок нет.

Осталось на потом:

- [x] Формы проверены через `browse` на `localhost:3000`:
      `/login` с неверным паролем → «Такая связка email и пароля не подошла»;
      «Забыли пароль?» → `/reset-password`, отправка на несуществующий адрес даёт
      нейтральный ответ; `/register` → `/login?registered=1` + письмо
      «Confirm your SEOArt email address» в Mailpit; ссылка из письма → страница
      подтверждения → «Email подтверждён»; вход новым аккаунтом → `/app`.
- [ ] Тестовый аккаунт от этой проверки: `qa-ui-1796756687947@example.com`
      (подтверждён, без проектов) — удалить вместе с `qa-probe-...` после приёмки.
- [ ] После деплоя повторить те же проверки на `https://seoart-khaki.vercel.app`
      и один живой прогон генерации статьи.
