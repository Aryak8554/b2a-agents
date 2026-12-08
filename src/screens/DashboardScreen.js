import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Badge from '../components/Badge';
import { ColumnBarChart, StackedStatusChart } from '../components/Charts';
import { APP_CONFIG } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { dueCountdownLabel, greeting, rupeesShort } from '../lib/format';
import { colors, levelBg, levelColor, shadowCard, statusBg, statusColor } from '../theme';

export default function DashboardScreen({ navigation }) {
  const { session } = useAuth();
  const { customers, payments, dueAlerts, pendingOpsCount, syncState, syncWithBackend } = useData();

  const active = customers.filter((c) => c.status === 'Active');
  const pending = customers.filter((c) => c.status === 'Pending');
  const overdue = customers.filter((c) => c.status === 'Overdue');
  const completed = customers.filter((c) => c.completed);
  const dueSoonCount = customers.filter((c) => c.dueSoon).length;

  const outstanding = customers
    .filter((c) => !c.completed)
    .reduce((s, c) => s + c.outstanding, 0);

  const caseIds = new Set(customers.map((c) => c.id));
  const collected = payments
    .filter((p) => p.status === 'Paid' && caseIds.has(p.customerId))
    .reduce((s, p) => s + p.amount, 0);

  const completionPct =
    customers.length > 0 ? Math.round((completed.length / customers.length) * 100) : 0;

  const priorityList = [...customers]
    .filter((c) => !c.completed)
    .sort((a, b) => b.score - a.score || b.dpd - a.dpd)
    .slice(0, 5);

  const statusSegments = [
    { label: 'Active', value: active.length, color: colors.active },
    { label: 'Pending', value: pending.length, color: colors.pending },
    { label: 'Overdue', value: overdue.length, color: colors.overdue },
    { label: 'Completed', value: completed.length, color: '#0F766E' },
  ];

  const riskBars = [
    {
      label: 'High',
      value: customers.filter((c) => !c.completed && c.level === 'high').length,
      color: colors.overdue,
    },
    {
      label: 'Medium',
      value: customers.filter((c) => !c.completed && c.level === 'medium').length,
      color: colors.pending,
    },
    {
      label: 'Low',
      value: customers.filter((c) => !c.completed && c.level === 'low').length,
      color: colors.active,
    },
    {
      label: 'Done',
      value: completed.length,
      color: '#0F766E',
    },
  ];

  const handleSync = async () => {
    try {
      await syncWithBackend();
      Alert.alert('Synced', 'Device records and branch server are in sync.');
    } catch (e) {
      Alert.alert('Sync unavailable', e.message);
    }
  };

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={{ paddingBottom: 28 }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.navy }}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.hello}>
                {greeting()}, {session?.name?.split(' ')[0]}
              </Text>
              <Text style={styles.bank}>
                {APP_CONFIG.companyName} ·{' '}
                {session?.role === 'manager' ? 'Branch Manager' : `${session?.branch} Field Book`}
              </Text>
            </View>
            <Pressable style={styles.syncPill} onPress={handleSync}>
              <Ionicons
                name={pendingOpsCount > 0 ? 'cloud-offline-outline' : 'checkmark-circle-outline'}
                size={14}
                color={colors.gold}
              />
              <Text style={styles.syncText}>
                {pendingOpsCount > 0 ? `${pendingOpsCount} queued` : syncState}
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      {dueAlerts.length > 0 ? (
        <Pressable
          style={[styles.alertBanner, shadowCard]}
          onPress={() => navigation.navigate('Alerts')}
        >
          <View style={styles.alertIcon}>
            <Ionicons name="logo-whatsapp" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.alertTitle}>
              {dueSoonCount > 0
                ? `${dueSoonCount} EMI${dueSoonCount > 1 ? 's' : ''} due within 2 days`
                : `${dueAlerts.length} recovery alerts ready`}
            </Text>
            <Text style={styles.alertSub}>
              Tap to send 2-day pre-due WhatsApp recovery reminders
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.whatsapp} />
        </Pressable>
      ) : null}

      <View style={styles.grid}>
        <Stat
          icon="briefcase-outline"
          label="Active / Total"
          value={`${customers.length - completed.length} / ${customers.length}`}
          hint={`${completed.length} completed (${completionPct}%)`}
        />
        <Stat
          icon="wallet-outline"
          label="Open Balance"
          value={rupeesShort(outstanding)}
          hint="Pending recovery"
        />
        <Stat
          icon="alert-circle-outline"
          label="Overdue"
          value={String(overdue.length)}
          hint="Needs field/call"
          alert
        />
        <Stat
          icon="checkmark-done-outline"
          label="Collected"
          value={rupeesShort(collected)}
          hint="Recorded recoveries"
          accent={colors.active}
        />
      </View>

      <Text style={styles.section}>Quick actions</Text>
      <View style={styles.actionsRow}>
        <QuickAction
          icon="add-circle-outline"
          label="Add Case"
          onPress={() => navigation.navigate('CaseForm')}
        />
        <QuickAction
          icon="logo-whatsapp"
          label="2d Alerts"
          color={colors.whatsapp}
          onPress={() => navigation.navigate('Alerts')}
        />
        <QuickAction
          icon="list-outline"
          label="Priority List"
          onPress={() => navigation.navigate('Customers')}
        />
        <QuickAction
          icon="bar-chart-outline"
          label="Reports"
          onPress={() => navigation.navigate('Reports')}
        />
      </View>

      <View style={styles.chartsWrap}>
        <StackedStatusChart
          title="Case Status Breakdown"
          subtitle={`${completed.length} completed`}
          segments={statusSegments}
        />
        <ColumnBarChart
          title="Priority & Completion Graph"
          subtitle={`${customers.length} total`}
          bars={riskBars}
        />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.section}>Priority follow-up</Text>
        <Pressable onPress={() => navigation.navigate('Customers')}>
          <Text style={styles.seeAll}>View all</Text>
        </Pressable>
      </View>

      {priorityList.length === 0 ? (
        <View style={[styles.doneCard, shadowCard]}>
          <Ionicons name="checkmark-done-circle" size={28} color="#0F766E" />
          <Text style={styles.doneText}>All assigned cases are completed!</Text>
        </View>
      ) : (
        priorityList.map((c) => (
          <Pressable
            key={c.id}
            style={[styles.row, shadowCard]}
            onPress={() => navigation.navigate('CustomerDetail', { id: c.id })}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.name}>{c.name}</Text>
                <Badge
                  small
                  label={`SCORE ${c.score}`}
                  color={levelColor(c.level)}
                  bg={levelBg(c.level)}
                />
              </View>
              <Text style={styles.meta}>
                {c.loanType} · EMI {rupeesShort(c.emi)} · {dueCountdownLabel(c.daysUntilDue, c.status)}
              </Text>
            </View>
            <Badge small label={c.status} color={statusColor(c.status)} bg={statusBg(c.status)} />
          </Pressable>
        ))
      )}

      <Pressable
        style={[styles.cyberBanner, shadowCard]}
        onPress={() => navigation.navigate('Settings')}
      >
        <View style={styles.cyberIcon}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.navy} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cyberTitle}>Indian Cybersecurity Helplines</Text>
          <Text style={styles.cyberSub}>
            National Cyber Crime 1930 · RBI 14448 · CERT-In 1800-11-4949
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.navyMid} />
      </Pressable>
    </ScrollView>
  );
}

