# Project: TM-agenda (mAIstermind/TM-agenda)

Stay only within this project folder: `F:\Mike d drive\Mike Webs\mAIstermind.com\projects\TM - member agenda Jun26\TM-git`. Do not read or modify files outside this folder unless explicitly instructed.

## Verification facts
- Tests: unknown (no test script in package.json)
- Typecheck: `npm run lint` (tsc --noEmit)
- Lint: `npm run lint`
- Build: `npm run build` (vite build)
- Integration/e2e: unknown
- Generated code: none
- Shared types: `src/types.ts`
- API: `api/teable-proxy.ts` (Vercel serverless function → Teable)
- Config/env: `.env.local` (Teable, Gemini, OpenAI keys)
- Docs: `README.md`, `COMMANDS.md`, `PROJECT_MANIFEST.md`

## Session state (2026-12-02)
- HEAD `891911d`: added `api/ai-proxy.ts` (was missing → 404 on every AI call); made Teable writes schema-safe (whitelist + correct field names); session/announcements/agenda persist as JSON envelope in `Assignment Notes`.
- Teable rejects a whole PATCH on any unknown field name — never send unverified keys.
- Verified: lint/build pass; 22/22 live round-trip checks; data restored afterwards.
- Pending: user must press "Save Details" once (Session 162); identify which screen hides committee members; no meeting scoping yet.

## Key notes
- Remote: https://github.com/mAIstermind/TM-agenda.git (branch main)
- Framework: Vite + React 19
- Teable API base: https://app.teable.ai/api
- Vercel: single Vite project, domains agenda/live.inspiringspeakerspdc.com