CREATE TABLE "account" (
	"id" text PRIMARY KEY,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"nationality" text DEFAULT 'United States' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "creatine_intake" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"done" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eaten_history" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"date" timestamp NOT NULL,
	"calories" real DEFAULT 0 NOT NULL,
	"protein" real DEFAULT 0 NOT NULL,
	"carbs" real DEFAULT 0 NOT NULL,
	"fat" real DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eaten_meal" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"meal_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "food" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"calories" real DEFAULT 0 NOT NULL,
	"protein" real DEFAULT 0 NOT NULL,
	"carbs" real DEFAULT 0 NOT NULL,
	"fat" real DEFAULT 0 NOT NULL,
	"is_one_time" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meal" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"is_one_time" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meal_food" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"meal_id" integer NOT NULL,
	"food_id" integer NOT NULL,
	"grams" text DEFAULT '0' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "water_intake" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"liters" real DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nut_values" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"calories" real DEFAULT 2000 NOT NULL,
	"protein" real DEFAULT 100 NOT NULL,
	"carbs" real DEFAULT 300 NOT NULL,
	"fat" real DEFAULT 70 NOT NULL,
	"water_goal" real DEFAULT 2 NOT NULL,
	"creatine_enabled" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_creatine_intake_user" ON "creatine_intake" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_eaten_history_user" ON "eaten_history" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_eaten_history_date" ON "eaten_history" ("date");--> statement-breakpoint
CREATE INDEX "idx_eaten_meal_user" ON "eaten_meal" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_eaten_meal_meal" ON "eaten_meal" ("meal_id");--> statement-breakpoint
CREATE INDEX "idx_food_user" ON "food" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_meal_user" ON "meal" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_meal_food_user" ON "meal_food" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_meal_food_meal" ON "meal_food" ("meal_id");--> statement-breakpoint
CREATE INDEX "idx_meal_food_food" ON "meal_food" ("food_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_water_intake_user" ON "water_intake" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_nut_values_user" ON "nut_values" ("user_id");--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "creatine_intake" ADD CONSTRAINT "creatine_intake_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "eaten_history" ADD CONSTRAINT "eaten_history_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "eaten_meal" ADD CONSTRAINT "eaten_meal_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "eaten_meal" ADD CONSTRAINT "eaten_meal_meal_id_meal_id_fkey" FOREIGN KEY ("meal_id") REFERENCES "meal"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "food" ADD CONSTRAINT "food_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "meal" ADD CONSTRAINT "meal_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "meal_food" ADD CONSTRAINT "meal_food_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "meal_food" ADD CONSTRAINT "meal_food_meal_id_meal_id_fkey" FOREIGN KEY ("meal_id") REFERENCES "meal"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "meal_food" ADD CONSTRAINT "meal_food_food_id_food_id_fkey" FOREIGN KEY ("food_id") REFERENCES "food"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "water_intake" ADD CONSTRAINT "water_intake_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "nut_values" ADD CONSTRAINT "nut_values_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;