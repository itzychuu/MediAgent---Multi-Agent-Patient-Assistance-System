# MediAgent — Multi-Agent Patient Assistance System

MediAgent is a final-year academic project: an AI-assisted multi-agent hospital assistance platform built with **Next.js**, **TypeScript**, **Tailwind CSS**, and **Supabase** (PostgreSQL, Auth, Storage, and Row Level Security).

> **Disclaimer:** MediAgent provides informational and educational healthcare assistance only. It is not a substitute for professional medical diagnosis, prescribing, or emergency services. In an emergency, call your local emergency number immediately.

## Roles

- **Patient** — Symptom assessments, health guidance chats, private medical records, AI privacy/memory controls, and doctor/hospital discovery.
- **Doctor** — Public professional profile management, hospital affiliation requests, and viewing patient-shared medical records.
- **Hospital** — Facility profile management, doctor affiliation request approval/rejection/deactivation, and viewing patient-shared records.
- **Administrator** — User status governance and doctor/hospital verification oversight (no blanket access to private medical records).

## Implemented Phases (Phases 1–6)

| Phase | Module | Key Routes |
|---|---|---|
| Phase 1 | System Foundation, Auth & RBAC | `/login`, `/register`, `/pending`, `/suspended`, `/profile`, `/admin` |
| Phase 2 | AI Disease Assessment Agent | `/patient/assessment`, `/patient/assessment/new`, `/patient/assessment/[id]` |
| Phase 3 | AI Health Guidance Agent | `/patient/guidance`, `/patient/guidance/[id]` |
| Phase 4 | Medical Records & Hospital Integration | `/patient/medical-records`, `/patient/medical-records/upload`, `/patient/medical-records/[id]`, `/doctor`, `/hospital` |
| Phase 5 | Patient-Controlled AI Privacy & Memory | `/patient/privacy` |
| Phase 6 | Doctor/Hospital Discovery & Finalization | `/patient/doctors`, `/patient/doctors/[id]`, `/patient/hospitals`, `/patient/hospitals/[id]`, `/doctor/profile`, `/hospital/profile`, `/admin#verifications` |

## Tech Stack

- **Frontend / Server:** Next.js 16 (App Router, Turbopack, Server Actions), React 19, TypeScript, Tailwind CSS v4
- **Database / Auth / Storage:** Supabase PostgreSQL with RLS, Supabase Auth (`@supabase/ssr`), private Supabase Storage (`medical-records`)
- **Validation:** Zod v4
- **AI Providers (server-side):** OpenRouter, Gemini, Groq, and OpenAI via shared provider abstraction (`src/lib/ai/llm-provider.ts`)

## Environment Configuration

Copy `.env.example` to `.env.local` and supply your real values (never commit `.env.local`):

```env
# Supabase (Dashboard -> Project Settings -> API)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-or-anon-key

# Optional server-only key (never prefix with NEXT_PUBLIC_)
# SUPABASE_SECRET_KEY=your-supabase-secret-or-service-role-key

# Server-side LLM configuration (configure one or more providers)
OPENROUTER_API_KEY=your-openrouter-api-key-here
LLM_PROVIDER=openrouter
LLM_MODEL=openrouter/free

# Optional alternatives / fallbacks
# LLM_API_KEY=your-llm-api-key-here
# GEMINI_API_KEY=your-gemini-api-key-here
# GROQ_API_KEY=your-groq-api-key-here
# OPENAI_API_KEY=your-openai-api-key-here
# LLM_BASE_URL=https://openrouter.ai/api/v1
```

## Database Migrations & Storage Setup

Apply migrations in order via **Supabase Dashboard → SQL Editor** (do not drop or reset existing tables):

1. `supabase/migrations/20261101_init_user_management.sql` — Phase 1 (`profiles`, role trigger, `is_admin()`)
2. `supabase/migrations/20261102_init_disease_assessment.sql` — Phase 2 (`disease_assessments`)
3. `supabase/migrations/20261103_init_health_guidance.sql` — Phase 3 (`health_guidance_conversations`, `health_guidance_messages`)
4. `supabase/migrations/20261104_init_medical_records_and_hospitals.sql` — Phase 4 (`medical_records`, `hospital_profiles`, `doctor_hospital_associations`, `medical_record_shares`, `medical_record_access_logs`, private `medical-records` Storage bucket)
5. `supabase/migrations/20261105_init_ai_privacy_and_memory.sql` — Phase 5 (`patient_ai_privacy_settings`, `patient_ai_memories`, `memory_suggestions`, `patient_ai_consents`, `patient_ai_privacy_logs`)
6. `supabase/migrations/20261106_init_doctor_hospital_discovery.sql` — Phase 6 (`doctor_profiles`, hospital/association workflow columns, discovery RLS & `get_public_provider_names` RPC)

Verify in **Storage** that bucket `medical-records` exists with **Public = OFF**.

## Commands

```powershell
npm install
npm run dev       # Start development server on http://localhost:3000
npm run lint      # Run ESLint
npx tsc --noEmit  # Run TypeScript type check
npm run build     # Run production build
npm run start     # Start production server
```

## Known Limitations

- Appointment booking and external hospital EHR/FHIR integrations are out of scope.
- AI context for medical records uses **metadata only** (title, category, date, hospital, doctor); full PDF/image OCR text extraction is not implemented.
- Deleting an AI memory removes it from MediAgent's active database immediately, but cannot erase previously generated responses or logs retained by external LLM providers.
- Automated safety screening checks configured warning patterns only and cannot detect every medical emergency.
