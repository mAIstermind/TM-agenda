import { Member } from '../types';

/**
 * Committee office holders are data, not code. They come from Members.Committee_Role
 * and change every term, so nothing here may name a person or assume a fixed slate.
 */

const ALIASES: Record<string, string> = {
  'saa': 'Sergeant at Arms',
  'sergeant-at-arms': 'Sergeant at Arms',
  'sergeant at arm': 'Sergeant at Arms',
  'vpe': 'VP Education',
  'vp of education': 'VP Education',
  'vice president education': 'VP Education',
  'vice president of education': 'VP Education',
  'vpm': 'VP Membership',
  'vp of membership': 'VP Membership',
  'vice president membership': 'VP Membership',
  'vppr': 'VP Public Relations',
  'vp pr': 'VP Public Relations',
  'vp public relations': 'VP Public Relations',
  'vp public relation': 'VP Public Relations',
  'vp of public relations': 'VP Public Relations',
  'vice president public relations': 'VP Public Relations',
  'club president': 'President',
};

/** Preferred display order for the standard club slate; unknown roles sort after it. */
const PREFERRED_ORDER = [
  'President',
  'VP Education',
  'VP Membership',
  'VP Public Relations',
  'Secretary',
  'Treasurer',
  'Sergeant at Arms',
];

export interface CommitteeOfficer {
  role: string;
  name: string;
}

export function splitCommitteeRoles(raw?: string): string[] {
  return (raw || '')
    .split(/[\/&+,]|\band\b/i)
    .map(r => r.trim())
    .filter(Boolean);
}

export function canonicalCommitteeRole(role: string): string {
  const key = role.toLowerCase().replace(/\s+/g, ' ').trim();
  return ALIASES[key] || role.trim();
}

/**
 * Derive the officer panel from the member list: one entry per committee role,
 * first named holder wins. Roles with no holder are omitted rather than invented.
 */
export function getCommitteeOfficers(members: Member[]): CommitteeOfficer[] {
  const holders = new Map<string, CommitteeOfficer>();

  for (const member of members) {
    const name = (member.name || '').trim();
    if (!name) continue;
    for (const rawRole of splitCommitteeRoles(member.committeeRole)) {
      const role = canonicalCommitteeRole(rawRole);
      if (!role) continue;
      const key = role.toLowerCase();
      if (!holders.has(key)) holders.set(key, { role, name });
    }
  }

  return [...holders.values()].sort((a, b) => {
    const ai = PREFERRED_ORDER.findIndex(r => r.toLowerCase() === a.role.toLowerCase());
    const bi = PREFERRED_ORDER.findIndex(r => r.toLowerCase() === b.role.toLowerCase());
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.role.localeCompare(b.role);
  });
}
