/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MeetingRole } from '../types';
import { toDateInputValue } from './dates';

const TABLE_ID = (import.meta as any).env.VITE_TEABLE_TABLE_ID || "tblDuv3Ddyl8DNHojBL";
const MEMBERS_TABLE_ID = (import.meta as any).env.VITE_TEABLE_MEMBERS_TABLE_ID || "tblDYLMQO3BfzVZftsz";

/**
 * Teable rejects the WHOLE PATCH with 404 field.key_not_found if a single field
 * name is unknown, which silently discards every other field in the same request.
 * Every outgoing payload is filtered against these lists so one bad key can never
 * take a save down with it.
 */
const ROSTER_FIELDS = new Set([
  'Role', 'Name', 'Status', 'Date', 'Duration', 'Project', 'Pathway', 'Level',
  'Project_Number', 'Speech_Title', 'Theme', 'Word_of_the_Day', 'Word_Meaning',
  'Word_Example', 'Assignment Notes', 'Meeting', 'Outcome', 'Member', 'Slot Order',
  'Completed', 'Actual Minutes', 'Readiness', 'Member Status', 'Member Pathway',
  'Member Level', 'Latest Speech Number', 'Confirmed Value',
]);

const MEMBER_FIELDS = new Set([
  'Name', 'Email', 'Status', 'Committee_Role', 'Current_Pathway', 'Current_Level',
  'Latest_Speech_Number', 'Available for Roles', 'Member Notes', 'Meeting_Roster',
]);

function sanitizeFields(fields: Record<string, any>, allowed: Set<string>, label: string) {
  const clean: Record<string, any> = {};
  const dropped: string[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (allowed.has(key)) clean[key] = value;
    else dropped.push(key);
  }
  if (dropped.length) {
    console.warn(`[teable] ${label}: dropped unknown field(s) -> ${dropped.join(', ')}`);
  }
  return clean;
}

/**
 * Meeting-level data (session number, announcements, generated agenda) has no
 * column of its own in Meeting_Roster. It is stored as a JSON envelope in the
 * existing, otherwise-unused "Assignment Notes" field on the Toastmaster row.
 */
const META_FIELD = 'Assignment Notes';

export interface MeetingMeta {
  v: 1;
  session: string;
  announcements: string;
  agenda: string;
  legacy?: string;
}

const EMPTY_META: MeetingMeta = { v: 1, session: '', announcements: '', agenda: '' };

export function parseMeetingMeta(raw?: string): MeetingMeta {
  if (!raw) return { ...EMPTY_META };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.v === 1) return { ...EMPTY_META, ...parsed };
  } catch {
    // Field held free text before this app owned it; keep it rather than destroy it.
    return { ...EMPTY_META, legacy: raw };
  }
  return { ...EMPTY_META, legacy: raw };
}

function serializeMeetingMeta(meta: MeetingMeta): string {
  return JSON.stringify({ ...meta, v: 1 });
}

