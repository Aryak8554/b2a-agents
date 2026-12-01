export const colors = {
  navy: '#0B2A4A',
  navyDeep: '#071D34',
  navyMid: '#14375F',
  gold: '#C9A227',
  goldSoft: '#FDF7E3',
  bg: '#F2F5F9',
  card: '#FFFFFF',
  text: '#101E30',
  muted: '#64748B',
  line: '#E2E8F0',
  active: '#15803D',
  activeSoft: '#DCFCE7',
  pending: '#B45309',
  pendingSoft: '#FEF3C7',
  overdue: '#B91C1C',
  overdueSoft: '#FEE2E2',
  whatsapp: '#128C7E',
  whatsappSoft: '#E6F7F4',
  chip: '#E8EEF5',
};

export const statusColor = (status) => {
  if (status === 'Completed' || status === 'Closed') return '#0F766E';
  if (status === 'Active') return colors.active;
  if (status === 'Pending') return colors.pending;
  return colors.overdue;
};

export const statusBg = (status) => {
  if (status === 'Completed' || status === 'Closed') return '#CCFBF1';
  if (status === 'Active') return colors.activeSoft;
  if (status === 'Pending') return colors.pendingSoft;
  return colors.overdueSoft;
};

export const levelColor = (level) => {
  if (level === 'high') return colors.overdue;
  if (level === 'medium') return colors.pending;
  return colors.active;
};

export const levelBg = (level) => {
  if (level === 'high') return colors.overdueSoft;
  if (level === 'medium') return colors.pendingSoft;
  return colors.activeSoft;
};

export const shadowCard = {
  shadowColor: '#0B2A4A',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
};
