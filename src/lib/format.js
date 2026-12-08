export function rupees(n) {
  return 'Rs. ' + Number(n || 0).toLocaleString('en-IN');
}

export function rupeesShort(n) {
  const v = Number(n || 0);
  if (v >= 10000000) return 'Rs. ' + (v / 10000000).toFixed(2) + ' Cr';
  if (v >= 100000) return 'Rs. ' + (v / 100000).toFixed(1) + ' L';
  return rupees(v);
}

export function maskPhone(phone) {
  const s = String(phone || '');
  if (s.length < 4) return s;
  return '******' + s.slice(-4);
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 21) return 'Good evening';
  return 'Good night';
}

export function dueCountdownLabel(daysLeft, status) {
  if (status === 'Completed' || status === 'Closed') return 'Completed';
  if (daysLeft === null || daysLeft === undefined) return 'Schedule N/A';
  if (daysLeft < 0) return `${Math.abs(daysLeft)}d overdue`;
  if (daysLeft === 0) return 'Due today';
  if (daysLeft === 1) return 'Due tomorrow';
  if (daysLeft === 2) return 'Due in 2 days';
  return `Due in ${daysLeft}d`;
}

export function formatShortTime(iso) {
  if (!iso) return '';
  return String(iso).slice(0, 16).replace('T', ' ');
}
