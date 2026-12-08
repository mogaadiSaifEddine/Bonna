CREATE TABLE "menu_order_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "menu_order_comments" ADD CONSTRAINT "menu_order_comments_order_id_menu_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."menu_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "menu_order_comments" ADD CONSTRAINT "menu_order_comments_restaurant_id_restaurants_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "menu_order_comments_order_idx" ON "menu_order_comments" USING btree ("order_id","created_at");