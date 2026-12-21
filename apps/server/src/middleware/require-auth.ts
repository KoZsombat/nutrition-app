import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";

export type AuthSession = typeof auth.$Infer.Session;

declare global {
  namespace Express {
    interface Locals {
      auth: AuthSession;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) return res.sendStatus(401);

  res.locals.auth = session;
  return next();
}

// For routes mounted under /:id: users may only access their own data
export function requireSelf(req: Request, res: Response, next: NextFunction) {
  if (req.params.id !== res.locals.auth.user.id) return res.sendStatus(403);
  return next();
}
