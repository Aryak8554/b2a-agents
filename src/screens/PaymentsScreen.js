import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Badge from '../components/Badge';
import { useData } from '../context/DataContext';
import { rupees } from '../lib/format';
import { colors, shadowCard } from '../theme';

const MODES = ['UPI', 'Cash', 'Bank transfer'];

export default function PaymentsScreen({ route }) {
  const { customers, payments, recordPayment } = useData();
  const customer = customers.find((c) => c.id === route.params.id);
  const list = payments
    .filter((p) => p.customerId === customer?.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const [amount, setAmount] = useState(customer ? String(customer.emi) : '');
  const [mode, setMode] = useState('UPI');
  const [ref, setRef] = useState(`PAY-${String(list.length + 1).padStart(3, '0')}`);
  const [msg, setMsg] = useState('');

  if (!customer) return <Text style={{ padding: 20 }}>Customer not found.</Text>;

  const save = async () => {
    const num = Number(amount);
    if (!num || num <= 0) {
      Alert.alert('Invalid amount', 'Enter a valid payment amount greater than 0.');
      return;
    }
    await recordPayment(customer.id, {
      date: new Date().toISOString().slice(0, 10),
      amount: num,
      mode,
      ref,
    });
    setMsg('Payment saved & loan balance updated.');
  };

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={{ padding: 14, paddingBottom: 36 }}>
      <View style={[styles.summaryCard, shadowCard]}>
        <Text style={styles.title}>{customer.name}</Text>
        <Text style={styles.sub}>Loan {customer.loanAccount} · {customer.loanType}</Text>
        <Text style={styles.out}>Outstanding: {rupees(customer.outstanding)}</Text>
      </View>

      <View style={[styles.card, shadowCard]}>
        <Text style={styles.section}>Record a payment</Text>
        <Text style={styles.label}>Amount (Rs.)</Text>
        <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" style={styles.input} />

        <Text style={styles.label}>Payment Mode</Text>
        <View style={styles.modesRow}>
          {MODES.map((m) => (
            <Pressable
              key={m}
              onPress={() => setMode(m)}
              style={[styles.modeChip, mode === m && styles.modeChipOn]}
            >
              <Text style={[styles.modeText, mode === m && styles.modeTextOn]}>{m}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Reference / Receipt #</Text>
        <TextInput value={ref} onChangeText={setRef} style={styles.input} />
        {msg ? <Text style={styles.ok}>{msg}</Text> : null}
        <Pressable style={styles.btn} onPress={save}>
          <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
          <Text style={styles.btnText}>Save Payment & Update Balance</Text>
        </Pressable>
      </View>

      <Text style={styles.historyTitle}>Ledger ({list.length})</Text>
      {list.map((p) => (
        <View key={p.id} style={[styles.row, shadowCard]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.desc}>{p.description}</Text>
            <Text style={styles.meta}>
              {p.date} {p.mode ? '· ' + p.mode : ''} {p.ref ? '· ' + p.ref : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={styles.amt}>{rupees(p.amount)}</Text>
            <Badge
              small
              label={p.status}
              color={p.status === 'Paid' ? colors.active : p.status === 'Missed' ? colors.overdue : colors.pending}
              bg={p.status === 'Paid' ? colors.activeSoft : p.status === 'Missed' ? colors.overdueSoft : colors.pendingSoft}
            />
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  summaryCard: { backgroundColor: colors.navy, borderRadius: 16, padding: 16, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '800', color: '#fff' },
  sub: { color: '#CBD5E1', marginTop: 3, fontSize: 12 },
  out: { fontWeight: '800', marginTop: 10, color: colors.gold, fontSize: 16 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 14 },
  section: { fontWeight: '800', color: colors.navy, fontSize: 15, marginBottom: 6 },
  label: { color: colors.muted, marginTop: 10, marginBottom: 5, fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 11,
    color: colors.text,
  },
  modesRow: { flexDirection: 'row', gap: 8 },
  modeChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.chip },
  modeChipOn: { backgroundColor: colors.navy },
  modeText: { color: colors.navyMid, fontWeight: '700', fontSize: 12 },
  modeTextOn: { color: '#fff' },
  ok: { color: colors.active, marginTop: 10, fontWeight: '700', fontSize: 13 },
  btn: {
    backgroundColor: colors.navy,
    marginTop: 14,
    borderRadius: 10,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnText: { color: '#fff', fontWeight: '700' },
  historyTitle: { fontWeight: '800', color: colors.navy, marginBottom: 8, marginLeft: 4 },
  row: {
    backgroundColor: colors.card,
    padding: 13,
    borderRadius: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  desc: { fontWeight: '700', color: colors.text },
  meta: { color: colors.muted, marginTop: 4, fontSize: 12 },
  amt: { fontWeight: '800', color: colors.navy },
});
