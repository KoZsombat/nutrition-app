import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";

const app: Express = express();

app.use(
  cors({
    origin: "http://localhost:3001",
  }),
);

app.use(helmet());

app.all("/api/auth/*", toNodeHandler(auth));

app.listen(3000, () => {
  console.info("Running on port 3000");
});
