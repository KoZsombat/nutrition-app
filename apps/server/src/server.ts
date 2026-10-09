import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";
import { userRouter } from "./routes/user.js";

const app: Express = express();

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);

app.use(helmet());

app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

app.use("/user", userRouter);

app.listen(3000, () => {
  console.info("Running on port 3000");
});
