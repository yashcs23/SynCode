# Authentication and account API

The API owns all authentication state. The browser sends the session cookie
using same-origin requests; it must not store session or reset tokens in
localStorage. Passwords use Argon2id. Opaque session and reset tokens are
random and only their SHA-256 digests are persisted.

## Routes

All routes are under `/api/auth`.

Registration includes the six-digit `otp` received from `/otp/send`; the API
verifies it with the Email OTP service before creating the account. Passwordless
login uses `/otp/login` with `{ "email": "...", "otp": "123456" }`. Password
recovery verifies an OTP through `/reset-password/otp` before changing the
password; the recovery UI does not use reset links. The API server calls the
external verifier and creates accounts, issues sessions, or changes passwords
only after verification succeeds. The OTP service enforces five-minute expiry,
30-second resend cooldown, and a five-attempt limit. The older reset-token
routes remain available for compatibility.

| Method    | Path               | Purpose                                                             |
| --------- | ------------------ | ------------------------------------------------------------------- |
| POST      | `/register`        | Create an account and session                                       |
| POST      | `/login`           | Authenticate and issue a session                                    |
| POST      | `/otp/send`        | Send a verification code for registration or passwordless login     |
| POST      | `/otp/login`       | Verify a code and issue a session for an existing account           |
| POST      | `/reset-password/otp` | Verify a code and set a new password                             |
| POST      | `/logout`          | Revoke the current session                                          |
| POST      | `/logout-other-sessions` | Revoke sessions other than the current one                       |
| GET       | `/me`              | Validate the cookie and return the current user                     |
| POST      | `/forgot-password` | Request a reset link; response does not reveal account existence    |
| POST      | `/reset-password`  | Consume a single-use reset token and revoke sessions                |
| POST      | `/change-password` | Verify current password, update password, and revoke other sessions |
| PATCH     | `/profile`         | Update display name, username, bio, and avatar URL                  |
| GET/PATCH | `/preferences`     | Read or update theme, editor, and notification preferences          |

Email address changes are not currently supported. Username conflicts and other
uniqueness conflicts return HTTP 409. Invalid or absent sessions return HTTP
401. Authentication and reset endpoints use process-local per-IP rate limits,
suitable for a single-instance development deployment but not a horizontally
scaled service.

## Environment

The API reads `backend/.env`; see [`.env.example`](../backend/.env.example).
`FRONTEND_ORIGIN` must exactly match the browser origin for state-changing API
requests. In production, configure `SMTP_HOST`, `SMTP_FROM`, and optionally
paired `SMTP_USER`/`SMTP_PASSWORD` values. SMTP defaults to TLS on port 465;
set `SMTP_SECURE` explicitly when needed.

Without SMTP, development logs a reset link locally so the flow can be tested.
That development-only delivery mode is rejected in production. Never put
secrets in source control or expose the session cookie/token to frontend code.
