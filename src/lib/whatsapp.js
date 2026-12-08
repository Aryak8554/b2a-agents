import { Linking } from 'react-native';
import { APP_CONFIG } from '../config/appConfig';
import { rupees } from './format';

export const QUIET_HOURS = { start: 8, end: 19 };

export function isWithinPermittedHours(date = new Date()) {
  const h = date.getHours();
  return h >= QUIET_HOURS.start && h < QUIET_HOURS.end;
}

export function normalizeIndianPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return '91' + digits;
  return digits;
}

export function buildPreDueMessage(customer, daysLeft) {
  let timing = `is scheduled on ${customer.nextDue}`;
  if (daysLeft !== null && daysLeft < 0) {
    timing = `is overdue by ${Math.abs(daysLeft)} day(s)`;
  } else if (daysLeft === 0) {
    timing = 'is due today';
  } else if (daysLeft === 1) {
    timing = 'is due tomorrow';
  } else if (daysLeft === 2) {
    timing = 'is due in 2 days';
  }

  return (
    `Hello ${customer.name}, this is a polite reminder from ${APP_CONFIG.companyName}. ` +
    `Your ${customer.loanType} loan EMI of ${rupees(customer.emi)} for account ` +
    `${customer.loanAccount} ${timing} (${customer.nextDue}). ` +
    `Outstanding balance: ${rupees(customer.outstanding)}. ` +
    `Please reply or contact your branch agent for a verified payment link.`
  );
}

export function buildWaMeLink(phone, message) {
  const digits = normalizeIndianPhone(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export async function openWhatsAppChat(phone, message) {
  const url = buildWaMeLink(phone, message);
  const supported = await Linking.canOpenURL(url);
  if (!supported) {
    return { opened: false, url, reason: 'WhatsApp or browser handler not available on this device.' };
  }
  await Linking.openURL(url);
  return { opened: true, url };
}
