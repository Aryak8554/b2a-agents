export function isCaseCompleted(status) {
  return status === 'Completed' || status === 'Closed';
}

export function riskScore(dpd, missedEmi, brokenPromises, status = 'Active') {
  if (isCaseCompleted(status)) {
    return { score: 0, level: 'low', reasons: ['Case marked completed'] };
  }

  let score = 0;
  const reasons = [];
  const d = Number(dpd || 0);
  const m = Number(missedEmi || 0);
  const b = Number(brokenPromises || 0);

  if (d >= 60) {
    score += 40;
    reasons.push('60+ days overdue');
  } else if (d >= 30) {
    score += 20;
    reasons.push('30+ days overdue');
  } else if (d > 0) {
    score += 10;
    reasons.push('1-29 days overdue');
  }

  if (m >= 3) {
    score += 30;
    reasons.push('3 or more missed EMIs');
  } else if (m > 0) {
    score += 10;
    reasons.push('Missed EMI history');
  }

  if (b > 0) {
    score += 30;
    reasons.push('Previous broken promise');
  }

  const level = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';
  return { score, level, reasons };
}

export function recommendChannel(score, status, hasDispute = false) {
  if (isCaseCompleted(status)) return 'completed';
  if (hasDispute) return 'manager_review';
  if (score >= 60) return 'field_visit';
  return 'digital_nudge';
}

export function daysUntilDue(nextDueStr) {
  if (!nextDueStr) return null;
  const match = String(nextDueStr).trim().slice(0, 10);
  const parts = match.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;

  const due = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export function isDueWithinDays(nextDueStr, maxDays = 2) {
  const diff = daysUntilDue(nextDueStr);
  return diff !== null && diff >= 0 && diff <= maxDays;
}

export function withScore(customer) {
  const risk = riskScore(customer.dpd, customer.missedEmi, customer.brokenPromises, customer.status);
  const daysLeft = daysUntilDue(customer.nextDue);
  const completed = isCaseCompleted(customer.status);
  const channel = recommendChannel(risk.score, customer.status, customer.hasDispute);
  return {
    ...customer,
    ...risk,
    completed,
    channel,
    daysUntilDue: daysLeft,
    dueSoon: !completed && daysLeft !== null && daysLeft >= 0 && daysLeft <= 2,
  };
}
