import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_CONFIG } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { colors, shadowCard } from '../theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'DEL'];

export default function MpinScreen() {
  const { session, unlock, error, setError, logout } = useAuth();
  const [mpin, setMpin] = useState('');

  const handlePress = (key) => {
    setError('');
    if (key === 'C') {
      setMpin('');
      return;
    }
    if (key === 'DEL') {
      setMpin((prev) => prev.slice(0, -1));
      return;
    }
    if (mpin.length >= 4) return;
    const next = mpin + key;
    setMpin(next);
    if (next.length === 4) {
      unlock(next);
    }
  };

  return (
    <SafeAreaView style={styles.wrap}>
      <View style={styles.header}>
        <View style={styles.badge}>
          <Ionicons name="lock-open-outline" size={22} color={colors.gold} />
        </View>
        <Text style={styles.kicker}>30-DAY SESSION ACTIVE</Text>
        <Text style={styles.title}>Enter 4-Digit MPIN</Text>
        <Text style={styles.sub}>
          {session?.name} · {session?.agentId}
        </Text>
        <Text style={styles.hint}>MPIN verification is required every time you open {APP_CONFIG.appName}.</Text>
      </View>

      <View style={styles.dotsRow}>
        {[0, 1, 2, 3].map((i) => {
          const filled = i < mpin.length;
          return <View key={i} style={[styles.dot, filled && styles.dotFilled]} />;
        })}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : <View style={{ height: 22 }} />}

      <View style={styles.pad}>
        {KEYS.map((k) => (
          <Pressable
            key={k}
            style={({ pressed }) => [styles.key, shadowCard, pressed && styles.keyPressed]}
            onPress={() => handlePress(k)}
          >
            {k === 'DEL' ? (
              <Ionicons name="backspace-outline" size={24} color={colors.navy} />
            ) : (
              <Text style={[styles.keyText, k === 'C' && { color: colors.overdue, fontSize: 16 }]}>
                {k}
              </Text>
            )}
          </Pressable>
        ))}
      </View>

      <Pressable style={styles.unlockBtn} onPress={() => unlock(mpin)}>
        <Text style={styles.unlockText}>Unlock Workspace</Text>
      </Pressable>

      <Pressable onPress={logout} style={styles.linkWrap}>
        <Text style={styles.link}>Switch account / Sign out</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center' },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  kicker: { color: colors.gold, fontWeight: '800', fontSize: 11, letterSpacing: 1.5 },
  title: { fontSize: 26, fontWeight: '800', color: colors.navy, marginTop: 4 },
  sub: { color: colors.text, marginTop: 6, fontSize: 15, fontWeight: '600' },
  hint: { color: colors.muted, marginTop: 4, fontSize: 12, textAlign: 'center' },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 24, marginBottom: 10 },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.navy,
    backgroundColor: '#fff',
  },
  dotFilled: {
    backgroundColor: colors.navy,
  },
  error: { color: colors.overdue, textAlign: 'center', fontWeight: '700', height: 22 },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 14,
    rowGap: 12,
  },
  key: {
    width: '31%',
    height: 58,
    borderRadius: 14,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: {
    backgroundColor: colors.chip,
  },
  keyText: { fontSize: 22, fontWeight: '700', color: colors.navy },
  unlockBtn: {
    backgroundColor: colors.navy,
    marginTop: 18,
    borderRadius: 12,
    padding: 15,
    alignItems: 'center',
  },
  unlockText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  linkWrap: { marginTop: 16, alignItems: 'center' },
  link: { color: colors.navyMid, fontWeight: '600' },
});
