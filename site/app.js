(function () {
  'use strict';
  var RC = window.RC;
  var page = document.body.getAttribute('data-page');

  // ---------- Помощники ----------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) node.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return node;
  }
  function params(obj) {
    var p = new URLSearchParams();
    Object.keys(obj).forEach(function (k) { if (obj[k] !== null && obj[k] !== undefined && obj[k] !== '') p.set(k, obj[k]); });
    return p.toString();
  }
  function setInvalid(fieldEl, message) {
    var control = fieldEl.querySelector('.field__control');
    var errorEl = fieldEl.querySelector('.field__error');
    var hintEl = fieldEl.querySelector('.field__hint');
    if (message) {
      fieldEl.setAttribute('data-invalid', 'true');
      control.setAttribute('aria-invalid', 'true');
      errorEl.textContent = message;
      control.setAttribute('aria-describedby', (hintEl ? hintEl.id + ' ' : '') + errorEl.id);
    } else {
      fieldEl.removeAttribute('data-invalid');
      control.removeAttribute('aria-invalid');
      control.setAttribute('aria-describedby', hintEl ? hintEl.id : '');
    }
  }
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function yearsText(n) {
    n = Number(n); var a = n % 10, b = n % 100, w = 'лет';
    if (a === 1 && b !== 11) w = 'год'; else if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) w = 'года';
    return n + ' ' + w;
  }
  function fillModels(select, exclude, placeholder) {
    select.textContent = '';
    if (placeholder) select.appendChild(el('option', { value: '', text: placeholder }));
    RC.MODELS.forEach(function (m) { if (m.id !== exclude) select.appendChild(el('option', { value: m.id, text: m.name })); });
  }

  // ---------- Главная ----------
  function initHome() {
    var form = document.getElementById('calc-form');
    var select = document.getElementById('model');
    fillModels(select, null, 'Выберите автомобиль');
    var qs = new URLSearchParams(location.search);
    if (qs.get('model')) select.value = qs.get('model');
    if (qs.get('km')) document.getElementById('km').value = qs.get('km');
    if (qs.get('years')) document.getElementById('years').value = qs.get('years');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = { model: select.value, km: document.getElementById('km').value, years: document.getElementById('years').value };
      var errors = RC.validate(data);
      if (!data.model) errors.model = 'Выберите автомобиль из списка';
      var first = null;
      ['model', 'km', 'years'].forEach(function (name) {
        var f = form.querySelector('[data-field="' + name + '"]');
        setInvalid(f, errors[name] || '');
        if (errors[name] && !first) first = f.querySelector('.field__control');
      });
      if (first) { first.focus(); return; }
      var fail = form.querySelector('input[name="fail"]').checked ? '1' : '';
      location.href = 'result.html?' + params({ model: data.model, km: data.km, years: data.years, fail: fail });
    });
  }

  // ---------- Результат ----------
  var out, input, second, failMode, timers = [];

  function stateFromUrl() {
    var qs = new URLSearchParams(location.search);
    input = { model: qs.get('model') || '', km: qs.get('km') || '', years: qs.get('years') || '', ownInsurance: qs.get('ins') || '', ownMaintenance: qs.get('maint') || '' };
    second = qs.get('b') || '';
    failMode = qs.get('fail') === '1';
  }
  function currentUrl(extra) {
    var base = { model: input.model, km: input.km, years: input.years, ins: input.ownInsurance, maint: input.ownMaintenance, b: second };
    Object.keys(extra || {}).forEach(function (k) { base[k] = extra[k]; });
    return 'result.html?' + params(base);
  }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function show(nodes) { out.textContent = ''; nodes.forEach(function (n) { out.appendChild(n); }); }
  function notice(tone, title, text, actions) {
    var kids = [el('p', { class: 'notice__title', text: title })];
    if (text) kids.push(el('p', { text: text }));
    if (actions && actions.length) kids.push(el('div', { class: 'notice__actions' }, actions));
    var attrs = { class: 'notice', 'data-tone': tone };
    if (tone === 'error') attrs.role = 'alert';
    return el('div', attrs, kids);
  }
  function backLink(text) { return el('a', { class: 'btn btn--secondary', href: 'index.html?' + params({ model: input.model, km: input.km, years: input.years }), text: text || 'Изменить условия' }); }

  function renderEmpty() {
    show([el('div', { class: 'card' }, [
      el('h1', { text: 'Здесь появится оценка' }),
      el('p', { class: 'lead', text: 'Выберите автомобиль и укажите пробег и срок владения. Расчёт займёт несколько секунд.' }),
      el('div', {}, [el('a', { class: 'btn', href: 'index.html', text: 'Выбрать автомобиль' })])
    ])]);
  }
  function renderUnknown() {
    var links = RC.MODELS.slice(0, 3).map(function (m) {
      return el('li', {}, [el('a', { href: currentUrl({ model: m.id, b: '' }), text: m.name })]);
    });
    show([el('div', { class: 'card' }, [
      el('h1', { text: 'Этой модели пока нет в базе' }),
      notice('warning', 'Мы не считаем эту машину', 'Сейчас доступны пять примеров. Вот похожие:'),
      el('ul', { class: 'inline-links' }, links),
      el('div', {}, [backLink('Выбрать другую')])
    ])]);
  }
  function renderInvalid(errors) {
    var items = Object.keys(errors).map(function (k) { return el('li', { text: errors[k] }); });
    show([el('div', { class: 'card' }, [
      el('h1', { text: 'Проверьте условия' }),
      notice('warning', 'Некоторые значения выглядят неправдоподобно', ''),
      el('ul', {}, items),
      el('div', {}, [backLink('Исправить условия')])
    ])]);
  }

  function skeletonBlock(label, stage) {
    return el('div', { class: 'skeleton', 'data-stage': stage }, [
      el('p', { class: 'loader-label', text: label }),
      el('div', { class: 'skeleton__bar skeleton__bar--wide' }),
      el('div', { class: 'skeleton__bar' }),
      el('div', { class: 'skeleton__bar' })
    ]);
  }
  function renderLoading(stage) {
    var m = RC.byId(input.model);
    var list = el('div', { class: 'stack' }, [
      skeletonBlock(stage >= 1 ? 'Топливо, страховка и налог посчитаны по тарифам' : 'Считаем топливо, страховку и налог…', stage >= 1 ? 'done' : 'running'),
      skeletonBlock('Оцениваем потерю стоимости и расходы на ремонт…', 'running')
    ]);
    show([el('div', { class: 'card' }, [
      el('h1', { text: m.name }),
      el('p', { class: 'lead', text: 'Считаем. Обычно это занимает 3–5 секунд.' }),
      list,
      el('div', {}, [el('button', { class: 'btn', type: 'button', disabled: true, 'aria-busy': 'true', text: 'Считаем…' })])
    ])]);
  }
  function renderError() {
    var retry = el('a', { class: 'btn', href: currentUrl({ fail: '' }), text: 'Повторить расчёт' });
    show([el('div', { class: 'card' }, [
      el('h1', { text: RC.byId(input.model).name }),
      notice('error', 'Не удалось получить оценку модели', 'Тарифные статьи посчитаны, но потерю стоимости и расходы на ремонт оценить не вышло. Ваши условия сохранены: пробег ' + num(input.km) + ' км в год, срок ' + yearsText(input.years) + '.', [retry, backLink()])
    ])]);
  }

  function rangeBar(line, res, perUnit) {
    var lo = line.low, hi = line.high, mid = line.value;
    var min = lo - (hi - lo) * 0.35, max = hi + (hi - lo) * 0.35;
    var pct = function (v) { return Math.max(0, Math.min(100, (v - min) / (max - min) * 100)); };
    var span = el('div', { class: 'range__span', style: 'left:' + pct(lo) + '%;width:' + (pct(hi) - pct(lo)) + '%' });
    var midEl = el('div', { class: 'range__mid', style: 'left:' + pct(mid) + '%' });
    return el('div', { class: 'range', role: 'img', 'aria-label': 'Диапазон: от ' + RC.formatRub(lo) + ' до ' + RC.formatRub(hi) + ', ожидаемое значение ' + RC.formatRub(mid) }, [
      el('div', { class: 'range__track' }, [span, midEl]),
      el('div', { class: 'range__scale', 'aria-hidden': 'true' }, [el('span', { text: RC.formatRub(lo) }), el('span', { text: RC.formatRub(hi) })])
    ]);
  }
  function badgeFor(line) {
    if (line.kind === 'model') return el('span', { class: 'badge', 'data-data': line.data, text: line.data === 'many' ? 'Оценка · много данных по этой модели' : 'Оценка · мало данных, оценка грубая' });
    if (line.kind === 'own') return el('span', { class: 'badge', 'data-data': 'own', text: 'Ваша цифра' });
    return el('span', { class: 'badge', 'data-data': 'tariff', text: 'По тарифу' });
  }
  function costRow(line, res) {
    var cls = 'cost-row' + (line.memo ? ' cost-row--memo' : '');
    var title = el('span', { class: 'cost-row__title' }, [line.title, el('span', { class: 'cost-row__note', text: line.memo ? 'учтена через потерю стоимости' : '' })]);
    var value = el('span', { class: 'cost-row__value', text: (line.kind === 'model' ? 'примерно ' : '') + RC.formatRub(line.value) });
    var kids = [title, value];
    if (!line.memo) kids.push(el('div', { class: 'cost-row__range' }, [badgeFor(line)]));
    if (line.kind === 'model') kids.push(el('div', { class: 'cost-row__range' }, [rangeBar(line, res)]));
    return el('div', { class: cls }, kids);
  }
  function summaryCard(res) {
    return el('section', { class: 'card summary', 'aria-labelledby': 'res-title' }, [
      el('div', { class: 'summary__row' }, [el('span', { class: 'badge', 'data-data': res.confidence, text: res.confidence === 'many' ? 'Много данных по этой модели' : 'Мало данных, оценка грубая' }), el('span', { class: 'muted', text: 'Пробег ' + num(res.km) + ' км в год · ' + yearsText(res.years) })]),
      el('h1', { id: 'res-title', text: res.modelName }),
      el('p', { class: 'summary__money', text: 'Примерно ' + RC.formatRub(res.perMonth.value) + ' в месяц' }),
      el('p', { class: 'muted', text: 'Диапазон оценки: ' + RC.formatRub(res.perMonth.low) + ' – ' + RC.formatRub(res.perMonth.high) + ' в месяц' }),
      el('p', { text: 'За ' + yearsText(res.years) + ' примерно ' + RC.formatRub(res.total.value) + ' (диапазон ' + RC.formatRub(res.total.low) + ' – ' + RC.formatRub(res.total.high) + ').' })
    ]);
  }
  function receipt(res) {
    var rows = res.lines.map(function (l) { return costRow(l, res); });
    rows.push(el('div', { class: 'cost-row cost-row--total' }, [
      el('span', { class: 'cost-row__title', text: 'Итого расходов за срок' }),
      el('span', { class: 'cost-row__value', text: 'примерно ' + RC.formatRub(res.total.value) })
    ]));
    return el('section', { class: 'card', 'aria-labelledby': 'receipt-title' }, [
      el('div', { class: 'receipt__head' }, [el('h2', { id: 'receipt-title', text: 'Из чего складывается' }), el('span', { class: 'muted', text: 'как в чеке' })]),
      el('div', { class: 'receipt' }, rows)
    ]);
  }
  function compareTable(a, b) {
    var nameA = a.modelName, nameB = b.modelName;
    var body = el('tbody', {}, a.lines.filter(function (l) { return !l.memo; }).map(function (la, i) {
      var lb = b.lines.filter(function (l) { return !l.memo; })[i];
      return el('tr', {}, [el('td', { text: la.title }), el('td', { text: RC.formatRub(la.value) }), el('td', { text: RC.formatRub(lb.value) })]);
    }));
    var diff = b.total.value - a.total.value;
    var overlap = !(a.total.high < b.total.low || b.total.high < a.total.low);
    var abs = RC.formatRub(Math.abs(diff));
    var sentence = overlap
      ? 'За ' + yearsText(a.years) + ' разница примерно ' + abs + ', но диапазоны оценок пересекаются. Уверенно выбрать по этой цифре нельзя: проверьте страховку и обслуживание.'
      : 'Через ' + yearsText(a.years) + ' ' + (diff > 0 ? 'вторая машина' : 'первая машина') + ' выходит примерно на ' + abs + ' дороже. Диапазоны оценок не пересекаются.';
    var foot = el('tfoot', {}, [
      el('tr', {}, [el('td', { text: 'Итого за срок' }), el('td', { text: RC.formatRub(a.total.value) }), el('td', { text: RC.formatRub(b.total.value) })]),
      el('tr', {}, [el('td', { text: 'В месяц' }), el('td', { text: RC.formatRub(a.perMonth.value) }), el('td', { text: RC.formatRub(b.perMonth.value) })])
    ]);
    return el('section', { class: 'card', 'aria-labelledby': 'cmp-title' }, [
      el('h2', { id: 'cmp-title', text: 'Сравнение двух машин' }),
      notice('info', sentence, ''),
      el('div', { class: 'compare__wrap' }, [el('table', { class: 'compare' }, [
        el('caption', { class: 'visually-hidden', text: 'Расходы за срок владения, ₽' }),
        el('thead', {}, [el('tr', {}, [el('th', { scope: 'col', text: 'Статья' }), el('th', { scope: 'col', text: nameA }), el('th', { scope: 'col', text: nameB })])]),
        body, foot
      ])])
    ]);
  }

  function sidebar(res) {
    var form = el('form', { class: 'card', id: 'adjust', novalidate: true }, [
      el('h2', { text: 'Изменить допущения' }),
      fieldNum('adj-km', 'km', 'Пробег в год, км', input.km),
      fieldNum('adj-years', 'years', 'Срок, лет', input.years),
      fieldNum('adj-ins', 'ins', 'Своя страховка, ₽ в год', input.ownInsurance, 'Оставьте пустым, чтобы взять тариф'),
      fieldNum('adj-maint', 'maint', 'Свои расходы на обслуживание, ₽ за срок', input.ownMaintenance, 'Оставьте пустым, чтобы взять оценку модели'),
      el('button', { class: 'btn btn--secondary', type: 'button', id: 'reset-own', text: 'Сбросить свои цифры' })
    ]);
    var sel = el('select', { class: 'field__control', id: 'cmp-select' });
    fillModels(sel, input.model, 'Выберите вторую машину');
    sel.value = second;
    var cmp = el('div', { class: 'card' }, [
      el('h2', { text: 'Сравнить' }),
      el('div', { class: 'field' }, [el('label', { class: 'field__label', for: 'cmp-select', text: 'Вторая машина' }), sel])
    ]);
    var share = el('div', { class: 'card', id: 'share-card' }, [
      el('h2', { text: 'Поделиться' }),
      el('button', { class: 'btn btn--secondary', type: 'button', id: 'copy-link', text: 'Скопировать ссылку' }),
      el('button', { class: 'btn btn--secondary', type: 'button', id: 'complain', text: 'Цифра выглядит неправдоподобно' }),
      el('div', { id: 'side-notice', 'aria-live': 'polite' })
    ]);
    return el('aside', { class: 'sidebar', 'aria-label': 'Действия' }, [form, cmp, share]);
  }
  function fieldNum(id, name, label, value, hint) {
    var f = el('div', { class: 'field', 'data-field': name }, [
      el('label', { class: 'field__label', for: id, text: label }),
      el('input', { class: 'field__control', id: id, name: name, type: 'number', inputmode: 'numeric', value: value || '' }),
      hint ? el('span', { class: 'field__hint', id: id + '-hint', text: hint }) : null,
      el('span', { class: 'field__error', id: id + '-error' })
    ]);
    if (hint) f.querySelector('input').setAttribute('aria-describedby', id + '-hint');
    return f;
  }

  function renderResult() {
    var res = RC.calculate(input);
    var main = [summaryCard(res), receipt(res)];
    if (second && RC.byId(second)) {
      var resB = RC.calculate({ model: second, km: input.km, years: input.years, ownInsurance: '', ownMaintenance: '' });
      main.push(compareTable(res, resB));
    }
    show([el('div', { class: 'result-layout' }, [el('div', { class: 'result-main' }, main), sidebar(res)])]);
    wireSidebar();
    document.title = res.modelName + ': оценка стоимости владения — Реальная цена';
  }

  function wireSidebar() {
    var debounce;
    var form = document.getElementById('adjust');
    function read() {
      return { model: input.model, km: form.km.value, years: form.years.value, ownInsurance: form.ins.value, ownMaintenance: form.maint.value };
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.addEventListener('input', function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () {
        var next = read();
        var errors = RC.validate(next);
        ['km', 'years'].forEach(function (n) { setInvalid(form.querySelector('[data-field="' + n + '"]'), errors[n] || ''); });
        if (Object.keys(errors).length) return;
        input = next;
        history.replaceState(null, '', currentUrl());
        var focusId = document.activeElement && document.activeElement.id;
        renderResult();
        if (focusId) { var again = document.getElementById(focusId); if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch (e) {} } }
      }, 350);
    });
    document.getElementById('reset-own').addEventListener('click', function () {
      input.ownInsurance = ''; input.ownMaintenance = '';
      history.replaceState(null, '', currentUrl());
      renderResult();
      document.getElementById('reset-own').focus();
    });
    document.getElementById('cmp-select').addEventListener('change', function (e) {
      second = e.target.value;
      history.replaceState(null, '', currentUrl());
      renderResult();
      document.getElementById('cmp-select').focus();
    });
    var side = document.getElementById('side-notice');
    document.getElementById('copy-link').addEventListener('click', function () {
      var url = new URL(currentUrl(), location.href).href;
      var done = function () { side.textContent = ''; side.appendChild(notice('info', 'Ссылка скопирована', '')); };
      var fallback = function () { side.textContent = ''; side.appendChild(notice('info', 'Скопируйте ссылку вручную', url)); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, fallback); else fallback();
    });
    document.getElementById('complain').addEventListener('click', function () {
      side.textContent = '';
      side.appendChild(notice('info', 'Спасибо, что заметили', 'В прототипе жалобы никуда не отправляются. Попробуйте изменить допущения или вписать свою цифру.'));
    });
  }

  function run() {
    clearTimers();
    stateFromUrl();
    if (!input.model) return renderEmpty();
    if (!RC.byId(input.model)) return renderUnknown();
    var errors = RC.validate(input);
    if (Object.keys(errors).length) return renderInvalid(errors);
    var instant = new URLSearchParams(location.search).get('instant') === '1';
    if (instant && !failMode) return renderResult();
    renderLoading(0);
    timers.push(setTimeout(function () { renderLoading(1); }, instant ? 0 : 800));
    timers.push(setTimeout(function () { if (failMode) renderError(); else renderResult(); }, instant ? 0 : 2200));
  }

  if (page === 'home') initHome();
  else if (page === 'result') { out = document.getElementById('output'); run(); }
})();
