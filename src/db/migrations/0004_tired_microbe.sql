ALTER TYPE "public"."template_kind" ADD VALUE 'theme';--> statement-breakpoint
ALTER TABLE "restaurants" ADD COLUMN "menu_theme" jsonb;