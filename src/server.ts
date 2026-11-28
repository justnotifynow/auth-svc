import "dotenv/config";
import { app } from "./auth/app";
import { env } from "./auth/config/env";
import { logger } from "./auth/logger";
import { pool } from "./auth/db/client";
const server = app.listen(env.PORT, () =>
  logger.info({ port: env.PORT }, "Authentication API listening"),
);
async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
