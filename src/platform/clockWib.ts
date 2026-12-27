const wibParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const ROUNDING_MINUTES = 1e-6;

/** Jam 0 sampai 24 dengan pecahan. Detik ikut dihitung supaya suasana bergeser halus. */
export function wibHours(date: Date): number {
  const parts = wibParts.formatToParts(date);
  const read = (type: 'hour' | 'minute' | 'second') =>
    Number(parts.find((part) => part.type === type)?.value);
  return read('hour') + read('minute') / 60 + read('second') / 3600;
}

const wibMonthNumber = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', month: 'numeric' });
/** 1 Januari sampai 12 Desember. */
export const wibMonth = (date: Date): number => Number(wibMonthNumber.format(date));

export function formatHours(hours: number): string {
  const totalMinutes = Math.floor(hours * 60 + ROUNDING_MINUTES);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(totalMinutes / 60))}.${pad(totalMinutes % 60)}`;
}
