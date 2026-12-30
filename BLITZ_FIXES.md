# Blitz student experience

## Enter a battle

The dashboard's Play Blitz link opens `/student/blitz?play=1`. The app checks availability for the active course and joins the queue once. A direct visit to `/student/blitz` lets the student choose a course before playing. The backend supplies a single battle length for ten questions. A waiting student can cancel the search.

The versus screen opens automatically at `/student/blitz/match/:matchId`. It shows both names, available profile pictures or initials, and matchmaking scores. Cancel is the only action during the three-second countdown. A cancellation returns both participants to the lobby.

## Answering and results

The client displays the shared deadline using the latest server timestamp and a monotonic local clock. Selecting an answer sends one command with a request ID and temporarily disables the choices. The next private snapshot supplies the next question. An opponent update changes their progress counter while the student's question stays the same.

A disconnected player can reconnect to the same question, progress and deadline. When an acknowledgment is lost, the session synchronizes first and retries the same request ID once if the action still applies. A newer tab can take over the connection. The old tab requires explicit action to resume.

Students who finish see a pending view until the server can determine their outcome. A guaranteed win appears immediately at `/student/blitz/result/:matchId` with the student's own score. The review and opponent statistics appear only after the server provides the complete result. Accuracy uses all questions, including unanswered questions.

## Routing and verification

`BlitzPage` owns one `BlitzSession` across lobby, match and result URLs. Direct result links read the saved snapshot via HTTP. An early result stays subscribed for the completed review. Account changes and route teardown close the old socket and cancel subscriptions.

Run `npm run build` and `npm test -- --watch=false`. The Blitz tests use Angular routing and a simulated socket to exercise course eligibility, automatic queue entry, countdown cancellation, duplicate submissions, independent progression, retries, reconnection, pending results, private victory, delayed review and session replacement.

### Changed files

- `src/app/app.routes.ts` keeps a common page across match and result URLs. `src/app/features/dashboard/component/dashboard.html` starts a search for the active course and labels accuracy across all questions.
- `src/app/features/blitz/blitz-lobby.ts` handles course eligibility and one-click play. `blitz-page.ts` renders the queue, versus countdown, independent questions and pending view. `blitz-result.ts` displays the private win and later review.
- `blitz-api.ts`, `blitz-state.ts` and `blitz-session.ts` define the new contract, reject stale snapshots and recover uncertain submissions. `blitz-page.spec.ts` exercises the actual Angular routes with controlled server messages.

The browser smoke test used the production bundle, two synthetic student sessions, the live Blitz server and an isolated MongoDB replica set. It checked a 320px mobile view and a 1280px desktop view, including countdown cancellation, refresh at question three, an eight-point pending result, a private win, continued play, full review and reopening from the dashboard. A separate run used a six-second battle to verify natural timeout. [Backend protocol and manual test steps](../learning-buddy-BE/BLITZ_FIXES.md)
