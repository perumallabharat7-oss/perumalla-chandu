# MeritLedger REST API Documentation

All protected endpoints require a valid opaque Bearer token returned by `POST /api/auth/setup` or `POST /api/auth/login`:

```http
Authorization: Bearer <token>
```

Error responses use consistent JSON shapes:

```json
{ "error": "Human-readable error message" }
```

## Public Endpoints

### `GET /api/health`
Returns server status, active AI provider configuration booleans (never secret values), and current record counts.

### `GET /api/auth/status`
Returns `{ requiresSetup, authenticated, adminEmail, adminName, envPasswordConfigured }`.

### `POST /api/auth/setup`
Creates the initial admin account when `ADMIN_PASSWORD` is unset and no admin exists yet. Locks permanently once claimed.
- Body: `{ email: string, password: string (min 8 chars), fullName?: string }`
- Returns `201`: `{ token, user }`

### `POST /api/auth/login`
Authenticates an admin user using timing-safe comparison (or `scrypt` hash verification).
- Body: `{ email: string, password: string }`
- Returns `200`: `{ token, user }`

### `POST /api/auth/logout`
Revokes the active Bearer token.

## Diagnostics & Dashboard (Protected)

### `GET /api/dashboard`
Returns `{ totalCandidates, totalJobs, shortlistedCandidates, averageMatchPercentage, flaggedMandatoryCount, recentActivities }`.

### `POST /api/health/openai`
Executes a live connectivity check against the configured AI provider (`openai` model check or `gemini` check). Returns HTTP `200` when connected or `503` when unconfigured/unreachable.

### `GET /api/api-logs?limit=100`
Returns recent AI usage, token counts, latency, and error entries (capped at 200 entries).

## Job Descriptions (Protected)

### `POST /api/jobs/create`
Creates an unanalyzed Job Description record from `jdFile` (multipart PDF/DOCX/TXT) or `rawText` + optional `title`.

### `POST /api/jobs/analyze`
Accepts `jdFile` (PDF/DOCX/TXT), `rawText`, or an existing `jobId`. Extracts structured screening requirements (`minYearsExperience`, `domainExperience`, `educationQualifications`, `requiredCertifications`, `locationRequirement`, `workAuthorization`, `keyResponsibilities`, and categorized `Must-Have` / `Good-to-Have` criteria).

### `PUT /api/jobs/:jobId/criteria`
Updates edited metadata and criteria list. Pass `{ approve: true }` to approve criteria for candidate screening.

### `GET /api/jobs`
Lists all saved jobs with aggregate candidate count, shortlisted count, and average score.

### `GET /api/jobs/:jobId`
Retrieves a single job and its criteria.

### `DELETE /api/jobs/:jobId`
Deletes a job and associated screening results.

## Resume Upload & Screening (Protected)

### `POST /api/resumes/upload`
Multipart upload supporting up to **100** files under field name `resumes` (PDF, DOCX, TXT, MD; max 10 MB each), plus optional JSON string `pastedResumes` (`[{ label, text }]`) and optional `jobId`.
- Send `Accept: text/event-stream` for live SSE events: `progress`, `parsed`, `parse_error`, `complete`.
- Extracts contact info, granular location (`areaLocality`, `city`, `district`, `state`, `country`), experience, technical skills, domain experience, education, certifications, previous companies, and projects.

### `POST /api/resumes/screen`
Evaluates candidates against a job's screening criteria using the weighted **35 / 25 / 15 / 10 / 10 / 5** model.
- Body: `{ jobId: string, candidateIds?: string[] }`
- Send `Accept: text/event-stream` for live SSE events: `candidate_started`, `candidate_complete`, `candidate_error`, `batch_complete`, `error`.
- Deterministic server-side scoring ensures missing mandatory requirements are flagged even if the overall score is high.

## Candidates & Results (Protected)

### `GET /api/candidates`
Supports query filters: `search`, `location`, `skill`, `status`, `jobId`, `minExp`, `maxExp`, `minScore`.

### `GET /api/candidates/:id`
Returns full parsed candidate profile, resume file metadata, and all job screening evaluations.

### `GET /api/candidates/:id/resume`
Downloads the original uploaded resume file.

### `DELETE /api/candidates/:id`
Deletes a candidate, associated resume file, and screening results.

### `GET /api/screening-results/:jobId`
Returns the ranked shortlist for a job.

## Exports (Protected)

### `GET /api/export/:jobId?format=xlsx|pdf|csv`
Downloads a job screening export:
- `xlsx`: 3-sheet styled Excel workbook (Executive Ranking, Score Breakdown, Skills Comparison)
- `pdf`: Formatted shortlist PDF report
- `csv`: Formula-safe CSV file

### `GET /api/export/candidate/:candidateId?jobId=...`
Downloads an individual candidate evaluation PDF report including granular location, weighted criteria breakdown, skill comparison, gaps, and interview questions.
