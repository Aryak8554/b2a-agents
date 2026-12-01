import { StyleSheet, Text, View } from 'react-native';
import { colors, shadowCard } from '../theme';

/**
 * Stacked horizontal proportion bar + legend for portfolio status breakdown.
 */
export function StackedStatusChart({ title, subtitle, segments }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  return (
    <View style={[styles.card, shadowCard]}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      <View style={styles.stackedTrack}>
        {total === 0 ? (
          <View style={[styles.stackedEmpty, { flex: 1 }]} />
        ) : (
          segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <View
                key={s.label}
                style={{
                  flex: s.value,
                  backgroundColor: s.color,
                  height: '100%',
                }}
              />
            ))
        )}
      </View>

      <View style={styles.legendWrap}>
        {segments.map((s) => {
          const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
          return (
            <View key={s.label} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: s.color }]} />
              <Text style={styles.legendLabel}>{s.label}</Text>
              <Text style={styles.legendVal}>
                {s.value} ({pct}%)
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Vertical column chart for comparing counts/buckets (e.g. DPD ageing or risk levels).
 */
export function ColumnBarChart({ title, subtitle, bars }) {
  const maxVal = Math.max(1, ...bars.map((b) => b.value));

  return (
    <View style={[styles.card, shadowCard]}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      <View style={styles.colsRow}>
        {bars.map((b) => {
          const heightPct = Math.max(8, Math.round((b.value / maxVal) * 100));
          return (
            <View key={b.label} style={styles.colItem}>
              <Text style={styles.colNum}>{b.value}</Text>
              <View style={styles.colTrack}>
                <View
                  style={[
                    styles.colFill,
                    {
                      height: b.value === 0 ? '4%' : `${heightPct}%`,
                      backgroundColor: b.color,
                      opacity: b.value === 0 ? 0.25 : 1,
                    },
                  ]}
                />
              </View>
              <Text style={styles.colLabel} numberOfLines={1}>
                {b.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Horizontal comparison bars with optional value labels (e.g. Loan Type exposure).
 */
export function HorizontalBarChart({ title, subtitle, items }) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <View style={[styles.card, shadowCard]}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      {items.map((item) => {
        const widthPct = item.value === 0 ? 0 : Math.max(6, Math.round((item.value / maxVal) * 100));
        return (
          <View key={item.label} style={styles.hRow}>
            <View style={styles.hTop}>
              <Text style={styles.hLabel}>{item.label}</Text>
              <Text style={styles.hVal}>{item.displayValue ?? item.value}</Text>
            </View>
            <View style={styles.hTrack}>
              <View
                style={[
                  styles.hFill,
                  { width: `${widthPct}%`, backgroundColor: item.color || colors.navy },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: { fontSize: 15, fontWeight: '800', color: colors.navy },
  subtitle: { fontSize: 11, fontWeight: '700', color: colors.muted },
  stackedTrack: {
    height: 14,
    borderRadius: 7,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: colors.bg,
    gap: 2,
  },
  stackedEmpty: { backgroundColor: colors.line },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    rowGap: 6,
    columnGap: 14,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  legendLabel: { fontSize: 12, color: colors.text, fontWeight: '600' },
  legendVal: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  colsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
  },
  colItem: { flex: 1, alignItems: 'center' },
  colNum: { fontSize: 12, fontWeight: '800', color: colors.navy, marginBottom: 4 },
  colTrack: {
    width: '68%',
    height: 92,
    borderRadius: 8,
    backgroundColor: colors.bg,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  colFill: { width: '100%', borderRadius: 8 },
  colLabel: { fontSize: 11, color: colors.muted, fontWeight: '700', marginTop: 6 },
  hRow: { marginTop: 8 },
  hTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  hLabel: { fontSize: 12, fontWeight: '700', color: colors.text },
  hVal: { fontSize: 12, fontWeight: '700', color: colors.muted },
  hTrack: { height: 8, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' },
  hFill: { height: '100%', borderRadius: 4 },
});
