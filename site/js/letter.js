/* Guide "Modèle de lettre de réclamation à une compagnie aérienne" (content/guides.py, LETTER).
   Fills the letter with the figures of the flight compensation calculator, passed in the link of its result
   (static/js/calc.js, EU261.render): ?de=<airport>&a=<airport>&km=<distance>&type=delay|cancellation|denied
   &montant=<EUR per passenger>[&retard=<minutes late at arrival>]. Values are checked and inserted as text only.
   "Copier la lettre" copies the text of the letter. No data leaves the page. */
(function () {
  "use strict";
  var box = document.getElementById("letter");
  if (!box) return;
  var ta = document.getElementById("letter-text"), note = document.getElementById("letter-prefill"), btn = document.getElementById("letter-copy");
  var AMOUNTS = [125, 200, 250, 300, 400, 600];   // EU261 Art. 7(1), and halved under Art. 7(2)
  var TYPES = { delay: "delay", cancellation: "cancel", denied: "denied" };   // values of the calculator's "eu-kind" field

  function label(s) {
    s = String(s || "").replace(/\s+/g, " ").trim();
    if (!s || s.length > 100 || !/^[\p{L}\p{N} ()'’.,\-–\/&]+$/u.test(s)) return null;
    return s;
  }
  function whole(s, lo, hi) {
    s = String(s || "").trim();
    if (!/^\d{1,6}$/.test(s)) return null;
    var n = Number(s);
    return n >= lo && n <= hi ? n : null;
  }
  function thousands(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function hours(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return h + " h" + (m ? " " + (m < 10 ? "0" : "") + m + " min" : "");
  }
  function swap(text, a, b) { return text.split(a).join(b); }

  var q;
  try { q = new URLSearchParams(window.location.search); } catch (e) { q = null; }
  if (q) {
    var de = label(q.get("de")), to = label(q.get("a")), km = whole(q.get("km"), 1, 20000), amount = whole(q.get("montant"), 1, 600),
        type = q.get("type"), late = whole(q.get("retard"), 0, 6000);
    if (de && to && km && amount && AMOUNTS.indexOf(amount) >= 0 && TYPES[type]) {
      var t = ta.value;
      if (type !== "delay") t = swap(t, ta.getAttribute("data-delay"), ta.getAttribute("data-" + TYPES[type]));
      t = swap(t, "[aéroport de départ]", de);
      t = swap(t, "[aéroport d'arrivée]", to);
      t = swap(t, "[distance]", thousands(km));
      t = swap(t, "[montant]", String(amount));
      if (type === "delay" && late !== null && late >= 180) t = swap(t, "[durée du retard]", hours(late));
      ta.value = t;
      note.textContent = "Lettre pré-remplie avec votre calcul : " + de + " → " + to + ", " + thousands(km) + " km, " + amount +
        " € par passager. Complétez les passages entre crochets, puis copiez la lettre.";
      note.hidden = false;
    }
  }

  btn.addEventListener("click", function () {
    function done() { btn.textContent = "Lettre copiée"; setTimeout(function () { btn.textContent = "Copier la lettre"; }, 2500); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); try { document.execCommand("copy"); done(); } catch (e) { /* the text stays selected */ } });
    } else {
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* the text stays selected */ }
    }
  });
})();
