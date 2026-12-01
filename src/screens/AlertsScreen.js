import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Badge from '../components/Badge';
import { useData } from '../context/DataContext';
import { dueCountdownLabel, formatShortTime, maskPhone, rupees } from '../lib/format';
import { buildPreDueMessage, isWithinPermittedHours } from '../lib/whatsapp';
import { colors, shadowCard } from '../theme';

const TABS = ['Due ≤ 2d', 'Overdue', 'Sent Log'];

export default function AlertsScreen({ navigation }) {
  const { customers, notifications, sendWhatsAppAlert } = useData();
  const [tab, setTab] = useState('Due ≤ 2d');
  const [showGuide, setShowGuide] = useState(false);

  const permittedNow = isWithinPermittedHours();

  const dueSoonList = useMemo(
    () =>
      customers
        .filter((c) => c.dueSoon)
        .sort((a, b) => (a.daysUntilDue ?? 99) - (b.daysUntilDue ?? 99)),
    [customers]
  );

  const overdueList = useMemo(
    () =>
      customers
        .filter((c) => c.status === 'Overdue')
        .sort((a, b) => b.score - a.score || b.dpd - a.dpd),
    [customers]
  );

  const handleSend = async (customer, mode) => {
    const proceed = async () => {
      try {
        const msg = buildPreDueMessage(customer, customer.daysUntilDue);
        const res = await sendWhatsAppAlert(customer, msg, mode);
        Alert.alert('WhatsApp Alert Logged', `Status: ${res.status}`);
      } catch (e) {
        Alert.alert('Error', e.message);
      }
    };

    if (!permittedNow) {
      Alert.alert(
        'Outside Permitted Hours (8 AM – 7 PM)',
        'Compliance rules block automated outreach at this hour. Log a test/preview entry anyway?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Log Test Only', onPress: () => proceed() },
        ]
      );
      return;
    }

    await proceed();
  };

  const activeList = tab === 'Due ≤ 2d' ? dueSoonList : overdueList;

  return (
    <View style={styles.wrap}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.navy }}>
        <View style={styles.top}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>WhatsApp Recovery Alerts</Text>
              <Text style={styles.sub}>Automatic 2-day pre-due EMI reminders</Text>
            </View>
            <Badge
              small
              label={permittedNow ? 'Window Open (8a-7p)' : 'Quiet Hours'}
              color={permittedNow ? colors.active : colors.pending}
              bg={permittedNow ? colors.activeSoft : colors.pendingSoft}
            />
          </View>

          <View style={styles.tabs}>
            {TABS.map((t) => {
              const count =
                t === 'Due ≤ 2d'
                  ? dueSoonList.length
                  : t === 'Overdue'
                  ? overdueList.length
                  : notifications.length;
              return (
                <Pressable
                  key={t}
                  onPress={() => setTab(t)}
                  style={[styles.tab, tab === t && styles.tabOn]}
                >
                  <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
                    {t} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
        <Pressable
          style={[styles.guideCard, shadowCard]}
          onPress={() => setShowGuide((v) => !v)}
        >
          <View style={styles.guideHead}>
            <Ionicons name="information-circle-outline" size={20} color={colors.navy} />
            <Text style={styles.guideTitle}>How to integrate live WhatsApp 2-day alerts</Text>
            <Ionicons
              name={showGuide ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={colors.muted}
            />
          </View>
          {showGuide ? (
            <View style={styles.guideBody}>
              <Text style={styles.guideStep}>
                1. Instant Deep Link (Ready now): Tapping &ldquo;Open WhatsApp&rdquo; opens wa.me/91... with the pre-filled EMI reminder and logs it on this device. Zero API keys needed.
              </Text>
              <Text style={styles.guideStep}>
                2. Automated Cloud API (Production/Sandbox): Create a Meta Developer app, enable WhatsApp Business Cloud API, and approve a utility template (e.g. loan_emi_due_2d).
              </Text>
              <Text style={styles.guideStep}>
                3. Set env vars WHATSAPP_TOKEN and WHATSAPP_PHONE_ID on the Python backend (`backend/whatsapp_service.py`), then schedule a daily 09:00 AM cron calling `GET /alerts/whatsapp-due` & `POST /alerts/whatsapp-send`.
              </Text>
            </View>
          ) : null}
        </Pressable>

        {tab === 'Sent Log' ? (
          notifications.length === 0 ? (
            <Text style={styles.empty}>No WhatsApp reminders logged yet.</Text>
          ) : (
            notifications.map((n) => (
              <View key={n.id} style={[styles.card, shadowCard]}>
                <View style={styles.cardTop}>
                  <Text style={styles.name}>{n.customerId} · {maskPhone(n.recipientPhone)}</Text>
                  <Badge small label={n.templateType} color={colors.whatsapp} bg={colors.whatsappSoft} />
                </View>
                <Text style={styles.msgPreview}>{n.message}</Text>
                <Text style={styles.logMeta}>
                  {n.status} · {formatShortTime(n.createdAt)}
                </Text>
              </View>
            ))
          )
        ) : activeList.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="checkmark-circle-outline" size={34} color={colors.active} />
            <Text style={styles.empty}>
              {tab === 'Due ≤ 2d'
                ? 'No loans due within the next 2 days.'
                : 'No overdue cases pending.'}
            </Text>
          </View>
        ) : (
          activeList.map((c) => {
            const msg = buildPreDueMessage(c, c.daysUntilDue);
            return (
              <View key={c.id} style={[styles.card, shadowCard]}>
                <View style={styles.cardTop}>
                  <Pressable onPress={() => navigation.navigate('CustomerDetail', { id: c.id })} style={{ flex: 1 }}>
                    <Text style={styles.name}>{c.name}</Text>
                    <Text style={styles.meta}>
                      {c.loanAccount} · EMI {rupees(c.emi)} · {maskPhone(c.phone)}
                    </Text>
                  </Pressable>
                  <Badge
                    small
                    label={dueCountdownLabel(c.daysUntilDue, c.status)}
                    color={c.dueSoon ? colors.whatsapp : colors.overdue}
                    bg={c.dueSoon ? colors.whatsappSoft : colors.overdueSoft}
                  />
                </View>

                <View style={styles.previewBox}>
                  <Text style={styles.msgPreview}>{msg}</Text>
                </View>

                <View style={styles.btnRow}>
                  <Pressable
                    style={styles.waBtn}
                    onPress={() => handleSend(c, 'deep_link')}
                  >
                    <Ionicons name="logo-whatsapp" size={16} color="#fff" />
                    <Text style={styles.waBtnText}>Open WhatsApp</Text>
                  </Pressable>
                  <Pressable
                    style={styles.simBtn}
                    onPress={() => handleSend(c, 'cloud_api')}
                  >
                    <Ionicons name="cloud-upload-outline" size={16} color={colors.navy} />
                    <Text style={styles.simBtnText}>Test Cloud API</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  top: { backgroundColor: colors.navy, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  sub: { color: '#CBD5E1', marginTop: 2, fontSize: 12 },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: '#1B3F66', alignItems: 'center' },
  tabOn: { backgroundColor: colors.gold },
  tabText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  tabTextOn: { color: colors.navy },
  guideCard: {
    backgroundColor: colors.goldSoft,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEDB9B',
  },
  guideHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  guideTitle: { flex: 1, fontWeight: '800', color: colors.navy, fontSize: 13 },
  guideBody: { marginTop: 10, gap: 8 },
  guideStep: { color: colors.text, fontSize: 12, lineHeight: 18 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  name: { fontWeight: '800', color: colors.text, fontSize: 15 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  previewBox: {
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderLeftWidth: 3,
    borderLeftColor: colors.whatsapp,
  },
  msgPreview: { color: colors.text, fontSize: 12, lineHeight: 18 },
  logMeta: { color: colors.muted, fontSize: 11, marginTop: 8, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  waBtn: {
    flex: 1,
    backgroundColor: colors.whatsapp,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  waBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  simBtn: {
    flex: 1,
    backgroundColor: colors.chip,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  simBtnText: { color: colors.navy, fontWeight: '700', fontSize: 13 },
  emptyBox: { alignItems: 'center', marginTop: 40, gap: 8 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 16 },
});
