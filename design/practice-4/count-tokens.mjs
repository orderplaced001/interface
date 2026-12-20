// Считает уникальные цвета и значения отступов в CSS проекта. Запуск из корня: node design/practice-4/count-tokens.mjs
import { readFileSync } from 'node:fs';
const files = ['design/practice-4/tokens.css', 'design/practice-4/components.css', 'design/practice-4/preview.css', 'site/styles.css'];
const colors = new Set(), spacing = new Set();
for (const f of files) {
  const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) colors.add(m[0].toLowerCase());
  for (const m of css.matchAll(/--space-(\d+)\s*:\s*(\d+)px/g)) spacing.add(Number(m[2]));
  for (const m of css.matchAll(/(?:margin|padding|gap)[a-z-]*\s*:\s*([^;}]+)/g)) {
    for (const v of m[1].matchAll(/(?<![\w-])(\d+)px/g)) if (Number(v[1]) > 0) spacing.add(Number(v[1]));
  }
}
const sorted = [...spacing].sort((a, b) => a - b);
console.log('Уникальных цветовых литералов:', colors.size);
console.log('Уникальных значений отступов, px:', sorted.length, '→', sorted.join(', '));
