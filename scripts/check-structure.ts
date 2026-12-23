import { globSync, readFileSync } from 'node:fs';

const MAX_LINES = 200;

const problems = globSync('{src,scripts}/**/*.{ts,tsx,css}').flatMap((file) => {
  const text = readFileSync(file, 'utf8');
  const lines = text.trimEnd().split('\n').length;
  const inSource = file.startsWith('src');
  return [
    ...(lines > MAX_LINES ? [`${file}: ${lines} baris, batasnya ${MAX_LINES}`] : []),
    ...(inSource && text.includes('console.log') ? [`${file}: ada console.log`] : []),
  ];
});

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Struktur file aman');
