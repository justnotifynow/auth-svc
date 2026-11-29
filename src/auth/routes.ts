import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  signupSchema,
  loginSchema,
  tokenSchema,
  resetPasswordSchema,
  changePasswordSchema,
  inviteSchema,
  apiKeyCreateSchema,
  mintRealtimeSchema,
} from "./validation";
import * as dashboard from "./services/dashboard.service";
import { authenticateUser } from "./middleware/authenticate-user";
import { requireRole } from "./middleware/require-role";
import { apiKeyAuth } from "./middleware/api-key-auth";
import { requireScope } from "./middleware/require-scope";
import { createApiKey, revokeApiKey } from "./services/api-key.service";
import { createInvite, acceptInvite } from "./services/invite.service";
import { signRealtimeToken } from "./services/realtime-token.service";
import { db } from "./db/client";
import { memberships, tenants, users } from "./db/schema";
import { and, eq } from "drizzle-orm";
import { env } from "./config/env";
import { HttpError } from "./errors";

export const authRouter = Router();
const asyncRoute =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res).catch(next);
  };
const meta = (req: Request) => ({
  ip: req.ip,
  userAgent: req.get("user-agent"),
});

function setRefresh(res: Response, token: string) {
  res.cookie(env.REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "strict",
    path: "/api/auth",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400000,
  });
}
function setCSRF(res: Response, token: string) {
  res.cookie(env.REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "strict",
    path: "/api/auth",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400000,
  });
}
function clearRefresh(res: Response) {
  res.clearCookie(env.REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "strict",
    path: "/api/auth",
  });
}

authRouter.post(
  "/signup",
  asyncRoute(async (req, res) => {
    const input = signupSchema.parse(req.body);
    const result = await dashboard.signup(input, meta(req));
    setRefresh(res, result.refreshToken);
    res.status(201).json({
      user: result.user,
      tenant: result.tenant,
      accessToken: result.accessToken,
      // Development bootstrap only. Replace with email delivery and remove this field in production.
      ...(env.NODE_ENV !== "production"
        ? { verificationToken: result.verificationToken }
        : {}),
    });
  }),
);
authRouter.post(
  "/login",
  asyncRoute(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const result = await dashboard.login(
      input.email,
      input.password,
      meta(req),
    );
    setRefresh(res, result.refreshToken);
    setRefresh(res, result.refreshToken);
    res.json({
      accessToken: result.accessToken,
      user: result.user,
      tenantId: result.tenantId,
    });
  }),
);
authRouter.post(
  "/refresh",
  asyncRoute(async (req, res) => {
    const token = req.cookies?.[env.REFRESH_COOKIE_NAME];
    if (!token) throw new HttpError(401, "Refresh token required");
    const result = await dashboard.refresh(token, meta(req));
    setRefresh(res, result.refreshToken);
    res.json({ accessToken: result.accessToken });
  }),
);
authRouter.post(
  "/logout",
  asyncRoute(async (req, res) => {
    await dashboard.logout(req.cookies?.[env.REFRESH_COOKIE_NAME]);
    clearRefresh(res);
    res.status(204).end();
  }),
);
authRouter.post(
  "/logout-all",
  authenticateUser,
  asyncRoute(async (req, res) => {
    await dashboard.logoutAll(req.auth!.userId);
    clearRefresh(res);
    res.status(204).end();
  }),
);
authRouter.get(
  "/me",
  authenticateUser,
  asyncRoute(async (req, res) =>
    res.json(await dashboard.getMe(req.auth!.userId, req.auth!.tenantId)),
  ),
);
authRouter.post(
  "/verify-email",
  asyncRoute(async (req, res) => {
    const { token } = tokenSchema.parse(req.body);
    await dashboard.verifyEmail(token);
    res.json({ message: "Email verified" });
  }),
);
authRouter.post(
  "/forgot-password",
  asyncRoute(async (req, res) => {
    const input = z.object({ email: z.string().email() }).parse(req.body);
    await dashboard.forgotPassword(input.email);
    res.json({
      message: "If the account exists, reset instructions will be sent",
    });
  }),
);
authRouter.post(
  "/reset-password",
  asyncRoute(async (req, res) => {
    const input = resetPasswordSchema.parse(req.body);
    await dashboard.resetPassword(input.token, input.password);
    res.json({ message: "Password reset" });
  }),
);
authRouter.post(
  "/change-password",
  authenticateUser,
  asyncRoute(async (req, res) => {
    const input = changePasswordSchema.parse(req.body);
    await dashboard.changePassword(
      req.auth!.userId,
      input.currentPassword,
      input.newPassword,
    );
    res.json({ message: "Password changed; sign in again" });
  }),
);

authRouter.post(
  "/api-keys",
  authenticateUser,
  requireRole("admin"),
  asyncRoute(async (req, res) => {
    const input = apiKeyCreateSchema.parse(req.body);
    const [m] = await db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, req.auth!.userId),
          eq(memberships.tenantId, req.auth!.tenantId),
        ),
      )
      .limit(1);
    const result = await createApiKey({
      ...input,
      tenantId: req.auth!.tenantId,
      userId: req.auth!.userId,
      role: m!.role,
    });
    res.status(201).json(result);
  }),
);
authRouter.delete(
  "/api-keys/:id",
  authenticateUser,
  requireRole("admin"),
  asyncRoute(async (req, res) => {
    const { id } = req.params;
    if (typeof id !== "string") {
      throw new HttpError(400, "Invalid id parameter");
    }
    await revokeApiKey(req.auth!.tenantId, id, req.auth!.userId);
    res.status(204).end();
  }),
);
authRouter.post(
  "/invites",
  authenticateUser,
  requireRole("admin"),
  asyncRoute(async (req, res) => {
    const input = inviteSchema.parse(req.body);
    res
      .status(202)
      .json(
        await createInvite(
          req.auth!.tenantId,
          req.auth!.userId,
          input.email,
          input.role,
        ),
      );
  }),
);
authRouter.post(
  "/invites/accept",
  authenticateUser,
  asyncRoute(async (req, res) => {
    const input = tokenSchema.parse(req.body);
    await acceptInvite(input.token, req.auth!.userId);
    res.json({ message: "Invitation accepted" });
  }),
);

// Customer-server API-key surface.
authRouter.post(
  "/realtime/token",
  apiKeyAuth,
  requireScope("events:read"),
  asyncRoute(async (req, res) => {
    const input = mintRealtimeSchema.parse(req.body);
    // Environment is encoded in key prefix; key auth attaches tenant and key identity.
    const [key] = await db
      .select()
      .from((await import("./db/schema")).apiKeys)
      .where(eq((await import("./db/schema")).apiKeys.id, req.apiKey!.keyId))
      .limit(1);
    const token = signRealtimeToken(
      req.apiKey!.tenantId,
      input.recipientExternalId,
      key!.environment,
    );
    res.json({ token, expiresIn: env.REALTIME_TOKEN_TTL_SECONDS });
  }),
);

export const publicApiRouter = Router();
publicApiRouter.post(
  "/events/authorize",
  apiKeyAuth,
  requireScope("events:send"),
  (_req, res) => res.status(202).json({ accepted: true }),
);