function Stat({ icon, label, value, hint, alert, accent }) {
  return (
    <View style={[styles.stat, shadowCard]}>
      <View style={styles.statTop}>
        <Text style={styles.statLabel}>{label.toUpperCase()}</Text>
        <Ionicons
          name={icon}
          size={16}
          color={alert ? colors.overdue : accent || colors.navyMid}
        />
      </View>
      <Text
        style={[
          styles.statValue,
          alert && { color: colors.overdue },
          accent && { color: accent },
        ]}
      >
        {value}
      </Text>
      <Text style={styles.statHint}>{hint}</Text>
    </View>
  );
}

function QuickAction({ icon, label, onPress, color = colors.navy }) {
  return (
    <Pressable style={[styles.quickBtn, shadowCard]} onPress={onPress}>
      <Ionicons name={icon} size={22} color={color} />
      <Text style={styles.quickLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  hero: { backgroundColor: colors.navy, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 22 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hello: { color: '#fff', fontSize: 22, fontWeight: '800' },
  bank: { color: '#CBD5E1', marginTop: 4, fontSize: 13 },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.navyMid,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#294D77',
  },
  syncText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  alertBanner: {
    marginHorizontal: 14,
    marginTop: -12,
    marginBottom: 8,
    backgroundColor: colors.whatsappSoft,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#A7E3D9',
  },
  alertIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.whatsapp,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { fontWeight: '800', color: colors.navy, fontSize: 14 },
  alertSub: { color: colors.whatsapp, fontSize: 12, marginTop: 2, fontWeight: '600' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 14,
    paddingTop: 6,
    justifyContent: 'space-between',
    rowGap: 10,
  },
  stat: {
    width: '48.5%',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
  },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  statValue: { color: colors.navy, fontSize: 20, fontWeight: '800', marginTop: 6 },
  statHint: { color: colors.muted, marginTop: 3, fontSize: 12 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: 16,
  },
  section: { marginHorizontal: 16, marginTop: 14, marginBottom: 8, fontWeight: '800', color: colors.navy, fontSize: 15 },
  seeAll: { color: colors.navyMid, fontWeight: '700', fontSize: 13, marginTop: 6 },
  actionsRow: { flexDirection: 'row', paddingHorizontal: 14, gap: 8 },
  quickBtn: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 6,
  },
  quickLabel: { fontSize: 11, fontWeight: '700', color: colors.text },
  chartsWrap: { paddingHorizontal: 14, marginTop: 14 },
  row: {
    marginHorizontal: 14,
    marginBottom: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  name: { fontWeight: '700', color: colors.text, fontSize: 15 },
  meta: { color: colors.muted, marginTop: 5, fontSize: 12 },
  doneCard: {
    marginHorizontal: 14,
    backgroundColor: '#CCFBF1',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  doneText: { color: '#0F766E', fontWeight: '700', fontSize: 14 },
  cyberBanner: {
    marginHorizontal: 14,
    marginTop: 10,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderLeftWidth: 4,
    borderLeftColor: colors.gold,
  },
  cyberIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cyberTitle: { fontWeight: '800', color: colors.navy, fontSize: 13 },
  cyberSub: { color: colors.muted, fontSize: 11, marginTop: 2 },
});
