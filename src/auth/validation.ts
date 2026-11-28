import { z } from "zod";
export const emailSchema = z.string().trim().toLowerCase().email().max(255);
export const passwordSchema = z
  .string()
  .min(12)
  .max(128)
  .regex(/[a-z]/, "Password needs a lowercase letter")
  .regex(/[A-Z]/, "Password needs an uppercase letter")
  .regex(/[0-9]/, "Password needs a number");
export const signupSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: emailSchema,
  password: passwordSchema,
  tenantName: z.string().trim().min(2).max(150),
  tenantSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(100),
});
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export const tokenSchema = z.object({ token: z.string().min(32).max(512) });
export const resetPasswordSchema = z.object({
  token: z.string().min(32),
  password: passwordSchema,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});
export const inviteSchema = z.object({
  email: emailSchema,
  role: z.enum(["admin", "member"]).default("member"),
});
export const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  environment: z.enum(["live", "test"]),
  scopes: z
    .array(z.enum(["events:send", "events:read", "recipients:write"]))
    .min(1),
  expiresAt: z.string().datetime().optional(),
});
export const mintRealtimeSchema = z.object({
  recipientExternalId: z.string().trim().min(1).max(255),
});
