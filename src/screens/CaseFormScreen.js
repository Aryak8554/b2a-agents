import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Badge from '../components/Badge';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import agents from '../data/agents.json';
import { riskScore } from '../lib/score';
import { colors, levelBg, levelColor, shadowCard } from '../theme';

const LOAN_TYPES = ['Personal', 'Home', 'Vehicle', 'Business', 'Education'];
const STATUS_LIST = ['Active', 'Pending', 'Overdue', 'Completed'];

function offsetDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function CaseFormScreen({ route, navigation }) {
  const { session } = useAuth();
  const { customers, addCase, updateCase } = useData();
  const editId = route.params?.id;
  const existing = editId ? customers.find((c) => c.id === editId) : null;
  const isEdit = Boolean(existing);

  const [name, setName] = useState(existing?.name || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [address, setAddress] = useState(existing?.address || 'Pune, Maharashtra');
  const [city, setCity] = useState(existing?.city || 'Pune');
  const [stateName, setStateName] = useState(existing?.state || 'Maharashtra');
  const [pincode, setPincode] = useState(existing?.pincode || '411001');
  const [loanAccount, setLoanAccount] = useState(
    existing?.loanAccount || `LN-2026-${String(customers.length + 11).padStart(3, '0')}`
  );
  const [loanType, setLoanType] = useState(existing?.loanType || 'Personal');
  const [sanctioned, setSanctioned] = useState(String(existing?.sanctioned || 250000));
  const [interestRate, setInterestRate] = useState(String(existing?.interestRate || 11.5));
  const [emi, setEmi] = useState(String(existing?.emi || 6500));
  const [outstanding, setOutstanding] = useState(String(existing?.outstanding || 180000));
  const [nextDue, setNextDue] = useState(existing?.nextDue || offsetDate(2));
  const [status, setStatus] = useState(existing?.status || 'Active');
  const [dpd, setDpd] = useState(String(existing?.dpd ?? 0));
  const [missedEmi, setMissedEmi] = useState(String(existing?.missedEmi ?? 0));
  const [brokenPromises, setBrokenPromises] = useState(String(existing?.brokenPromises ?? 0));
  const [agentId, setAgentId] = useState(existing?.agentId || session?.agentId || 'AG-1001');
  const [saving, setSaving] = useState(false);

  const liveRisk = useMemo(
    () => riskScore(Number(dpd || 0), Number(missedEmi || 0), Number(brokenPromises || 0), status),
    [dpd, missedEmi, brokenPromises, status]
  );

  const handleSelectStatus = (nextStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'Completed') {
      setDpd('0');
      setMissedEmi('0');
      setBrokenPromises('0');
      setOutstanding('0');
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !phone.trim() || !loanAccount.trim() || !nextDue.trim()) {
      Alert.alert('Missing fields', 'Borrower name, phone, loan account, and next due date are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name,
        phone,
        address,
        city,
        state: stateName,
        pincode,
        loanAccount,
        loanType,
        sanctioned: Number(sanctioned || 0),
        interestRate: Number(interestRate || 0),
        emi: Number(emi || 0),
        outstanding: Number(outstanding || 0),
        nextDue,
        status,
        dpd: Number(dpd || 0),
        missedEmi: Number(missedEmi || 0),
        brokenPromises: Number(brokenPromises || 0),
        agentId,
      };
      if (isEdit) {
        await updateCase(existing.id, payload);
      } else {
        await addCase(payload);
      }
      navigation.goBack();
    } catch (e) {
      Alert.alert('Could not save case', e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.previewCard, shadowCard]}>
          <View style={styles.previewTop}>
            <View>
              <Text style={styles.previewTitle}>
                {isEdit ? `Editing ${existing.id}` : 'New Loan Case'}
              </Text>
              <Text style={styles.previewSub}>Priority recalculates automatically on save</Text>
            </View>
            <Badge
              label={`Score ${liveRisk.score} · ${liveRisk.level.toUpperCase()}`}
              color={levelColor(liveRisk.level)}
              bg={levelBg(liveRisk.level)}
            />
          </View>
          {liveRisk.reasons.length > 0 ? (
            <Text style={styles.previewReasons}>{liveRisk.reasons.join(' · ')}</Text>
          ) : null}
        </View>

        <Section title="Borrower Details">
          <Field label="Full Name *" value={name} onChangeText={setName} placeholder="e.g. Rohan Deshmukh" />
          <Field label="Phone *" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="10-digit mobile" />
          <Field label="Address" value={address} onChangeText={setAddress} />
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Field label="City" value={city} onChangeText={setCity} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Pincode" value={pincode} onChangeText={setPincode} keyboardType="numeric" />
            </View>
          </View>
          <Field label="State" value={stateName} onChangeText={setStateName} />
        </Section>

        <Section title="Loan & Schedule">
          <Field label="Loan Account #" value={loanAccount} onChangeText={setLoanAccount} autoCapitalize="characters" />

          <Text style={styles.label}>Loan Type</Text>
          <View style={styles.chipsRow}>
            {LOAN_TYPES.map((t) => (
              <Pressable
                key={t}
                onPress={() => setLoanType(t)}
                style={[styles.chip, loanType === t && styles.chipOn]}
              >
                <Text style={[styles.chipText, loanType === t && styles.chipTextOn]}>{t}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Field label="Sanctioned (Rs.)" value={sanctioned} onChangeText={setSanctioned} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Interest (%)" value={interestRate} onChangeText={setInterestRate} keyboardType="numeric" />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Field label="Monthly EMI (Rs.)" value={emi} onChangeText={setEmi} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Outstanding (Rs.)" value={outstanding} onChangeText={setOutstanding} keyboardType="numeric" />
            </View>
          </View>

          <Field label="Next Due Date (YYYY-MM-DD) *" value={nextDue} onChangeText={setNextDue} placeholder="2026-12-03" />
          <View style={styles.dueQuickRow}>
            <Pressable style={styles.dueQuick} onPress={() => setNextDue(offsetDate(1))}>
              <Text style={styles.dueQuickText}>Tomorrow (1d)</Text>
            </Pressable>
            <Pressable style={styles.dueQuick} onPress={() => setNextDue(offsetDate(2))}>
              <Text style={styles.dueQuickText}>In 2 days (Alert)</Text>
            </Pressable>
            <Pressable style={styles.dueQuick} onPress={() => setNextDue(offsetDate(7))}>
              <Text style={styles.dueQuickText}>+7 days</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Account Status</Text>
          <View style={styles.chipsRow}>
            {STATUS_LIST.map((st) => (
              <Pressable
                key={st}
                onPress={() => handleSelectStatus(st)}
                style={[styles.chip, status === st && styles.chipOn]}
              >
                <Text style={[styles.chipText, status === st && styles.chipTextOn]}>{st}</Text>
              </Pressable>
            ))}
          </View>
          {status === 'Completed' ? (
            <Text style={styles.completedNote}>
              Marking Completed clears remaining balance, removes it from follow-up alerts, and updates Dashboard charts.
            </Text>
          ) : null}
        </Section>

        <Section title="Risk & Assignment">
          <View style={styles.row3}>
            <View style={{ flex: 1 }}>
              <Field label="DPD (Days)" value={dpd} onChangeText={setDpd} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Missed EMIs" value={missedEmi} onChangeText={setMissedEmi} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Broken PTP" value={brokenPromises} onChangeText={setBrokenPromises} keyboardType="numeric" />
            </View>
          </View>

          {session?.role === 'manager' ? (
            <>
              <Text style={styles.label}>Assigned Agent</Text>
              <View style={styles.chipsRow}>
                {agents.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setAgentId(a.id)}
                    style={[styles.chip, agentId === a.id && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, agentId === a.id && styles.chipTextOn]}>
                      {a.id} · {a.name.split(' ')[0]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
        </Section>

        <Pressable style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          <Ionicons name="checkmark-circle-outline" size={20} color="#fff" />
          <Text style={styles.saveText}>
            {saving ? 'Saving...' : isEdit ? 'Update Loan Case' : 'Create Loan Case'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }) {
  return (
    <View style={[styles.sectionCard, shadowCard]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Field({ label, ...props }) {
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} placeholderTextColor={colors.muted} {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 40 },
  previewCard: { backgroundColor: colors.navy, borderRadius: 16, padding: 14, marginBottom: 12 },
  previewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  previewTitle: { color: '#fff', fontWeight: '800', fontSize: 16 },
  previewSub: { color: '#CBD5E1', fontSize: 12, marginTop: 2 },
  previewReasons: { color: colors.gold, fontSize: 12, marginTop: 8, fontWeight: '600' },
  sectionCard: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.navy },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', marginBottom: 5, marginTop: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    color: colors.text,
    fontSize: 14,
  },
  row2: { flexDirection: 'row', gap: 10 },
  row3: { flexDirection: 'row', gap: 8 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 18, backgroundColor: colors.chip },
  chipOn: { backgroundColor: colors.navy },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.navyMid },
  chipTextOn: { color: '#fff' },
  dueQuickRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  dueQuick: {
    backgroundColor: colors.whatsappSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  dueQuickText: { color: colors.whatsapp, fontWeight: '700', fontSize: 11 },
  completedNote: {
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#CCFBF1',
    color: '#0F766E',
    fontSize: 12,
    fontWeight: '600',
  },
  saveBtn: {
    backgroundColor: colors.navy,
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  saveText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
