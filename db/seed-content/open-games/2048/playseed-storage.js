/* PLAYSEED sandbox compatibility: memory-only when localStorage is unavailable. */
(function () {
  "use strict";
  try {
    var probe = "__playseed_storage_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return;
  } catch (_) {}
  var values = Object.create(null);
  var memoryStorage = {
    getItem: function (key) { key = String(key); return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null; },
    setItem: function (key, value) { values[String(key)] = String(value); },
    removeItem: function (key) { delete values[String(key)]; },
    clear: function () { values = Object.create(null); },
    key: function (index) { return Object.keys(values)[index] || null; },
    get length() { return Object.keys(values).length; }
  };
  try { Object.defineProperty(window, "localStorage", { configurable: true, value: memoryStorage }); } catch (_) {}
})();
