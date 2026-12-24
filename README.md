# MeritLedger — AI Resume Screening & Candidate Management System

MeritLedger is a full-stack recruitment screening workspace built with React, TypeScript, Tailwind CSS v4, Node.js, and Express. It extracts structured requirements from Job Descriptions, parses batch PDF/DOCX/TXT resumes (up to 100 per submission), evaluates candidates using an evidence-based weighted scoring rubric, and exports formatted Excel, PDF, and CSV shortlist reports.

## Key Features

- **Secure Admin Authentication**: `scrypt` password hashing, timing-safe credential checks, opaque 256-bit Bearer tokens held in React memory only, and one-time initial admin setup when `ADMIN_PASSWORD` is unset.
- **Job Description Analysis**: Upload PDF/DOCX/TXT or paste text to extract minimum experience, domain experience, mandatory & preferred skills, certifications, location, and work authorization. Recruiters can edit, add, remove, reclassify, and approve criteria prior to screening.
- **Batch Resume Parsing (1–100 files)**: Extracts full name, email, mobile number, granular location (`Area / Locality`, `City`, `District`, `State`, `Country`), total/relevant experience, skills with evidence classification, education, certifications, previous companies, and projects. Missing fields explicitly display `Not Provided`.
- **Weighted Screening Model (100%)**:
  - Mandatory technical skills: **35%**
  - Relevant experience: **25%**
  - Job responsibilities: **15%**
  - Domain experience: **10%**
  - Good-to-have skills: **10%**
  - Education and certifications: **5%**
- **Mandatory Requirement Flagging**: Candidates missing required criteria are explicitly flagged regardless of overall percentage.
- **Exports & Diagnostics**: Download multi-sheet Excel (`.xlsx`), shortlist PDF (`.pdf`), individual candidate evaluation PDF, CSV (`.csv`), and original resume binaries. Read-only API diagnostics display provider status, live connection testing, and API usage logs.
- **PostgreSQL / Supabase Ready**: Includes a complete SQL schema migration at `db/migrations/001_initial_schema.sql` covering all 7 tables (`admin_users`, `job_descriptions`, `screening_criteria`, `candidates`, `resume_files`, `screening_results`, `api_usage_logs`) with indexes, constraints, and RLS policies.

## Environment Configuration

Copy `.env.example` to `.env` or set these secrets in **Settings > Secrets**:

```env
OPENAI_API_KEY="your_openai_api_key"
OPENAI_MODEL="gpt-6.2-sol"
OPENAI_TIMEOUT_MS="60000"
AI_PROVIDER="openai"

ADMIN_EMAIL="admin@meritledger.local"
ADMIN_PASSWORD="your_strong_admin_password"

PORT="3000"
```

### OpenAI Model Note
`gpt-6` is a model family name rather than a single API identifier. MeritLedger defaults to verified active identifier `gpt-6.2-sol` (alternatives: `gpt-6.1-terra`, `gpt-6-luna`, `gpt-6.3-astra`). To use Gemini instead, set `AI_PROVIDER=gemini` with `GEMINI_API_KEY` configured.

Never store API keys in frontend code or commit `.env` files.

## Development & Production

```bash
npm install
npm run dev     # Starts Express + Vite middleware on port 3000
npm run lint    # Type-checks frontend and backend
npm run build   # Builds frontend bundle into dist/
npm start       # Runs production server (node server.ts)
```

## Database Migration (PostgreSQL / Supabase)

To provision the relational schema on PostgreSQL or Supabase, apply:

```bash
psql "$DATABASE_URL" -f db/migrations/001_initial_schema.sql
```

When no database connection is attached, the server operates with a structured in-memory repository mirroring the exact migration schema.

## API Reference

See [`docs/API.md`](docs/API.md) for the complete endpoint specification, request/response formats, and SSE event streams.
