# Mock test — student experience and reusable flow

## 1. Test configuration

**Before:** The configuration page showed the question bank's total, verified and available counts. Students had to choose years or subjects even for a short mixed test. A single NEET benchmark identifier was hardcoded.

**Problem:** Inventory statistics describe the database rather than the test the student wants. A fixed paper identifier also makes adding a new exam unnecessarily difficult.

**Solution:** The page uses the enrolled course's configuration response. It offers quick practice, subject practice, previous-year practice, full exam simulation and mistake practice when each is available. A course selector appears for students enrolled in multiple courses. Presets of 5, 10 and 20 questions and a custom count respect the eligible question limit. The summary displays the selected test's duration, maximum marks and marking rules. For multiple supported complete papers, the student can select a paper from the API-provided list. A single supported paper displays directly.

**Example:** A student chooses quick practice with ten questions. The app uses the course policy to calculate time and marks, and sends only that configuration. If the student chooses a different enrolled course, the options and rules update. The student never has to interpret inventory totals.

Recommendation and mistake practice are displayed only when the backend provides meaningful eligible data. A missing or unavailable source attempt can be cleared to return to ordinary practice.

Files: `question-inventory.service.ts`, `generate-mocktest.ts`, its template and styles.

## 2. Preparing and starting

**Before:** Test generation could start the timer immediately. If the progress stream failed, the app could poll indefinitely, and reloading the page could lose the generation progress.

**Solution:** A generation request has a UUID and can be recovered using the authenticated student's active job or the same saved request ID. SSE is used first with a bounded timeout, then polling. The original request is scoped by account in session storage, with a memory fallback when storage is blocked. Corrupt payloads are removed. Session changes stop recovery from navigating to another student's attempt.

When generation finishes, the attempt screen shows the question count, marks, duration and instructions. It does not request the answer key or reveal questions during preparation. The explicit Start test action uses the backend start endpoint, which returns the running attempt. A prepared test can be discarded without a score.

Files: `mock-test-generation.service.ts`, `generate-mocktest.ts`, `mock-test.ts`, `active-mock-test.service.ts`.

## 3. Answering questions

**Before:** The Save & Next action locked an answer permanently. Review marks only existed in component memory.

**Solution:** Selecting, changing or clearing an answer and marking a question for review automatically saves the full state for that question. The student can navigate freely. The UI announces pending saves, confirms successful answers, and offers retry feedback for failed saves.

Each question has a saved revision. While one request is in progress, any further edits are queued as the latest desired state. The next save uses the revision returned by the previous request. A conflicting revision causes the app to fetch the saved state for that question and inform the student so the student can choose again. This avoids blindly overwriting another session's changes.

**Example:** A student selects B and then quickly changes it to A and marks it for review. The app sends B with revision 0, receives revision 1, then sends A and the review mark together with revision 1. On reconnect, the saved answer and review mark are restored.

The question palette shows confirmed answered questions and review marks; pending and failed saves are also shown in the attempt. Existing question content rendering, native radio keyboard navigation, scientific notation support and diagram links are preserved. The radio group is recreated when the question changes to avoid a previous choice appearing on a different question.

Files: `mock-test.ts`, its template and styles, `answer-options.ts`.

## 4. Timer, submission and resume

**Before:** The attempt was considered running immediately after generation. The shell navigation remained present during the exam, and leaving could be accidental.

**Solution:** A prepared attempt appears as ready throughout the app. The countdown uses the backend deadline and server time, advances using monotonic elapsed time and checks the server after the document returns to visibility. The warning appears in the last five minutes of longer tests or the last minute of shorter tests. The server remains responsible for enforcing expiry.

The attempt page hides the normal shell navigation, retains an exit action and warns the student that leaving keeps the timer running. Manual completion waits for pending saves and offers retry if any failed. At expiry the app requests finalization without waiting for disconnected saves. The server's actual completion status determines the next screen.

Files: `mock-test.ts`, `app.routes.ts`, `active-mock-test.service.ts`, `layout.ts`, its template and styles, dashboard practice card.

## 5. Results and the next practice session

**Before:** The result page displayed overall marks and a basic answer review.

**Solution:** Results display earned and maximum marks, correct/incorrect/unanswered counts, accuracy when available, time taken, and subject-wise performance from the server. Review supports all questions or incorrect and unanswered questions. Explanations appear only for questions with explanations supplied. Historical data appears only when the backend returns a benchmark.

The Practise my mistakes action links to configuration with the result's course ID and attempt ID. The backend checks ownership and current question eligibility before offering a mistake practice test.

Files: `attempt-review.ts`, `attempt-review.html`, `dashboard.ts`, `dashboard.html`.

## API usage

| Endpoint | Purpose |
| --- | --- |
| GET /api/test/configuration?courseId=&sourceAttemptId= | Course question availability, scoring policy, supported full papers and optional recommendation/mistake practice |
| POST /api/test/generate-mock-test | Generate a specific mode using a stable request ID |
| GET /api/test/mock-test-jobs/active | Recover a pending job |
| GET /api/test/mock-test-jobs/:jobId and /events | Poll or stream existing generation progress |
| GET /api/test/attempts/active | Restore the student's ready or running test |
| GET /api/test/attempts/:attemptId/questions | Read ready metadata or running questions and saved answers |
| POST /api/test/attempts/:attemptId/start | Start the server timer |
| PATCH /api/test/submit-answer/:attemptId | Save answer, review mark and expected revision |
| POST /api/test/attempts/:attemptId/complete | Finalize, including expiry, or discard a ready test |
| GET /api/test/attempts/:attemptId/result | Retrieve score and review |

## Validation

The full frontend test suite passed (48 tests across 10 files). It covers dynamic configuration, supported full-paper selection, generation recovery, ready/start, serialized answer changes, conflict reconciliation, restored review marks, clearing answers, completion status, shared dashboard state, result filtering and the existing reading and authentication features.

The main browser journey was tested on desktop and at 320px using a scratch course with +2/−0.5 marking. The configuration, explicit start, answer change/clear, review flags, exit/resume, subject results and mistake practice worked. Further regression tests cover replaying the identical autosave payload after a lost response and ignoring delayed reads after completion. Attempt diagrams now load through the authenticated, attempt-owned image endpoint, with retry and a full-size view. Live verification of withdrawn diagrams is a remaining check.

The existing production bundle budget still reports a warning. Offline changes that have never reached the server cannot be guaranteed to survive closing the browser. The UI warns about unsaved changes and lets the student retry them while the test is active.
