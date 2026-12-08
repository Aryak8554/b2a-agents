async function requestJson(baseUrl, path, options = {}) {
  if (!baseUrl) throw new Error('Backend URL not configured');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 5000);
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      throw new Error(data?.detail || `HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function authHeaders(session) {
  const headers = {};
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  if (session?.agentId) headers['X-Agent-Id'] = session.agentId;
  return headers;
}

export function checkHealth(baseUrl) {
  return requestJson(baseUrl, '/health', { timeoutMs: 3000 });
}

export function apiLogin(baseUrl, agentId, password) {
  return requestJson(baseUrl, '/login', {
    method: 'POST',
    body: { agentId, password },
  });
}

export function apiVerifyMpin(baseUrl, agentId, mpin) {
  return requestJson(baseUrl, '/mpin/verify', {
    method: 'POST',
    body: { agentId, mpin },
  });
}

export function apiFetchCases(baseUrl, session) {
  return requestJson(baseUrl, '/cases', { headers: authHeaders(session) });
}

export function apiCreateCase(baseUrl, session, payload) {
  return requestJson(baseUrl, '/cases', {
    method: 'POST',
    headers: authHeaders(session),
    body: payload,
  });
}

export function apiUpdateCase(baseUrl, session, caseId, payload) {
  return requestJson(baseUrl, `/cases/${caseId}`, {
    method: 'PUT',
    headers: authHeaders(session),
    body: payload,
  });
}

export function apiAddVisit(baseUrl, session, caseId, payload) {
  return requestJson(baseUrl, `/cases/${caseId}/visit`, {
    method: 'POST',
    headers: authHeaders(session),
    body: payload,
  });
}

export function apiAddPromise(baseUrl, session, caseId, payload) {
  return requestJson(baseUrl, `/cases/${caseId}/promise`, {
    method: 'POST',
    headers: authHeaders(session),
    body: payload,
  });
}

export function apiAddPayment(baseUrl, session, caseId, payload) {
  return requestJson(baseUrl, `/cases/${caseId}/payment`, {
    method: 'POST',
    headers: authHeaders(session),
    body: payload,
  });
}

export function apiSendWhatsApp(baseUrl, session, payload) {
  return requestJson(baseUrl, '/alerts/whatsapp-send', {
    method: 'POST',
    headers: authHeaders(session),
    body: payload,
  });
}

export function apiIssueCertificate(baseUrl, session, caseId, payload) {
  return requestJson(baseUrl, `/cases/${caseId}/certificate`, {
    method: 'POST',
    headers: authHeaders(session),
    body: payload,
  });
}
