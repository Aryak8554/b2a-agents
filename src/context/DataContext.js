import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  enqueuePendingOp,
  initLocalDb,
  insertLocalNotification,
  insertLocalPayment,
  insertLocalPromise,
  insertLocalVisit,
  loadAllLocalData,
  markLocalCertificateIssued,
  removePendingOp,
  replaceCasesFromServer,
  resetDemoDatabase,
  upsertLocalCase,
} from '../db/localDb';
import {
  apiAddPayment,
  apiAddPromise,
  apiAddVisit,
  apiCreateCase,
  apiFetchCases,
  apiIssueCertificate,
  apiSendWhatsApp,
  apiUpdateCase,
  checkHealth,
} from '../lib/api';
import { generateCertificateId } from '../lib/certificate';
import { isCaseCompleted, withScore } from '../lib/score';
import { buildPreDueMessage, openWhatsAppChat } from '../lib/whatsapp';
import { useAuth } from './AuthContext';

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const { session, apiUrl } = useAuth();
  const [dbReady, setDbReady] = useState(false);
  const [rawCases, setRawCases] = useState([]);
  const [payments, setPayments] = useState([]);
  const [visits, setVisits] = useState([]);
  const [promises, setPromises] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [pendingOps, setPendingOps] = useState([]);
  const [syncState, setSyncState] = useState('Offline Ready');

  const refreshFromLocal = useCallback(async () => {
    const data = await loadAllLocalData();
    setRawCases(data.cases);
    setPayments(data.payments);
    setVisits(data.visits);
    setPromises(data.promises);
    setNotifications(data.notifications);
    setPendingOps(data.pendingOps);
  }, []);

  useEffect(() => {
    initLocalDb()
      .then(refreshFromLocal)
      .catch((err) => {
        console.warn('Local DB startup error:', err?.message || err);
      })
      .finally(() => setDbReady(true));
  }, [refreshFromLocal]);

  const customers = useMemo(() => {
    const list = rawCases.map(withScore);
    if (!session) return list;
    if (session.role === 'manager') return list;
    return list.filter((c) => c.agentId === session.agentId);
  }, [rawCases, session]);

  const dueAlerts = useMemo(() => {
    return customers
      .filter((c) => !c.completed && (c.dueSoon || c.status === 'Overdue'))
      .sort((a, b) => {
        if (a.dueSoon && !b.dueSoon) return -1;
        if (!a.dueSoon && b.dueSoon) return 1;
        return b.score - a.score;
      });
  }, [customers]);

  const queueOrSync = useCallback(
    async (opType, caseId, payload, remoteCall) => {
      if (apiUrl) {
        try {
          await remoteCall();
          setSyncState('API Synced');
          return { synced: true };
        } catch {
          // Fall back to pending queue if offline or server unreachable
        }
      }
      await enqueuePendingOp({
        id: 'OP-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        opType,
        caseId,
        payload,
        createdAt: new Date().toISOString(),
      });
      setSyncState('Queued Offline');
      return { synced: false };
    },
    [apiUrl]
  );

  const addCase = async (form) => {
    const duplicate = rawCases.some(
      (c) => c.loanAccount.toLowerCase() === String(form.loanAccount).trim().toLowerCase()
    );
    if (duplicate) {
      throw new Error('Loan account number already exists.');
    }
    const nextStatus = form.status || 'Active';
    const completed = isCaseCompleted(nextStatus);
    const newCase = {
      id: form.id || 'B2A-' + String(Date.now()).slice(-6),
      name: String(form.name).trim(),
      phone: String(form.phone).trim(),
      address: String(form.address).trim(),
      pincode: String(form.pincode || '411001').trim(),
      city: String(form.city || 'Pune').trim(),
      state: String(form.state || 'Maharashtra').trim(),
      loanAccount: String(form.loanAccount).trim(),
      loanType: form.loanType || 'Personal',
      sanctioned: Number(form.sanctioned || 0),
      interestRate: Number(form.interestRate || 12),
      emi: Number(form.emi || 0),
      outstanding: completed ? 0 : Number(form.outstanding || 0),
      nextDue: String(form.nextDue).trim(),
      status: nextStatus,
      dpd: completed ? 0 : Number(form.dpd || 0),
      missedEmi: completed ? 0 : Number(form.missedEmi || 0),
      brokenPromises: completed ? 0 : Number(form.brokenPromises || 0),
      agentId:
        session?.role === 'manager' && form.agentId
          ? form.agentId
          : session?.agentId || 'AG-1001',
      hasDispute: false,
      completedAt: completed ? new Date().toISOString() : null,
      certificateId: null,
      certificateIssuedAt: null,
    };

    await upsertLocalCase(newCase);
    await queueOrSync('create_case', newCase.id, newCase, () =>
      apiCreateCase(apiUrl, session, newCase)
    );
    await refreshFromLocal();
    return withScore(newCase);
  };

  const updateCase = async (caseId, form) => {
    const existing = rawCases.find((c) => c.id === caseId);
    if (!existing) throw new Error('Case not found.');

    const nextStatus = form.status || existing.status;
    const completed = isCaseCompleted(nextStatus);
    const updated = {
      ...existing,
      name: String(form.name).trim(),
      phone: String(form.phone).trim(),
      address: String(form.address).trim(),
      pincode: String(form.pincode || existing.pincode).trim(),
      city: String(form.city || existing.city).trim(),
      state: String(form.state || existing.state).trim(),
      loanAccount: String(form.loanAccount).trim(),
      loanType: form.loanType || existing.loanType,
      sanctioned: Number(form.sanctioned ?? existing.sanctioned),
      interestRate: Number(form.interestRate ?? existing.interestRate),
      emi: Number(form.emi ?? existing.emi),
      outstanding: completed ? 0 : Number(form.outstanding ?? existing.outstanding),
      nextDue: String(form.nextDue).trim(),
      status: nextStatus,
      dpd: completed ? 0 : Number(form.dpd ?? existing.dpd),
      missedEmi: completed ? 0 : Number(form.missedEmi ?? existing.missedEmi),
      brokenPromises: completed ? 0 : Number(form.brokenPromises ?? existing.brokenPromises),
      agentId:
        session?.role === 'manager' && form.agentId ? form.agentId : existing.agentId,
      completedAt: completed ? existing.completedAt || new Date().toISOString() : null,
      certificateId: completed ? existing.certificateId || null : null,
      certificateIssuedAt: completed ? existing.certificateIssuedAt || null : null,
    };

    await upsertLocalCase(updated);
    await queueOrSync('update_case', caseId, updated, () =>
      apiUpdateCase(apiUrl, session, caseId, updated)
    );
    await refreshFromLocal();
    return withScore(updated);
  };

  const toggleCaseCompleted = async (caseId) => {
    const existing = rawCases.find((c) => c.id === caseId);
    if (!existing) throw new Error('Case not found.');
    const wasCompleted = isCaseCompleted(existing.status);
    const nextStatus = wasCompleted ? 'Active' : 'Completed';
    return updateCase(caseId, {
      ...existing,
      status: nextStatus,
      dpd: wasCompleted ? existing.dpd : 0,
      missedEmi: wasCompleted ? existing.missedEmi : 0,
      brokenPromises: wasCompleted ? existing.brokenPromises : 0,
      outstanding: wasCompleted ? existing.emi : 0,
    });
  };

  const recordPayment = async (customerId, payload) => {
    const existing = rawCases.find((c) => c.id === customerId);
    if (!existing) throw new Error('Customer not found');
    const amt = Math.max(0, Number(payload.amount || 0));
    const newOutstanding = Math.max(0, existing.outstanding - amt);
    const newStatus =
      newOutstanding === 0 ? 'Completed' : existing.dpd === 0 ? 'Active' : existing.status;

    const item = {
      id: 'PAY-' + Date.now(),
      customerId,
      date: payload.date,
      description: payload.description || 'Payment received',
      amount: amt,
      status: 'Paid',
      mode: payload.mode || 'UPI',
      ref: payload.ref || 'DEMO-REF',
    };

    await insertLocalPayment(item, newOutstanding, newStatus);
    await queueOrSync('add_payment', customerId, item, () =>
      apiAddPayment(apiUrl, session, customerId, item)
    );
    await refreshFromLocal();
  };

  const recordVisit = async (customerId, payload) => {
    const visit = {
      id: 'VIS-' + Date.now(),
      customerId,
      agentId: session?.agentId || 'AG-1001',
      visitType: payload.visitType || 'Field Visit',
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      locationStatus: payload.locationStatus || 'Unavailable',
      note: String(payload.note || '').trim(),
      sentiment: payload.sentiment || 'neutral',
      createdAt: new Date().toISOString(),
    };
    await insertLocalVisit(visit);
    await queueOrSync('add_visit', customerId, visit, () =>
      apiAddVisit(apiUrl, session, customerId, visit)
    );
    await refreshFromLocal();
    return visit;
  };

  const recordPromise = async (customerId, payload) => {
    const promise = {
      id: 'PRM-' + Date.now(),
      customerId,
      agentId: session?.agentId || 'AG-1001',
      promisedDate: payload.promisedDate,
      amount: Number(payload.amount || 0),
      status: payload.disputeFlag ? 'Disputed' : 'Open',
      disputeFlag: Boolean(payload.disputeFlag),
      disputeReason: String(payload.disputeReason || '').trim(),
      createdAt: new Date().toISOString(),
    };
    await insertLocalPromise(promise);
    await queueOrSync('add_promise', customerId, promise, () =>
      apiAddPromise(apiUrl, session, customerId, promise)
    );
    await refreshFromLocal();
    return promise;
  };

  const sendWhatsAppAlert = async (
    customer,
    customMessage = '',
    mode = 'deep_link',
    templateTypeOverride = null
  ) => {
    const message = customMessage.trim() || buildPreDueMessage(customer, customer.daysUntilDue);
    let status = mode === 'cloud_api' ? 'Simulated Cloud API' : 'Opened WhatsApp Deep Link';

    if (mode === 'deep_link') {
      const res = await openWhatsAppChat(customer.phone, message);
      if (!res.opened) {
        status = 'Logged (WhatsApp app unavailable on device)';
      }
    }

    const notif = {
      id: 'NTF-' + Date.now(),
      customerId: customer.id,
      actorId: session?.agentId || 'AG-1001',
      channel: 'whatsapp',
      recipientPhone: customer.phone,
      message,
      templateType:
        templateTypeOverride || (customer.dueSoon ? 'pre_due_2d' : 'recovery_nudge'),
      status,
      createdAt: new Date().toISOString(),
    };

    await insertLocalNotification(notif);
    await queueOrSync('whatsapp_send', customer.id, { caseId: customer.id, message, mode }, () =>
      apiSendWhatsApp(apiUrl, session, { caseId: customer.id, message, mode })
    );
    await refreshFromLocal();
    return notif;
  };

  const issueCompletionCertificate = async (caseId) => {
    const existing = rawCases.find((c) => c.id === caseId);
    if (!existing) throw new Error('Case not found.');
    if (!isCaseCompleted(existing.status)) {
      throw new Error('Mark the loan case Completed before issuing a certificate.');
    }
    const issuedAt = new Date().toISOString();
    const certificateId = generateCertificateId(existing);
    await markLocalCertificateIssued(caseId, certificateId, issuedAt);
    await queueOrSync(
      'issue_certificate',
      caseId,
      { certificateId, issuedAt },
      () => apiIssueCertificate(apiUrl, session, caseId, { certificateId, issuedAt })
    );
    await refreshFromLocal();
    return { certificateId, issuedAt };
  };

  const syncWithBackend = async () => {
    if (!apiUrl) {
      throw new Error('Set your Branch Server URL in Settings first.');
    }
    await checkHealth(apiUrl);
    for (const op of pendingOps) {
      if (op.opType === 'create_case') await apiCreateCase(apiUrl, session, op.payload);
      else if (op.opType === 'update_case') await apiUpdateCase(apiUrl, session, op.caseId, op.payload);
      else if (op.opType === 'add_payment') await apiAddPayment(apiUrl, session, op.caseId, op.payload);
      else if (op.opType === 'add_visit') await apiAddVisit(apiUrl, session, op.caseId, op.payload);
      else if (op.opType === 'add_promise') await apiAddPromise(apiUrl, session, op.caseId, op.payload);
      else if (op.opType === 'whatsapp_send') await apiSendWhatsApp(apiUrl, session, op.payload);
      else if (op.opType === 'issue_certificate')
        await apiIssueCertificate(apiUrl, session, op.caseId, op.payload);
      await removePendingOp(op.id);
    }

    const serverCases = await apiFetchCases(apiUrl, session);
    if (Array.isArray(serverCases) && serverCases.length > 0) {
      await replaceCasesFromServer(serverCases);
    }
    setSyncState('API Synced');
    await refreshFromLocal();
  };

  const resetDemoData = async () => {
    await resetDemoDatabase();
    setSyncState('Offline Ready');
    await refreshFromLocal();
  };

  const dbStats = useMemo(
    () => ({
      cases: rawCases.length,
      payments: payments.length,
      visits: visits.length,
      promises: promises.length,
      notifications: notifications.length,
      pendingOps: pendingOps.length,
    }),
    [rawCases.length, payments.length, visits.length, promises.length, notifications.length, pendingOps.length]
  );

  return (
    <DataContext.Provider
      value={{
        dbReady,
        customers,
        dueAlerts,
        payments,
        visits,
        promises,
        notifications,
        pendingOpsCount: pendingOps.length,
        dbStats,
        syncState,
        addCase,
        updateCase,
        toggleCaseCompleted,
        recordPayment,
        recordVisit,
        recordPromise,
        sendWhatsAppAlert,
        issueCompletionCertificate,
        syncWithBackend,
        resetDemoData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  return useContext(DataContext);
}
