import type { NextFunction, Request, Response } from "express";

// For routes mounted under /:id: users may only access their own data
export function requireSelf(req: Request, res: Response, next: NextFunction) {
  const locals: unknown = res.locals;
  if (!locals || typeof locals !== "object" || !("auth" in locals)) {
    return res.sendStatus(403);
  }
  const auth = locals.auth;
  if (!auth || typeof auth !== "object" || !("user" in auth)) {
    return res.sendStatus(403);
  }
  const user = auth.user;
  if (!user || typeof user !== "object" || !("id" in user) || typeof user.id !== "string") {
    return res.sendStatus(403);
  }
  if (req.params.id !== user.id) return res.sendStatus(403);
  return next();
}
