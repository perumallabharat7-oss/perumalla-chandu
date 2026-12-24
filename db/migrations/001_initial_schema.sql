-- MeritLedger AI Resume Screening & Candidate Management System
-- PostgreSQL / Supabase Database Schema & Initial Migration
-- Migration: 001_initial_schema.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Admin Users
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Recruiter Admin',
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'recruiter')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Job Descriptions
CREATE TABLE IF NOT EXISTS job_descriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('pdf', 'docx', 'txt', 'md', 'text')),
  raw_text TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  min_years_experience TEXT NOT NULL DEFAULT 'Not Provided',
  domain_experience JSONB NOT NULL DEFAULT '[]'::jsonb,
  education_qualifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  key_responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  location_requirement TEXT NOT NULL DEFAULT 'Not Provided',
  work_authorization TEXT NOT NULL DEFAULT 'Not Provided',
  criteria_approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Screening Criteria
CREATE TABLE IF NOT EXISTS screening_criteria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES job_descriptions(id) ON DELETE CASCADE,
  requirement TEXT NOT NULL,
  criterion_type TEXT NOT NULL CHECK (
    criterion_type IN (
      'Technical Skill',
      'Experience',
      'Responsibility',
      'Domain',
      'Education & Certification',
      'Preferred Skill',
      'Location / Authorization'
    )
  ),
  category TEXT NOT NULL CHECK (category IN ('Must-Have', 'Good-to-Have')),
  importance TEXT NOT NULL CHECK (importance IN ('Critical', 'High', 'Medium', 'Standard')),
  expected_evidence TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_screening_criteria_job_id ON screening_criteria(job_id);

-- 4. Candidates
CREATE TABLE IF NOT EXISTS candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT 'Not Provided',
  mobile_number TEXT NOT NULL DEFAULT 'Not Provided',
  current_location TEXT NOT NULL DEFAULT 'Not Provided',
  area_locality TEXT NOT NULL DEFAULT 'Not Provided',
  city TEXT NOT NULL DEFAULT 'Not Provided',
  district TEXT NOT NULL DEFAULT 'Not Provided',
  state TEXT NOT NULL DEFAULT 'Not Provided',
  country TEXT NOT NULL DEFAULT 'Not Provided',
  current_designation TEXT NOT NULL DEFAULT 'Not Provided',
  total_experience TEXT NOT NULL DEFAULT 'Not Provided',
  total_experience_years NUMERIC(5,2),
  relevant_experience TEXT NOT NULL DEFAULT 'Not Provided',
  relevant_experience_years NUMERIC(5,2),
  technical_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  domain_experience JSONB NOT NULL DEFAULT '[]'::jsonb,
  education JSONB NOT NULL DEFAULT '[]'::jsonb,
  certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  previous_companies JSONB NOT NULL DEFAULT '[]'::jsonb,
  projects JSONB NOT NULL DEFAULT '[]'::jsonb,
  roles_and_responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_candidates_city ON candidates(city);
CREATE INDEX IF NOT EXISTS idx_candidates_country ON candidates(country);
CREATE INDEX IF NOT EXISTS idx_candidates_full_name ON candidates(full_name);

-- 5. Resume Files
CREATE TABLE IF NOT EXISTS resume_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  job_id UUID REFERENCES job_descriptions(id) ON DELETE SET NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_extension TEXT NOT NULL CHECK (file_extension IN ('pdf', 'docx', 'txt', 'md')),
  file_size_bytes INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL,
  extracted_text TEXT NOT NULL,
  storage_path TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resume_files_candidate_id ON resume_files(candidate_id);
CREATE INDEX IF NOT EXISTS idx_resume_files_job_id ON resume_files(job_id);

-- 6. Screening Results
CREATE TABLE IF NOT EXISTS screening_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES job_descriptions(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  rank_position INTEGER NOT NULL DEFAULT 0,
  overall_score INTEGER NOT NULL CHECK (overall_score >= 0 AND overall_score <= 100),
  must_have_match_percent INTEGER NOT NULL CHECK (must_have_match_percent >= 0 AND must_have_match_percent <= 100),
  good_to_have_match_percent INTEGER NOT NULL CHECK (good_to_have_match_percent >= 0 AND good_to_have_match_percent <= 100),
  location_match_status TEXT NOT NULL DEFAULT 'Not Provided',
  meets_all_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  missing_mandatory_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  classification TEXT NOT NULL CHECK (
    classification IN ('Excellent Match', 'Good Match', 'Partial Match', 'Low Match')
  ),
  recommendation TEXT NOT NULL CHECK (
    recommendation IN ('Shortlist', 'Further Review', 'Hold', 'Not Recommended')
  ),
  recommendation_rationale TEXT NOT NULL,
  criteria_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
  skills_comparison JSONB NOT NULL DEFAULT '[]'::jsonb,
  strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  skill_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  verification_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  interview_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_provider TEXT NOT NULL,
  ai_model TEXT NOT NULL,
  screened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(job_id, candidate_id)
);

CREATE INDEX IF NOT EXISTS idx_screening_results_job_score ON screening_results(job_id, overall_score DESC);
CREATE INDEX IF NOT EXISTS idx_screening_results_recommendation ON screening_results(recommendation);

-- 7. API Usage Logs
CREATE TABLE IF NOT EXISTS api_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  endpoint TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'gemini')),
  model TEXT NOT NULL,
  operation TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('success', 'error', 'timeout')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_usage_logs_created_at ON api_usage_logs(created_at DESC);

-- Row Level Security (Supabase / multi-tenant hardening)
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_descriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE screening_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE resume_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE screening_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_usage_logs ENABLE ROW LEVEL SECURITY;

-- Restrict direct table access to authenticated admin/service roles only
CREATE POLICY "Admins manage job_descriptions" ON job_descriptions
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Admins manage screening_criteria" ON screening_criteria
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Admins manage candidates" ON candidates
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Admins manage resume_files" ON resume_files
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Admins manage screening_results" ON screening_results
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Admins manage api_usage_logs" ON api_usage_logs
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Admins manage admin_users" ON admin_users
  FOR ALL USING (auth.role() = 'service_role');
