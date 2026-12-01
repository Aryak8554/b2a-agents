import { StyleSheet, Text, View } from 'react-native';

export default function Badge({ label, color, bg, small = false }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }, small && styles.smallPill]}>
      <Text style={[styles.text, { color }, small && styles.smallText]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  smallPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
  smallText: {
    fontSize: 11,
  },
});
