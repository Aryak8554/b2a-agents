import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Badge from '../components/Badge';
import { useData } from '../context/DataContext';
import {
  filterAndSortCases,
  getDefaultSortDir,
  getSortSummaryLabel,
  SORT_OPTIONS,
} from '../lib/caseSort';
import { dueCountdownLabel, rupeesShort } from '../lib/format';
import { getCertificateDaysDue } from '../lib/certificate';
import { colors, levelBg, levelColor, shadowCard, statusBg, statusColor } from '../theme';

const FILTERS = ['All', 'Due ≤ 2d', 'High Risk', 'Overdue', 'Pending', 'Active', 'Completed'];

export default function CustomersScreen({ navigation }) {
  const { customers } = useData();
  const listRef = useRef(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('All');
  const [sortBy, setSortBy] = useState('score');
  const [sortDir, setSortDir] = useState('desc');

  const list = useMemo(
    () => filterAndSortCases(customers, { query: q, filter, sortBy, sortDir }),
    [customers, q, filter, sortBy, sortDir]
  );

  const scrollToTop = () => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const handleSelectFilter = (nextFilter) => {
    setFilter(nextFilter);
    scrollToTop();
  };

  const handleSelectSort = (key) => {
    if (key === sortBy) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(getDefaultSortDir(key));
    }
    scrollToTop();
  };

  const renderCaseCard = ({ item: c }) => {
    const dpdVal = c.completed ? 0 : Number(c.dpd || 0);
    const dpdColor =
      dpdVal >= 30 ? colors.overdue : dpdVal > 0 ? colors.pending : colors.active;
    const dpdBg =
      dpdVal >= 30 ? colors.overdueSoft : dpdVal > 0 ? colors.pendingSoft : colors.activeSoft;

    return (
      <Pressable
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
            <Text style={styles.metricLabel}>Balance</Text>
            <Text style={styles.metricVal}>{rupeesShort(c.outstanding)}</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>EMI</Text>
            <Text style={styles.metricVal}>{rupeesShort(c.emi)}</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Due Date</Text>
            <Text style={[styles.metricVal, c.dueSoon && { color: colors.whatsapp }]}>
              {dueCountdownLabel(c.daysUntilDue, c.status)}
            </Text>
            {c.nextDue ? <Text style={styles.metricSub}>{c.nextDue}</Text> : null}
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
            <Badge small label={`DPD ${dpdVal}d`} color={dpdColor} bg={dpdBg} />
            {c.completed ? (
              <Badge
                small
                label={
                  c.certificateIssuedAt
                    ? 'Certificate Issued'
                    : `Cert Due (${getCertificateDaysDue(c)}d)`
                }
                color={c.certificateIssuedAt ? '#0F766E' : colors.pending}
                bg={c.certificateIssuedAt ? '#CCFBF1' : colors.pendingSoft}
              />
            ) : null}
            {c.dueSoon ? (
              <Badge
                small
                label="2d WhatsApp Alert"
                color={colors.whatsapp}
                bg={colors.whatsappSoft}
              />
            ) : null}
          </View>
          <View style={styles.cardActionGroup}>
            {c.completed ? (
              <Pressable
                style={styles.certChip}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  navigation.navigate('CompletionCertificate', { id: c.id });
                }}
              >
                <Ionicons name="ribbon-outline" size={14} color={colors.navy} />
                <Text style={styles.editText}>Certificate</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.editChip}
              onPress={(e) => {
                e?.stopPropagation?.();
                navigation.navigate('CaseForm', { id: c.id });
              }}
            >
              <Ionicons name="create-outline" size={14} color={colors.navy} />
              <Text style={styles.editText}>Edit</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.wrap}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.navy }}>
        <View style={styles.top}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.title}>Loan Cases</Text>
              <Text style={styles.sub}>
                {list.length} {list.length === 1 ? 'case' : 'cases'} ·{' '}
                {getSortSummaryLabel(sortBy, sortDir)}
              </Text>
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
              <Pressable onPress={() => setQ('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {FILTERS.map((f) => (
              <Pressable
                key={f}
                onPress={() => handleSelectFilter(f)}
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
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sortScroll}
        >
          {SORT_OPTIONS.map((s) => {
            const active = sortBy === s.key;
            return (
              <Pressable
                key={s.key}
                onPress={() => handleSelectSort(s.key)}
                style={[styles.sortPill, active && styles.sortPillOn]}
              >
                <Text style={[styles.sortText, active && styles.sortTextOn]}>{s.label}</Text>
                {active ? (
                  <Ionicons
                    name={sortDir === 'asc' ? 'arrow-up' : 'arrow-down'}
                    size={12}
                    color="#fff"
                  />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        ref={listRef}
        data={list}
        extraData={`${sortBy}-${sortDir}-${filter}`}
        keyExtractor={(item) => item.id}
        renderItem={renderCaseCard}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="folder-open-outline" size={34} color={colors.muted} />
            <Text style={styles.empty}>No matching loan cases.</Text>
          </View>
        }
      />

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
    paddingLeft: 14,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  sortLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', marginRight: 8 },
  sortScroll: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 14 },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.bg,
  },
  sortPillOn: { backgroundColor: colors.navy },
  sortText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  sortTextOn: { color: '#fff', fontWeight: '700' },
  listContent: { padding: 12, paddingBottom: 88 },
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
  metricSub: { color: colors.muted, fontSize: 11, marginTop: 1 },
  cardFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  badgesRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 },
  cardActionGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  certChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.goldSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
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
