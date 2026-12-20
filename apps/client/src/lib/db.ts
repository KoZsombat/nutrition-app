import Dexie, { type Table } from "dexie";

export type CacheDoc = {
  key: string;
  userId: string;
  data: unknown;
  updatedAt: number;
};

export type OutboxKind = "addConsumed" | "removeConsumed" | "setWater" | "setCreatine";

export type OutboxPayload = {
  mealId?: number;
  consumedId?: number | string;
  tempId?: string;
  liters?: number;
  done?: boolean;
  attempted?: boolean;
};

export type OutboxOp = {
  id?: number;
  userId: string;
  kind: OutboxKind;
  payload: OutboxPayload;
  createdAt: number;
};

class NutritionDB extends Dexie {
  cache!: Table<CacheDoc, string>;
  outbox!: Table<OutboxOp, number>;

  constructor() {
    super("nutrition-app");
    this.version(1).stores({
      cache: "key, userId",
      outbox: "++id, userId, createdAt",
    });
  }
}

export const db = new NutritionDB();
