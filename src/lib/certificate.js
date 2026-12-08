import { APP_CONFIG } from '../config/appConfig.js';
import { rupees } from './format.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDateMs(isoOrDate) {
  if (!isoOrDate) return null;
  const match = String(isoOrDate).trim().slice(0, 10);
  const parts = match.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
}

/**
 * Number of days the completion certificate has been due since the loan was marked completed.
 * Returns 0 if the loan is not completed or the certificate has already been issued.
 */
export function getCertificateDaysDue(customer, now = new Date()) {
  if (!customer?.completed || customer?.certificateIssuedAt) return 0;
  const startStr = customer.completedAt || customer.updatedAt;
  const startMs = parseDateMs(startStr);
  if (startMs === null) return 0;
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(0, Math.round((todayMs - startMs) / DAY_MS));
}

/**
 * Calculate interest rates (annual, monthly, daily) and certificate-due interest
 * for a completed loan while its completion certificate is pending.
 */
export function calculateCertificateDueInterest({ principal, annualRate, daysDue = 0 }) {
  const p = Math.max(0, Number(principal || 0));
  const r = Math.max(0, Number(annualRate || 0));
  const d = Math.max(0, Number(daysDue || 0));

  const annualInterest = Math.round((p * r) / 100);
  const monthlyRate = Number((r / 12).toFixed(2));
  const monthlyInterest = Math.round(annualInterest / 12);
  const dailyRate = Number((r / 365).toFixed(4));
  const accruedInterest = Math.round((p * (r / 100) * d) / 365);
  const effectiveRateForPeriod = p > 0 ? Number(((accruedInterest / p) * 100).toFixed(2)) : 0;

  return {
    principal: p,
    annualRate: r,
    monthlyRate,
    dailyRate,
    daysDue: d,
    annualInterest,
    monthlyInterest,
    accruedInterest,
    effectiveRateForPeriod,
  };
}

export function generateCertificateId(customer, date = new Date()) {
  if (customer?.certificateId) return customer.certificateId;
  const year = date.getFullYear();
  const cleanId = String(customer?.id || 'CASE').replace(/[^A-Za-z0-9-]/g, '');
  return `CERT-${cleanId}-${year}`;
}

export function buildCompletionCertificateText(
  customer,
  { daysDue, annualRate, certificateId, issuedAt } = {}
) {
  const effectiveDays =
    typeof daysDue === 'number' ? Math.max(0, daysDue) : getCertificateDaysDue(customer);
  const effectiveRate =
    typeof annualRate === 'number' ? Math.max(0, annualRate) : Number(customer.interestRate || 0);
  const certId = certificateId || generateCertificateId(customer);
  const issueDate = (issuedAt || customer.certificateIssuedAt || new Date().toISOString()).slice(0, 10);
  const completionDate = (customer.completedAt || customer.updatedAt || issueDate).slice(0, 10);
  const isIssued = Boolean(issuedAt || customer.certificateIssuedAt);

  const calc = calculateCertificateDueInterest({
    principal: customer.sanctioned,
    annualRate: effectiveRate,
    daysDue: effectiveDays,
  });

  const lines = [
    `*LOAN COMPLETION CERTIFICATE (NOC)*`,
    `${APP_CONFIG.companyName}`,
    `Certificate No: ${certId}`,
    `Status: ${isIssued ? 'Issued' : 'Certificate Due'}`,
    `Date: ${issueDate}`,
    ``,
    `This is to certify that *${customer.name}* (${customer.id}) has completed all repayments against ${customer.loanType} Loan Account *${customer.loanAccount}*.`,
    ``,
    `• Sanctioned Amount: ${rupees(customer.sanctioned)}`,
    `• Contractual Interest Rate: ${calc.annualRate}% p.a. (${calc.monthlyRate}%/mo)`,
    `• Completion Date: ${completionDate}`,
    `• Current Outstanding Balance: ${rupees(0)}`,
  ];

  if (!isIssued && effectiveDays > 0) {
    lines.push(
      `• Certificate Due Period: ${effectiveDays} day(s)`,
      `• Certificate-Due Interest (${calc.annualRate}% p.a.): ${rupees(calc.accruedInterest)}`
    );
  }

  lines.push(
    ``,
    `No dues remain pending under account ${customer.loanAccount}.`,
    `Issued via ${APP_CONFIG.appName} Field Portal.`
  );

  return lines.join('\n');
}
