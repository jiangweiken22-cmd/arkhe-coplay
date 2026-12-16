/* PLAYSEED integration hooks used by the original Tower Game callbacks. */
(function () {
  "use strict";
  var terminal = false;
  window.PlayseedTower = {
    failed: function (failures, score) {
      if (failures < 3 || terminal) return;
      terminal = true;
      window.parent.postMessage({ type: "playseed:complete", game: "tower-game", score: Number(score) || 0 }, "*");
    },
    replay: function () {
      if (!terminal) return;
      terminal = false;
      window.parent.postMessage({ type: "playseed:replay", game: "tower-game" }, "*");
    }
  };
})();
