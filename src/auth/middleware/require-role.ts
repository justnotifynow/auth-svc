import { Request, Response, NextFunction } from "express";
import { and, eq } from "drizzle-orm";
import { db } from "../db/client";
import { memberships } from "../db/schema";
import { HttpError } from "../errors";
type Role = "owner" | "admin" | "member";
const rank: Record<Role, number> = { member: 1, admin: 2, owner: 3 };
export function requireRole(minimum: Role) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new HttpError(401, "Authentication required");
      const [m] = await db
        .select()
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, req.auth.userId),
            eq(memberships.tenantId, req.auth.tenantId),
            eq(memberships.status, "active"),
          ),
        )
        .limit(1);
      if (!m || rank[m.role] < rank[minimum])
        throw new HttpError(403, "Insufficient role");
      next();
    } catch (e) {
      next(e);
    }
  };
}