async function teableFetch(path: string, method: string, body?: any): Promise<any> {
  try {
    const response = await fetch(`/api/teable-proxy?cb=${Date.now()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, method, body })
    });
    
    // Log the raw response status for debugging
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error(`Teable API Error [${path}]:`, response.status, errorData);
      return { ok: false, status: response.status, data: errorData };
    }
    
    return response;
  } catch (err: any) {
    console.error(`Teable Connection Exception:`, err.message);
    return { ok: false, status: 500 };
  }
}


export async function fetchMembers(): Promise<any[]> {
  try {
    const response = await teableFetch(`/table/${MEMBERS_TABLE_ID}/record`, 'GET');
    if (!response || !response.ok) return [];
    
    const data = await (response as Response).json();
    return (data.records || []).map((r: any) => {
      const f = r.fields || {};
      return {
        id: r.id,
        name: f.Name || f.name || f["Full Name"] || '',
        status: f.Status || f.status || '',
        committeeRole: f.Committee_Role || f["Committee Role"] || f.committee_role || '',
        currentPathway: f.Pathway || f.pathway || f.Current_Pathway || f["Current Pathway"] || '',
        currentLevel: f.Level || f.level || f.Current_Level || f["Current Level"] || '',
        latestSpeechNumber: f.Project_Number || f["Project Number"] || f["Proj #"] || f.Latest_Speech_Number || '',
        latestSpeechTitle: f.Speech_Title || f["Speech Title"] || f.Title || f.latest_speech_title || f["Next Title"] || '',
        latestSpeechDuration: f.Duration || f.duration || f.Dur || f.latest_speech_duration || ''
      };
    }).filter((m: any) => (m.name && String(m.name).trim() !== '') || (m.id)); 
  } catch (error) { 
    return []; 
  }
}

export async function fetchMeetingRoster(): Promise<MeetingRole[]> {
  try {
    const response = await teableFetch(`/table/${TABLE_ID}/record`, 'GET');
    if (!response || !response.ok) return getMockRoster();
    
    const data = await (response as Response).json();
    const records = (data.records || []).map((record: any) => {
      const f = record.fields || {};
      const meta = parseMeetingMeta(f[META_FIELD]);
      return {
        id: record.id,
        role: f.Role || f.role || 'Unassigned Role',
        name: f.Name || f.name || f["Full Name"] || '',
        status: f.Status || f.status || 'Vacant',
        date: toDateInputValue(f.Date),
        duration: f.Duration || f.duration || f.Dur || '',
        // Aggressive mapping for Speaker Intros
        intro_duration: f.Intro_Duration || f["Intro Duration"] || f.Intro || '',
        report_duration: f.Report_Duration || f["Report Duration"] || f.Report || '',
        // Aggressive mapping for Speaker Details
        speech_title: f.Speech_Title || f["Speech Title"] || f.Title || f.title || f["Next Title"] || '',
        pathway: f.Pathway || f.pathway || f.Current_Pathway || f["Current Pathway"] || '',
        level: f.Level || f.level || f.Current_Level || f["Current Level"] || '',
        project_number: f.Project_Number || f["Project Number"] || f.Project || f["Proj #"] || '',
        theme: f.Theme || f.theme || '',
        wotd: f.Word_of_the_Day || f["Word of the Day"] || '',
        meaning: f.Word_Meaning || f["Word Meaning"] || '',
        example: f.Word_Example || f["Word Example"] || '',
        agenda_json: meta.agenda || '',
        sessionNum: meta.session || '',
        announcements: meta.announcements || '',
        assignment_notes: f[META_FIELD] || ''
      };
    });

    // LLM Fix: Purge any localStorage keys for IDs no longer in the roster
    // to prevent 404s when updating stale cached items.
    const validIds = new Set(records.map((r: any) => r.id));
    Object.keys(localStorage)
      .filter(k => k.startsWith('tm_intro_') || k.startsWith('tm_report_'))
      .forEach(k => {
        const id = k.replace('tm_intro_', '').replace('tm_report_', '');
        if (!validIds.has(id)) {
          console.log(`Purging stale cache for ID: ${id}`);
          localStorage.removeItem(k);
        }
      });

    return records;
  } catch (error) { 
    return getMockRoster(); 
  }
}

export async function addRosterRoles(roles: string[]): Promise<boolean> {
  try {
    const records = roles.map((role) => ({ fields: { Role: role, Status: 'Vacant' } }));
    const response = await teableFetch(`/table/${TABLE_ID}/record`, 'POST', { records, typecast: true });
    return !!response?.ok;
  } catch (error) { return false; }
}

export async function addRosterRole(role: string): Promise<boolean> {
  return addRosterRoles([role]);
}

export async function deleteRosterRoles(recordIds: string[]): Promise<boolean> {
  try {
    const params = recordIds.map(id => `recordIds[]=${id}`).join('&');
    const response = await teableFetch(`/table/${TABLE_ID}/record?${params}`, 'DELETE');
    return !!response?.ok;
  } catch (error) { return false; }
}

export async function deleteRosterRole(recordId: string): Promise<boolean> {
  return deleteRosterRoles([recordId]);
}

export async function updateMeetingRole(recordId: string, name: string | undefined, extraFields: any = {}, isMember: boolean = false): Promise<boolean> {
  const targetTableId = isMember ? MEMBERS_TABLE_ID : TABLE_ID;
  const fields: any = {};
  if (name !== undefined) fields.Name = name;
  if (!isMember && name !== undefined) fields.Status = String(name).trim() ? 'Confirmed' : 'Vacant';

  // Helper to convert to number if possible, or null if empty
  const toNum = (val: any) => {
    if (val === undefined || val === null || val === '') return null;
    const n = Number(val);
    return isNaN(n) ? val : n;
  };

  if (isMember) {
    // Members schema: Name, Email, Status, Committee_Role, Current_Pathway,
    // Current_Level, Latest_Speech_Number, Available for Roles, Member Notes, Meeting_Roster
    const cr = extraFields.Committee_Role ?? extraFields.role ?? extraFields.Role;
    if (cr !== undefined) fields.Committee_Role = cr;

    const p = extraFields.Current_Pathway ?? extraFields.Pathway ?? extraFields.pathway;
    if (p !== undefined) fields.Current_Pathway = p;

    const l = extraFields.Current_Level ?? extraFields.Level ?? extraFields.level;
    if (l !== undefined) fields.Current_Level = toNum(l);

    const pn = extraFields.Latest_Speech_Number ?? extraFields.Project_Number ?? extraFields.latestSpeechNumber ?? extraFields.project_number;
    if (pn !== undefined) fields.Latest_Speech_Number = toNum(pn);

    // Speech_Title / Duration have no column on Members, so they are not sent.
  } else {
    // Meeting_Roster schema uses underscores: Speech_Title, Project_Number,
    // Word_of_the_Day, Word_Meaning, Word_Example, "Assignment Notes".
    if (extraFields.Role !== undefined) fields.Role = extraFields.Role;

    const st = extraFields.Speech_Title ?? extraFields.latestSpeechTitle ?? extraFields.speech_title;
    if (st !== undefined) fields.Speech_Title = st;

    const p = extraFields.Pathway ?? extraFields.pathway;
    if (p !== undefined) fields.Pathway = p;

    const l = extraFields.Level ?? extraFields.level;
    if (l !== undefined) fields.Level = toNum(l);

    const pn = extraFields.Project_Number ?? extraFields.latestSpeechNumber ?? extraFields.project_number;
    if (pn !== undefined) fields.Project_Number = toNum(pn);

    const dur = extraFields.Duration ?? extraFields.duration;
    if (dur !== undefined) fields.Duration = dur;

    const theme = extraFields.Theme ?? extraFields.theme;
    if (theme !== undefined) fields.Theme = theme;

    const wotd = extraFields.Word_of_the_Day ?? extraFields.wotd;
    if (wotd !== undefined) fields.Word_of_the_Day = wotd;

    const meaning = extraFields.Word_Meaning ?? extraFields.meaning;
    if (meaning !== undefined) fields.Word_Meaning = meaning;

    const example = extraFields.Word_Example ?? extraFields.example;
    if (example !== undefined) fields.Word_Example = example;

    const date = extraFields.Date ?? extraFields.date;
    if (date !== undefined) fields.Date = toDateInputValue(date);

    const notes = extraFields[META_FIELD] ?? extraFields.assignment_notes;
    if (notes !== undefined) fields[META_FIELD] = notes;

    // Session / Announcements / Agenda_JSON / Intro_Duration / Report_Duration
    // have no columns in Meeting_Roster. They live in the Assignment Notes
    // envelope (see saveMeetingMeta) instead of breaking the whole PATCH.
  }

  const clean = sanitizeFields(fields, isMember ? MEMBER_FIELDS : ROSTER_FIELDS, isMember ? 'members' : 'roster');
  if (Object.keys(clean).length === 0) {
    // Nothing writable was requested; do not send an empty PATCH.
    return true;
  }


  try {
    // Teable standard PATCH for multiple records (atomic)
    const response = await teableFetch(`/table/${targetTableId}/record`, 'PATCH', { 
      records: [{ id: recordId, fields: clean }],
      fieldKeyType: 'name', // Force display names
      typecast: true // Auto-convert types
    });
    
    // If bulk update fails with 404, try individual record update
    if (!response.ok && response.status === 404) {
      const response2 = await teableFetch(`/table/${targetTableId}/record/${recordId}`, 'PATCH', { 
        fields: clean,
        fieldKeyType: 'name',
        typecast: true
      });
      if (!response2?.ok) {
        const detail = await (response2 as any)?.json?.().catch?.(() => null);
        console.error('[teable] role update failed', recordId, Object.keys(clean), detail);
      }
      return !!response2?.ok;
    }
    
    if (!response?.ok) {
      const detail = await (response as any)?.json?.().catch?.(() => null);
      console.error('[teable] role update failed', recordId, Object.keys(clean), detail);
    }
    return !!response?.ok;
  } catch (error) { console.error('[teable] role update exception', error); return false; }
}

export async function unassignRole(recordId: string): Promise<boolean> {
  // Clear local storage for this role too
  localStorage.removeItem(`tm_intro_${recordId}`);
  localStorage.removeItem(`tm_report_${recordId}`);
  
  return updateMeetingRole(recordId, '', {
    Speech_Title: '',
    Pathway: '',
    Level: '',
    Project_Number: '',
    Duration: ''
  });
}

/** Read the current envelope straight from Teable so concurrent saves merge instead of clobbering. */
async function readEnvelope(recordId: string, fallbackRaw?: string): Promise<MeetingMeta> {
  try {
    const response = await teableFetch(`/table/${TABLE_ID}/record/${recordId}`, 'GET');
    if (response?.ok) {
      const record = await (response as Response).json();
      return parseMeetingMeta(record?.fields?.[META_FIELD]);
    }
  } catch (error) {
    console.warn('[teable] could not re-read envelope, using in-memory copy', error);
  }
  return parseMeetingMeta(fallbackRaw);
}

/** Merge a patch into the meeting envelope stored on the Toastmaster row. */
export async function saveMeetingMeta(roster: MeetingRole[], partial: Partial<MeetingMeta>): Promise<boolean> {
  const tmod = roster.find(r => r.role.toLowerCase().includes('toastmaster'));
  if (!tmod) {
    console.error('[teable] saveMeetingMeta: no Toastmaster role in roster');
    return false;
  }
  const current = await readEnvelope(tmod.id, (tmod as any).assignment_notes);
  const next: MeetingMeta = { ...current, ...partial, v: 1 };
  return updateMeetingRole(tmod.id, undefined, { [META_FIELD]: serializeMeetingMeta(next) });
}

/**
 * Persist only the meeting date. Used by the dashboard autosave so setting the
 * date sticks without flushing an unsaved theme / word-of-the-day edit.
 */
export async function saveMeetingDate(roster: MeetingRole[], date: string): Promise<boolean> {
  const tmod = roster.find(r => r.role.toLowerCase().includes('toastmaster'));
  const value = toDateInputValue(date);
  if (!tmod || !value) return false;
  return updateMeetingRole(tmod.id, undefined, { Date: value });
}

export async function updateMeetingDetails(roster: MeetingRole[], details: any): Promise<boolean> {
  const tmod = roster.find(r => r.role.toLowerCase().includes('toastmaster'));
  const gram = roster.find(r => r.role.toLowerCase().includes('grammarian'));
  
  const promises: Promise<boolean>[] = [];
  
  if (tmod) {
    // Theme and Date are real columns; session + announcements go in the envelope.
    // Teable may hand back a full ISO timestamp; always write the calendar date.
    promises.push(updateMeetingRole(tmod.id, undefined, { 
      Theme: details.theme,
      Date: toDateInputValue(details.date)
    }));
    promises.push(saveMeetingMeta(roster, {
      session: details.sessionNum ?? '',
      announcements: details.announcements ?? ''
    }));
  }
  if (gram) {
    promises.push(updateMeetingRole(gram.id, undefined, {
      Word_of_the_Day: details.word,
      Word_Meaning: details.meaning,
      Word_Example: details.example
    }));
  }
  
  if (promises.length === 0) {
    console.error('[teable] updateMeetingDetails: no Toastmaster or Grammarian role in roster');
    return false;
  }
  const results = await Promise.all(promises);
  return results.every(res => res === true);
}

export async function saveAgendaJSON(roster: MeetingRole[], agendaJsonStr: string): Promise<boolean> {
  return saveMeetingMeta(roster, { agenda: agendaJsonStr });
}

export async function updateRoleTitle(recordId: string, newTitle: string): Promise<boolean> {
  return updateMeetingRole(recordId, undefined, { Role: newTitle });
}

export async function addMember(name: string, role: string = 'Member'): Promise<boolean> {
  try {
    const response = await teableFetch(`/table/${MEMBERS_TABLE_ID}/record`, 'POST', {
      records: [{ fields: { Name: name, Committee_Role: role, Status: 'Active' } }],
      typecast: true
    });
    return response.ok;
  } catch (error) { return false; }
}

export async function deleteMember(memberId: string): Promise<boolean> {
  try {
    const response = await teableFetch(`/table/${MEMBERS_TABLE_ID}/record?recordIds[]=${memberId}`, 'DELETE');
    return response.ok;
  } catch (error) { return false; }
}

function getMockRoster(): MeetingRole[] {
  // The offline fallback feeds the same date input, so it must be YYYY-MM-DD too.
  return [{ id: '1', role: 'Toastmaster of the Day', name: 'David Chen', status: 'Confirmed', date: toDateInputValue(new Date()) }];
}
