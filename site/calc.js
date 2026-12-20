/* Расчёт стоимости владения. Все числа иллюстративные: для прототипа, не для решений о покупке. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Условные тарифы одного региона (Москва). Для реального продукта их нужно заменить проверенными.
  var FUEL_PRICE = { petrol: 58, diesel: 66 };            // ₽ за литр
  var TAX_BANDS = [[100, 12], [125, 25], [150, 35], [175, 45], [200, 50], [225, 65], [250, 75], [Infinity, 150]]; // л.с. → ₽ за л.с.

  // data: 'many' — много похожих машин в обучающих данных, 'few' — мало.
  var MODELS = [
    { id: 'sedan-c',  name: 'Седан C-класса, бензин 1.6, АТ',   price: 2100000, hp: 123, cons: 7.8, fuel: 'petrol', dep1: 0.15, dep: 0.09, maint: 26000, perKm: 2.4, data: 'many' },
    { id: 'cross-b',  name: 'Кроссовер B-класса, бензин 1.6',   price: 2500000, hp: 114, cons: 8.4, fuel: 'petrol', dep1: 0.14, dep: 0.08, maint: 28000, perKm: 2.6, data: 'many' },
    { id: 'cross-h',  name: 'Кроссовер B-класса, гибрид 1.8',   price: 3000000, hp: 140, cons: 5.2, fuel: 'petrol', dep1: 0.16, dep: 0.10, maint: 30000, perKm: 2.2, data: 'few' },
    { id: 'hatch-a',  name: 'Хэтчбек A-класса, бензин 1.4',     price: 1500000, hp: 90,  cons: 6.4, fuel: 'petrol', dep1: 0.17, dep: 0.10, maint: 22000, perKm: 2.0, data: 'many' },
    { id: 'wagon-d',  name: 'Универсал D-класса, дизель 2.0',   price: 3400000, hp: 150, cons: 6.0, fuel: 'diesel', dep1: 0.15, dep: 0.09, maint: 36000, perKm: 3.2, data: 'few' }
  ];

  var LIMITS = { km: [1000, 60000], years: [1, 7] };
  var SPREAD = { many: { resid: 0.08, maint: 0.15 }, few: { resid: 0.18, maint: 0.30 } };

  function byId(id) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i]; return null; }
  function round(n) { return Math.round(n / 100) * 100; }
  function taxRate(hp) { for (var i = 0; i < TAX_BANDS.length; i++) if (hp <= TAX_BANDS[i][0]) return TAX_BANDS[i][1]; return 150; }

  // Простое правило подсказывает, что поле неправдоподобно. Пустая строка означает «всё в порядке».
  function validate(input) {
    var errors = {};
    var km = Number(input.km), years = Number(input.years);
    if (!isFinite(km) || input.km === '' || input.km === null || input.km === undefined) errors.km = 'Укажите годовой пробег числом';
    else if (km < LIMITS.km[0] || km > LIMITS.km[1]) errors.km = 'Годовой пробег обычно от ' + LIMITS.km[0] + ' до ' + LIMITS.km[1] + ' км. Проверьте значение';
    if (!isFinite(years) || input.years === '' || input.years === null || input.years === undefined) errors.years = 'Укажите срок владения в годах';
    else if (years < LIMITS.years[0] || years > LIMITS.years[1] || Math.floor(years) !== years) errors.years = 'Срок владения: целое число лет от ' + LIMITS.years[0] + ' до ' + LIMITS.years[1];
    return errors;
  }

  // input: { model, km, years, ownInsurance?, ownMaintenance? }. Возвращает null, если модели нет в базе.
  function calculate(input) {
    var m = byId(input.model);
    if (!m) return null;
    var km = Number(input.km), years = Number(input.years);
    var spread = SPREAD[m.data];

    // Остаточная стоимость (оценка модели)
    var kmPenalty = 1 - 0.012 * Math.max(0, (km - 15000) / 10000) * years;
    var resid = m.price * (1 - m.dep1) * Math.pow(1 - m.dep, years - 1) * Math.max(0.5, kmPenalty);
    var lossMid = m.price - resid;
    var lossLow = m.price - Math.min(m.price, resid * (1 + spread.resid)); // верхняя граница остаточной стоимости не выше цены покупки
    var lossHigh = m.price - resid * (1 - spread.resid);

    // Обслуживание и ремонт (оценка модели)
    var maintMid = 0;
    for (var y = 1; y <= years; y++) maintMid += m.maint + m.perKm * km * (1 + 0.12 * (y - 1));
    var ownM = input.ownMaintenance !== undefined && input.ownMaintenance !== '' && input.ownMaintenance !== null ? Number(input.ownMaintenance) : null;
    var maintLow = maintMid * (1 - spread.maint), maintHigh = maintMid * (1 + spread.maint);

    // По тарифам
    var fuel = km * years * m.cons / 100 * FUEL_PRICE[m.fuel];
    var insMid = (m.price * 0.045 + 9000) * years;
    var ownI = input.ownInsurance !== undefined && input.ownInsurance !== '' && input.ownInsurance !== null ? Number(input.ownInsurance) * years : null;
    var tax = m.hp * taxRate(m.hp) * years;

    var lines = [
      { key: 'purchase', title: 'Покупка', kind: 'fixed', note: 'цена комплектации', value: m.price, low: m.price, high: m.price, memo: true },
      { key: 'loss', title: 'Потеря стоимости при перепродаже', kind: 'model', note: 'оценка', value: round(lossMid), low: round(lossLow), high: round(lossHigh), data: m.data },
      { key: 'fuel', title: 'Топливо', kind: 'tariff', note: 'по пробегу и тарифу', value: round(fuel), low: round(fuel), high: round(fuel) },
      { key: 'insurance', title: 'Страховка', kind: ownI !== null ? 'own' : 'tariff', note: ownI !== null ? 'ваша цифра' : 'по тарифу', value: round(ownI !== null ? ownI : insMid), low: round(ownI !== null ? ownI : insMid), high: round(ownI !== null ? ownI : insMid) },
      { key: 'tax', title: 'Транспортный налог', kind: 'tariff', note: 'по ставке региона', value: round(tax), low: round(tax), high: round(tax) },
      ownM !== null
        ? { key: 'maintenance', title: 'Обслуживание и ремонт', kind: 'own', note: 'ваша цифра', value: round(ownM), low: round(ownM), high: round(ownM) }
        : { key: 'maintenance', title: 'Обслуживание и ремонт', kind: 'model', note: 'оценка', value: round(maintMid), low: round(maintLow), high: round(maintHigh), data: m.data }
    ];

    // Итог не включает цену покупки отдельной строкой: она учтена через потерю стоимости.
    var sum = { value: 0, low: 0, high: 0 };
    lines.forEach(function (l) { if (!l.memo) { sum.value += l.value; sum.low += l.low; sum.high += l.high; } });
    var months = years * 12;
    return {
      model: m.id, modelName: m.name, km: km, years: years, data: m.data,
      lines: lines,
      total: { value: round(sum.value), low: round(sum.low), high: round(sum.high) },
      perMonth: { value: round(sum.value / months), low: round(sum.low / months), high: round(sum.high / months) },
      confidence: m.data === 'many' ? 'many' : 'few'
    };
  }

  function formatRub(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0₽'; }

  return { MODELS: MODELS, LIMITS: LIMITS, byId: byId, validate: validate, calculate: calculate, formatRub: formatRub, FUEL_PRICE: FUEL_PRICE };
});
