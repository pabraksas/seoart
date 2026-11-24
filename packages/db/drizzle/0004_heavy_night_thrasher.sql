CREATE TABLE "credential_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"credential_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credential_vault" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"name" text NOT NULL,
	"encrypted_secret" text NOT NULL,
	"iv" text NOT NULL,
	"auth_tag" text NOT NULL,
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "credential_audit" ADD CONSTRAINT "credential_audit_credential_id_credential_vault_id_fk" FOREIGN KEY ("credential_id") REFERENCES "public"."credential_vault"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credential_audit" ADD CONSTRAINT "credential_audit_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credential_vault" ADD CONSTRAINT "credential_vault_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "credential_audit_credential_id_idx" ON "credential_audit" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "credential_audit_account_id_idx" ON "credential_audit" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "credential_vault_account_id_idx" ON "credential_vault" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "credential_vault_account_provider_idx" ON "credential_vault" USING btree ("account_id","provider");