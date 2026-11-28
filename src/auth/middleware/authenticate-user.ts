import { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../services/jwt.service";
import { HttpError } from "../errors";
declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; sessionId: string; tenantId: string };
      apiKey?: { tenantId: string; keyId: string; scopes: string[] };
    }
  }
}
export function authenticateUser(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  try {
    const value = req.headers.authorization;
    if (!value?.startsWith("Bearer "))
      throw new HttpError(401, "Authentication required");
    const p = verifyAccessToken(value.slice(7));
    if (
      typeof p.sub !== "string" ||
      typeof p.sid !== "string" ||
      typeof p.org !== "string"
    )
      throw new Error();
    req.auth = { userId: p.sub, sessionId: p.sid, tenantId: p.org };
    next();
  } catch (e) {
    next(
      e instanceof HttpError
        ? e
        : new HttpError(401, "Invalid or expired access token"),
    );
  }
}
