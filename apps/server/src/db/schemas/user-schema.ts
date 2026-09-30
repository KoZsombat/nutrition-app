import {
  pgTable,
  text,
  serial,
  real,
  boolean,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/_relations";
import { user } from "./auth-schema.js";

export const nutValues = pgTable(
  "nut_values",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade", onUpdate: "cascade" }),
    calories: real("calories").default(2000).notNull(),
    protein: real("protein").default(100).notNull(),
    carbs: real("carbs").default(300).notNull(),
    fat: real("fat").default(70).notNull(),
    waterGoal: real("water_goal").default(2).notNull(),
    creatineEnabled: boolean("creatine_enabled").default(true).notNull(),
  },
  (table) => [uniqueIndex("uq_nut_values_user").on(table.userId)],
);

export const nutValuesRelations = relations(nutValues, ({ one }) => ({
  user: one(user, { fields: [nutValues.userId], references: [user.id] }),
}));
