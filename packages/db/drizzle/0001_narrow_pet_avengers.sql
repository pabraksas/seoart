CREATE TYPE "public"."headline_source" AS ENUM('manual', 'api', 'generated');--> statement-breakpoint
CREATE TYPE "public"."headline_status" AS ENUM('planned', 'used', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."link_hub_source" AS ENUM('sitemap', 'gsc', 'manual');--> statement-breakpoint
CREATE TYPE "public"."taxonomy_source" AS ENUM('manual', 'generated');--> statement-breakpoint
CREATE TABLE "taxonomy_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"source" "taxonomy_source" DEFAULT 'generated' NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "taxonomy_categories_project_id_slug_key" UNIQUE("project_id","slug")
);
--> statement-breakpoint
CREATE TABLE "link_hub_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"url" text NOT NULL,
	"path" text NOT NULL,
	"title" text,
	"description" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"is_key" boolean DEFAULT false NOT NULL,
	"dofollow" boolean DEFAULT true NOT NULL,
	"source" "link_hub_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "link_hub_pages_project_id_path_key" UNIQUE("project_id","path")
);
--> statement-breakpoint
CREATE TABLE "headlines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"article_id" uuid,
	"title" text NOT NULL,
	"angle" text,
	"source" "headline_source" DEFAULT 'manual' NOT NULL,
	"scheduled_for" timestamp with time zone,
	"status" "headline_status" DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "is_news" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "is_manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "decline_reason" text;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "custom_headline" text;--> statement-breakpoint
ALTER TABLE "taxonomy_categories" ADD CONSTRAINT "taxonomy_categories_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_hub_pages" ADD CONSTRAINT "link_hub_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "headlines" ADD CONSTRAINT "headlines_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "headlines" ADD CONSTRAINT "headlines_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;