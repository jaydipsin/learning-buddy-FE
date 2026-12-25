# Frontend authentication audit and fixes

Baseline `b7ce121` (frontend). Scope: web authentication, session lifecycle, route guards, signup, OTP, email/password reset, Google sign-in, onboarding and existing account settings.

## Start here: how the frontend login works now

The frontend collects the student's details, shows forms and errors, and sends requests to the backend. The backend decides whether the user is authenticated. Three pieces of information help the frontend remember the session.

- **Access token:** A short-lived proof of sign-in. Angular keeps it in memory and adds it to protected API requests, such as loading the dashboard.
- **Refresh cookie:** A longer-lived credential stored by the browser. It restores the session after a page reload or when the access token expires. JavaScript cannot read this HttpOnly cookie.
- **User profile:** The user's name, role and selected courses, obtained from the backend after authentication.

For a new student, the journey is signup → email verification → profile check → dashboard. A returning student enters their password, or uses Google, and the frontend restores the session and loads their profile. Students without a course are directed to complete their profile first.

## What was broken and how we fixed it

### 1. Signup and email/password login

**Before:** The signup screen contained test values for email, username and password. It accepted some passwords that the backend would reject, and confirmation validation was inconsistent. An incorrect password at login could even trigger the unrelated refresh-token logic because both failures returned HTTP 401.

**Fix:** Forms start empty. Angular validates required fields, the email, password and confirmation, the bcrypt limit of 72 UTF-8 bytes, and course selection before submitting. The frontend sends normalized details to the API. Login and registration are public requests and do not use the automatic retry mechanism. After successful sign-in, the frontend fetches the real profile from the server before opening the dashboard.

**Example:** If a student enters two different passwords during registration, the form displays the error immediately. If a returning student enters a wrong password, the sign-in form displays the login error.

Files: `src/app/core/services/auth.form.service.ts`, `src/app/features/auth/component/register/register.ts`, `src/app/features/auth/store/auth.store.ts`.

### 2. OTP verification and resending a code

**Before:** The resend button called registration again and constructed fake signup credentials. The code boxes could accept letters, and the verification flow depended on a profile being returned in the verification response.

**Fix:** Resend calls `POST /auth/resend-otp` with only the student's email. The OTP form accepts six digits and supports pasting a code. The pending email survives a reload of the current tab. On successful verification, Angular receives an access token and requests the current profile separately.

**Example:** A student who loses their first verification email can request a new code without creating another account or supplying a made-up password.

### 3. Forgot password and reset password

**Before:** Passwords that did not match could pass form validation. Disabled submit buttons prevented the user from seeing useful errors, and the reset token was inserted directly into an API URL.

**Fix:** We reuse the signup password validation, show errors when the student tries to submit an invalid form, encode the reset token safely in the request path, and clear the local authenticated session after the backend accepts a password reset.

**Result:** The student can correct their password before sending the request, then sign in using the new password.

### 4. Google sign-in and the port mismatch

**Before:** The backend placed an access token inside the Google callback's frontend URL. Angular read and stored it during profile completion, and the route guard could then redirect the user away from onboarding. The token could also appear in browser history or debug output.

**Fix:** Google returns to the backend. After validating the response, the backend sets an HttpOnly refresh cookie and redirects to `/auth?oauth=success`. Angular calls the refresh API, loads the user's profile, then opens either the dashboard or the complete-profile page. Failed Google sign-in displays an error and permits retrying.

**Local follow-up:** The original manually run backend used `localhost:4000`. Our first authentication commit changed it to 5000, which could cause Google to reject the redirect URI because it must match the registered value. Both the local API URL and Google callback have been restored to port 4000. The generated Google redirect was checked locally. Real Google consent remains to be verified.

Files: `src/app/core/gurd/auth.guard.ts`, `src/app/features/auth/store/auth.store.ts`, `src/enviroment/enviroment.ts`.

### 5. Remembering a signed-in user safely

