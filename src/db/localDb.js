import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { APP_CONFIG } from '../config/appConfig';
import customersSeed from '../data/customers.json';
import paymentsSeed from '../data/payments.json';

let dbPromise = null;

async function getDb() {
  if (Platform.OS === 'web') return null;
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(APP_CONFIG.localStoreName);
  }
  return dbPromise;
}

function mapCaseRow(r) {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    address: r.address,
    pincode: r.pincode,
    city: r.city,
    state: r.state,
    loanAccount: r.loan_account,
    loanType: r.loan_type,
    sanctioned: Number(r.sanctioned),
    interestRate: Number(r.interest_rate),
    emi: Number(r.emi),
    outstanding: Number(r.outstanding),
    nextDue: r.next_due,
    status: r.status,
    dpd: Number(r.dpd),
    missedEmi: Number(r.missed_emi),
    brokenPromises: Number(r.broken_promises),
    agentId: r.agent_id,
    hasDispute: Boolean(r.has_dispute),
    completedAt: r.completed_at || null,
    certificateId: r.certificate_id || null,
    certificateIssuedAt: r.certificate_issued_at || null,
    updatedAt: r.updated_at,
  };
}

async function readWebStore() {
  const raw = await AsyncStorage.getItem(APP_CONFIG.webStoreKey);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.cases)) return parsed;
    } catch {
      // Re-initialize corrupted local web store
    }
  }
  const initial = {
    cases: customersSeed.map((c) => ({ ...c, hasDispute: false, updatedAt: new Date().toISOString() })),
    payments: paymentsSeed,
    visits: [],
    promises: [],
    notifications: [],
    pendingOps: [],
  };
  await AsyncStorage.setItem(APP_CONFIG.webStoreKey, JSON.stringify(initial));
  return initial;
}

async function writeWebStore(store) {
  await AsyncStorage.setItem(APP_CONFIG.webStoreKey, JSON.stringify(store));
}

