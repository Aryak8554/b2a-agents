import { Ionicons } from '@expo/vector-icons';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, shadowCard } from '../theme';

export const INDIAN_CYBER_HELPLINES = [
  {
    id: 'i4c-1930',
    title: 'National Cyber Crime Helpline (MHA / I4C)',
    number: '1930',
    tel: '1930',
    desc: '24×7 toll-free helpline for financial cyber fraud and cybercrime.',
    portalLabel: 'cybercrime.gov.in',
    portalUrl: 'https://cybercrime.gov.in',
  },
  {
    id: 'rbi-14448',
    title: 'RBI Integrated Ombudsman Helpline',
    number: '14448',
    tel: '14448',
    desc: 'Toll-free RBI support for digital banking & payment fraud complaints.',
    portalLabel: 'cms.rbi.org.in',
    portalUrl: 'https://cms.rbi.org.in',
  },
  {
    id: 'rbi-14440',
    title: 'RBI Unauthorised Digital Txn Missed Call',
    number: '14440',
    tel: '14440',
    desc: 'Report unauthorised electronic banking transactions immediately.',
  },
  {
    id: 'cert-in',
    title: 'CERT-In (MeitY) Incident Helpline',
    number: '1800-11-4949',
    tel: '1800114949',
    desc: 'Toll-free cybersecurity incident reporting (incident@cert-in.org.in).',
    portalLabel: 'cert-in.org.in',
    portalUrl: 'https://www.cert-in.org.in',
  },
  {
    id: 'emergency-112',
    title: 'National Emergency Helpline',
    number: '112',
    tel: '112',
    desc: 'Immediate police and emergency field assistance across India.',
  },
];

async function openUrlSafely(url, fallbackTitle) {
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      Alert.alert(fallbackTitle, `Unable to open ${url} on this device.`);
      return;
    }
    await Linking.openURL(url);
  } catch (e) {
    Alert.alert(fallbackTitle, e.message);
  }
}

export default function CyberHelplinesCard() {
  return (
    <View style={[styles.card, shadowCard]}>
      <View style={styles.headRow}>
        <View style={styles.iconBadge}>
          <Ionicons name="shield-half-outline" size={18} color={colors.navy} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Indian Cybersecurity Helplines</Text>
          <Text style={styles.sub}>Verified official numbers for agents & borrowers</Text>
        </View>
      </View>

      {INDIAN_CYBER_HELPLINES.map((item) => (
        <View key={item.id} style={styles.item}>
          <View style={styles.itemTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemDesc}>{item.desc}</Text>
            </View>
            <Pressable
              style={styles.callBtn}
              onPress={() => openUrlSafely(`tel:${item.tel}`, 'Dial Helpline')}
            >
              <Ionicons name="call-outline" size={14} color="#fff" />
              <Text style={styles.callText}>{item.number}</Text>
            </Pressable>
          </View>

          {item.portalUrl ? (
            <Pressable
              style={styles.portalRow}
              onPress={() => openUrlSafely(item.portalUrl, 'Open Official Portal')}
            >
              <Ionicons name="globe-outline" size={13} color={colors.navyMid} />
              <Text style={styles.portalText}>{item.portalLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderTopWidth: 3,
    borderTopColor: colors.navy,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '800', color: colors.navy },
  sub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  item: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  itemDesc: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 17 },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.navy,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  callText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  portalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.chip,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  portalText: { color: colors.navyMid, fontSize: 11, fontWeight: '700' },
});
