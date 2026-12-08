import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Badge from '../components/Badge';
import { useData } from '../context/DataContext';
import { dueCountdownLabel, formatShortTime, maskPhone, rupees } from '../lib/format';
import {
  buildCompletionCertificateText,
  calculateCertificateDueInterest,
  generateCertificateId,
  getCertificateDaysDue,
} from '../lib/certificate';
import { buildPreDueMessage } from '../lib/whatsapp';
import { colors, levelBg, levelColor, shadowCard, statusBg, statusColor } from '../theme';

const SENTIMENTS = ['positive', 'neutral', 'negative'];

export default function CustomerDetailScreen({ route, navigation }) {
  const {
    customers,
    visits,
    promises,
    notifications,
    recordVisit,
    recordPromise,
    sendWhatsAppAlert,
    toggleCaseCompleted,
    issueCompletionCertificate,
  } = useData();
  const customer = customers.find((c) => c.id === route.params.id);

  const [visitNote, setVisitNote] = useState('');
  const [visitType, setVisitType] = useState('Field Visit');
  const [sentiment, setSentiment] = useState('neutral');
  const [checkingIn, setCheckingIn] = useState(false);

  const [promisedDate, setPromisedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [promisedAmount, setPromisedAmount] = useState(customer ? String(customer.emi) : '');
  const [disputeFlag, setDisputeFlag] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');

  if (!customer) return <Text style={{ padding: 20 }}>Customer not found.</Text>;

  const caseVisits = visits.filter((v) => v.customerId === customer.id);
  const casePromises = promises.filter((p) => p.customerId === customer.id);
  const caseNotifs = notifications.filter((n) => n.customerId === customer.id);

  const channelLabel =
    customer.channel === 'completed'
      ? 'Case Completed'
      : customer.channel === 'field_visit'
      ? 'Recommended: Field Visit'
      : customer.channel === 'manager_review'
      ? 'Escalated: Manager Review'
      : 'Recommended: Digital WhatsApp Nudge';

  const handleCheckIn = async () => {
    if (!visitNote.trim()) {
      Alert.alert('Note required', 'Please enter a short borrower note or call outcome.');
      return;
    }
    setCheckingIn(true);
    let latitude = null;
    let longitude = null;
    let locationStatus = 'Unavailable';

    try {
      if (visitType === 'Field Visit') {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          latitude = Number(pos.coords.latitude.toFixed(5));
          longitude = Number(pos.coords.longitude.toFixed(5));
          locationStatus = `GPS ${latitude}, ${longitude}`;
        } else {
          locationStatus = 'Location unavailable (permission denied)';
        }
      } else {
        locationStatus = 'Phone Call (no GPS required)';
      }
    } catch {
      locationStatus = 'Location unavailable';
    }

    await recordVisit(customer.id, {
      visitType,
      latitude,
      longitude,
      locationStatus,
      note: visitNote,
      sentiment,
    });
    setVisitNote('');
    setCheckingIn(false);
    Alert.alert('Visit Logged', locationStatus);
  };

  const handlePromise = async () => {
    if (!promisedDate.trim()) return;
    await recordPromise(customer.id, {
      promisedDate,
      amount: Number(promisedAmount || 0),
      disputeFlag,
      disputeReason,
    });
    setDisputeFlag(false);
    setDisputeReason('');
    Alert.alert(disputeFlag ? 'Dispute Flagged' : 'Promise Saved', 'Saved to case timeline.');
  };

  const handleWhatsApp = async () => {
    const msg = buildPreDueMessage(customer, customer.daysUntilDue);
    const res = await sendWhatsAppAlert(customer, msg, 'deep_link');
    Alert.alert('WhatsApp Reminder', res.status);
  };

  const handleToggleCompleted = () => {
    const label = customer.completed ? 'Reopen Case?' : 'Mark Case Completed?';
    const desc = customer.completed
      ? 'This will reopen the loan case as Active.'
      : 'This marks the case Completed, sets balance to Rs. 0, and updates Dashboard stats.';
    Alert.alert(label, desc, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: customer.completed ? 'Reopen' : 'Mark Completed',
        onPress: async () => {
          await toggleCaseCompleted(customer.id);
        },
      },
    ]);
  };

  const certDaysDue = getCertificateDaysDue(customer);
  const certInterest = customer.completed
    ? calculateCertificateDueInterest({
        principal: customer.sanctioned,
        annualRate: customer.interestRate,
        daysDue: certDaysDue,
      })
    : null;
  const certIssued = Boolean(customer.certificateIssuedAt);

  const handleSendCertificateWhatsApp = async () => {
    try {
      let certId = generateCertificateId(customer);
      let issuedAt = customer.certificateIssuedAt;
      if (!certIssued) {
        const issued = await issueCompletionCertificate(customer.id);
        certId = issued.certificateId;
        issuedAt = issued.issuedAt;
      }
      const msg = buildCompletionCertificateText(customer, {
        daysDue: certIssued ? certDaysDue : 0,
        annualRate: customer.interestRate,
        certificateId: certId,
        issuedAt,
      });
      const res = await sendWhatsAppAlert(customer, msg, 'deep_link', 'completion_certificate');
      Alert.alert('Loan Completion Certificate', res.status);
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  const rows = [
    ['Phone', maskPhone(customer.phone)],
    ['Address', `${customer.address} (${customer.pincode})`],
    ['Loan account', customer.loanAccount],
    ['Loan type', `${customer.loanType} loan`],
    ['Sanctioned', rupees(customer.sanctioned)],
    ['Interest', `${customer.interestRate}% p.a.`],
    ['Monthly EMI', rupees(customer.emi)],
    ['Outstanding', rupees(customer.outstanding)],
    ['Next due', `${customer.nextDue} (${dueCountdownLabel(customer.daysUntilDue, customer.status)})`],
    ['DPD / Missed', `${customer.dpd} days · ${customer.missedEmi} missed EMIs`],
  ];

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      <View style={[styles.heroCard, shadowCard]}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{customer.name}</Text>
            <Text style={styles.sub}>
              {customer.id} · Agent {customer.agentId}
            </Text>
          </View>
          <Badge label={customer.status} color={statusColor(customer.status)} bg={statusBg(customer.status)} />
        </View>

        <View style={styles.scoreRow}>
          <Badge
            label={`Priority ${customer.score} · ${customer.level.toUpperCase()}`}
            color={levelColor(customer.level)}
            bg={levelBg(customer.level)}
          />
          <Text style={styles.channel}>{channelLabel}</Text>
        </View>

        {customer.reasons?.length ? (
          <View style={styles.reasonsBox}>
            {customer.reasons.map((r) => (
              <Text key={r} style={styles.reason}>
                • {r}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.actionRow}>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: colors.navy }]}
            onPress={() => navigation.navigate('CaseForm', { id: customer.id })}
          >
            <Ionicons name="create-outline" size={16} color="#fff" />
            <Text style={styles.actionText}>Edit Case</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: colors.whatsapp }]}
            onPress={handleWhatsApp}
          >
            <Ionicons name="logo-whatsapp" size={16} color="#fff" />
            <Text style={styles.actionText}>WhatsApp</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: colors.gold }]}
            onPress={() => navigation.navigate('Payments', { id: customer.id })}
          >
            <Ionicons name="card-outline" size={16} color={colors.navy} />
            <Text style={[styles.actionText, { color: colors.navy }]}>Payments</Text>
          </Pressable>
        </View>

        <Pressable
          style={[styles.completeBtn, customer.completed && styles.reopenBtn]}
          onPress={handleToggleCompleted}
        >
          <Ionicons
            name={customer.completed ? 'refresh-outline' : 'checkmark-done-circle-outline'}
            size={18}
            color={customer.completed ? colors.navy : '#fff'}
          />
          <Text style={[styles.completeText, customer.completed && { color: colors.navy }]}>
            {customer.completed ? 'Reopen Case' : 'Mark Case Completed'}
          </Text>
        </Pressable>
      </View>

      {customer.completed ? (
        <View style={[styles.certCard, shadowCard]}>
          <View style={styles.certTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.certTitle}>Loan Completion Certificate (NOC)</Text>
              <Text style={styles.certSub}>
                {certIssued
                  ? `Issued (${customer.certificateId}) · ${customer.certificateIssuedAt.slice(0, 10)}`
                  : `Certificate Due · ${certDaysDue} day(s) since completion`}
              </Text>
            </View>
            <Badge
              small
              label={certIssued ? 'Issued' : 'Cert Due'}
              color={certIssued ? '#0F766E' : colors.pending}
              bg={certIssued ? '#CCFBF1' : colors.pendingSoft}
            />
          </View>

          {certInterest ? (
            <View style={styles.certMetrics}>
              <Text style={styles.certMetricText}>
                Interest Rate: <Text style={styles.certBold}>{certInterest.annualRate}% p.a.</Text> ({certInterest.dailyRate}%/day)
              </Text>
              <Text style={styles.certMetricText}>
                Certificate-Due Interest ({certDaysDue}d):{' '}
                <Text style={styles.certBold}>{rupees(certInterest.accruedInterest)}</Text>
              </Text>
            </View>
          ) : null}

          <View style={styles.certActions}>
            <Pressable
              style={styles.certBtn}
              onPress={() => navigation.navigate('CompletionCertificate', { id: customer.id })}
            >
              <Ionicons name="ribbon-outline" size={16} color="#fff" />
              <Text style={styles.certBtnText}>
                {certIssued ? 'View Certificate' : 'Generate Certificate'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.certWaBtn}
              onPress={handleSendCertificateWhatsApp}
            >
              <Ionicons name="logo-whatsapp" size={16} color="#fff" />
              <Text style={styles.certBtnText}>Send WhatsApp</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={[styles.card, shadowCard]}>
        <Text style={styles.cardTitle}>Loan Summary</Text>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.row}>
            <Text style={styles.k}>{k}</Text>
            <Text style={styles.v}>{v}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.card, shadowCard]}>
        <Text style={styles.cardTitle}>Log Visit / Call & GPS Check-In</Text>
        <View style={styles.chipsRow}>
          {['Field Visit', 'Phone Call'].map((vt) => (
            <Pressable
              key={vt}
              onPress={() => setVisitType(vt)}
              style={[styles.chip, visitType === vt && styles.chipOn]}
            >
              <Text style={[styles.chipText, visitType === vt && styles.chipTextOn]}>{vt}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={visitNote}
          onChangeText={setVisitNote}
          placeholder="Borrower response, visit outcome, or note..."
          placeholderTextColor={colors.muted}
          multiline
          style={styles.textArea}
        />

        <Text style={styles.miniLabel}>Borrower Sentiment</Text>
        <View style={styles.chipsRow}>
          {SENTIMENTS.map((s) => (
            <Pressable
              key={s}
              onPress={() => setSentiment(s)}
              style={[styles.chip, sentiment === s && styles.chipOn]}
            >
              <Text style={[styles.chipText, sentiment === s && styles.chipTextOn]}>{s}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.primaryBtn} onPress={handleCheckIn} disabled={checkingIn}>
          <Ionicons name="location-outline" size={18} color="#fff" />
          <Text style={styles.primaryBtnText}>
            {checkingIn ? 'Capturing GPS...' : `Check In & Save ${visitType}`}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, shadowCard]}>
        <Text style={styles.cardTitle}>Promise-to-Pay / Dispute</Text>
        <View style={styles.row2}>
          <TextInput
            value={promisedDate}
            onChangeText={setPromisedDate}
            placeholder="YYYY-MM-DD"
            style={[styles.input, { flex: 1 }]}
          />
          <TextInput
            value={promisedAmount}
            onChangeText={setPromisedAmount}
            keyboardType="numeric"
            placeholder="Amount"
            style={[styles.input, { flex: 1 }]}
          />
        </View>

        <Pressable
          style={[styles.disputeToggle, disputeFlag && styles.disputeToggleOn]}
          onPress={() => setDisputeFlag((v) => !v)}
        >
          <Ionicons
            name={disputeFlag ? 'checkbox' : 'square-outline'}
            size={18}
            color={disputeFlag ? colors.overdue : colors.muted}
          />
          <Text style={styles.disputeText}>Flag borrower dispute / hardship for manager review</Text>
        </Pressable>

        {disputeFlag ? (
          <TextInput
            value={disputeReason}
            onChangeText={setDisputeReason}
            placeholder="Dispute reason (e.g. fee mismatch, hardship)..."
            style={[styles.input, { marginTop: 8 }]}
          />
        ) : null}

        <Pressable style={styles.secondaryBtn} onPress={handlePromise}>
          <Text style={styles.secondaryBtnText}>
            {disputeFlag ? 'Log Dispute & Route to Manager' : 'Save Promise-to-Pay'}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, shadowCard]}>
        <Text style={styles.cardTitle}>
          Case Timeline ({caseVisits.length + casePromises.length + caseNotifs.length})
        </Text>
        {caseVisits.map((v) => (
          <View key={v.id} style={styles.timelineItem}>
            <Text style={styles.tlHead}>
              {v.visitType} · {v.sentiment.toUpperCase()} · {v.locationStatus}
            </Text>
            <Text style={styles.tlBody}>{v.note}</Text>
            <Text style={styles.tlTime}>{formatShortTime(v.createdAt)}</Text>
          </View>
        ))}
        {casePromises.map((p) => (
          <View key={p.id} style={styles.timelineItem}>
            <Text style={styles.tlHead}>
              {p.disputeFlag ? 'DISPUTE FLAGGED' : 'Promise-to-Pay'} · {rupees(p.amount)} by {p.promisedDate}
            </Text>
            {p.disputeReason ? <Text style={styles.tlBody}>{p.disputeReason}</Text> : null}
            <Text style={styles.tlTime}>{formatShortTime(p.createdAt)}</Text>
          </View>
        ))}
        {caseNotifs.map((n) => (
          <View key={n.id} style={styles.timelineItem}>
            <Text style={styles.tlHead}>WhatsApp · {n.status}</Text>
            <Text style={styles.tlBody}>{n.message}</Text>
            <Text style={styles.tlTime}>{formatShortTime(n.createdAt)}</Text>
          </View>
        ))}
        {caseVisits.length + casePromises.length + caseNotifs.length === 0 ? (
          <Text style={styles.emptyTl}>No visits, promises, or WhatsApp reminders logged yet.</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  heroCard: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 12 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  name: { fontSize: 22, fontWeight: '800', color: colors.navy },
  sub: { color: colors.muted, marginTop: 2, fontSize: 12 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  channel: { color: colors.navyMid, fontWeight: '700', fontSize: 12 },
  reasonsBox: { backgroundColor: colors.bg, borderRadius: 10, padding: 10, marginTop: 10 },
  reason: { color: colors.text, fontSize: 12, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  actionBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  completeBtn: {
    marginTop: 10,
    borderRadius: 10,
    paddingVertical: 10,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  reopenBtn: {
    backgroundColor: colors.chip,
  },
  completeText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  certCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: colors.gold,
  },
  certTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  certTitle: { fontSize: 15, fontWeight: '800', color: colors.navy },
  certSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  certMetrics: {
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    gap: 3,
  },
  certMetricText: { color: colors.text, fontSize: 12 },
  certBold: { fontWeight: '800', color: colors.navy },
  certActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  certBtn: {
    flex: 1,
    backgroundColor: colors.navy,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  certWaBtn: {
    flex: 1,
    backgroundColor: colors.whatsapp,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  certBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.navy, marginBottom: 8 },
  row: {
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  k: { color: colors.muted, fontSize: 13 },
  v: { color: colors.text, fontWeight: '600', fontSize: 13, flexShrink: 1, textAlign: 'right' },
  chipsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.chip },
  chipOn: { backgroundColor: colors.navy },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.navyMid },
  chipTextOn: { color: '#fff' },
  textArea: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    minHeight: 70,
    textAlignVertical: 'top',
    backgroundColor: '#F8FAFC',
    color: colors.text,
  },
  miniLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 10 },
  primaryBtn: {
    backgroundColor: colors.navy,
    borderRadius: 10,
    padding: 13,
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  row2: { flexDirection: 'row', gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#F8FAFC',
    color: colors.text,
  },
  disputeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    padding: 8,
    borderRadius: 8,
    backgroundColor: colors.bg,
  },
  disputeToggleOn: { backgroundColor: colors.overdueSoft },
  disputeText: { color: colors.text, fontSize: 12, fontWeight: '600', flex: 1 },
  secondaryBtn: {
    backgroundColor: colors.chip,
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: colors.navy, fontWeight: '700', fontSize: 14 },
  timelineItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tlHead: { fontWeight: '700', color: colors.navy, fontSize: 12 },
  tlBody: { color: colors.text, fontSize: 13, marginTop: 3 },
  tlTime: { color: colors.muted, fontSize: 11, marginTop: 3 },
  emptyTl: { color: colors.muted, fontSize: 13 },
});
