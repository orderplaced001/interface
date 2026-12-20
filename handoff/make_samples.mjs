// Считает учебные примеры тем же расчётным ядром, что и сайт. Запуск из корня: node handoff/make_samples.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const RC = createRequire(import.meta.url)('../site/calc.js');
const samples = [
  RC.calculate({ model: 'cross-b', km: 15000, years: 4 }),
  RC.calculate({ model: 'cross-h', km: 15000, years: 4 })
];
const out = { models: RC.MODELS.map(({ id, name }) => ({ id, name })), samples };
writeFileSync(new URL('./sample_results.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log('sample_results.json: ' + samples.length + ' примера, ' + out.models.length + ' моделей');
