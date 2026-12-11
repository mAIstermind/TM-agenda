# TM AGENDA BUILDER - PROJECT MANIFEST

## STATUS
- **Current Goal:** Production-ready agenda builder for Inspiring Speakers PDC Toastmasters Club
- **Last Session Date:** 2026-12-11
- **Last Commits:** `6815567` (date normalisation + autosave), `556246a` (final Date guard), `eb03a67` (committee aliases), `148c173` (data-driven committee)
- **Deploy State:** LIVE on Vercel (agenda.inspiringspeakerspdc.com, live.inspiringspeakerspdc.com)

## SYSTEM STATE
- **Project Root:** `F:\Mike d drive\Mike Webs\mAIstermind.com\projects\TM - member agenda Jun26\TM-git`
- **Multisite Deploy Repo:** `F:\Mike d drive\Mike Webs\dynamicmike.com\New Multi-Site Github Websites\multisite-github` (dynamicmike-dashboard)
- **Active Modules:**
  - Dashboard (meeting config: theme, date, session, WOTD, announcements)
  - Roles Management (claim, edit, delete, unassign, pre-populate 13 standard roles)
  - Member Directory (CRUD, duplicate detection)
  - Agenda Generation (AI-powered via Gemini/OpenAI/OpenRouter/OpenCode)
  - AI Chat Editor (iterative agenda refinement)
  - Live View (read-only auto-refresh for meeting display)
  - Print/Export (A4 optimized, 85% scale)
- **Teable Base:** `bseWyzvKpnowhtg44Aj` (tables: agenda `tblz1zqDdR3bI7D3dph`, members `tbl1asPIen5amAQJaaq`)

## RECENT FIXES (this session)
- ✅ **Meeting date no longer disappears:** Teable returns full ISO timestamps for the `Date` column; `<input type="date">` renders empty unless the value is exactly `YYYY-MM-DD`, so the saved date looked erased after any refresh/save. `src/services/dates.ts` normalises dates on read (roster + offline fallback) and on every write. Changing the date now also autosaves that one field, so a later save in another tab cannot revert it.
- ✅ **No hardcoded committee:** the AI prompt named a specific person as Club President and both agenda components carried a fixed seven-role officer slate. Committee roles now come only from `Members.Committee_Role` (`src/services/officers.ts`), assigned dynamically for President / SAA / VPE segments (TBD when vacant), including custom roles outside the standard slate.
- ✅ **Silent save loss fixed:** Teable rejects a whole PATCH if any field name is unknown. The app was sending `Session`, `Announcements`, `Agenda_JSON`, `Intro_Duration`, `Report_Duration` (none exist) plus space-named `Speech Title`/`Project Number`/`Word of the Day`, so theme, date, word-of-the-day and agenda were all discarded with them. Outgoing fields are now whitelisted per table and unknowns are dropped with a console warning.
- ✅ Session number, announcements and generated agenda now persist as a JSON envelope in the existing `Assignment Notes` column on the Toastmaster row (no schema change), merged from a fresh read so concurrent saves cannot clobber each other.
- ✅ Verified with the real bundled service against live Teable: 22/22 checks (detail round-trips, agenda round-trip, sanitizer, restore).
- ✅ **Root cause of "Generation failed: Server returned status 404":** `api/ai-proxy.ts` did not exist in the repo — the client called an endpoint that was never deployed. Created it (commit `e85d08d`).
- ✅ New endpoint: Gemini → OpenAI → OpenRouter → OpenCode chain, per-model retry on 429/5xx, server-side keys (falls back to the existing `VITE_*` names, no Vercel re-config needed).
- ✅ Updated Gemini model IDs: `gemini-2.5-flash` is retired for new keys (404); chain now tries `gemini-3.5-flash` → `gemini-3.5-flash-lite` → `gemini-flash-latest` → `gemini-2.5-flash`.
- ✅ Verified after deploy: `POST /api/ai-proxy` → 200 on agenda/live domains, served by `gemini-3.5-flash-lite` with 2 fallbacks.
- ✅ Frontend error display: shows the real provider error instead of a generic capacity message
- ✅ Print layout: Reduced spacing (header/sidebar/table), scale 85% for single-page A4
- ✅ Vercel env vars added: OPENROUTER_API_KEY, OPENCODE_API_KEY

## KNOWN ISSUES (open)
- ⚠️ `Assignment Notes` on the Toastmaster row now holds a JSON envelope (`{v:1,session,announcements,agenda}`). Do not edit that cell by hand in Teable — free text found there is preserved under a `legacy` key, but the app will rewrite the envelope on the next save.
- ⚠️ Roster rows are not filtered by meeting. The `Meetings` table has one record ("Current Meeting", no date) and all 17 roster rows link to it, so a per-date agenda (e.g. 18 Nov 2026) cannot be separated yet.
- ⚠️ Session number reads from the envelope; existing rows have no session value until someone presses "Save Details" once in the app.
- ⚠️ `vite.config.ts` dev middleware forwards `/api/ai-proxy` to production, so local dev depends on the deployed build.

## ENV VARS (Vercel)
- GEMINI_API_KEY / VITE_GEMINI_API_KEY
- OPENAI_API_KEY / VITE_OPENAI_API_KEY  
- OPENROUTER_API_KEY / VITE_OPENROUTER_API_KEY
- OPENCODE_API_KEY / VITE_OPENCODE_API_KEY (sk-mlUR0b2SGeeGrLZQVs2IWxnMefzwb0k34QY9JKzap0xHLg4fQSq1CeNfwLT0XCqZ)
- TEABLE_API_KEY / VITE_TEABLE_API_KEY
- TEABLE_BASE_ID / VITE_TEABLE_BASE_ID
- TEABLE_TABLE_ID / VITE_TEABLE_TABLE_ID
- TEABLE_MEMBERS_TABLE_ID / VITE_TEABLE_MEMBERS_TABLE_ID

## PENDING / NEXT
- [ ] Decide on meeting scoping (Meetings table filter) so per-date agendas like 18 Nov 2026 can be generated separately
- [ ] Fix Teable field-name mismatch (underscore vs space) in `src/services/teable.ts` writes
- [ ] Confirm Vercel env vars point at base `bseWyzvKpnowhtg44Aj` / tables `tblz1zqDdR3bI7D3dph`, `tbl1asPIen5amAQJaaq`, `tbl7lFGyST983P6u1wS`
- [ ] Verify single-page A4 print in the live build
- [ ] Test OpenRouter/OpenCode fallbacks actually engage when Gemini and OpenAI both fail