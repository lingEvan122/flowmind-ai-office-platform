/* Apply saved appearance before first paint (synchronous, no FOUC) */
(function () {
  try {
    var root = document.documentElement;
    var theme = localStorage.getItem("flowmind_theme") || "ocean";
    var mode = localStorage.getItem("flowmind_mode") || "light";
    var accent = localStorage.getItem("flowmind_accent") || "auto";
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-mode", mode);
    if (accent && accent !== "auto") {
      root.setAttribute("data-accent", accent);
    } else {
      root.removeAttribute("data-accent");
    }
  } catch (e) {}
})();
