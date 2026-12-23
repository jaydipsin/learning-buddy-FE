# Question inventory — frontend

This document records the inventory milestone. The student-facing configuration was subsequently simplified in [MOCK_TEST_FIXES.md](MOCK_TEST_FIXES.md).

## 1. Why the configuration screen needed to change

Previously, the frontend contained its own list of exam years, subjects and question counts. Selecting a year always displayed the same practice size, even when the database had fewer usable questions. Subject practice assumed 30 questions per subject, and the screen showed estimated percentiles without any result data.

For example, if a paper has 200 expected questions and only 59 are available, the student should know they can practise those 59 questions. The application should only offer a full historical exam after the backend verifies that every required question is available.

## 2. What changed and how it works

| Previous issue | Solution |
|---|---|
| Year and subject options were written into the frontend. | Load the active course's inventory from the backend. Display only years and subjects with available questions, using the actual counts. |
| Total imported questions could be mistaken for usable questions. | Display total, verified and available counts separately and show the inventory update time. Available means eligible for test generation. |
| Partial papers could appear to be full papers. | Display available versus expected paper coverage. Use **Complete**, **Partial**, or **Coverage unknown** when no expected total is known. Offer the full historical benchmark only when it is complete, its expected question count matches its availability and a fixed duration exists. |
| Question count and time were hardcoded. | Let students choose an integer count within the available practice limit. Calculate the time using the backend defaults, and calculate maximum marks using the backend marking rules. A full paper has fixed size and duration. |
| There was an AI-adaptive mode and a fabricated percentile range. | The available formats are practice by year, practice by subject and a supported complete historical paper. The summary uses questions, duration, maximum marks and marking rules. |
| Dashboard links could suggest a paper or subject that was unavailable. | Check the same inventory before advertising the full paper or passing a subject in the link. Configuration checks the link again and shows a message if the selection is unavailable. |
| Course changes or failed requests could leave incorrect choices on the screen. | Cancel outdated requests on course change, prevent generation until the current course's inventory loads, and show explicit loading, empty and retry states. If generation rejects the configuration, refresh the inventory. Existing active attempts can still be resumed. |

The screen follows the existing Learning Buddy design system. It uses shared chip selectors, badges, loading and empty-state components, form controls and buttons in a single-column layout.

## 3. API reference

`GET /api/test/configuration?courseId=<active course id>`

The request uses the existing authenticated Angular HTTP interceptor. `QuestionInventoryService` is the reusable client in `src/app/core/services/question-inventory.service.ts`.

Successful response envelope: `{ success: true, data: QuestionInventory }`.

| Field | Meaning |
|---|---|
| `courseId`, `courseName`, `updatedAt` | Identifies the course and when its inventory was updated. |
| `totalQuestions`, `verifiedQuestions`, `availableQuestions` | Distinct question counts reported by the backend. No answer keys are returned. |
| `defaultQuestionCount`, `defaultDurationSeconds` | Maximum configured practice test size and corresponding time. |
| `correctMarks`, `negativeMarks` | Scoring rules supplied by the backend. |
| `years[]` | Year and counts. |
| `subjects[]` | Subject name, counts and topic counts. |
| `difficulties[]` | Difficulty availability. Retained in the typed inventory for later use. |
| `papers[]` | Paper ID, year, booklet, label, counts, expected count (nullable), completeness, supported benchmark identifier (nullable), duration and subjects. |

The frontend uses either the selected years **or** the selected subjects, so it does not combine overlapping year and subject totals. For practice, the allowed size is `1..min(defaultQuestionCount, selected available questions)` and duration in seconds is `ceil(defaultDurationSeconds × selected size / defaultQuestionCount)`. The maximum marks are `selected size × correctMarks`.

The existing `POST /api/test/generate-mock-test` accepts the optional explicit `questionCount` for practice. Example payloads (illustrative IDs and sizes):

```json
{ "courseId": "course-id", "isPublic": false, "pyqYears": [2024], "questionCount": 20 }
```

```json
{ "courseId": "course-id", "isPublic": false, "subject": ["Biology"], "questionCount": 30 }
```

For a complete historical benchmark, the existing benchmark contract remains in use and the server chooses the full fixed paper:

```json
{ "courseId": "course-id", "isPublic": false, "pyqYears": [2020], "benchmarkPaper": "neet-2020-e1" }
```

The backend must revalidate the requested configuration at generation time because the inventory might change after it was displayed.

## 4. Files and scope

- `src/app/core/services/question-inventory.service.ts` — typed reusable inventory client and course, subject and benchmark checks.
- `src/app/features/generate-mocktest/generate-mocktest.{ts,html,css}` — inventory-driven configuration, validation and summary.
- `src/app/features/generate-mocktest/services/mock-test-generation.service.ts` — explicit practice question count.
- `src/app/features/dashboard/component/dashboard.{ts,html}` — confirm availability before showing recommended test links.
- `src/app/features/generate-mocktest/generate-mocktest.spec.ts` and `src/app/features/dashboard/component/dashboard.spec.ts` — regression checks.

## 5. Verification

The tests use example inventories so they remain independent of the current database question count. They cover available formats, partial/unknown coverage, fixed full-paper duration, practice count and launch payload, invalid links, stale requests and course changes, empty inventory, retry, and active-attempt resume. A dashboard test checks that links are only advertised when confirmed.

- Production Angular build passed. The existing initial bundle warning remains (771.48 kB versus the 500 kB warning budget).
- All 40 unit tests passed across nine suites, including eight new inventory and dashboard checks.
- `git diff --check` passed.

In an isolated browser preview using the compiled frontend, compiled backend and a temporary MongoDB replica set with a copy of the actual question bank:

- The NEET studio showed 356 total, verified and available questions, including the 180-question E1 paper and partial 2022/2024 papers.
- Five questions from 2024 displayed a five-minute duration and 20 maximum marks; launching through the actual UI opened an attempt with exactly five questions. Submission and the existing review screen showed a maximum of 20 marks.
- Full-paper mode displayed 180 questions, 180 minutes and 720 maximum marks. Subject mode showed the live Physics, Chemistry and Biology counts.
- At a 320px viewport, the studio fit the viewport without horizontal overflow. The JEE account showed an explicit empty inventory without a launch button.

Attempt timing, answer persistence, scoring, and generation recovery revisions remain outside this inventory milestone.