**Before:** The access token and full user profile were saved in localStorage, and auth data could appear in Redux DevTools. The route guard trusted this cached information. A stored token could be expired, revoked or belong to a previous account.

**Fix:** The access token lives in Angular's auth store in memory. The backend supplies the refresh cookie. When the app first opens or reloads, the guard requests a new access token and then loads the server profile. Old persisted auth entries are cleared, and auth/dashboard DevTools exposure has been removed. Only the email awaiting OTP verification is saved in tab session storage.

**Example:** Reloading an authenticated student's dashboard causes Angular to restore the session using the refresh cookie. If the server rejects it, the student is directed to sign in again.

### 6. Expired access tokens and simultaneous API requests

**Before:** The interceptor could attach the token to unrelated URLs. When several requests failed together, the waiting requests could get stuck if token refresh failed. Multiple browser tabs could also try to rotate the same refresh cookie concurrently.

**Fix:** Only eligible requests to the configured backend receive authentication credentials. When a protected request fails with 401, one refresh operation is shared by all pending requests in that Angular session. Each request gets one retry with the new token. If refresh fails, every waiting request receives the error and the expired session is cleared. A browser Web Lock, where supported, coordinates session-changing requests across tabs. The refreshed token's claimed user and session are compared with the current account before retrying its requests; the backend verifies the actual token signature.

**Example:** The dashboard asks for performance, progress and the current test at the same time. If the access token has expired, Angular refreshes it once and retries all three requests. If the refresh credential is invalid, Angular returns the user to login.

Files: `src/app/core/interceptors/auth.interceptor.ts`, `src/app/features/auth/store/auth.store.ts`.

### 7. Logout

**Before:** The header's logout button removed an unrelated localStorage key and navigated to the login page. The backend session could remain active, so a reload could restore the user.

**Fix:** Logout calls `POST /auth/logout`, which revokes the server session and clears its cookie. Angular clears its in-memory session and routes to the login screen. The onboarding page also offers sign-out. If the network request fails, the frontend tells the student that server-side logout could not be confirmed.

### 8. Route guards, onboarding and profile updates

**Before:** Guards checked whether a stored token or role existed. Google users with no selected course could land on the dashboard. Onboarding used a hardcoded name and submitted a caller-selected ID and role. Profile edits called the wrong endpoint, and account links led to onboarding instead of account settings.

**Fix:** Guards wait for session restoration and the verified profile. They enforce the existing student/admin route distinction and redirect students needing a course to onboarding. The onboarding form uses the authenticated user's name and sends only editable fields. Profile changes use the correct `PATCH /api/profile` endpoint, reload the profile on success and show errors on failure. The existing `/profile` component is now reachable through a guarded route.

**Result:** A new Google student can choose a course before reaching the dashboard, while a returning student can update their profile through account settings. Protected API authorization is still enforced by the backend.

### 9. Keeping data of different students separate

**Before:** The app store maintained a second copy of the profile. Chat captured an old token from localStorage, and dashboard or chat data could survive an account change.

**Fix:** The app store derives its profile directly from the auth store. Chat obtains the current token and shares the same refresh logic; responses from an old session cannot update the new session. Dashboard state is scoped to the dashboard component's lifetime.

**Result:** Signing out and then signing in with another account no longer leaves the previous user's cached profile in the shared app store.

### 10. Tests and development configuration

Two frontend test suites previously crashed during Ionic module loading. Angular's Vitest configuration now lets Vite resolve the Ionic and Stencil dependencies, so registration and onboarding tests run normally. We also added auth regression tests and configured Git and Docker to exclude local environment files, dependencies and generated output as appropriate. The Docker build uses `Dockerfile.dockerignore`; local development sends API requests to port 4000 and a deployed web app uses its own HTTPS origin.

## API contract used by the frontend

All auth calls use credentials. Only protected API requests and logout receive the bearer header. Public course catalogue calls require neither. Access tokens are ephemeral and the server owns the refresh cookie.

