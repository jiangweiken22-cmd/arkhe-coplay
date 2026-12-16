/* PLAYSEED integration: reports only the game's own terminal UI transitions. */
(function () {
  "use strict";
  var terminal = false;
  function emit(type, outcome) {
    window.parent.postMessage({ type: type, game: "2048", outcome: outcome || null }, "*");
  }
  function inspect() {
    var message = document.querySelector(".game-message");
    if (!message) return;
    var won = message.classList.contains("game-won");
    var over = message.classList.contains("game-over");
    if ((won || over) && !terminal) {
      terminal = true;
      emit("playseed:complete", won ? "won" : "game-over");
    } else if (!won && !over && terminal) {
      terminal = false;
      emit("playseed:replay");
    }
  }
  var target = document.querySelector(".game-message");
  if (target) new MutationObserver(inspect).observe(target, { attributes: true, childList: true, subtree: true });
  inspect();
})();
