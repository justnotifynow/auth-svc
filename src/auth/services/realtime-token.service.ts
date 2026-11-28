import jwt from "jsonwebtoken";
import { env } from "../config/env";
export function signRealtimeToken(
  tenantId: string,
  recipientExternalId: string,
  environment: "live" | "test",
) {
  const secret =
    environment === "live"
      ? env.REALTIME_LIVE_SECRET
      : env.REALTIME_TEST_SECRET;
  return jwt.sign(
    { tenantId, recipientExternalId, scope: "inbox:read" },
    secret,
    {
      algorithm: "HS256",
      keyid: env.REALTIME_KID,
      expiresIn: env.REALTIME_TOKEN_TTL_SECONDS,
      issuer: "notify-auth",
      audience: "notify-realtime",
    },
  );
}
export function verifyRealtimeToken(
  token: string,
  environment: "live" | "test",
) {
  const secret =
    environment === "live"
      ? env.REALTIME_LIVE_SECRET
      : env.REALTIME_TEST_SECRET;
  const payload = jwt.verify(token, secret, {
    algorithms: ["HS256"],
    issuer: "notify-auth",
    audience: "notify-realtime",
  });
  if (
    typeof payload === "string" ||
    payload.scope !== "inbox:read" ||
    typeof payload.tenantId !== "string" ||
    typeof payload.recipientExternalId !== "string"
  ) {
    throw new Error("Invalid realtime token");
  }
  return payload as jwt.JwtPayload & {
    tenantId: string;
    recipientExternalId: string;
    scope: "inbox:read";
  };
}
