import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { APP_CONFIG } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { colors, shadowCard } from '../theme';

const DEMO_ACCOUNTS = [
  { id: 'AG-1001', pass: 'agent123', label: 'Riya · Pune' },
  { id: 'AG-1002', pass: 'agent123', label: 'Amit · Mumbai' },
  { id: 'AG-2001', pass: 'manager123', label: 'Sneha · Manager' },
];

export default function LoginScreen() {
  const { login, error, setError } = useAuth();
  const [agentId, setAgentId] = useState('AG-1001');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const handleSubmit = () => {
    login(agentId, password);
  };

  return (
    <KeyboardAvoidingView
      style={styles.wrap}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <View style={styles.logoBadge}>
            <Ionicons name="shield-checkmark" size={30} color={colors.gold} />
          </View>
          <Text style={styles.logo}>{APP_CONFIG.appName}</Text>
          <Text style={styles.company}>{APP_CONFIG.companyName}</Text>
          <Text style={styles.sub}>Loan Recovery & Priority Field Portal · Phase II</Text>
        </View>

        <View style={[styles.card, shadowCard]}>
          <Text style={styles.title}>Agent Sign In</Text>
          <View style={styles.notice}>
            <Ionicons name="lock-closed-outline" size={15} color={colors.navyMid} />
            <Text style={styles.hint}>
              No self-registration. Use branch-issued Agent ID and password (30-day session).
            </Text>
          </View>

          <Text style={styles.label}>Agent ID</Text>
          <View style={styles.inputRow}>
            <Ionicons name="person-outline" size={18} color={colors.muted} />
            <TextInput
              value={agentId}
              onChangeText={(t) => {
                setError('');
                setAgentId(t);
              }}
              autoCapitalize="characters"
              style={styles.input}
              placeholder="AG-1001"
              placeholderTextColor={colors.muted}
            />
          </View>

          <Text style={styles.label}>Password</Text>
          <View style={styles.inputRow}>
            <Ionicons name="key-outline" size={18} color={colors.muted} />
            <TextInput
              value={password}
              onChangeText={(t) => {
                setError('');
                setPassword(t);
              }}
              secureTextEntry={!showPass}
              style={styles.input}
              placeholder="Issued password"
              placeholderTextColor={colors.muted}
            />
            <Pressable onPress={() => setShowPass((v) => !v)} hitSlop={8}>
              <Ionicons
                name={showPass ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={colors.muted}
              />
            </Pressable>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable style={styles.btn} onPress={handleSubmit}>
            <Text style={styles.btnText}>Sign in securely</Text>
            <Ionicons name="arrow-forward" size={18} color="#fff" />
          </Pressable>

          <View style={styles.demoWrap}>
            <Text style={styles.demoTitle}>Quick fill demo credentials (test accounts)</Text>
            <View style={styles.demoRow}>
              {DEMO_ACCOUNTS.map((d) => (
                <Pressable
                  key={d.id}
                  style={styles.demoChip}
                  onPress={() => {
                    setError('');
                    setAgentId(d.id);
                    setPassword(d.pass);
                  }}
                >
                  <Text style={styles.demoId}>{d.id}</Text>
                  <Text style={styles.demoSub}>{d.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.navy },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  brand: { alignItems: 'center', marginBottom: 24 },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: colors.navyMid,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logo: { color: colors.gold, fontSize: 28, fontWeight: '800', letterSpacing: 3 },
  company: { color: '#fff', fontSize: 17, marginTop: 2, fontWeight: '600' },
  sub: { color: '#CBD5E1', marginTop: 4, fontSize: 12 },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 20 },
  title: { fontSize: 22, fontWeight: '800', color: colors.navy },
  notice: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.chip,
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
    marginBottom: 14,
    alignItems: 'center',
  },
  hint: { flex: 1, color: colors.navyMid, fontSize: 12, lineHeight: 17 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 8 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
  },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.text },
  error: { color: colors.overdue, marginTop: 10, fontWeight: '600', fontSize: 13 },
  btn: {
    backgroundColor: colors.navy,
    marginTop: 18,
    borderRadius: 12,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  demoWrap: { marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line },
  demoTitle: { color: colors.muted, fontSize: 11, fontWeight: '700', marginBottom: 8 },
  demoRow: { flexDirection: 'row', gap: 8 },
  demoChip: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  demoId: { fontWeight: '800', color: colors.navy, fontSize: 12 },
  demoSub: { color: colors.muted, fontSize: 11, marginTop: 2 },
});
