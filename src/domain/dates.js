const MONTHS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTHS_LOWER_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS_SHORT_PT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAYS_LONG_PT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS_FULL_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
];

export function getTodayStr(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return getTodayStr(date);
}

export function formatDateDisplay(dateStr) {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.includes('-')) return '';
  const [, m, d] = dateStr.split('-').map(Number);
  if (!m || !d) return '';
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

export function formatDateFull(dateStr) {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.includes('-')) return '';
  const [, m, d] = dateStr.split('-').map(Number);
  if (!m || !d || !MONTHS_PT[m - 1]) return '';
  return `${d} de ${MONTHS_PT[m - 1]}`;
}

export function daysDiff(targetDateStr, baseDateStr = getTodayStr()) {
  const [y1, m1, d1] = String(targetDateStr).split('-').map(Number);
  const [y2, m2, d2] = String(baseDateStr).split('-').map(Number);
  const t1 = new Date(y1, m1 - 1, d1).getTime();
  const t2 = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((t1 - t2) / (1000 * 60 * 60 * 24));
}

export function formatHeaderDate(now = new Date()) {
  const wd = WEEKDAYS_LONG_PT[now.getDay()];
  const day = now.getDate();
  const month = MONTHS_FULL_PT[now.getMonth()];
  return `${wd}, ${day} de ${month}`;
}

export function getDayParts(dateStr) {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.includes('-')) {
    return { weekday: '', dayNum: '', shortLabel: '', mediumLabel: '' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = WEEKDAYS_SHORT_PT[date.getDay()] || '';
  const monthLower = MONTHS_LOWER_PT[date.getMonth()] || '';
  return {
    weekday,
    dayNum: String(d),
    shortLabel: `${weekday} ${d}`,
    mediumLabel: `${weekday}, ${d} ${monthLower}`
  };
}
