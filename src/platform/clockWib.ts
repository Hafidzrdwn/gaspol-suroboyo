const wibParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function wibHours(date: Date): number {
  const parts = wibParts.formatToParts(date);
  const read = (type: 'hour' | 'minute') => Number(parts.find((part) => part.type === type)?.value);
  return read('hour') + read('minute') / 60;
}

export function formatHours(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(totalMinutes / 60))}.${pad(totalMinutes % 60)}`;
}
