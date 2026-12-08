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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generate a print-ready A4 HTML document for expo-print PDF export.
 */
export function buildCompletionCertificateHtml(
  customer,
  { daysDue, annualRate, certificateId, issuedAt } = {}
) {
  const effectiveDays =
    typeof daysDue === 'number' ? Math.max(0, daysDue) : getCertificateDaysDue(customer);
  const effectiveRate =
    typeof annualRate === 'number' ? Math.max(0, annualRate) : Number(customer.interestRate || 0);
  const certId = certificateId || generateCertificateId(customer);
  const isIssued = Boolean(issuedAt || customer.certificateIssuedAt);
  const issueDate = (issuedAt || customer.certificateIssuedAt || new Date().toISOString()).slice(0, 10);
  const completionDate = (customer.completedAt || customer.updatedAt || issueDate).slice(0, 10);

  const calc = calculateCertificateDueInterest({
    principal: customer.sanctioned,
    annualRate: effectiveRate,
    daysDue: effectiveDays,
  });

  const statusText = isIssued ? 'OFFICIAL NOC · ISSUED' : 'CERTIFICATE DUE';
  const statusBg = isIssued ? '#CCFBF1' : '#FEF3C7';
  const statusColor = isIssued ? '#0F766E' : '#B45309';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Loan Completion Certificate - ${escapeHtml(certId)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #101E30;
      margin: 0;
      padding: 0;
      background: #FFFFFF;
    }
    .page {
      border: 2px solid #0B2A4A;
      border-radius: 10px;
      overflow: hidden;
    }
    .gold-strip {
      height: 6px;
      background: #C9A227;
    }
    .header {
      background: #0B2A4A;
      color: #FFFFFF;
      padding: 22px 26px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .crest {
      width: 52px;
      height: 52px;
      border-radius: 12px;
      background: #14375F;
      border: 2px solid #C9A227;
      color: #C9A227;
      font-weight: 800;
      font-size: 17px;
      letter-spacing: 1px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .company {
      font-size: 19px;
      font-weight: 800;
      letter-spacing: 0.6px;
      margin: 0;
    }
    .division {
      font-size: 11px;
      color: #CBD5E1;
      margin: 3px 0 0;
      letter-spacing: 0.4px;
    }
    .header-right {
      text-align: right;
    }
    .cert-tag {
      font-size: 10px;
      color: #C9A227;
      font-weight: 700;
      letter-spacing: 1.2px;
      text-transform: uppercase;
    }
    .cert-no {
      font-size: 13px;
      font-weight: 700;
      margin-top: 4px;
      color: #FFFFFF;
    }
    .body {
      padding: 24px 26px;
    }
    .title-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid #E2E8F0;
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    .doc-title {
      font-size: 20px;
      font-weight: 800;
      color: #0B2A4A;
      margin: 0;
    }
    .doc-sub {
      font-size: 12px;
      color: #64748B;
      margin: 3px 0 0;
    }
    .status-pill {
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      background: ${statusBg};
      color: ${statusColor};
      letter-spacing: 0.5px;
    }
    .salutation {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.8px;
      color: #0B2A4A;
      margin: 0 0 10px;
    }
    .statement {
      font-size: 13.5px;
      line-height: 1.65;
      color: #1E293B;
      margin: 0 0 18px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
      font-size: 12.5px;
    }
    th, td {
      padding: 9px 12px;
      border: 1px solid #E2E8F0;
      text-align: left;
    }
    tr:nth-child(even) td {
      background: #F8FAFC;
    }
    .k {
      width: 38%;
      color: #475569;
      font-weight: 600;
    }
    .v {
      color: #0B2A4A;
      font-weight: 700;
    }
    .interest-box {
      background: #FDF7E3;
      border: 1px solid #EEDB9B;
      border-left: 4px solid #C9A227;
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 20px;
    }
    .interest-title {
      font-size: 12px;
      font-weight: 800;
      color: #0B2A4A;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 0 0 8px;
    }
    .interest-grid {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .interest-item {
      flex: 1;
      min-width: 120px;
    }
    .interest-label {
      font-size: 10.5px;
      color: #64748B;
    }
    .interest-val {
      font-size: 13px;
      font-weight: 800;
      color: #0B2A4A;
      margin-top: 2px;
    }
    .sign-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 24px;
      padding-top: 16px;
      border-top: 1px dashed #CBD5E1;
    }
    .meta-col {
      font-size: 11px;
      color: #64748B;
      line-height: 1.6;
    }
    .sign-col {
      text-align: right;
    }
    .stamp {
      display: inline-block;
      border: 2px solid #0B2A4A;
      color: #0B2A4A;
      border-radius: 8px;
      padding: 6px 14px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.8px;
      margin-bottom: 8px;
    }
    .sign-name {
      font-size: 12.5px;
      font-weight: 800;
      color: #0B2A4A;
    }
    .sign-role {
      font-size: 11px;
      color: #64748B;
    }
    .footer {
      background: #F2F5F9;
      padding: 10px 26px;
      font-size: 10.5px;
      color: #64748B;
      text-align: center;
      border-top: 1px solid #E2E8F0;
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="gold-strip"></div>
    <div class="header">
      <div class="brand-left">
        <div class="crest">${escapeHtml(APP_CONFIG.appName)}</div>
        <div>
          <p class="company">${escapeHtml(APP_CONFIG.companyName)}</p>
          <p class="division">Loan Recovery &amp; Customer Servicing Division</p>
        </div>
      </div>
      <div class="header-right">
        <div class="cert-tag">No Objection Certificate</div>
        <div class="cert-no">${escapeHtml(certId)}</div>
      </div>
    </div>

    <div class="body">
      <div class="title-bar">
        <div>
          <h1 class="doc-title">Loan Completion Certificate</h1>
          <p class="doc-sub">Issued on ${escapeHtml(issueDate)} · Reference ID ${escapeHtml(customer.id)}</p>
        </div>
        <div class="status-pill">${escapeHtml(statusText)}</div>
      </div>

      <p class="salutation">TO WHOMSOEVER IT MAY CONCERN</p>
      <p class="statement">
        This is to certify that <strong>${escapeHtml(customer.name)}</strong> (Customer ID:
        <strong>${escapeHtml(customer.id)}</strong>), residing at
        <strong>${escapeHtml(customer.address)} (${escapeHtml(customer.pincode)})</strong>, has fully repaid
        and closed the <strong>${escapeHtml(customer.loanType)} Loan</strong> bearing Account Number
        <strong>${escapeHtml(customer.loanAccount)}</strong> with <strong>${escapeHtml(APP_CONFIG.companyName)}</strong>.
        As on date, there are <strong>no pending EMIs or outstanding dues</strong> against this loan account.
      </p>

      <table>
        <tr>
          <td class="k">Certificate Number</td>
          <td class="v">${escapeHtml(certId)}</td>
        </tr>
        <tr>
          <td class="k">Borrower Full Name</td>
          <td class="v">${escapeHtml(customer.name)}</td>
        </tr>
        <tr>
          <td class="k">Loan Account Number</td>
          <td class="v">${escapeHtml(customer.loanAccount)} (${escapeHtml(customer.loanType)} Loan)</td>
        </tr>
        <tr>
          <td class="k">Sanctioned Principal</td>
          <td class="v">${escapeHtml(rupees(customer.sanctioned))}</td>
        </tr>
        <tr>
          <td class="k">Contractual Interest Rate</td>
          <td class="v">${escapeHtml(calc.annualRate)}% p.a. (${escapeHtml(calc.monthlyRate)}% / month)</td>
        </tr>
        <tr>
          <td class="k">Monthly EMI</td>
          <td class="v">${escapeHtml(rupees(customer.emi))}</td>
        </tr>
        <tr>
          <td class="k">Loan Completion Date</td>
          <td class="v">${escapeHtml(completionDate)}</td>
        </tr>
        <tr>
          <td class="k">Certificate Issue Date</td>
          <td class="v">${escapeHtml(isIssued ? issueDate : 'Pending Issuance')}</td>
        </tr>
        <tr>
          <td class="k">Final Outstanding Balance</td>
          <td class="v">${escapeHtml(rupees(0))} (Nil / Settled)</td>
        </tr>
      </table>

      <div class="interest-box">
        <p class="interest-title">Interest Rate &amp; Certificate-Due Summary</p>
        <div class="interest-grid">
          <div class="interest-item">
            <div class="interest-label">Annual / Daily Rate</div>
            <div class="interest-val">${escapeHtml(calc.annualRate)}% p.a. (${escapeHtml(calc.dailyRate)}%/d)</div>
          </div>
          <div class="interest-item">
            <div class="interest-label">Days Certificate Due</div>
            <div class="interest-val">${escapeHtml(calc.daysDue)} day(s)</div>
          </div>
          <div class="interest-item">
            <div class="interest-label">Certificate-Due Interest</div>
            <div class="interest-val">${escapeHtml(rupees(calc.accruedInterest))}</div>
          </div>
          <div class="interest-item">
            <div class="interest-label">Annual Interest (Base)</div>
            <div class="interest-val">${escapeHtml(rupees(calc.annualInterest))}</div>
          </div>
        </div>
      </div>

      <div class="sign-row">
        <div class="meta-col">
          <div>Servicing Agent ID: <strong>${escapeHtml(customer.agentId || 'Branch')}</strong></div>
          <div>Generated via: <strong>${escapeHtml(APP_CONFIG.appName)} Mobile Portal</strong></div>
          <div>Verification Code: <strong>${escapeHtml(certId)}</strong></div>
        </div>
        <div class="sign-col">
          <div class="stamp">VERIFIED &amp; SETTLED</div>
          <div class="sign-name">Authorised Signatory</div>
          <div class="sign-role">${escapeHtml(APP_CONFIG.companyName)}</div>
        </div>
      </div>
    </div>

    <div class="footer">
      This is a digitally generated Loan Completion / No Objection Certificate issued by ${escapeHtml(APP_CONFIG.companyName)}.
    </div>
  </div>
</body>
</html>`;
}
