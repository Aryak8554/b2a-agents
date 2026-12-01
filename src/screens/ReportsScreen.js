import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ColumnBarChart, HorizontalBarChart, StackedStatusChart } from '../components/Charts';
import { useData } from '../context/DataContext';
import { rupeesShort } from '../lib/format';
import { colors, shadowCard } from '../theme';

export default function ReportsScreen() {
  const { customers, payments, visits, notifications } = useData();
  const caseIds = new Set(customers.map((c) => c.id));
  const outstanding = customers
    .filter((c) => !c.completed)
    .reduce((s, c) => s + c.outstanding, 0);
  const collected = payments
    .filter((p) => p.status === 'Paid' && caseIds.has(p.customerId))
    .reduce((s, p) => s + p.amount, 0);

  const totalExposure = outstanding + collected;
  const collectionPct = totalExposure > 0 ? Math.round((collected / totalExposure) * 100) : 0;

  const statusSegments = [
    { label: 'Active', value: customers.filter((c) => c.status === 'Active').length, color: colors.active },
    { label: 'Pending', value: customers.filter((c) => c.status === 'Pending').length, color: colors.pending },
    { label: 'Overdue', value: customers.filter((c) => c.status === 'Overdue').length, color: colors.overdue },
    { label: 'Completed', value: customers.filter((c) => c.completed).length, color: '#0F766E' },
  ];

  const ageingBars = [
    {
      label: 'On Time',
      value: customers.filter((c) => !c.completed && c.dpd === 0).length,
      color: colors.active,
    },
    {
      label: '1-30 DPD',
      value: customers.filter((c) => !c.completed && c.dpd > 0 && c.dpd <= 30).length,
      color: colors.pending,
    },
    {
      label: '31-60',
      value: customers.filter((c) => !c.completed && c.dpd >= 31 && c.dpd <= 60).length,
      color: '#D97706',
    },
    {
      label: '61+ DPD',
      value: customers.filter((c) => !c.completed && c.dpd >= 61).length,
      color: colors.overdue,
    },
  ];

  const loanTypeTotals = ['Personal', 'Home', 'Vehicle', 'Business', 'Education'].map((type) => {
    const group = customers.filter((c) => c.loanType === type && !c.completed);
    const amt = group.reduce((s, c) => s + c.outstanding, 0);
    return {
      label: `${type} (${group.length})`,
      value: amt,
      displayValue: rupeesShort(amt),
      color: colors.navyMid,
    };
  });

  const rows = [
    ['Assigned cases', String(customers.length)],
    ['Active / Completed', `${customers.filter((c) => c.status === 'Active').length} / ${customers.filter((c) => c.completed).length}`],
    ['Due within 2 days', String(customers.filter((c) => c.dueSoon).length)],
    ['Overdue accounts', String(customers.filter((c) => c.status === 'Overdue').length)],
    ['High priority (60+)', String(customers.filter((c) => c.level === 'high').length)],
    ['Visits & Calls logged', String(visits.length)],
    ['WhatsApp reminders sent', String(notifications.length)],
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView style={styles.wrap} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <Text style={styles.title}>Portfolio Reports</Text>
        <Text style={styles.sub}>Live recovery metrics & visual charts</Text>

        <View style={[styles.rateCard, shadowCard]}>
          <View style={styles.rateTop}>
            <View>
              <Text style={styles.rateLabel}>COLLECTION PROGRESS</Text>
              <Text style={styles.rateVal}>{collectionPct}% recovered</Text>
            </View>
            <Text style={styles.rateAmt}>{rupeesShort(collected)}</Text>
          </View>
          <View style={styles.barBg}>
            <View style={[styles.barFill, { width: `${Math.min(100, collectionPct)}%` }]} />
          </View>
          <Text style={styles.rateHint}>
            Open balance remaining: {rupeesShort(outstanding)}
          </Text>
        </View>

        <StackedStatusChart
          title="Case Status Graph"
          subtitle={`${customers.length} cases`}
          segments={statusSegments}
        />

        <ColumnBarChart
          title="DPD Ageing Graph"
          subtitle="Open cases"
          bars={ageingBars}
        />

        <HorizontalBarChart
          title="Open Exposure by Loan Type"
          subtitle="INR balance"
          items={loanTypeTotals}
        />

        <View style={[styles.card, shadowCard]}>
          <Text style={styles.cardTitle}>Operational Metrics</Text>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.row}>
              <Text style={styles.k}>{k}</Text>
              <Text style={styles.v}>{v}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  title: { fontSize: 22, fontWeight: '800', color: colors.navy },
  sub: { color: colors.muted, marginBottom: 14, marginTop: 4, fontSize: 13 },
  rateCard: { backgroundColor: colors.navy, borderRadius: 16, padding: 16, marginBottom: 12 },
  rateTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rateLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  rateVal: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 3 },
  rateAmt: { color: colors.gold, fontSize: 18, fontWeight: '800' },
  barBg: { height: 8, backgroundColor: '#1E436E', borderRadius: 4, marginTop: 12, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.gold, borderRadius: 4 },
  rateHint: { color: '#CBD5E1', fontSize: 12, marginTop: 8 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.navy, marginBottom: 4 },
  row: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  k: { color: colors.muted, fontSize: 13 },
  v: { fontWeight: '700', color: colors.text, fontSize: 13 },
});
