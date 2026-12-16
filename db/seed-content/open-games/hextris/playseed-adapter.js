/* PLAYSEED integration: sandbox compatibility plus original game-over/restart observation. */
(function () {
  "use strict";
  try {
    document.cookie = "__playseed_cookie_probe__=1; path=/";
    document.cookie = "__playseed_cookie_probe__=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  } catch (_) {
    var values = Object.create(null);
    window.Cookies.set = function (key, value) {
      values[String(key)] = String(value);
      return String(key) + "=" + String(value);
    };
    window.Cookies.get = function (key) {
      if (key === undefined) return Object.assign({}, values);
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : undefined;
    };
    window.Cookies.getJSON = function (key) {
      var value = window.Cookies.get(key);
      if (value === undefined) return undefined;
      try { return JSON.parse(value); } catch (_) { return value; }
    };
    window.Cookies.remove = function (key) { delete values[String(key)]; };
  }
  var terminal = false;
  function emit(type) { window.parent.postMessage({ type: type, game: "hextris" }, "*"); }
  var originalGameOver = window.gameOverDisplay;
  window.gameOverDisplay = function () {
    var result = originalGameOver.apply(this, arguments);
    if (!terminal) { terminal = true; emit("playseed:complete"); }
    return result;
  };
  function replay() {
    if (!terminal) return;
    terminal = false;
    emit("playseed:replay");
  }
  ["restart", "restartBtn"].forEach(function (id) {
    var element = document.getElementById(id);
    if (element) {
      element.addEventListener("mousedown", replay, true);
      element.addEventListener("touchstart", replay, true);
    }
  });
})();
