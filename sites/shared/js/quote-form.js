/* Quote forms (.ldp-qf): send the lead as JSON to the Cloudflare Worker in worker/,
   which creates or updates the contact in GoHighLevel through the API.
   No API token lives in this file: the Worker holds it. */
(function () {
  'use strict';

  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // Set the production URL after `npm run deploy` in worker/.
  var ENDPOINT = LOCAL
    ? 'http://localhost:8787/submit'
    : 'https://ghl-api-worker.REPLACE-WITH-ACCOUNT.workers.dev/submit';
  // Each form names its service with data-service="..."; this is the fallback.
  var DEFAULT_SERVICE = 'Ceramic Coating';
  var TIMEOUT_MS = 15000;

  var MESSAGES = {
    name: 'Please enter your name.',
    phone: 'Please enter a phone number with at least 10 digits.',
    email: 'Please enter a valid email address.',
  };

  // Error hint uses the phone number linked in the form itself, so each page shows its own.
  function callText(form) {
    var tel = form.querySelector('a[href^="tel:"]');
    var number = tel && tel.textContent.match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
    return number ? 'Please try again or call ' + number[0] + '.' : 'Please try again or call us.';
  }

  function fieldError(input) {
    var value = input.value.trim();
    if (input.name === 'phone') return value.replace(/\D/g, '').length >= 10 ? '' : MESSAGES.phone;
    if (input.required && !value) return MESSAGES[input.name] || 'This field is required.';
    if (input.type === 'email' && value && !input.validity.valid) return MESSAGES.email;
    return '';
  }

  function showError(input, message) {
    var box = document.getElementById(input.id + '-err');
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (box) {
      box.textContent = message;
      box.hidden = !message;
    }
  }

  function validate(form) {
    var first = null;
    Array.prototype.forEach.call(form.querySelectorAll('.ldp-qf__input'), function (input) {
      var message = fieldError(input);
      showError(input, message);
      if (message && !first) first = input;
    });
    if (first) first.focus();
    return !first;
  }

  // Landing page slug = its folder in sites/, e.g. /repo/ceramic-coating/ -> "ceramic-coating".
  function landingPage() {
    var parts = location.pathname.replace(/index\.html$/, '').split('/').filter(Boolean);
    return parts[parts.length - 1] || '';
  }

  function payload(form) {
    var data = {};
    new FormData(form).forEach(function (value, key) { data[key] = String(value).trim(); });
    data.services = [form.dataset.service || DEFAULT_SERVICE];
    data.landing_page = landingPage();
    return data;
  }

  function post(data) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = ctrl && setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS);
    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (!res.ok || !body.ok) throw new Error(body.error || 'HTTP ' + res.status);
          return body;
        });
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  function showDone(form, name) {
    var done = form.parentNode.querySelector('.ldp-qf__done');
    var first = (name || '').split(/\s+/)[0];
    if (!done) return;
    var who = done.querySelector('[data-qf-name]');
    if (who) who.textContent = first ? ', ' + first : '';
    form.hidden = true;
    done.hidden = false;
    done.focus();
  }

  function initForm(form) {
    var btn = form.querySelector('.ldp-qf__submit');
    var status = form.querySelector('.ldp-qf__status');
    var label = btn.textContent;

    // Preferred date can't be in the past.
    var date = form.elements.preferred_date;
    if (date) {
      var now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      date.min = now.toISOString().slice(0, 10);
    }

    // Clear a field's error as soon as it becomes valid.
    form.addEventListener('input', function (e) {
      var input = e.target;
      if (input.getAttribute('aria-invalid') === 'true' && !fieldError(input)) showError(input, '');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled || !validate(form)) return;

      var data = payload(form);
      btn.disabled = true;
      btn.textContent = 'Sending…';
      status.textContent = '';

      post(data)
        .then(function () { showDone(form, data.name); })
        .catch(function (err) {
          console.error('[quote-form]', err);
          status.textContent = "Sorry, we couldn't send your request. " + callText(form);
        })
        .finally(function () {
          btn.disabled = false;
          btn.textContent = label;
        });
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('form.ldp-qf__form'), initForm);
})();
