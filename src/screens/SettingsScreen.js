import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CyberHelplinesCard from '../components/CyberHelplinesCard';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { checkHealth } from '../lib/api';
import { colors, shadowCard } from '../theme';

export default function SettingsScreen() {
  const { session, apiUrl, updateApiUrl, logout } = useAuth();
  const { dbStats, syncState, syncWithBackend, resetDemoData } = useData();
  const [urlInput, setUrlInput] = useState(apiUrl || '');
  const daysLeft = session?.daysLeft ?? 30;

  const handleTestAndSaveUrl = async () => {
    const saved = await updateApiUrl(urlInput);
    if (!saved) {
      Alert.alert('Offline Mode', 'Server URL cleared. App will work in offline device mode.');
      return;
    }
    try {
      const h = await checkHealth(saved);
      Alert.alert('Connected to Server', `Server online · ${h.service || 'Ready'}`);
    } catch (e) {
      Alert.alert('Saved (Offline)', `Could not reach ${saved}: ${e.message}`);
    }
  };

  const handleSync = async () => {
    try {
      await syncWithBackend();
      Alert.alert('Sync Complete', 'Pending operations pushed and cases refreshed.');
    } catch (e) {
      Alert.alert('Sync Failed', e.message);
    }
  };

  const handleReset = () => {
    Alert.alert(
      'Reset Demo Data?',
      'This restores the original demo records and clears locally added edits.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: () => resetDemoData() },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        <Text style={styles.title}>Agent & Sync Settings</Text>

        <View style={[styles.card, shadowCard]}>
          <Text style={styles.sectionTitle}>Active Agent Session</Text>
          <InfoRow label="Agent" value={session?.name} />
          <InfoRow label="ID" value={session?.agentId} />
          <InfoRow label="Role" value={session?.role} />
          <InfoRow label="Branch" value={session?.branch} />
          <InfoRow label="Session" value={`~${daysLeft} days left (30-day login)`} />
        </View>

        <View style={[styles.card, shadowCard]}>
          <Text style={styles.sectionTitle}>Data & Branch Sync</Text>
          <Text style={styles.metaLine}>
            Status: {syncState} · Cases: {dbStats.cases} · Payments: {dbStats.payments} · Visits: {dbStats.visits} · WhatsApp Logs: {dbStats.notifications} · Pending Sync: {dbStats.pendingOps}
          </Text>

          <Text style={styles.label}>Branch Server URL (optional on phone LAN)</Text>
          <TextInput
            value={urlInput}
            onChangeText={setUrlInput}
            placeholder="http://192.168.1.10:8000"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            style={styles.input}
          />

          <View style={styles.btnRow}>
            <Pressable style={styles.secondaryBtn} onPress={handleTestAndSaveUrl}>
              <Text style={styles.secondaryText}>Save & Test</Text>
            </Pressable>
            <Pressable style={styles.primaryBtn} onPress={handleSync}>
              <Ionicons name="sync-outline" size={16} color="#fff" />
              <Text style={styles.primaryText}>Sync Now</Text>
            </Pressable>
          </View>

          <Pressable style={styles.resetBtn} onPress={handleReset}>
            <Text style={styles.resetText}>Restore Default Demo Data</Text>
          </Pressable>
        </View>

        <CyberHelplinesCard />

        <Pressable style={styles.logoutBtn} onPress={logout}>
          <Ionicons name="log-out-outline" size={18} color="#fff" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.k}>{label}</Text>
      <Text style={styles.v}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  title: { fontSize: 22, fontWeight: '800', color: colors.navy, marginBottom: 12 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.navy, marginBottom: 6 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  k: { color: colors.muted, fontSize: 13 },
  v: { color: colors.text, fontWeight: '700', fontSize: 13 },
  metaLine: { color: colors.navyMid, fontSize: 12, lineHeight: 18, fontWeight: '600', marginTop: 4 },
  label: { color: colors.muted, marginTop: 12, marginBottom: 6, fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#F8FAFC',
    color: colors.text,
  },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: colors.chip,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  secondaryText: { color: colors.navy, fontWeight: '700' },
  primaryBtn: {
    flex: 1,
    backgroundColor: colors.navy,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  resetBtn: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
  },
  resetText: { color: colors.navy, fontWeight: '700', fontSize: 12 },
  logoutBtn: {
    backgroundColor: colors.overdue,
    marginTop: 8,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { color: '#fff', fontWeight: '800' },
});
