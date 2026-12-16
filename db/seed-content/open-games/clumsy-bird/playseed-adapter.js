/* PLAYSEED integration: observes the original melonJS state machine. */
(function () {
  "use strict";
  if (!window.me || !window.me.state || !window.game) return;
  var terminal = false;
  var originalChange = window.me.state.change;
  window.me.state.change = function (state) {
    var result = originalChange.apply(this, arguments);
    if (state === window.me.state.GAME_OVER && !terminal) {
      terminal = true;
      window.parent.postMessage({ type: "playseed:complete", game: "clumsy-bird", score: Number(window.game.data && window.game.data.score) || 0 }, "*");
    } else if (state === window.me.state.PLAY && terminal) {
      terminal = false;
      window.parent.postMessage({ type: "playseed:replay", game: "clumsy-bird" }, "*");
    }
    return result;
  };
})();
