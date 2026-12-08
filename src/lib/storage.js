import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_CONFIG } from '../config/appConfig';

const SESSION_KEY = 'b2a.session';
const API_URL_KEY = 'b2a.apiUrl';
const MONTH_MS = APP_CONFIG.sessionDays * 24 * 60 * 60 * 1000;

export async function saveSession(agent, token = null, expiresAt = null) {
  const exp = expiresAt || Date.now() + MONTH_MS;
  const session = {
    agentId: agent.id || agent.agentId,
    name: agent.name,
    role: agent.role,
    branch: agent.branch,
    pincode: agent.pincode || '',
    token,
    expiresAt: exp,
    daysLeft: Math.max(0, Math.ceil((exp - Date.now()) / (24 * 60 * 60 * 1000))),
  };
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export async function loadSession() {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  let session;
  try {
    session = JSON.parse(raw);
  } catch {
    await AsyncStorage.removeItem(SESSION_KEY);
    return null;
  }
  if (!session?.expiresAt || session.expiresAt < Date.now()) {
    await AsyncStorage.removeItem(SESSION_KEY);
    return null;
  }
  return {
    ...session,
    daysLeft: Math.max(0, Math.ceil((session.expiresAt - Date.now()) / (24 * 60 * 60 * 1000))),
  };
}

export async function clearSession() {
  await AsyncStorage.removeItem(SESSION_KEY);
}

export async function loadApiUrl() {
  const raw = await AsyncStorage.getItem(API_URL_KEY);
  return raw || APP_CONFIG.defaultApiUrl;
}

export async function saveApiUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (!clean) {
    await AsyncStorage.removeItem(API_URL_KEY);
    return '';
  }
  await AsyncStorage.setItem(API_URL_KEY, clean);
  return clean;
}
