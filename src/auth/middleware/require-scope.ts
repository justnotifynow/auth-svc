import { Request, Response, NextFunction } from "express";
import { HttpError } from "../errors";
export function requireScope(scope: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.apiKey) return next(new HttpError(401, "API key required"));
    if (!req.apiKey.scopes.includes(scope))
      return next(new HttpError(403, "Insufficient scope"));
    next();
  };
}