| Method and path | Request and expected response |
| --- | --- |
| `POST /auth/register` | Normalized email, name, password, confirmation, student role, nonempty course IDs. Returns `data.userData.email`. |
| `POST /auth/login` | Email/password. Returns `data.accessToken` and `data.userData`; unverified account returns null token and pending email. |
| `POST /auth/verify-otp` | Email and six-digit OTP; returns `data.accessToken` and refresh cookie. |
| `POST /auth/resend-otp` | Email only; generic confirmation message. |
| `POST /auth/forgot-password` | Email; generic confirmation message. |
| `POST /auth/reset-password/:token` | New/confirmation password; no access token, server clears refresh cookie. |
| `GET /auth/google` | Browser redirect to Google; backend handles callback and redirects to `/auth?oauth=success` or error marker. |
| `GET /auth/refresh` | HttpOnly cookie; response `data.accessToken`, rotated refresh cookie. |
| `POST /auth/logout` | Refresh cookie and current bearer, empty body; revokes session, clears cookie. |
| `GET /api/user/profile` | Protected; `data.userData` with ID, verified status, user name, email, role, courses, avatar and account fields. |
| `GET /api/learning-buddy/courses` | Public; `courses` array with `_id` and `name`. |
| `PUT /api/complete-profile` | Protected; name, course IDs, optional avatar. |
| `PATCH /api/profile` | Protected; editable name, course IDs, optional avatar. |

## Deployment and manual checks still required

- Run the live backend with MongoDB replica set, email service, real Google credentials and correct callback URL. Docker daemon was unavailable in this environment; automated tests mock the HTTP backend and do not prove email delivery or OAuth identity exchange.
- Local frontend origin and backend callback must agree with Google OAuth registration (`http://localhost:8100`, API `http://localhost:4000`, callback `http://localhost:4000/auth/callback/google`). The backend's client URL must match the visible frontend. Production uses one HTTPS origin with reverse-proxy forwarding for `/api/*`, `/media/*`, and the explicit backend auth endpoints in the API contract above. Serve the SPA for browser routes such as `/auth`, `/auth/complete-profile`, `/auth/reset-password`, `/reset-password`, and `/profile`. In particular, a blanket `/auth/*` proxy rule would intercept Angular onboarding and reset routes. Verify proxy cookie/security settings and register the real Google callback URI.
- Manually complete signup and inbox OTP (including expired/reused code), password reset, login/logout, reload, access expiry/refresh, OAuth consent/cancel for new and returning users, and onboarding without a selected course. Check cookies in browser devtools, mobile keyboard/OTP behavior, two-tab refresh and logout, plus profile avatar and active course persistence.
- Cross-tab locks depend on browser Web Locks support (in secure contexts). The fallback coordinates only within one tab; server-side refresh rotation/reuse protection and manual multi-tab testing remain necessary. A failed network logout cannot guarantee revoking the remote cookie/session; the UI reports the failure while clearing current in-memory state. Browser restart/reload may restore the cookie session if the server never received logout.
- The legacy onboarding study-commitment choice has no backend field; it remains a UI-only choice. Native Capacitor OAuth/deep links and APK packaging require a separate release configuration and device verification.

## Verification

- Production Angular build passed. Initial bundle is 768.28 kB against the existing 500 kB warning threshold and 1 MB error threshold.
- All 8 frontend test suites passed (32 tests), including 10 focused session/interceptor/guard tests and 5 signup/onboarding component tests. The remaining 17 existing tests also passed.
- `git diff --check` passed following the auth route line-ending normalization.
- The final compiled backend passed 27 live HTTP checks using a dedicated local MongoDB replica set and synthetic SMTP receiver, including signup, OTP, reset, login, refresh, logout and OAuth state rejection. Live Google identity exchange and deployed browser checks listed above are still required.
- Node's NVM shim had no active version in the test shell; tests/build used the installed Node executable with Angular CLI directly.
