import jwt from "jsonwebtoken";
import { env } from "../config/env";
export function signAccessToken(
  userId: string,
  sessionId: string,
  tenantId: string,
) {
  return jwt.sign({ sid: sessionId, org: tenantId }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: "notify-auth",
    audience: "notify-dashboard",
  });
}
export function verifyAccessToken(token: string): jwt.JwtPayload {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: "notify-auth",
    audience: "notify-dashboard",
  });
  if (typeof payload === "string") throw new Error("Invalid token");
  return payload;
}
