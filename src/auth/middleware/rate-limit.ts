import { Request, Response, NextFunction } from "express";
import { RateStore } from "../rate-limit/store";
export function storeRateLimit(
  store: RateStore,
  limit: number,
  windowMs: number,
  keyFn: (req: Request) => string,
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const result = await store.hit(keyFn(req), windowMs);
    res.setHeader("RateLimit-Limit", String(limit));
    res.setHeader(
      "RateLimit-Remaining",
      String(Math.max(0, limit - result.count)),
    );
    if (result.count > limit) {
      res.status(429).json({ error: "Too many requests" });
      return;
    }
    next();
  };
}
