import {
  pgTable,
  text,
  integer,
  serial,
  real,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  jsonb,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/_relations";
import { user } from "./auth-schema.js";

const userIdColumn = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade", onUpdate: "cascade" });

export const food = pgTable(
  "food",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    name: text("name").notNull(),
    calories: real("calories").default(0).notNull(),
    protein: real("protein").default(0).notNull(),
    carbs: real("carbs").default(0).notNull(),
    fat: real("fat").default(0).notNull(),
    isOneTime: boolean("is_one_time").default(false).notNull(),
  },
  (table) => [index("idx_food_user").on(table.userId)],
);

export const meal = pgTable(
  "meal",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    name: text("name").notNull(),
    isOneTime: boolean("is_one_time").default(false).notNull(),
  },
  (table) => [index("idx_meal_user").on(table.userId)],
);

export const mealFood = pgTable(
  "meal_food",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    mealId: integer("meal_id")
      .notNull()
      .references(() => meal.id, { onDelete: "cascade", onUpdate: "cascade" }),
    foodId: integer("food_id")
      .notNull()
      .references(() => food.id, { onDelete: "cascade", onUpdate: "cascade" }),
    grams: text("grams").default("0").notNull(),
  },
  (table) => [
    index("idx_meal_food_user").on(table.userId),
    index("idx_meal_food_meal").on(table.mealId),
    index("idx_meal_food_food").on(table.foodId),
  ],
);

// Saved recipes, optionally imported from a web page or video

export const recipe = pgTable(
  "recipe",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    title: text("title").notNull(),
    description: text("description").default("").notNull(),
    // Either a remote image URL or a data: URL uploaded from the client
    image: text("image"),
    servings: integer("servings"),
    ingredients: jsonb("ingredients").$type<string[]>().default([]).notNull(),
    steps: jsonb("steps").$type<string[]>().default([]).notNull(),
    sourceUrl: text("source_url"),
    sourceType: text("source_type").default("manual").notNull(),
    isPublic: boolean("is_public").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("idx_recipe_user").on(table.userId)],
);

// Daily tracking

export const eatenMeal = pgTable(
  "eaten_meal",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    mealId: integer("meal_id")
      .notNull()
      .references(() => meal.id, { onDelete: "cascade", onUpdate: "cascade" }),
  },
  (table) => [
    index("idx_eaten_meal_user").on(table.userId),
    index("idx_eaten_meal_meal").on(table.mealId),
  ],
);

export const waterIntake = pgTable(
  "water_intake",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    liters: real("liters").default(0).notNull(),
  },
  (table) => [uniqueIndex("uq_water_intake_user").on(table.userId)],
);

export const creatineIntake = pgTable(
  "creatine_intake",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    done: boolean("done").default(false).notNull(),
  },
  (table) => [uniqueIndex("uq_creatine_intake_user").on(table.userId)],
);

export const eatenHistory = pgTable(
  "eaten_history",
  {
    id: serial("id").primaryKey(),
    userId: userIdColumn(),
    date: timestamp("date").notNull(),
    calories: real("calories").default(0).notNull(),
    protein: real("protein").default(0).notNull(),
    carbs: real("carbs").default(0).notNull(),
    fat: real("fat").default(0).notNull(),
  },
  (table) => [
    index("idx_eaten_history_user").on(table.userId),
    index("idx_eaten_history_date").on(table.date),
  ],
);

export const foodRelations = relations(food, ({ one, many }) => ({
  user: one(user, { fields: [food.userId], references: [user.id] }),
  mealFoods: many(mealFood),
}));

export const mealRelations = relations(meal, ({ one, many }) => ({
  user: one(user, { fields: [meal.userId], references: [user.id] }),
  mealFoods: many(mealFood),
  eatenMeals: many(eatenMeal),
}));

export const mealFoodRelations = relations(mealFood, ({ one }) => ({
  user: one(user, { fields: [mealFood.userId], references: [user.id] }),
  meal: one(meal, { fields: [mealFood.mealId], references: [meal.id] }),
  food: one(food, { fields: [mealFood.foodId], references: [food.id] }),
}));

export const eatenMealRelations = relations(eatenMeal, ({ one }) => ({
  user: one(user, { fields: [eatenMeal.userId], references: [user.id] }),
  meal: one(meal, { fields: [eatenMeal.mealId], references: [meal.id] }),
}));

export const recipeRelations = relations(recipe, ({ one }) => ({
  user: one(user, { fields: [recipe.userId], references: [user.id] }),
}));

export const waterIntakeRelations = relations(waterIntake, ({ one }) => ({
  user: one(user, { fields: [waterIntake.userId], references: [user.id] }),
}));

export const creatineIntakeRelations = relations(creatineIntake, ({ one }) => ({
  user: one(user, { fields: [creatineIntake.userId], references: [user.id] }),
}));

export const eatenHistoryRelations = relations(eatenHistory, ({ one }) => ({
  user: one(user, { fields: [eatenHistory.userId], references: [user.id] }),
}));
