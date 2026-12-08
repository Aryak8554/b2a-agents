export const SORT_OPTIONS = [
  { key: 'score', label: 'Priority', defaultDir: 'desc' },
  { key: 'dpd', label: 'DPD', defaultDir: 'desc' },
  { key: 'due', label: 'Due Date', defaultDir: 'asc' },
  { key: 'amount', label: 'Balance', defaultDir: 'desc' },
];

/**
 * Parse a YYYY-MM-DD due date string into a local-midnight timestamp, or null if invalid.
 */
export function parseDueTimestamp(nextDueStr) {
  if (!nextDueStr) return null;
  const match = String(nextDueStr).trim().slice(0, 10);
  const parts = match.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
}

export function getDefaultSortDir(sortBy) {
  return SORT_OPTIONS.find((opt) => opt.key === sortBy)?.defaultDir || 'desc';
}

export function getSortSummaryLabel(sortBy, sortDir) {
  const dir = sortDir || getDefaultSortDir(sortBy);
  if (sortBy === 'dpd') return dir === 'desc' ? 'DPD (High → Low)' : 'DPD (Low → High)';
  if (sortBy === 'due') return dir === 'asc' ? 'Due Date (Earliest)' : 'Due Date (Latest)';
  if (sortBy === 'amount') return dir === 'desc' ? 'Balance (High → Low)' : 'Balance (Low → High)';
  return dir === 'desc' ? 'Priority (High → Low)' : 'Priority (Low → High)';
}

/**
 * Filter and deterministically sort loan cases by Priority, DPD, Due Date, or Balance.
 */
export function filterAndSortCases(
  customers,
  { query = '', filter = 'All', sortBy = 'score', sortDir } = {}
) {
  const dir = sortDir || getDefaultSortDir(sortBy);
  const mult = dir === 'asc' ? 1 : -1;
  const search = String(query || '').trim().toLowerCase();
  const list = Array.isArray(customers) ? customers : [];

  return list
    .filter((c) => {
      if (filter === 'All') return true;
      if (filter === 'Due ≤ 2d') return Boolean(c.dueSoon);
      if (filter === 'High Risk') return c.level === 'high';
      if (filter === 'Completed') return Boolean(c.completed);
      return c.status === filter;
    })
    .filter((c) => {
      if (!search) return true;
      return [c.name, c.id, c.phone, c.loanAccount, c.city, c.pincode, c.loanType]
        .join(' ')
        .toLowerCase()
        .includes(search);
    })
    .sort((a, b) => {
      // Keep open recovery cases ahead of completed cases unless viewing Completed only.
      if (filter !== 'Completed') {
        const aDone = a.completed ? 1 : 0;
        const bDone = b.completed ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
      }

      const aScore = Number(a.score || 0);
      const bScore = Number(b.score || 0);
      const aDpd = Number(a.dpd || 0);
      const bDpd = Number(b.dpd || 0);
      const aOut = Number(a.outstanding || 0);
      const bOut = Number(b.outstanding || 0);

      if (sortBy === 'dpd') {
        const diff = (aDpd - bDpd) * mult;
        if (diff !== 0) return diff;
        return bScore - aScore || bOut - aOut || String(a.id).localeCompare(String(b.id));
      }

      if (sortBy === 'amount') {
        const diff = (aOut - bOut) * mult;
        if (diff !== 0) return diff;
        return bScore - aScore || bDpd - aDpd || String(a.id).localeCompare(String(b.id));
      }

      if (sortBy === 'due') {
        const aTime = parseDueTimestamp(a.nextDue);
        const bTime = parseDueTimestamp(b.nextDue);
        if (aTime === null && bTime === null) {
          return bScore - aScore || bDpd - aDpd || String(a.id).localeCompare(String(b.id));
        }
        if (aTime === null) return 1;
        if (bTime === null) return -1;
        const diff = (aTime - bTime) * mult;
        if (diff !== 0) return diff;
        return bDpd - aDpd || bScore - aScore || String(a.id).localeCompare(String(b.id));
      }

      const diff = (aScore - bScore) * mult;
      if (diff !== 0) return diff;
      return bDpd - aDpd || bOut - aOut || String(a.id).localeCompare(String(b.id));
    });
}
