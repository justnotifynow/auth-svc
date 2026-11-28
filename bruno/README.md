# Bruno import bundle — Multi-tenant Auth API

This bundle is written in YAML as an OpenAPI 3.1 specification so it can be imported into Bruno.

## Import into Bruno

1. Open Bruno.
2. Choose **Import Collection**.
3. Select **OpenAPI** (or Import OpenAPI Specification, depending on Bruno version).
4. Select `openapi.yaml`.
5. Create/select an environment and define the variables below.

## Environment variables

```yaml
baseUrl: http://localhost:4000
accessToken: ""
apiKey: ""
verificationToken: ""
passwordResetToken: ""
inviteToken: ""
realtimeToken: ""
```

If your Bruno version expects JSON for environment files, enter the same variables in its environment editor instead. The API definition itself remains YAML.

## Suggested request sequence

1. `POST /api/auth/signup`
   - Signup creates a tenant and owner membership.
   - In development, copy `verificationToken` from response.
   - Browser cookie handling stores the refresh cookie if enabled in Bruno.
2. `POST /api/auth/verify-email`
   - Set `{{verificationToken}}`.
3. `POST /api/auth/login`
   - Copy `accessToken` into environment variable `accessToken`.
   - Bruno must retain the `Set-Cookie` refresh cookie for refresh/logout.
4. `GET /api/auth/me`
   - Uses `Authorization: Bearer {{accessToken}}`.
5. `POST /api/auth/api-keys`
   - Owner/admin creates a test or live API key.
   - Copy the returned `key` into `apiKey`. The full key is shown only once.
6. `POST /api/auth/realtime/token`
   - Uses `Authorization: Bearer {{apiKey}}`.
7. Use `{{realtimeToken}}` with the realtime gateway after saving the returned token.

## Important backend implementation notes

The OpenAPI document reflects the current starter archive's route surface. Some requested production integrations are intentionally identified rather than disguised as complete:

- Refresh route requires a CSRF cookie named `csrf` and matching `X-CSRF-Token`; the starter does not yet issue that CSRF cookie. Refresh will return 403 until CSRF bootstrap is implemented.
- Email verification, password reset and invitations need an email delivery adapter. Forgot-password currently does not expose the raw token in the HTTP response.
- The starter's API-key route returns the raw API key once; keep it in a secret environment variable and never put it in a browser app.
- The starter uses an in-memory rate-limit store, which is not shared across Node processes.
- `POST /api/public/events/authorize` is a placeholder authorization endpoint, not a notification event ingestion implementation.

## Authentication variables

Dashboard requests use `{{accessToken}}` as a bearer JWT.
Customer-server requests use `{{apiKey}}` as a bearer API key.
Refresh/logout requests rely on the refresh cookie stored by Bruno.
