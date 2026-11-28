import express, { ErrorRequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import { z } from "zod";
import { env } from "./config/env";
import { logger } from "./logger";
import { authRouter, publicApiRouter } from "./routes";
import { HttpError } from "./errors";
import { MemoryRateStore } from "./rate-limit/store";
import { storeRateLimit } from "./middleware/rate-limit";
import { csrfProtection } from "./middleware/csrf";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
app.use(
  cors({
    origin: env.DASHBOARD_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(
  pinoHttp({
    logger,
    redact: ["req.headers.authorization", "req.headers.cookie"],
  }),
);

const store = new MemoryRateStore();
const ipLimiter = storeRateLimit(
  store,
  10,
  15 * 60_000,
  (req) => `ip:${req.ip}`,
);
app.use("/api/auth/signup", ipLimiter);
app.use("/api/auth/login", ipLimiter);
app.use("/api/auth/forgot-password", ipLimiter);
// Cookie refresh uses strict SameSite plus double-submit CSRF token.
app.use("/api/auth/refresh", csrfProtection);
app.use("/api/auth", authRouter);
app.use("/api/public", publicApiRouter);

app.use((_req, res) => res.status(404).json({ error: "Not found" }));
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: "Validation failed", details: err.issues });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  logger.error({ err }, "Unhandled request error");
  res.status(500).json({ error: "Internal server error" });
};
app.use(errors);
