import pino from 'pino';

const isDev = process.env.NODE_ENV !== 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',

  // redact secrets — paths listed here are replaced with "[REDACTED]"
  redact: {
    paths: [
      // request metadata
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',

      // request bodies — top-level AND nested one level
      'req.body.password',
      'req.body.passwordHash',
      'req.body.token',
      'req.body.refreshToken',
      'req.body.accessToken',
      'req.body.secret',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.secret',

      // ⚠️ THE ONE THAT WAS LEAKING — DrizzleQueryError.params is a string[]
      'err.params',
      'err.query',
      'err.cause.params',
      'err.cause.query',

      // response headers (bracket syntax for the hyphenated name)
      'res.headers["set-cookie"]',
    ],
    censor: '[REDACTED]',
  },

  // dev: human-readable, colored, single-line-ish
  // prod: raw JSON (fast, machine-parseable, ships to log aggregators)
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:HH:MM:ss.l',
          ignore: 'pid,hostname',
          singleLine: false,
          messageFormat: '{msg}',
        },
      }
    : undefined,
});