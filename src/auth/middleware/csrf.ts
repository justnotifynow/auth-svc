import { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "node:crypto";
import { env } from "../config/env";
import { HttpError } from "../errors";
export function csrfProtection(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const cookie = req.cookies?.csrf;
  const header = req.get("x-csrf-token");
  if (
    !cookie ||
    !header ||
    cookie.length !== header.length ||
    !timingSafeEqual(Buffer.from(cookie), Buffer.from(header))
  )
    return next(new HttpError(403, "CSRF validation failed"));
  next();
}
