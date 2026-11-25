CREATE TYPE "public"."budget_policy" AS ENUM('free', 'pause');--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "budget_usd" numeric(10, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "budget_snapshot" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "budget_policy" "budget_policy" DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE "llm_calls" ADD COLUMN "client_cost_usd" numeric(12, 6) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "llm_calls" ADD COLUMN "markup_percent" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Данные: денежный бюджет периода = цена тарифа ($0 / $49 / $99). Храним
-- отдельной колонкой, а не читаем price_usd на лету: бюджет — про нашу
-- себестоимость, и его правят независимо от прайса и наценки.
UPDATE "plans" SET "budget_usd" = "price_usd";
--> statement-breakpoint
-- Данные: исторические строки бесплатных моделей. До появления наценки cost_usd
-- для `:free` заполняли консервативной оценкой (на живых прогонах — до $3.30 на
-- модель), хотя OpenRouter списывает с них ровно 0. Ставим фактический ноль по
-- обеим суммам; markup_percent = действующая наценка из CLIENT_MARKUP_PERCENT,
-- для бесплатной модели клиентская цена всё равно 0. Остальные строки
-- (тестовые, до $0.003) остаются с markup_percent = 0 — «записаны до наценки».
UPDATE "llm_calls"
   SET "cost_usd" = 0, "client_cost_usd" = 0, "markup_percent" = 20
 WHERE lower("model") LIKE '%:free';
