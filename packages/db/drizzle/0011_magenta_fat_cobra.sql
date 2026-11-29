CREATE TABLE "scheduler_state" (
	"id" text PRIMARY KEY DEFAULT 'main' NOT NULL,
	"last_tick_at" timestamp with time zone,
	"next_tick_at" timestamp with time zone,
	"interval_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
