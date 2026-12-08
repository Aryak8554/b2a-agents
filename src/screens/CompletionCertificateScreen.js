import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Badge from '../components/Badge';
import { APP_CONFIG } from '../config/appConfig';
import { useData } from '../context/DataContext';
import {
  buildCompletionCertificateHtml,
  buildCompletionCertificateText,
  calculateCertificateDueInterest,
  generateCertificateId,
  getCertificateDaysDue,
} from '../lib/certificate';
import { rupees } from '../lib/format';
import { colors, shadowCard } from '../theme';

export default function CompletionCertificateScreen({ route, navigation }) {
  const { customers, issueCompletionCertificate, sendWhatsAppAlert } = useData();
  const customer = customers.find((c) => c.id === route.params?.id);

  const autoDaysDue = customer ? getCertificateDaysDue(customer) : 0;
  const [daysInput, setDaysInput] = useState(String(autoDaysDue));
  const [rateInput, setRateInput] = useState(customer ? String(customer.interestRate ?? 0) : '0');
  const [issuing, setIssuing] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [lastPdfUri, setLastPdfUri] = useState('');

  const parsedDays = Math.max(0, Number(daysInput || 0) || 0);
  const parsedRate = Math.max(0, Number(rateInput || 0) || 0);

  const interestCalc = useMemo(() => {
    if (!customer) return null;
    return calculateCertificateDueInterest({
      principal: customer.sanctioned,
      annualRate: parsedRate,
      daysDue: parsedDays,
    });
  }, [customer, parsedRate, parsedDays]);

  if (!customer) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Customer not found.</Text>
      </View>
    );
  }

  if (!customer.completed) {
    return (
      <View style={styles.center}>
        <Ionicons name="document-lock-outline" size={38} color={colors.muted} />
        <Text style={styles.emptyTitle}>Loan Not Completed Yet</Text>
        <Text style={styles.empty}>
          Mark this loan case as Completed before generating a Loan Completion Certificate.
        </Text>
        <Pressable style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const isIssued = Boolean(customer.certificateIssuedAt);
  const certId = generateCertificateId(customer);
  const completionDate = (customer.completedAt || customer.updatedAt || new Date().toISOString()).slice(0, 10);
  const issuedDate = customer.certificateIssuedAt
    ? customer.certificateIssuedAt.slice(0, 10)
    : 'Pending Issuance';

  const ensureIssuedMetadata = async () => {
    if (isIssued) {
      return {
        certificateId: certId,
        issuedAt: customer.certificateIssuedAt,
        daysDue: parsedDays,
      };
    }
    const res = await issueCompletionCertificate(customer.id);
    setDaysInput('0');
    return {
      certificateId: res.certificateId,
      issuedAt: res.issuedAt,
      daysDue: 0,
    };
  };

  const handleIssue = async () => {
    setIssuing(true);
    try {
      const res = await issueCompletionCertificate(customer.id);
      setDaysInput('0');
      Alert.alert(
        'Certificate Generated',
        `Loan Completion Certificate ${res.certificateId} has been issued for ${customer.name}.`
      );
    } catch (e) {
      Alert.alert('Could not issue certificate', e.message);
    } finally {
      setIssuing(false);
    }
  };

  const handleGenerateAndSharePdf = async () => {
    setExportingPdf(true);
    try {
      const meta = await ensureIssuedMetadata();
      const html = buildCompletionCertificateHtml(customer, {
        daysDue: meta.daysDue,
        annualRate: parsedRate,
        certificateId: meta.certificateId,
        issuedAt: meta.issuedAt,
      });

      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
        return;
      }

      const { uri } = await Print.printToFileAsync({ html });
      setLastPdfUri(uri);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          UTI: '.pdf',
          dialogTitle: `Loan Completion Certificate (${meta.certificateId})`,
        });
      } else {
        Alert.alert('PDF Created', `Saved PDF certificate to:\n${uri}`);
      }
    } catch (e) {
      Alert.alert('PDF Error', e.message || 'Unable to generate PDF certificate.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintPdf = async () => {
    try {
      const meta = await ensureIssuedMetadata();
      const html = buildCompletionCertificateHtml(customer, {
        daysDue: meta.daysDue,
        annualRate: parsedRate,
        certificateId: meta.certificateId,
        issuedAt: meta.issuedAt,
      });
      await Print.printAsync({ html });
    } catch (e) {
      Alert.alert('Print Error', e.message || 'Unable to print PDF certificate.');
    }
  };

  const handleSendWhatsApp = async () => {
    try {
      const meta = await ensureIssuedMetadata();
      const msg = buildCompletionCertificateText(customer, {
        daysDue: meta.daysDue,
        annualRate: parsedRate,
        certificateId: meta.certificateId,
        issuedAt: meta.issuedAt,
      });
      const res = await sendWhatsAppAlert(customer, msg, 'deep_link', 'completion_certificate');
      Alert.alert('WhatsApp Certificate', res.status);
    } catch (e) {
      Alert.alert('WhatsApp Error', e.message);
    }
  };

  const handleShareText = async () => {
    const msg = buildCompletionCertificateText(customer, {
      daysDue: parsedDays,
      annualRate: parsedRate,
      certificateId: certId,
      issuedAt: customer.certificateIssuedAt,
    });
    try {
      await Share.share({
        title: `Loan Completion Certificate - ${certId}`,
        message: msg,
      });
    } catch (e) {
      Alert.alert('Share Error', e.message);
    }
  };

  const rows = [
    ['Certificate No.', certId],
    ['Borrower Name', customer.name],
    ['Customer ID', customer.id],
    ['Loan Account', customer.loanAccount],
    ['Loan Type', `${customer.loanType} Loan`],
    ['Sanctioned Amount', rupees(customer.sanctioned)],
    ['Interest Rate', `${parsedRate}% p.a.`],
    ['Completion Date', completionDate],
    ['Issue Date', issuedDate],
    ['Final Balance', rupees(0)],
  ];

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.scroll}>
      <View style={[styles.certCard, shadowCard]}>
        <View style={styles.certBanner}>
          <View style={styles.seal}>
            <Ionicons name="ribbon" size={24} color={colors.navy} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.certCompany}>{APP_CONFIG.companyName.toUpperCase()}</Text>
            <Text style={styles.certTitle}>Loan Completion Certificate</Text>
          </View>
          <Badge
            small
            label={isIssued ? 'ISSUED' : 'DUE'}
            color={isIssued ? '#0F766E' : colors.pending}
            bg={isIssued ? '#CCFBF1' : colors.pendingSoft}
          />
        </View>

        <Text style={styles.certStatement}>
          This certifies that <Text style={styles.bold}>{customer.name}</Text> has completed
          repayment of {customer.loanType} loan account <Text style={styles.bold}>{customer.loanAccount}</Text> with zero outstanding balance.
        </Text>

        <View style={styles.detailsBox}>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.detailRow}>
              <Text style={styles.detailK}>{k}</Text>
              <Text style={styles.detailV}>{v}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.card, shadowCard]}>
        <View style={styles.cardHeader}>
          <Ionicons name="calculator-outline" size={18} color={colors.navy} />
          <Text style={styles.cardTitle}>Interest Calculation (Certificate Due)</Text>
        </View>
        <Text style={styles.cardHint}>
          {isIssued
            ? 'Certificate has been issued. You can still review or simulate interest rates for pending certificate days.'
            : `Loan is completed (Rs. 0 balance), but the completion certificate is due (${autoDaysDue} day(s) elapsed since completion).`}
        </Text>

        <View style={styles.inputsRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Annual Rate (% p.a.)</Text>
            <TextInput
              value={rateInput}
              onChangeText={setRateInput}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Days Certificate Due</Text>
            <TextInput
              value={daysInput}
              onChangeText={setDaysInput}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.presetRow}>
          {[
            { label: `Auto (${autoDaysDue}d)`, days: autoDaysDue },
            { label: '7d', days: 7 },
            { label: '15d', days: 15 },
            { label: '30d', days: 30 },
            { label: '60d', days: 60 },
          ].map((preset) => (
            <Pressable
              key={preset.label}
              style={[
                styles.presetChip,
                parsedDays === preset.days && styles.presetChipOn,
              ]}
              onPress={() => setDaysInput(String(preset.days))}
            >
              <Text
                style={[
                  styles.presetText,
                  parsedDays === preset.days && styles.presetTextOn,
                ]}
              >
                {preset.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {interestCalc ? (
          <View style={styles.calcGrid}>
            <CalcBox label="Annual Rate" value={`${interestCalc.annualRate}% p.a.`} />
            <CalcBox label="Monthly Rate" value={`${interestCalc.monthlyRate}% / mo`} />
            <CalcBox label="Daily Rate" value={`${interestCalc.dailyRate}% / day`} />
            <CalcBox
              label={`Due Interest (${interestCalc.daysDue}d)`}
              value={rupees(interestCalc.accruedInterest)}
              highlight
            />
            <CalcBox label="Monthly Interest" value={rupees(interestCalc.monthlyInterest)} />
            <CalcBox label="Annual Interest" value={rupees(interestCalc.annualInterest)} />
          </View>
        ) : null}
      </View>

      <Pressable
        style={styles.pdfBtn}
        onPress={handleGenerateAndSharePdf}
        disabled={exportingPdf}
      >
        <Ionicons name="document-attach-outline" size={19} color={colors.navy} />
        <Text style={styles.pdfBtnText}>
          {exportingPdf ? 'Generating PDF...' : 'Generate & Share Official PDF'}
        </Text>
      </Pressable>

      <View style={styles.twoBtnRow}>
        <Pressable
          style={[styles.halfBtn, isIssued ? styles.reissueBtn : { backgroundColor: colors.navy }]}
          onPress={handleIssue}
          disabled={issuing}
        >
          <Ionicons
            name={isIssued ? 'checkmark-done-circle' : 'document-text-outline'}
            size={17}
            color={isIssued ? '#0F766E' : '#fff'}
          />
          <Text style={[styles.halfBtnText, isIssued && { color: '#0F766E' }]}>
            {issuing ? 'Issuing...' : isIssued ? 'Issued' : 'Issue NOC'}
          </Text>
        </Pressable>

        <Pressable
          style={[styles.halfBtn, { backgroundColor: colors.navyMid }]}
          onPress={handlePrintPdf}
        >
          <Ionicons name="print-outline" size={17} color="#fff" />
          <Text style={styles.halfBtnText}>Print / Save PDF</Text>
        </Pressable>
      </View>

      {lastPdfUri ? (
        <Text style={styles.pdfSavedHint} numberOfLines={2}>
          Last PDF generated: {lastPdfUri}
        </Text>
      ) : null}

      <Pressable style={styles.waBtn} onPress={handleSendWhatsApp}>
        <Ionicons name="logo-whatsapp" size={19} color="#fff" />
        <Text style={styles.waBtnText}>
          {isIssued ? 'Send Certificate on WhatsApp' : 'Issue & Send on WhatsApp'}
        </Text>
      </Pressable>

      <Pressable style={styles.shareBtn} onPress={handleShareText}>
        <Ionicons name="share-social-outline" size={18} color={colors.navy} />
        <Text style={styles.shareBtnText}>Share Summary Text</Text>
      </Pressable>
    </ScrollView>
  );
}

function CalcBox({ label, value, highlight }) {
  return (
    <View style={[styles.calcBox, highlight && styles.calcBoxHighlight]}>
      <Text style={styles.calcLabel}>{label}</Text>
      <Text style={[styles.calcVal, highlight && { color: colors.overdue }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 14, paddingBottom: 36 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  empty: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  backBtn: {
    marginTop: 8,
    backgroundColor: colors.navy,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backBtnText: { color: '#fff', fontWeight: '700' },
  certCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderTopWidth: 4,
    borderTopColor: colors.gold,
  },
  certBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  seal: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certCompany: { fontSize: 11, fontWeight: '800', color: colors.gold, letterSpacing: 1 },
  certTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  certStatement: { color: colors.text, fontSize: 13, lineHeight: 20, marginBottom: 12 },
  bold: { fontWeight: '800', color: colors.navy },
  detailsBox: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  detailK: { color: colors.muted, fontSize: 12 },
  detailV: { color: colors.navy, fontWeight: '700', fontSize: 12 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 14 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.navy },
  cardHint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 10 },
  inputsRow: { flexDirection: 'row', gap: 10 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#F8FAFC',
    color: colors.text,
    fontWeight: '700',
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.chip,
  },
  presetChipOn: { backgroundColor: colors.navy },
  presetText: { fontSize: 11, fontWeight: '700', color: colors.navyMid },
  presetTextOn: { color: '#fff' },
  calcGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    marginTop: 12,
  },
  calcBox: {
    width: '48.5%',
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 10,
  },
  calcBoxHighlight: {
    backgroundColor: colors.pendingSoft,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  calcLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  calcVal: { fontSize: 14, fontWeight: '800', color: colors.navy, marginTop: 2 },
  pdfBtn: {
    backgroundColor: colors.gold,
    borderRadius: 12,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  pdfBtnText: { color: colors.navy, fontWeight: '800', fontSize: 15 },
  twoBtnRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  halfBtn: {
    flex: 1,
    borderRadius: 12,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  halfBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  reissueBtn: {
    backgroundColor: '#CCFBF1',
    borderWidth: 1,
    borderColor: '#0F766E',
  },
  pdfSavedHint: {
    color: colors.muted,
    fontSize: 11,
    marginBottom: 10,
    textAlign: 'center',
  },
  waBtn: {
    backgroundColor: colors.whatsapp,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  waBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  shareBtn: {
    backgroundColor: colors.chip,
    borderRadius: 12,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareBtnText: { color: colors.navy, fontWeight: '700', fontSize: 14 },
});
