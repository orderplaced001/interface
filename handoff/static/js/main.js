// Проверка полей формы на клиенте. Текст ошибок пишем через textContent, исходные значения нигде не сохраняем.
(function () {
  'use strict';
  var form = document.getElementById('calc-form');
  if (!form) return;
  function check(field) {
    var control = field.querySelector('.field__control');
    var error = field.querySelector('.field__error');
    var hint = field.querySelector('.field__hint');
    var min = control.getAttribute('data-min'), max = control.getAttribute('data-max');
    var message = '';
    if (control.tagName === 'SELECT') { if (!control.value) message = 'Выберите автомобиль из списка'; }
    else if (min !== null) {
      var v = Number(control.value);
      if (control.value === '' || !isFinite(v)) message = 'Укажите значение числом';
      else if (v < Number(min) || v > Number(max)) message = 'Допустимо от ' + min + ' до ' + max;
    }
    if (message) {
      field.setAttribute('data-invalid', 'true'); control.setAttribute('aria-invalid', 'true');
      error.textContent = message; control.setAttribute('aria-describedby', (hint ? hint.id + ' ' : '') + error.id);
    } else {
      field.removeAttribute('data-invalid'); control.removeAttribute('aria-invalid');
      control.setAttribute('aria-describedby', hint ? hint.id : '');
    }
    return !message;
  }
  form.addEventListener('submit', function (e) {
    var fields = Array.prototype.slice.call(form.querySelectorAll('.field'));
    var results = fields.map(check);
    var firstBad = fields[results.indexOf(false)];
    if (firstBad) { e.preventDefault(); firstBad.querySelector('.field__control').focus(); }
  });
})();
