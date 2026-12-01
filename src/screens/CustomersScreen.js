import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Badge from '../components/Badge';
import { useData } from '../context/DataContext';
import { dueCountdownLabel, rupeesShort } from '../lib/format';
import { colors, levelBg, levelColor, shadowCard, statusBg, statusColor } from '../theme';

const FILTERS = ['All', 'Due ≤ 2d', 'High Risk', 'Overdue', 'Pending', 'Active', 'Completed'];
const SORTS = [
  { key: 'score', label: 'Priority' },
  { key: 'dpd', label: 'DPD' },
  { key: 'due', label: 'Due Date' },
  { key: 'amount', label: 'Balance' },
];

export default function CustomersScreen({ navigation }) {
  const { customers } = useData();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('All');
  const [sortBy, setSortBy] = useState('score');

  const list = useMemo(() => {
    return customers
      .filter((c) => {
        if (filter === 'All') return true;
        if (filter === 'Due ≤ 2d') return c.dueSoon;
        if (filter === 'High Risk') return c.level === 'high';
        if (filter === 'Completed') return c.completed;
        return c.status === filter;
      })
      .filter((c) => {
        const s = q.trim().toLowerCase();
        if (!s) return true;
        return [c.name, c.id, c.phone, c.loanAccount, c.city, c.pincode]
          .join(' ')
          .toLowerCase()
          .includes(s);
      })
      .sort((a, b) => {
        if (sortBy === 'dpd') return b.dpd - a.dpd || b.score - a.score;
        if (sortBy === 'amount') return b.outstanding - a.outstanding;
        if (sortBy === 'due') return String(a.nextDue).localeCompare(String(b.nextDue));
        return b.score - a.score || b.dpd - a.dpd;
      });
  }, [customers, q, filter, sortBy]);

  return (
    <View style={styles.wrap}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.navy }}>
        <View style={styles.top}>
          <View style={styles.titleRow}>
            <View>
              <Text style={styles.title}>Loan Cases</Text>
              <Text style={styles.sub}>{list.length} cases · Priority queue</Text>
            </View>
            <Pressable style={styles.addHeaderBtn} onPress={() => navigation.navigate('CaseForm')}>
              <Ionicons name="add" size={18} color={colors.navy} />
              <Text style={styles.addHeaderText}>Add Case</Text>
            </Pressable>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={colors.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search name, phone, loan #, pincode..."
              placeholderTextColor={colors.muted}
              style={styles.search}
            />
            {q ? (
              <Pressable onPress={() => setQ('')}>
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {FILTERS.map((f) => (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.chip, filter === f && styles.chipOn]}
              >
                <Text style={[styles.chipText, filter === f && styles.chipTextOn]}>{f}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </SafeAreaView>

      <View style={styles.sortBar}>
        <Text style={styles.sortLabel}>Sort by:</Text>
        {SORTS.map((s) => (
          <Pressable
            key={s.key}
            onPress={() => setSortBy(s.key)}
            style={[styles.sortPill, sortBy === s.key && styles.sortPillOn]}
          >
            <Text style={[styles.sortText, sortBy === s.key && styles.sortTextOn]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 88 }}>
        {list.map((c) => (
          <Pressable
            key={c.id}
            style={[styles.card, shadowCard]}
            onPress={() => navigation.navigate('CustomerDetail', { id: c.id })}
          >
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{c.name}</Text>
                <Text style={styles.meta}>
                  {c.loanAccount} · {c.loanType} · {c.city} ({c.pincode})
                </Text>
              </View>
              <Badge label={c.status} color={statusColor(c.status)} bg={statusBg(c.status)} small />
            </View>

            <View style={styles.metricsRow}>
              <View style={styles.metric}>
                <Text style={styles.metricLabel}>Outstanding</Text>
                <Text style={styles.metricVal}>{rupeesShort(c.outstanding)}</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricLabel}>EMI</Text>
                <Text style={styles.metricVal}>{rupeesShort(c.emi)}</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricLabel}>Schedule</Text>
                <Text style={[styles.metricVal, c.dueSoon && { color: colors.whatsapp }]}>
                  {dueCountdownLabel(c.daysUntilDue, c.status)}
                </Text>
              </View>
            </View>

            <View style={styles.cardFoot}>
              <View style={styles.badgesRow}>
                <Badge
                  small
                  label={`Priority ${c.score} · ${c.level.toUpperCase()}`}
                  color={levelColor(c.level)}
                  bg={levelBg(c.level)}
                />
                {c.dueSoon ? (
                  <Badge
                    small
                    label="2d WhatsApp Alert"
                    color={colors.whatsapp}
                    bg={colors.whatsappSoft}
                  />
                ) : null}
              </View>
              <Pressable
                style={styles.editChip}
                onPress={() => navigation.navigate('CaseForm', { id: c.id })}
              >
                <Ionicons name="create-outline" size={14} color={colors.navy} />
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
            </View>
          </Pressable>
        ))}

        {list.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="folder-open-outline" size={34} color={colors.muted} />
            <Text style={styles.empty}>No matching loan cases.</Text>
          </View>
        ) : null}
      </ScrollView>

      <Pressable style={[styles.fab, shadowCard]} onPress={() => navigation.navigate('CaseForm')}>
        <Ionicons name="add" size={28} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  top: { backgroundColor: colors.navy, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800' },
  sub: { color: '#CBD5E1', marginTop: 2, fontSize: 12 },
  addHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.gold,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addHeaderText: { color: colors.navy, fontWeight: '800', fontSize: 13 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  search: { flex: 1, paddingVertical: 10, fontSize: 14, color: colors.text },
  filters: { flexDirection: 'row', marginTop: 12, gap: 8 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: '#1B3F66' },
  chipOn: { backgroundColor: colors.gold },
  chipText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  chipTextOn: { color: colors.navy, fontWeight: '800' },
  sortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  sortLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', marginRight: 2 },
  sortPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.bg },
  sortPillOn: { backgroundColor: colors.navy },
  sortText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  sortTextOn: { color: '#fff' },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  name: { fontWeight: '800', color: colors.text, fontSize: 16 },
  meta: { color: colors.muted, marginTop: 3, fontSize: 12 },
  metricsRow: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  metric: { flex: 1 },
  metricLabel: { color: colors.muted, fontSize: 11 },
  metricVal: { color: colors.navy, fontWeight: '700', fontSize: 13, marginTop: 2 },
  cardFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  badgesRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.chip,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  editText: { color: colors.navy, fontWeight: '700', fontSize: 12 },
  emptyBox: { alignItems: 'center', marginTop: 40, gap: 8 },
  empty: { color: colors.muted, fontSize: 14 },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
