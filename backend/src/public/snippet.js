(function () {
  var script = document.currentScript;
  var key = script && script.getAttribute('data-key');
  if (!key) return;
  var endpoint = script.src.replace(/snippet\.js(\?.*)?$/, 'form');

  function submit(form, event) {
    event.preventDefault();
    var data = { key: key };
    new FormData(form).forEach(function (value, name) {
      if (typeof value === 'string') data[name] = value;
    });
    function done(ok) {
      form.dispatchEvent(new CustomEvent(ok ? 'tracleads:success' : 'tracleads:error', { bubbles: true }));
      if (ok) form.reset();
    }
    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (res) { done(res.ok); })
      .catch(function () { done(false); });
  }

  function init() {
    document.querySelectorAll('form[data-tracleads]').forEach(function (form) {
      form.addEventListener('submit', function (event) { submit(form, event); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