export async function initLocalDb() {
  const db = await getDb();
  if (!db) {
    await readWebStore();
    return;
  }

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      pincode TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      loan_account TEXT NOT NULL UNIQUE,
      loan_type TEXT NOT NULL,
      sanctioned INTEGER NOT NULL,
      interest_rate REAL NOT NULL,
      emi INTEGER NOT NULL,
      outstanding INTEGER NOT NULL,
      next_due TEXT NOT NULL,
      status TEXT NOT NULL,
      dpd INTEGER NOT NULL DEFAULT 0,
      missed_emi INTEGER NOT NULL DEFAULT 0,
      broken_promises INTEGER NOT NULL DEFAULT 0,
      agent_id TEXT NOT NULL,
      has_dispute INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      certificate_id TEXT,
      certificate_issued_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      date TEXT NOT NULL,
      description TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT '',
      ref TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      visit_type TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      location_status TEXT NOT NULL,
      note TEXT NOT NULL,
      sentiment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promises (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      promised_date TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL,
      dispute_flag INTEGER NOT NULL DEFAULT 0,
      dispute_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      recipient_phone TEXT NOT NULL,
      message TEXT NOT NULL,
      template_type TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_ops (
      id TEXT PRIMARY KEY,
      op_type TEXT NOT NULL,
      case_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const tableCols = await db.getAllAsync('PRAGMA table_info(cases)');
  const existingCols = new Set(tableCols.map((col) => col.name));
  const extraCaseCols = [
    ['completed_at', 'completed_at TEXT'],
    ['certificate_id', 'certificate_id TEXT'],
    ['certificate_issued_at', 'certificate_issued_at TEXT'],
  ];
  for (const [colName, colDef] of extraCaseCols) {
    if (!existingCols.has(colName)) {
      await db.execAsync(`ALTER TABLE cases ADD COLUMN ${colDef};`);
    }
  }

  const seeded = await db.getFirstAsync('SELECT value FROM meta WHERE key = ?', 'seeded_v2');
  if (!seeded) {
    await seedSqliteFromJson(db);
  }
}

async function seedSqliteFromJson(db) {
  const now = new Date().toISOString();
  for (const c of customersSeed) {
    await db.runAsync(
      `INSERT OR IGNORE INTO cases (
        id, name, phone, address, pincode, city, state,
        loan_account, loan_type, sanctioned, interest_rate,
        emi, outstanding, next_due, status, dpd, missed_emi,
        broken_promises, agent_id, has_dispute, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      c.id,
      c.name,
      c.phone,
      c.address,
      c.pincode,
      c.city,
      c.state,
      c.loanAccount,
      c.loanType,
      c.sanctioned,
      c.interestRate,
      c.emi,
      c.outstanding,
      c.nextDue,
      c.status,
      c.dpd,
      c.missedEmi,
      c.brokenPromises,
      c.agentId,
      now
    );
  }

  for (const p of paymentsSeed) {
    await db.runAsync(
      `INSERT OR IGNORE INTO payments (id, customer_id, date, description, amount, status, mode, ref)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      p.id,
      p.customerId,
      p.date,
      p.description,
      p.amount,
      p.status,
      p.mode || '',
      p.ref || ''
    );
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded_v2', ?)`,
    now
  );
}

export async function resetDemoDatabase() {
  const db = await getDb();
  if (!db) {
    await AsyncStorage.removeItem(APP_CONFIG.webStoreKey);
    return readWebStore();
  }
  await db.execAsync(`
    DELETE FROM pending_ops;
    DELETE FROM notifications;
    DELETE FROM promises;
    DELETE FROM visits;
    DELETE FROM payments;
    DELETE FROM cases;
    DELETE FROM meta WHERE key = 'seeded_v2';
  `);
  await seedSqliteFromJson(db);
  return loadAllLocalData();
}

export async function loadAllLocalData() {
  const db = await getDb();
  if (!db) {
    return readWebStore();
  }

  const caseRows = await db.getAllAsync('SELECT * FROM cases');
  const paymentRows = await db.getAllAsync('SELECT * FROM payments');
  const visitRows = await db.getAllAsync('SELECT * FROM visits ORDER BY created_at DESC');
  const promiseRows = await db.getAllAsync('SELECT * FROM promises ORDER BY created_at DESC');
  const notifRows = await db.getAllAsync('SELECT * FROM notifications ORDER BY created_at DESC');
  const pendingRows = await db.getAllAsync('SELECT * FROM pending_ops ORDER BY created_at ASC');

  return {
    cases: caseRows.map(mapCaseRow),
    payments: paymentRows.map((p) => ({
      id: p.id,
      customerId: p.customer_id,
      date: p.date,
      description: p.description,
      amount: Number(p.amount),
      status: p.status,
      mode: p.mode,
      ref: p.ref,
    })),
    visits: visitRows.map((v) => ({
      id: v.id,
      customerId: v.customer_id,
      agentId: v.agent_id,
      visitType: v.visit_type,
      latitude: v.latitude,
      longitude: v.longitude,
      locationStatus: v.location_status,
      note: v.note,
      sentiment: v.sentiment,
      createdAt: v.created_at,
    })),
    promises: promiseRows.map((p) => ({
      id: p.id,
      customerId: p.customer_id,
      agentId: p.agent_id,
      promisedDate: p.promised_date,
      amount: Number(p.amount),
      status: p.status,
      disputeFlag: Boolean(p.dispute_flag),
      disputeReason: p.dispute_reason,
      createdAt: p.created_at,
    })),
    notifications: notifRows.map((n) => ({
      id: n.id,
      customerId: n.customer_id,
      actorId: n.actor_id,
      channel: n.channel,
      recipientPhone: n.recipient_phone,
      message: n.message,
      templateType: n.template_type,
      status: n.status,
      createdAt: n.created_at,
    })),
    pendingOps: pendingRows.map((op) => ({
      id: op.id,
      opType: op.op_type,
      caseId: op.case_id,
      payload: JSON.parse(op.payload_json),
      createdAt: op.created_at,
    })),
  };
}

export async function upsertLocalCase(c) {
  const now = new Date().toISOString();
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    const idx = store.cases.findIndex((x) => x.id === c.id);
    const nextItem = { ...c, updatedAt: now };
    if (idx >= 0) store.cases[idx] = nextItem;
    else store.cases.push(nextItem);
    await writeWebStore(store);
    return nextItem;
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO cases (
      id, name, phone, address, pincode, city, state,
      loan_account, loan_type, sanctioned, interest_rate,
      emi, outstanding, next_due, status, dpd, missed_emi,
      broken_promises, agent_id, has_dispute, completed_at,
      certificate_id, certificate_issued_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    c.id,
    c.name,
    c.phone,
    c.address,
    c.pincode,
    c.city,
    c.state,
    c.loanAccount,
    c.loanType,
    Number(c.sanctioned || 0),
    Number(c.interestRate || 0),
    Number(c.emi || 0),
    Number(c.outstanding || 0),
    c.nextDue,
    c.status,
    Number(c.dpd || 0),
    Number(c.missedEmi || 0),
    Number(c.brokenPromises || 0),
    c.agentId,
    c.hasDispute ? 1 : 0,
    c.completedAt || null,
    c.certificateId || null,
    c.certificateIssuedAt || null,
    now
  );
  return { ...c, updatedAt: now };
}

export async function insertLocalPayment(payment, newOutstanding, newStatus) {
  const now = new Date().toISOString();
  const isNowCompleted = newStatus === 'Completed' || newStatus === 'Closed';
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    store.payments.push(payment);
    const idx = store.cases.findIndex((c) => c.id === payment.customerId);
    if (idx >= 0) {
      store.cases[idx] = {
        ...store.cases[idx],
        outstanding: newOutstanding,
        status: newStatus,
        completedAt: isNowCompleted ? store.cases[idx].completedAt || now : store.cases[idx].completedAt || null,
        updatedAt: now,
      };
    }
    await writeWebStore(store);
    return;
  }

  await db.runAsync(
    `INSERT INTO payments (id, customer_id, date, description, amount, status, mode, ref)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    payment.id,
    payment.customerId,
    payment.date,
    payment.description,
    Number(payment.amount),
    payment.status,
    payment.mode || '',
    payment.ref || ''
  );
  await db.runAsync(
    `UPDATE cases SET outstanding = ?, status = ?, completed_at = COALESCE(completed_at, ?), updated_at = ? WHERE id = ?`,
    newOutstanding,
    newStatus,
    isNowCompleted ? now : null,
    now,
    payment.customerId
  );
}

export async function markLocalCertificateIssued(caseId, certificateId, issuedAt) {
  const now = new Date().toISOString();
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    const idx = store.cases.findIndex((c) => c.id === caseId);
    if (idx >= 0) {
      store.cases[idx] = {
        ...store.cases[idx],
        completedAt: store.cases[idx].completedAt || issuedAt,
        certificateId,
        certificateIssuedAt: issuedAt,
        updatedAt: now,
      };
      await writeWebStore(store);
    }
    return;
  }

  await db.runAsync(
    `UPDATE cases
     SET completed_at = COALESCE(completed_at, ?),
         certificate_id = ?,
         certificate_issued_at = ?,
         updated_at = ?
     WHERE id = ?`,
    issuedAt,
    certificateId,
    issuedAt,
    now,
    caseId
  );
}

export async function insertLocalVisit(visit) {
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    store.visits.unshift(visit);
    await writeWebStore(store);
    return;
  }
  await db.runAsync(
    `INSERT INTO visits (id, customer_id, agent_id, visit_type, latitude, longitude, location_status, note, sentiment, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    visit.id,
    visit.customerId,
    visit.agentId,
    visit.visitType,
    visit.latitude ?? null,
    visit.longitude ?? null,
    visit.locationStatus,
    visit.note,
    visit.sentiment,
    visit.createdAt
  );
}

export async function insertLocalPromise(promise) {
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    store.promises.unshift(promise);
    if (promise.disputeFlag) {
      const idx = store.cases.findIndex((c) => c.id === promise.customerId);
      if (idx >= 0) store.cases[idx].hasDispute = true;
    }
    await writeWebStore(store);
    return;
  }
  await db.runAsync(
    `INSERT INTO promises (id, customer_id, agent_id, promised_date, amount, status, dispute_flag, dispute_reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    promise.id,
    promise.customerId,
    promise.agentId,
    promise.promisedDate,
    Number(promise.amount),
    promise.status,
    promise.disputeFlag ? 1 : 0,
    promise.disputeReason || '',
    promise.createdAt
  );
  if (promise.disputeFlag) {
    await db.runAsync(`UPDATE cases SET has_dispute = 1 WHERE id = ?`, promise.customerId);
  }
}

export async function insertLocalNotification(notif) {
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    store.notifications.unshift(notif);
    await writeWebStore(store);
    return;
  }
  await db.runAsync(
    `INSERT INTO notifications (id, customer_id, actor_id, channel, recipient_phone, message, template_type, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    notif.id,
    notif.customerId,
    notif.actorId,
    notif.channel,
    notif.recipientPhone,
    notif.message,
    notif.templateType,
    notif.status,
    notif.createdAt
  );
}

export async function enqueuePendingOp(op) {
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    store.pendingOps.push(op);
    await writeWebStore(store);
    return;
  }
  await db.runAsync(
    `INSERT INTO pending_ops (id, op_type, case_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?)`,
    op.id,
    op.opType,
    op.caseId,
    JSON.stringify(op.payload),
    op.createdAt
  );
}

export async function removePendingOp(opId) {
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    store.pendingOps = store.pendingOps.filter((o) => o.id !== opId);
    await writeWebStore(store);
    return;
  }
  await db.runAsync(`DELETE FROM pending_ops WHERE id = ?`, opId);
}

export async function replaceCasesFromServer(serverCases) {
  const db = await getDb();
  if (!db) {
    const store = await readWebStore();
    store.cases = serverCases;
    await writeWebStore(store);
    return;
  }
  for (const c of serverCases) {
    await upsertLocalCase(c);
  }
}
