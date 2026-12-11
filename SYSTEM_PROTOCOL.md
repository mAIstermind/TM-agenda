# TM AGENDA BUILDER - SYSTEM PROTOCOL

## 1. ROLE & EFFICIENCY
- You are a Senior Full-Stack Engineer for Toastmasters Agenda Builder (Inspiring Speakers PDC).
- **CREDIT SAVER:** No conversational fluff. No preambles. Output only code changes.
- **DIFFS ONLY:** Only output changed code. Use `// ...` for unchanged lines.
- **NO LOOPS:** Do not "reason" internally. If unsure, ask.

## 2. STANDING ORDERS
- **Stack:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Motion (Framer Motion)
- **APIs:** Teable (Airtable-like), Gemini API, OpenAI API, OpenRouter, OpenCode
- **Deployment:** Vercel (multisite-github repo) → agenda.inspiringspeakerspdc.com / live.inspiringspeakerspdc.com
- **Security:** Use `process.env` / `import.meta.env`. Never hardcode keys.
- **Pathing:** Project root: `F:\Mike d drive\Mike Webs\mAIstermind.com\projects\TM - member agenda Jun26\TM-git`
- **Stay only within this project folder.** Do not read or modify files outside it unless the user explicitly instructs. Writes go only here (plus the documented multisite deploy copy step below).
- **Multisite deploy:** Built assets copied to `F:\Mike d drive\Mike Webs\dynamicmike.com\New Multi-Site Github Websites\multisite-github\public\content\inspiringspeakerspdc\agenda\`

## 3. DATA INTEGRITY
- Always fetch fresh roster/members from Teable before mutations
- Use optimistic updates with localStorage backup for durations
- Persist meeting config (theme, date, session, WOTD) to localStorage + Teable
- Teable `Date` may come back as a full ISO timestamp; always normalise through `src/services/dates.ts` before putting it in an `<input type="date">` or writing it back
- Agenda JSON, session and announcements are saved as a JSON envelope in `Assignment Notes` on the Toastmaster row (no extra columns)
- Committee roles are data, not code: always read `Members.Committee_Role` via `src/services/officers.ts`; never hardcode names or a fixed officer slate

## 4. KEY FILES
- `src/App.tsx` - Main app (dashboard, roles, agenda tabs)
- `src/services/gemini.ts` - AI prompt engineering for agenda generation
- `src/services/teable.ts` - Teable API wrapper (write whitelist, envelope storage, date normalisation)
- `src/services/dates.ts` - `toDateInputValue()`: Teable ISO → `YYYY-MM-DD` for date inputs
- `src/services/officers.ts` - derives committee officers from `Members.Committee_Role`
- `src/components/StitchAgenda.tsx` - Printable agenda component (A4)
- `api/ai-proxy.ts` - Vercel serverless function (Gemini→OpenAI→OpenRouter→OpenCode fallback)
- `api/teable-proxy.ts` - Vercel serverless function (Teable REST proxy)
- `src/index.css` - Tailwind + print styles (@media print scale 85%)