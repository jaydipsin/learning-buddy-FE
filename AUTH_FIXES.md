# Frontend authentication audit and fixes

Baseline `b7ce121` (frontend). Scope: web authentication, session lifecycle, route guards, signup, OTP, email/password reset, Google sign-in, onboarding and existing account settings.

## Findings and changes

| Area | Issue and impact | Fix |
| --- | --- | --- |
| Signup | Test email, password and username were prefilled. Password validation accepted shorter passwords than the API and confirmation mismatch was only checked at one screen. | Empty defaults, required/length/UTF-8 byte-limit validation, shared password confirmation validator, normalized email/name and a mandatory course before registration. |
| Sign-in | Local profile/token alone granted route access. Wrong-password 401 responses could trigger unrelated refresh behavior. | Public auth endpoints bypass protected-request retry. A successful login receives an in-memory access token, then retrieves the authoritative server profile before navigation. |
| OTP | Resend called registration again with fabricated credentials, and the digit inputs could accept letters. The UI assumed verification returned a profile. | Dedicated resend endpoint with pending email only; six numeric digits and paste/autofill support; verify obtains an access token and reads the authenticated profile. Pending email survives reload in tab session storage. |
| Forgot/reset | Mismatched reset passwords could remain form-valid; submit controls suppressed useful validation feedback; tokens were interpolated into URL paths. | Shared confirmation and byte-length validation, visible field errors on attempted submit, URL-encoded reset token, clearing local session after a successful reset. |
| Google OAuth | Access JWT was passed in the callback URL and logged or stored during profile setup. The login guard could block onboarding. | Backend redirects to `/auth?oauth=success`; the guard restores the session with the refresh cookie and obtains the profile, then routes to onboarding or dashboard. Error callbacks display a retry message. No JWT is consumed from a query string. |
| Token storage | JWT and full profile lived in localStorage and were exposed by auth Redux DevTools. | Access token is memory-only; legacy keys are removed during initialization; refresh cookie is HttpOnly and supplied by the backend. Unverified email is the only auth state cached in tab session storage. Auth and dashboard DevTools exposure was removed. |
| Refresh | Global ReplaySubject could strand concurrent protected requests after failure; bearer tokens were attached to arbitrary URLs. | One shared refresh promise per app session, one retry per protected API request, reject all waiting requests on failure, scope credentials to the configured backend origin and eligible paths, and prevent replay under another account. |
| Tabs | Rotating refresh cookies can race between tabs. | Serialize refresh, password login, OTP verification and logout with a same-origin Web Lock where supported. Compare the refreshed JWT's claimed owner and session identifier with the current session before retrying. Backend remains responsible for token signature and authorization validation. |
| Logout | Header removed a non-auth storage key and navigated without revoking the session. | Sign-out calls the backend with its refresh cookie and current bearer; clears local session and navigates to auth; failure reports that server sign-out was not confirmed. Onboarding also exposes sign-out. |
| Guards | Guard relied on cached data and role presence alone; incomplete Google students could reach the dashboard. | Await session restoration on first protected navigation, distinguish onboarding from normal authenticated routes, enforce the existing admin/student route distinction and add a child guard. API remains the security authority. |
| Profile | Onboarding populated a hardcoded username and sent a caller-chosen user ID/role. Profile update used the wrong route and verb; account links targeted onboarding. | Populate from verified profile, submit name/course/avatar only, fetch authoritative profile after edits and completion, show loading/errors and retry; expose the existing profile component at guarded `/profile`. |
| Shared state | App store independently fetched and cached the previous profile; chat held a captured localStorage token; dashboard/chat data could survive account changes. | Derive shared profile from the auth store, use current in-memory tokens and the same refresh coordinator for streaming chat, prevent old chat chunks from updating a new session, and scope dashboard state to the dashboard component lifetime. |
| Deployment | FE pointed to port 4000 while BE host/Docker publishes 5000. Docker ignore was case-mismatched, and local environment files were not ignored by Git. | Local loopback uses API port 5000; non-local web deployment expects the API under the same HTTPS origin. Replaced the legacy ignore file with `Dockerfile.dockerignore`, excluded environment files, dependencies and generated output, and ignored local `.env` files in Git. |
| Tests | Ionic's browser-oriented directory imports failed in the Node ESM test runner before auth suites could load. | Use Angular's Vitest runner configuration with Ionic/Stencil dependency inlining; supply required mocked providers and exercise session and form regressions. |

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
- Local frontend origin and backend callback allowlist must agree (e.g. `http://localhost:8100`, API `http://localhost:5000`). The backend's client URL must match the visible frontend. Production uses one HTTPS origin with reverse-proxy forwarding for `/api/*`, `/media/*`, and the explicit backend auth endpoints in the API contract above. Serve the SPA for browser routes such as `/auth`, `/auth/complete-profile`, `/auth/reset-password`, `/reset-password`, and `/profile`. In particular, a blanket `/auth/*` proxy rule would intercept Angular onboarding and reset routes. Verify proxy cookie/security settings and register the real Google callback URI.
- Manually complete signup and inbox OTP (including expired/reused code), password reset, login/logout, reload, access expiry/refresh, OAuth consent/cancel for new and returning users, and onboarding without a selected course. Check cookies in browser devtools, mobile keyboard/OTP behavior, two-tab refresh and logout, plus profile avatar and active course persistence.
- Cross-tab locks depend on browser Web Locks support (in secure contexts). The fallback coordinates only within one tab; server-side refresh rotation/reuse protection and manual multi-tab testing remain necessary. A failed network logout cannot guarantee revoking the remote cookie/session; the UI reports the failure while clearing current in-memory state. Browser restart/reload may restore the cookie session if the server never received logout.
- The legacy onboarding study-commitment choice has no backend field; it remains a UI-only choice. Native Capacitor OAuth/deep links and APK packaging require a separate release configuration and device verification.

## Verification

- Production Angular build passed. Initial bundle is 768.28 kB against the existing 500 kB warning threshold and 1 MB error threshold.
- All 8 frontend test suites passed (32 tests), including 10 focused session/interceptor/guard tests and 5 signup/onboarding component tests. The remaining 17 existing tests also passed.
- `git diff --check` passed following the auth route line-ending normalization.
- The final compiled backend passed 27 live HTTP checks using a dedicated local MongoDB replica set and synthetic SMTP receiver, including signup, OTP, reset, login, refresh, logout and OAuth state rejection. Live Google identity exchange and deployed browser checks listed above are still required.
- Node's NVM shim had no active version in the test shell; tests/build used the installed Node executable with Angular CLI directly.
