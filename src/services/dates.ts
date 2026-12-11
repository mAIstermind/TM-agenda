/**
 * Teable date columns are not returned in one fixed shape: depending on the
 * field configuration and the API path they arrive as "2026-12-03" or as a full
 * ISO timestamp ("2026-12-03T00:00:00.000Z").
 *
 * `<input type="date">` silently renders EMPTY for any value that is not
 * exactly YYYY-MM-DD, which made the saved meeting date look like it had been
 * erased after a refresh. Normalise at every boundary instead.
 */
export function toDateInputValue(value: unknown): string {
  if (value === null || value === undefined) return '';

  if (value instanceof Date) {
    return isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }

  if (typeof value === 'number') {
    const fromNumber = new Date(value);
    return isNaN(fromNumber.getTime()) ? '' : fromNumber.toISOString().slice(0, 10);
  }

  const raw = String(value).trim();
  if (!raw) return '';

  // Teable timestamps keep the calendar date in the leading YYYY-MM-DD part.
  // Slice it rather than re-parsing so a UTC offset can never shift the day.
  const leading = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (leading) {
    const year = Number(leading[1]);
    const month = Number(leading[2]);
    const day = Number(leading[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    const valid =
      probe.getUTCFullYear() === year &&
      probe.getUTCMonth() === month - 1 &&
      probe.getUTCDate() === day;
    return valid ? `${leading[1]}-${leading[2]}-${leading[3]}` : '';
  }

  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}
