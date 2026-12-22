/* CalcPronto calculators. Same rules as the CalcPronto AI tools (MCP server).
   No tracking, no dependencies. Every page sets window.CP = {lang, locale, currency, t, page}. */
(function () {
  "use strict";
  var CP = window.CP || {};
  var T = CP.t || window.CPT || {};   // strings: /js/t-<lang>.js, loaded just before this file
  CP.t = T;
  var LOCALE = CP.locale || "en-US";

  // ------------------------------------------------------------ helpers
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function t(key, vars) {
    var s = T[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split("{" + k + "}").join(vars[k]); });
    return s;
  }
  function num(v) {
    if (v === null || v === undefined) return NaN;
    var s = String(v).trim().replace(/[\s  ']/g, "");
    if (s.indexOf(",") >= 0 && s.indexOf(".") >= 0) {
      s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else {
      s = s.replace(",", ".");
    }
    return s === "" ? NaN : Number(s);
  }
  function val(id) { var el = document.getElementById(id); return el ? num(el.value) : NaN; }
  function fmt(x, digits) {
    if (!isFinite(x)) return "—";
    var d = digits === undefined ? 2 : digits;
    return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
  }
  function money(x, cur) {
    if (!isFinite(x)) return "—";
    try {
      return new Intl.NumberFormat(LOCALE, { style: "currency", currency: cur || CP.currency || "EUR" }).format(x);
    } catch (e) { return fmt(x) + " " + (cur || ""); }
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // Stacked bar showing how a total splits (parts: [{l: label, v: value}], zero or missing parts are dropped).
  var CHART_COLORS = ["#26302a", "#c2542d", "#9fb39a", "#b42318"];
  function chart(parts) {
    parts = parts.filter(function (p) { return isFinite(p.v) && p.v > 0; });
    var total = parts.reduce(function (a, p) { return a + p.v; }, 0);
    if (parts.length < 2 || !(total > 0)) return "";
    var bar = "", legend = "";
    parts.forEach(function (p, i) {
      var pct = p.v / total * 100, col = CHART_COLORS[i % CHART_COLORS.length];
      bar += "<i style='width:" + pct.toFixed(2) + "%;background:" + col + "'></i>";
      legend += "<li><i style='background:" + col + "'></i>" + esc(p.l) + " <span>" + fmt(pct, 1) + (CP.lang === "en" ? "%" : " %") + "</span></li>";
    });
    return "<div class='chart'><div class='chart-bar' aria-hidden='true'>" + bar + "</div><ul class='chart-legend'>" + legend + "</ul></div>";
  }
  // "What next" box under a result: links to the decision guides (CP.tips, set by build.py for the pages that have guides).
  // A tip with a "when" key is shown only if flags[when] is true. A tip with "query": true gets flags.query appended to
  // its link (the flight calculator passes its figures to the prefilled letter of the guide).
  function tips(flags) {
    var list = (CP.tips || []).filter(function (x) { return !x.when || (flags && flags[x.when]); });
    if (!list.length) return "";
    var h = "<div class='next'><b>" + esc(CP.tipsTitle || "") + "</b><ul>";
    list.forEach(function (x) {
      var url = x.url + (x.query && flags && flags.query ? "?" + flags.query : "");
      h += "<li><span>" + esc(x.text) + "</span><a class='btn' href='" + esc(url) + "'>" + esc(x.label) + "</a></li>";
    });
    return h + "</ul></div>";
  }
  // Partner offer inside the result (CP.offer, set by build.py from content/result_offers.py): ONE line that repeats the
  // visitor's figure, the visible "advertisement" label and one sponsored link. `variant` picks the sentence, `vars`
  // fills it ({x} amount, {n} days, {d} date). Nothing in the embedded calculators (/embed/, shown on other sites).
  function offerLine(variant, vars) {
    var o = CP.offer, s = o && o.text && o.text[variant];
    if (!s || (document.body && document.body.classList.contains("embed"))) return "";
    Object.keys(vars || {}).forEach(function (k) { s = s.split("{" + k + "}").join(vars[k]); });
    return "<div class='action offer-line' data-offer='" + esc(o.key) + "'><small class='partner-tag'>" + esc(o.tag) + "</small><p>" + esc(s) +
      "</p><a class='cta' href='" + esc(o.url) + "' rel='sponsored nofollow noopener' target='_blank'>" + esc(o.cta) + "</a></div>";
  }
  function longDate(n) {
    return new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(n * 86400000));
  }
  function currency() { var el = document.getElementById("currency"); return el ? el.value : (CP.currency || "EUR"); }

  // Dates as day numbers (UTC) to avoid time-zone and DST issues.
  function dayNum(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
    if (!m) return NaN;
    var d = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var back = new Date(d);
    if (back.getUTCMonth() !== +m[2] - 1) return NaN;
    return Math.round(d / 86400000);
  }
  function isoOf(n) { return new Date(n * 86400000).toISOString().slice(0, 10); }
  function showDate(n) {
    return new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(n * 86400000));
  }
  function weekday(n) { return new Date(n * 86400000).getUTCDay(); } // 0 = Sunday
  function todayNum() {
    var d = new Date();
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  // ------------------------------------------------------------ loans (same formulas as loancalc engine)
  function payment(P, r, n) {
    if (n <= 0) return NaN;
    if (r === 0) return P / n;
    return P * r / (1 - Math.pow(1 + r, -n));
  }

  var Loan = {
    compute: function (P, ratePct, years, insPct, fees) {
      var n = Math.round(years * 12), r = ratePct / 100 / 12;
      var pay = payment(P, r, n);
      var ins = P * (insPct || 0) / 100 / 12;
      var rows = [], bal = P, acc = { paid: 0, interest: 0, principal: 0 };
      for (var k = 1; k <= n && bal > 0.005; k++) {
        var it = bal * r, pr = Math.min(pay - it, bal);
        bal -= pr;
        acc.paid += it + pr; acc.interest += it; acc.principal += pr;
        if (k % 12 === 0 || k === n || bal <= 0.005) {
          rows.push({ year: Math.ceil(k / 12), paid: acc.paid, interest: acc.interest, principal: acc.principal, balance: Math.max(bal, 0) });
          acc = { paid: 0, interest: 0, principal: 0 };
        }
      }
      var interest = pay * n - P;
      return { n: n, payment: pay, insurance: ins, paymentWithIns: pay + ins, interest: interest,
        totalIns: ins * n, fees: fees || 0, cost: interest + ins * n + (fees || 0), repaid: pay * n + ins * n, rows: rows };
    },
    render: function () {
      var P = val("loan-amount"), rate = val("loan-rate"), years = val("loan-years");
      var ins = val("loan-ins"); if (!isFinite(ins)) ins = 0;
      var fees = val("loan-fees"); if (!isFinite(fees)) fees = 0;
      var out = $("#result");
      if (!(P > 0) || !(rate >= 0 && rate <= 100) || !(years > 0 && years <= 50)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (ins > 5 || ins < 0) { out.innerHTML = "<p class='warn'>" + t("ins_too_high", { v: fmt(ins, 2) }) + "</p>"; return; }
      var c = currency(), res = Loan.compute(P, rate, years, ins, fees);
      var h = "<div class='big'><span>" + t("monthly_payment") + "</span><strong>" + money(res.payment, c) + "</strong></div>";
      if (ins > 0) h += "<div class='kv'><span>" + t("payment_with_insurance") + "</span><b>" + money(res.paymentWithIns, c) + "</b></div>";
      h += "<div class='kv'><span>" + t("number_of_payments") + "</span><b>" + res.n + "</b></div>";
      h += "<div class='kv'><span>" + t("total_interest") + "</span><b>" + money(res.interest, c) + "</b></div>";
      if (ins > 0) h += "<div class='kv'><span>" + t("total_insurance") + "</span><b>" + money(res.totalIns, c) + "</b></div>";
      if (fees > 0) h += "<div class='kv'><span>" + t("fees") + "</span><b>" + money(res.fees, c) + "</b></div>";
      h += "<div class='kv total'><span>" + t("total_cost") + "</span><b>" + money(res.cost, c) + "</b></div>";
      h += chart([{ l: t("ch_capital"), v: P }, { l: t("total_interest"), v: res.interest }, { l: t("total_insurance"), v: ins > 0 ? res.totalIns : 0 }, { l: t("fees"), v: fees > 0 ? res.fees : 0 }]);
      h += "<details><summary>" + t("amortization_table") + "</summary><div class='table-wrap'><table><thead><tr><th>" + t("year") + "</th><th>" + t("paid") + "</th><th>" + t("interest") + "</th><th>" + t("principal") + "</th><th>" + t("balance") + "</th></tr></thead><tbody>";
      res.rows.forEach(function (r) {
        h += "<tr><td>" + r.year + "</td><td>" + money(r.paid, c) + "</td><td>" + money(r.interest, c) + "</td><td>" + money(r.principal, c) + "</td><td>" + money(r.balance, c) + "</td></tr>";
      });
      h += "</tbody></table></div></details>";
      h += tips();                                                       // French pages only (CP.tips)
      out.innerHTML = h;
    }
  };

  var Capacity = {
    compute: function (income, debts, ratePct, years, ratio, insPct, down) {
      var budget = income * ratio / 100 - debts;
      if (budget <= 0) return { budget: 0, loan: 0, purchase: down };
      var n = Math.round(years * 12), r = ratePct / 100 / 12;
      var unit = payment(1, r, n) + (insPct || 0) / 100 / 12;
      var loan = budget / unit;
      // What the n payments repay over the loan: capital, interest, insurance (same formulas as Loan.compute)
      var interest = payment(loan, r, n) * n - loan, insurance = loan * (insPct || 0) / 100 / 12 * n;
      return { budget: budget, loan: loan, purchase: loan + down, n: n, interest: interest, insurance: insurance };
    },
    render: function () {
      var inc = val("cap-income"), debts = val("cap-debts"), rate = val("cap-rate"), years = val("cap-years"), ratio = val("cap-ratio");
      var ins = val("cap-ins"), down = val("cap-down");
      if (!isFinite(debts)) debts = 0; if (!isFinite(ins)) ins = 0; if (!isFinite(down)) down = 0;
      var out = $("#result");
      if (!(inc > 0) || !(rate >= 0) || !(years > 0 && years <= 40) || !(ratio > 0 && ratio <= 100)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (ins > 5 || ins < 0) { out.innerHTML = "<p class='warn'>" + t("ins_too_high", { v: fmt(ins, 2) }) + "</p>"; return; }
      var c = currency(), res = Capacity.compute(inc, debts, rate, years, ratio, ins, down);
      if (res.budget <= 0) { out.innerHTML = "<p class='warn'>" + t("cap_no_room") + "</p>"; return; }
      var h = "<div class='big'><span>" + t("max_loan") + "</span><strong>" + money(res.loan, c) + "</strong></div>";
      h += chart([{ l: t("ch_capital"), v: res.loan }, { l: t("total_interest"), v: res.interest }, { l: t("total_insurance"), v: res.insurance }]);
      h += "<div class='kv'><span>" + t("max_monthly_payment") + "</span><b>" + money(res.budget, c) + "</b></div>";
      h += "<div class='kv'><span>" + t("total_interest") + "</span><b>" + money(res.interest, c) + "</b></div>";
      if (ins > 0) h += "<div class='kv'><span>" + t("total_insurance") + "</span><b>" + money(res.insurance, c) + "</b></div>";
      if (down > 0) h += "<div class='kv total'><span>" + t("max_purchase") + "</span><b>" + money(res.purchase, c) + "</b></div>";
      h += "<p class='small'>" + t("cap_explain", { ratio: fmt(ratio, ratio % 1 ? 1 : 0), income: money(inc, c), debts: money(debts, c), budget: money(res.budget, c) }) + "</p>";
      h += tips({ ins: ins > 0 });                                       // French pages only (CP.tips)
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ VAT
  var VAT = {
    rates: CP.vatRates || {},
    // num / den rounded half away from zero, exact for integers up to 2^53 (den > 0)
    halfUp: function (num, den) {
      var s = num < 0 ? -1 : 1, a = Math.abs(num), q = Math.floor(a / den), r = a - q * den;
      while (r < 0) { q--; r += den; }
      while (r >= den) { q++; r -= den; }
      return s * (2 * r >= den ? q + 1 : q);
    },
    fillRates: function () {
      var cc = $("#vat-country").value, sel = $("#vat-rate"), r = VAT.rates[cc];
      if (!r) return;
      var list = [r.standard].concat(r.reduced || []);
      if (r.super_reduced) list.push(r.super_reduced);
      sel.innerHTML = list.map(function (x, i) {
        return "<option value='" + x + "'>" + fmt(x, x % 1 ? 1 : 0) + " %" + (i === 0 ? " (" + t("standard_rate") + ")" : "") + "</option>";
      }).join("") + "<option value='custom'>" + t("custom_rate") + "</option>";
      VAT.toggleCustom();
    },
    toggleCustom: function () {
      var box = $("#vat-custom-box");
      if (box) box.hidden = $("#vat-rate").value !== "custom";
    },
    render: function () {
      var amount = val("vat-amount"), mode = $("#vat-mode").value;
      var rateSel = $("#vat-rate").value, rate = rateSel === "custom" ? val("vat-custom") : num(rateSel);
      var out = $("#result");
      if (!isFinite(amount) || !(rate >= 0 && rate < 100)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      // Same rule as the euvat engine, in whole cents: one figure is rounded half-up, the other two follow from it,
      // so net + VAT = gross. Integer maths avoids float errors on exact half cents (36,15 € TTC at 20 % -> 30,13 € HT).
      var R = Math.round(rate * 10000), cents = VAT.halfUp(Math.round(amount * 1000), 10), netC, vatC, grossC;
      if (mode === "net") { netC = cents; vatC = VAT.halfUp(netC * R, 1000000); grossC = netC + vatC; }
      else { grossC = cents; netC = VAT.halfUp(grossC * 1000000, 1000000 + R); vatC = grossC - netC; }
      var net = netC / 100, vat = vatC / 100, gross = grossC / 100;
      var c = currency();
      var h = "<div class='kv'><span>" + t("net_amount") + "</span><b>" + money(net, c) + "</b></div>";
      h += "<div class='kv'><span>" + t("vat_amount", { rate: fmt(rate, rate % 1 ? 1 : 0) }) + "</span><b>" + money(vat, c) + "</b></div>";
      h += "<div class='big'><span>" + t("gross_amount") + "</span><strong>" + money(gross, c) + "</strong></div>";
      if ($("#vat-country").value === "FR" && vat > 0) h += offerLine("main", { x: money(vat, c) });  // French rules: France only
      h += "<p class='small'>" + (mode === "net" ? t("vat_formula_net", { rate: fmt(rate, rate % 1 ? 1 : 0) }) : t("vat_formula_gross", { rate: fmt(rate, rate % 1 ? 1 : 0) })) + "</p>";
      h += tips({ fr: $("#vat-country").value === "FR" });              // French rules: only when France is selected
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Schengen 90/180 (same rules as schengen engine)
  var Schengen = {
    LIMIT: 90, WINDOW: 180,
    collect: function () {
      var days = {}, errors = [];
      $all(".stay-row").forEach(function (row, i) {
        var a = dayNum($("input[name=entry]", row).value), b = dayNum($("input[name=exit]", row).value);
        if (isNaN(a) && isNaN(b)) return;
        if (isNaN(a)) { errors.push(t("sch_err_entry", { n: i + 1 })); return; }
        if (isNaN(b)) b = a;
        if (b < a) { errors.push(t("sch_err_order", { n: i + 1 })); return; }
        for (var d = a; d <= b && d - a < 3650; d++) days[d] = true;
      });
      return { days: Object.keys(days).map(Number).sort(function (x, y) { return x - y; }), errors: errors };
    },
    // number of sorted day numbers within [lo, hi] (binary search, like bisect in the Python engine)
    count: function (sorted, lo, hi) {
      if (hi < lo) return 0;
      function bound(x, strict) {
        var a = 0, b = sorted.length;
        while (a < b) { var m = (a + b) >> 1; if (strict ? sorted[m] <= x : sorted[m] < x) a = m + 1; else b = m; }
        return a;
      }
      return bound(hi, true) - bound(lo, false);
    },
    usedOn: function (sorted, d) { return Schengen.count(sorted, d - Schengen.WINDOW + 1, d); },
    usedWithTrip: function (past, start, d) {
      var lo = d - Schengen.WINDOW + 1, tlo = Math.max(start, lo);
      var trip = d >= tlo ? d - tlo + 1 : 0;
      return Schengen.count(past, lo, d) - Schengen.count(past, tlo, d) + trip;
    },
    latestExit: function (days, entry) {
      var past = days.filter(function (d) { return d < entry; });
      if (Schengen.usedWithTrip(past, entry, entry) > Schengen.LIMIT) return null;
      var d = entry;
      while (Schengen.usedWithTrip(past, entry, d) <= Schengen.LIMIT && d - entry < 400) d++;
      return d - 1;
    },
    earliestEntry: function (days, length, notBefore) {
      for (var off = 0; off < 800; off++) {
        var s = notBefore + off, past = days.filter(function (d) { return d < s; }), ok = true;
        for (var d = s; d < s + length; d++) { if (Schengen.usedWithTrip(past, s, d) > Schengen.LIMIT) { ok = false; break; } }
        if (ok) return s;
      }
      return null;
    },
    addRow: function (entry, exit) {
      var tpl = $("#stay-template"), box = $("#stays");
      var node = tpl.content.firstElementChild.cloneNode(true);
      if (entry) $("input[name=entry]", node).value = entry;
      if (exit) $("input[name=exit]", node).value = exit;
      $("button.remove", node).addEventListener("click", function () { node.remove(); Schengen.render(); });
      $all("input", node).forEach(function (el) { el.addEventListener("input", Schengen.render); el.addEventListener("change", Schengen.render); });
      box.appendChild(node);
    },
    render: function () {
      var out = $("#result"), data = Schengen.collect();
      var control = dayNum($("#sch-control").value); if (isNaN(control)) control = todayNum();
      if (data.errors.length) { out.innerHTML = "<p class='warn'>" + data.errors.map(esc).join("<br>") + "</p>"; return; }
      var used = Schengen.usedOn(data.days, control), left = Math.max(Schengen.LIMIT - used, 0);
      var entry = dayNum($("#sch-entry").value);
      var h = "<div class='big'><span>" + t("sch_days_left", { date: showDate(control) }) + "</span><strong>" + left + " / 90</strong></div>";
      if (isNaN(entry) && left > 0) h += offerLine(left === 1 ? "left1" : "left", { n: String(left) });
      h += "<div class='kv'><span>" + t("sch_days_used") + "</span><b>" + used + "</b></div>";
      h += "<div class='kv'><span>" + t("sch_window") + "</span><b>" + showDate(control - 179) + " " + showDate(control) + "</b></div>";
      if (used > 90) h += "<p class='warn'>" + t("sch_overstay", { n: used - 90 }) + "</p>";
      var inWin = data.days.filter(function (d) { return d >= control - 179 && d <= control; });
      if (inWin.length) h += "<div class='kv'><span>" + t("sch_next_release") + "</span><b>" + showDate(inWin[0] + 180) + "</b></div>";
      if (!isNaN(entry)) {
        var last = Schengen.latestExit(data.days, entry);
        if (last === null) {
          var nxt = Schengen.earliestEntry(data.days, 1, entry);
          h += "<p class='warn'>" + t("sch_cannot_enter", { date: showDate(entry) }) + (nxt !== null ? " " + t("sch_earliest", { date: showDate(nxt) }) : "") + "</p>";
        } else {
          h += "<div class='big alt'><span>" + t("sch_latest_exit", { date: showDate(entry) }) + "</span><strong>" + showDate(last) + "</strong></div>";
          h += offerLine("stay", { d: longDate(last) });
          h += "<div class='kv'><span>" + t("sch_max_days") + "</span><b>" + (last - entry + 1) + "</b></div>";
        }
      }
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ business days
  var BizDays = {
    cache: {},
    load: function (cc, cb) {
      if (BizDays.cache[cc]) return cb(BizDays.cache[cc]);
      if (CP.holidays && CP.holidays.country === cc) { BizDays.cache[cc] = CP.holidays; return cb(CP.holidays); }
      fetch((CP.base || "/") + "data/holidays/" + cc + ".json").then(function (r) { return r.json(); }).then(function (d) {
        BizDays.cache[cc] = d; cb(d);
      }).catch(function () { $("#result").innerHTML = "<p class='warn'>" + t("load_error") + "</p>"; });
    },
    calendar: function (data, sub) {
      var map = {};
      Object.keys(data.national).forEach(function (k) { map[k] = data.national[k]; });
      var s = sub && data.subdivisions[sub];
      if (s) {
        (s.not_observed || []).forEach(function (k) { delete map[k]; });
        Object.keys(s.extra || {}).forEach(function (k) { map[k] = s.extra[k]; });
      }
      return map;
    },
    name: function (entry) { return entry[CP.lang] || entry.en || Object.keys(entry).map(function (k) { return entry[k]; })[0]; },
    fillSubdivisions: function (data) {
      var sel = $("#bd-region"), box = $("#bd-region-box");
      var keys = Object.keys(data.subdivisions || {});
      if (!keys.length) { box.hidden = true; sel.innerHTML = ""; return; }
      box.hidden = false;
      keys.sort(function (a, b) { return data.subdivisions[a].name.localeCompare(data.subdivisions[b].name); });
      sel.innerHTML = "<option value=''>" + t("bd_national_only") + "</option>" + keys.map(function (k) {
        return "<option value='" + esc(k) + "'>" + esc(data.subdivisions[k].name) + "</option>";
      }).join("");
      if (CP.region && data.subdivisions[CP.region]) sel.value = CP.region;
    },
    inRange: function (data) { return { min: dayNum(data.years[0] + "-01-01"), max: dayNum(data.years[data.years.length - 1] + "-12-31") }; },
    render: function () {
      var cc = $("#bd-country").value;
      BizDays.load(cc, function (data) {
        if ($("#bd-region").dataset.cc !== cc) { BizDays.fillSubdivisions(data); $("#bd-region").dataset.cc = cc; }
        var cal = BizDays.calendar(data, $("#bd-region").value), rng = BizDays.inRange(data);
        var out = $("#result"), mode = $("#bd-mode").value;
        $("#bd-between").hidden = mode !== "between";
        $("#bd-add").hidden = mode !== "add";
        var a = dayNum($("#bd-start").value);
        if (isNaN(a)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
        var sat = $("#bd-saturday") && $("#bd-saturday").checked;
        function isWeekend(d) { var w = weekday(d); return w === 0 || (w === 6 && !sat); }
        function isWork(d) { return !isWeekend(d) && !cal[isoOf(d)]; }
        var h = "", hits = [];
        if (mode === "between") {
          var b = dayNum($("#bd-end").value);
          if (isNaN(b)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
          var sign = 1; if (b < a) { var tmp = a; a = b; b = tmp; sign = -1; }
          if (a < rng.min || b > rng.max) { out.innerHTML = "<p class='warn'>" + t("bd_out_of_range", { from: data.years[0], to: data.years[data.years.length - 1] }) + "</p>"; return; }
          var incS = $("#bd-inc-start").checked, incE = $("#bd-inc-end").checked, count = 0, wk = 0;
          for (var d = a; d <= b; d++) {
            if ((d === a && !incS) || (d === b && !incE && d !== a)) continue;
            if (isWeekend(d)) wk++;
            else if (cal[isoOf(d)]) hits.push(d);
            else count++;
          }
          h += "<div class='big'><span>" + t("bd_result_between") + "</span><strong>" + sign * count + "</strong></div>";
          h += "<div class='kv'><span>" + t("bd_calendar_days") + "</span><b>" + (b - a + 1) + "</b></div>";
          h += "<div class='kv'><span>" + t("bd_weekend_days") + "</span><b>" + wk + "</b></div>";
          h += "<div class='kv'><span>" + t("bd_holidays_weekdays") + "</span><b>" + hits.length + "</b></div>";
        } else {
          var n = Math.round(val("bd-n"));
          if (!isFinite(n)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
          var step = n < 0 ? -1 : 1, left = Math.abs(n), d2 = a;
          while (left > 0) { d2 += step; if (d2 < rng.min || d2 > rng.max) break; if (isWork(d2)) left--; else if (cal[isoOf(d2)] && !isWeekend(d2)) hits.push(d2); }
          if (left > 0) { out.innerHTML = "<p class='warn'>" + t("bd_out_of_range", { from: data.years[0], to: data.years[data.years.length - 1] }) + "</p>"; return; }
          h += "<div class='big'><span>" + t("bd_result_add", { n: n }) + "</span><strong>" + showDate(d2) + "</strong></div>";
          h += "<div class='kv'><span>" + t("bd_calendar_days") + "</span><b>" + Math.abs(d2 - a) + "</b></div>";
        }
        if (hits.length) {
          h += "<details open><summary>" + t("bd_holidays_list") + "</summary><ul class='hol'>" + hits.map(function (d) {
            return "<li><time datetime='" + isoOf(d) + "'>" + showDate(d) + "</time> — " + esc(BizDays.name(cal[isoOf(d)])) + "</li>";
          }).join("") + "</ul></details>";
        }
        out.innerHTML = h;
      });
    }
  };

  // ------------------------------------------------------------ EU261 (same rules as eu261 engine)
  var EU261 = {
    EU: ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE","AX","GP","MQ","GF","RE","YT","MF","IS","NO","LI","CH"],
    AMOUNTS: { EU261: { a: 250, b: 400, c: 600, cur: "EUR" }, UK261: { a: 220, b: 350, c: 520, cur: "GBP" } },
    REDUCE: { a: 120, b: 180, c: 240 },
    airports: null,
    zone: function (c) { return c === "GB" ? "UK" : (EU261.EU.indexOf(c) >= 0 ? "EU" : "other"); },
    load: function (cb) {
      if (EU261.airports) return cb();
      fetch((CP.base || "/") + "data/airports.json").then(function (r) { return r.json(); }).then(function (d) {
        EU261.airports = d.airports; EU261.buildIndex(); cb();
      }).catch(function () { $("#result").innerHTML = "<p class='warn'>" + t("load_error") + "</p>"; });
    },
    buildIndex: function () {
      var list = $("#airport-list"); if (!list) return;
      EU261.index = Object.keys(EU261.airports).map(function (k) {
        var a = EU261.airports[k];
        return { code: k, label: k + " — " + (a[4] ? a[4] + ", " : "") + a[3] + " (" + a[2] + ")", key: (k + " " + a[4] + " " + a[3]).toLowerCase() };
      });
    },
    suggest: function (input) {
      var q = input.value.trim().toLowerCase(), list = $("#airport-list");
      if (!EU261.index || q.length < 2) return;
      var exact = [], other = [];
      for (var i = 0; i < EU261.index.length && exact.length + other.length < 40; i++) {
        var it = EU261.index[i];
        if (it.code.toLowerCase() === q) exact.push(it);
        else if (it.key.indexOf(q) >= 0) other.push(it);
      }
      list.innerHTML = exact.concat(other).slice(0, 12).map(function (it) { return "<option value='" + esc(it.label) + "'>"; }).join("");
    },
    // "John F. Kennedy International Airport (JFK)": name and code of the airport, for the prefilled letter of the guide
    // (notes in brackets and quotation marks dropped: the letter page accepts letters, digits and ( ) ' ’ . , - – / & only).
    place: function (c) { return EU261.airports[c][3].replace(/\s*\[[^\]]*\]/g, "").replace(/["´]/g, "").replace(/\s+/g, " ").trim() + " (" + c + ")"; },
    code: function (v) {
      var m = /^\s*([A-Za-z]{3})\b/.exec(v || "");
      if (!m) return null;
      var c = m[1].toUpperCase();
      return EU261.airports && EU261.airports[c] ? c : null;
    },
    km: function (a, b) {
      var R = 6371, p1 = a[0] * Math.PI / 180, p2 = b[0] * Math.PI / 180;
      var dp = p2 - p1, dl = (b[1] - a[1]) * Math.PI / 180;
      var h = Math.pow(Math.sin(dp / 2), 2) + Math.cos(p1) * Math.cos(p2) * Math.pow(Math.sin(dl / 2), 2);
      return 2 * R * Math.asin(Math.sqrt(h));
    },
    band: function (km, intra, regime) {
      if (km <= 1500) return "a";
      if (regime === "EU261" && intra) return "b";
      if (km <= 3500) return "b";
      return "c";
    },
    scope: function (za, zb, carrier) {
      var eu = false, uk = false, why = [];
      if (za === "EU") { eu = true; why.push("eu_dep"); }
      else if (zb === "EU" && carrier === "EU") { eu = true; why.push("eu_arr_eu_carrier"); }
      if (za === "UK") { uk = true; why.push("uk_dep"); }
      else if (zb === "UK" && (carrier === "UK" || carrier === "EU")) { uk = true; why.push("uk_arr"); }
      else if (zb === "EU" && carrier === "UK") { uk = true; why.push("uk_carrier_to_eu"); }
      return { eu: eu, uk: uk, why: why };
    },
    // Small screens: a bar fixed at the bottom repeats the partner button while the action box is out of view.
    sticky: function (amount) {
      var old = document.getElementById("sticky-cta"); if (old) old.remove();
      document.body.classList.remove("has-sticky");
      var box = document.querySelector("#result .action");
      if (!amount || !CP.claimUrl || !box) return;
      var bar = document.createElement("div"); bar.id = "sticky-cta"; bar.className = "sticky-cta";
      bar.innerHTML = "<span><small>" + t("partner_tag") + "</small><b>" + esc(amount) + "</b></span><a class='cta' href='" + esc(CP.claimUrl) + "' rel='sponsored nofollow noopener' target='_blank'>" + t("eu_claim_cta") + "</a>";
      document.body.appendChild(bar); document.body.classList.add("has-sticky");
      if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { bar.hidden = en[0].isIntersecting; }).observe(box);
    },
    claim: function (o, d, carrier, kind, p) {
      var A = EU261.airports[o], B = EU261.airports[d];
      var za = EU261.zone(A[2]), zb = EU261.zone(B[2]);
      var km = EU261.km(A, B), intra = za === "EU" && zb === "EU";
      var sc = EU261.scope(za, zb, carrier);
      var regimes = []; if (sc.eu) regimes.push("EU261"); if (sc.uk) regimes.push("UK261");
      var res = { km: km, regimes: regimes, scope: sc, results: {} };
      regimes.forEach(function (reg) {
        var cat = EU261.band(km, intra, reg), full = EU261.AMOUNTS[reg][cat], e = { band: cat, amount: 0, eligible: false, why: [], reduction: null, cur: EU261.AMOUNTS[reg].cur };
        if (kind === "delay") {
          if (p.delay < 180) e.why.push("delay_under_3h");
          else if (p.extraordinary) e.why.push("extraordinary");
          else { e.eligible = true; e.amount = full; e.why.push("delay_3h"); if (cat === "c" && p.delay < 240) e.reduction = "reduce_delay_c"; }
        } else if (kind === "cancellation") {
          var early = p.early, late = p.late, exempt = false, n = p.notice;
          if (n >= 14) { exempt = true; e.why.push("cancel_14d"); }
          else if (n >= 7 && early !== null && late !== null && early <= 120 && late < 240) { exempt = true; e.why.push("cancel_7_13_rerouted"); }
          else if (n < 7 && early !== null && late !== null && early <= 60 && late < 120) { exempt = true; e.why.push("cancel_lt7_rerouted"); }
          if (!exempt) {
            if (p.extraordinary) e.why.push("extraordinary");
            else { e.eligible = true; e.amount = full; e.why.push("cancel_due"); if (late !== null && late <= EU261.REDUCE[cat]) e.reduction = "reduce_reroute"; }
          }
        } else {
          if (p.volunteered) e.why.push("db_volunteer");
          else if (p.grounds) e.why.push("db_grounds");
          else { e.eligible = true; e.amount = full; e.why.push("db_due"); if (p.late !== null && p.late <= EU261.REDUCE[cat]) e.reduction = "reduce_reroute"; }
        }
        res.results[reg] = e;
      });
      return res;
    },
    minutes: function (hId, mId) {
      var h = val(hId), m = val(mId);
      if (!isFinite(h) && !isFinite(m)) return null;
      return (isFinite(h) ? h : 0) * 60 + (isFinite(m) ? m : 0);
    },
    render: function () {
      var kind = $("#eu-kind").value;
      $all("[data-kind]").forEach(function (el) { el.hidden = el.dataset.kind.split(" ").indexOf(kind) < 0; });
      EU261.load(function () {
        var out = $("#result"), o = EU261.code($("#eu-from").value), d = EU261.code($("#eu-to").value);
        if (!o || !d) { out.innerHTML = "<p class='hint'>" + t("eu_pick_airports") + "</p>"; return; }
        if (o === d) { out.innerHTML = "<p class='warn'>" + t("eu_same_airport") + "</p>"; return; }
        var p = {
          delay: EU261.minutes("eu-delay-h", "eu-delay-m"),
          notice: val("eu-notice"),
          early: EU261.minutes("eu-early-h", "eu-early-m"),
          late: EU261.minutes("eu-late-h", "eu-late-m"),
          extraordinary: $("#eu-extra").checked,
          volunteered: $("#eu-volunteer") && $("#eu-volunteer").checked,
          grounds: $("#eu-grounds") && $("#eu-grounds").checked
        };
        if (kind === "delay" && p.delay === null) { out.innerHTML = "<p class='hint'>" + t("eu_enter_delay") + "</p>"; return; }
        if (kind === "cancellation" && !isFinite(p.notice)) { out.innerHTML = "<p class='hint'>" + t("eu_enter_notice") + "</p>"; return; }
        var res = EU261.claim(o, d, $("#eu-carrier").value, kind, p);
        var shownAction = false, stickyAmount = null;
        var h = "<div class='kv'><span>" + t("eu_distance") + "</span><b>" + fmt(res.km, 0) + " km</b></div>";
        if (!res.regimes.length) {
          h += "<div class='big no'><span>" + t("eu_result") + "</span><strong>" + t("eu_not_covered") + "</strong></div><p class='small'>" + t("eu_not_covered_explain") + "</p>";
          out.innerHTML = h; return;
        }
        res.regimes.forEach(function (reg) {
          var e = res.results[reg];
          h += "<div class='big " + (e.eligible ? "" : "no") + "'><span>" + t("eu_result_regime", { regime: reg === "EU261" ? t("eu_regime_eu") : t("eu_regime_uk") }) + "</span><strong>" +
            (e.eligible ? money(e.amount, e.cur) + " " + t("eu_per_passenger") : t("eu_no_compensation")) + "</strong></div>";
          if (e.eligible && CP.claimUrl && !shownAction) {
            shownAction = true; stickyAmount = money(e.amount, e.cur) + " " + t("eu_per_passenger");
            h += "<div class='action'><b>" + esc(t("eu_claim_title_amt", { amount: stickyAmount })) + "</b><a class='cta' href='" + esc(CP.claimUrl) + "' rel='sponsored nofollow noopener' target='_blank'>" + t("eu_claim_cta") + "</a><p class='small'>" + t("eu_claim_note") + "</p></div>";
          }
          h += "<ul class='why'>" + e.why.map(function (k) { return "<li>" + t("eu_why_" + k) + "</li>"; }).join("") + "</ul>";
          if (e.reduction) h += "<p class='small'>" + t("eu_" + e.reduction, { min: money(e.amount / 2, e.cur) }) + "</p>";
        });
        if (res.regimes.length === 2) h += "<p class='small'>" + t("eu_both") + "</p>";
        h += "<p class='small'>" + t("eu_care_note") + "</p>";
        // French pages: guides under the result (CP.tips); an EU261 compensation passes its figures to the letter guide.
        var eu = res.results.EU261, q = "";
        if (eu && eu.eligible) {
          q = "de=" + encodeURIComponent(EU261.place(o)) + "&a=" + encodeURIComponent(EU261.place(d)) + "&km=" + Math.round(res.km) +
            "&type=" + kind + "&montant=" + eu.amount + (kind === "delay" ? "&retard=" + p.delay : "");
        }
        h += tips({ eligible: !!(eu && eu.eligible), query: q, extra: kind !== "denied" && p.extraordinary, wait: kind === "delay" });
        out.innerHTML = h;
        EU261.sticky(stickyAmount);
      });
    }
  };

  // ------------------------------------------------------------ French salary, gross to net (2026)
  // Same rules as the salaryfr engine of the CalcPronto AI tools. Integer cents, half-up rounding per line.
  var Salary = {
    PMSS: 400500, // cents
    // rates in thousandths of a percent (6.90 % -> 6900)
    R: { vieillesse_plafonnee: 6900, vieillesse_deplafonnee: 400, agirc_arrco_t1: 3150, agirc_arrco_t2: 8640,
         ceg_t1: 860, ceg_t2: 1080, cet: 140, apec: 24, alsace_moselle_maladie: 1300,
         csg_deductible: 6800, csg_non_deductible: 2400, crds: 500, death: 1500 },
    GRID: [[0, 0], [163500, 500], [169800, 1300], [180700, 2100], [192800, 2900], [206000, 3500], [217000, 4100],
           [231500, 5300], [273800, 7500], [313500, 9900], [357100, 11900], [401900, 13800], [469000, 15800],
           [562400, 17900], [703700, 20000], [878900, 24000], [1220000, 28000], [1652300, 33000], [2593700, 38000],
           [5555800, 43000]],
    div: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); }, // half-up for n >= 0
    pct: function (base, r) { return Salary.div(base * r, 100000); },
    neutral: function (taxable) {
      var r = 0;
      for (var i = 0; i < Salary.GRID.length; i++) { if (taxable >= Salary.GRID[i][0]) r = Salary.GRID[i][1]; else break; }
      return r;
    },
    // empH, eeH (optional, cents a month): employer and employee shares of the mandatory health plan (mutuelle), as in
    // the salaryfr engine: the employer share enters the CSG base and the taxable pay, the employee share comes off both.
    compute: function (gross, cadre, am, ratioBp, pasMilli, empH, eeH) {
      empH = empH || 0; eeH = eeH || 0;
      var R = Salary.R, ceil = Salary.div(Salary.PMSS * ratioBp, 10000);
      var t1 = Math.min(gross, ceil), t2 = Math.max(0, Math.min(gross, 8 * ceil) - ceil), lines = [];
      function add(code, base, r, ded) { lines.push({ code: code, base: base, rate: r, amount: Salary.pct(base, r), ded: ded }); }
      add("vieillesse_plafonnee", t1, R.vieillesse_plafonnee, true);
      add("vieillesse_deplafonnee", gross, R.vieillesse_deplafonnee, true);
      add("agirc_arrco_t1", t1, R.agirc_arrco_t1, true);
      add("ceg_t1", t1, R.ceg_t1, true);
      if (t2 > 0) { add("agirc_arrco_t2", t2, R.agirc_arrco_t2, true); add("ceg_t2", t2, R.ceg_t2, true); add("cet", t1 + t2, R.cet, true); }
      if (cadre) add("apec", Math.min(gross, 4 * ceil), R.apec, true);
      if (am) add("alsace_moselle_maladie", gross, R.alsace_moselle_maladie, true);
      var cap = 4 * ceil, death = cadre ? Salary.pct(t1, R.death) : 0;
      var csgBase = Salary.div(Math.min(gross, cap) * 9825, 10000) + Math.max(0, gross - cap) + death + empH;
      add("csg_deductible", csgBase, R.csg_deductible, true);
      add("csg_non_deductible", csgBase, R.csg_non_deductible, false);
      add("crds", csgBase, R.crds, false);
      var social = 0, ded = 0;
      lines.forEach(function (l) { social += l.amount; if (l.ded) ded += l.amount; });
      var netBefore = gross - social - eeH, taxable = gross - ded - eeH + empH;
      var kind = pasMilli === null ? "neutral" : "personal";
      var rate = pasMilli === null ? Salary.neutral(taxable) : pasMilli;
      var withheld = taxable > 0 ? Salary.pct(taxable, rate) : 0;
      return { gross: gross, lines: lines, social: social, netBefore: netBefore, taxable: taxable, rate: rate,
               kind: kind, withheld: withheld, netPaid: netBefore - withheld, csgBase: csgBase, ceiling: ceil };
    },
    grossFor: function (target, after, cadre, am, ratioBp, pasMilli, empH, eeH) {
      function net(g) { var r = Salary.compute(g, cadre, am, ratioBp, pasMilli, empH, eeH); return after ? r.netPaid : r.netBefore; }
      var lo = target, hi = target * 3 + 10000;
      if (net(hi) < target) return null;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (net(mid) < target) lo = mid; else hi = mid; }
      var g = hi;
      while (net(g) < target) g += 1;
      var best = g; // rounding per line: keep the lowest gross within 20 cents
      for (var k = 1; k <= 20; k++) { if (g - k > 0 && net(g - k) >= target) best = g - k; }
      return best;
    },
    toggle: function () {
      var n2g = $("#sal-dir").value === "n2g";
      $("#sal-nt-box").hidden = !n2g;
      $("#sal-amount-label").textContent = n2g ? t("sal_amount_net") : t("sal_amount_gross");
    },
    render: function () {
      var out = $("#result"), amount = val("sal-amount");
      if (!isFinite(amount) || amount <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var annual = $("#sal-period").value === "annual", cadre = $("#sal-status").value === "cadre", am = $("#sal-am").checked;
      var timePct = val("sal-time"); if (!isFinite(timePct) || timePct <= 0 || timePct > 100) timePct = 100;
      var pasRaw = $("#sal-pas").value.trim(), pas = pasRaw === "" ? null : num(pasRaw);
      if (pas !== null && (!isFinite(pas) || pas < 0 || pas > 43)) pas = null;
      var ratioBp = Math.round(timePct * 100), pasMilli = pas === null ? null : Math.round(pas * 1000);
      var cents = Math.round(amount * 100), monthly = annual ? Salary.div(cents, 12) : cents;
      var n2g = $("#sal-dir").value === "n2g", gross = monthly;
      if (n2g) {
        gross = Salary.grossFor(monthly, $("#sal-nt").value === "after", cadre, am, ratioBp, pasMilli);
        if (gross === null) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      }
      var r = Salary.compute(gross, cadre, am, ratioBp, pasMilli), e = function (c) { return money(c / 100, "EUR"); };
      var h = "";
      if (n2g) h += "<div class='big'><span>" + t("sal_gross_needed") + " (" + t("sal_per_month") + ")</span><strong>" + e(gross) + "</strong></div>";
      else h += "<div class='kv'><span>" + t("sal_gross") + "</span><b>" + e(gross) + "</b></div>";
      h += "<div class='kv'><span>" + t("sal_contrib") + "</span><b>− " + e(r.social) + "</b></div>";
      h += (n2g ? "<div class='kv'><span>" : "<div class='big'><span>") + t("sal_net_before") + (n2g ? "</span><b>" + e(r.netBefore) + "</b></div>" : "</span><strong>" + e(r.netBefore) + "</strong></div>");
      h += "<div class='kv'><span>" + t("sal_net_taxable") + "</span><b>" + e(r.taxable) + "</b></div>";
      h += "<div class='kv'><span>" + t("sal_withheld", { rate: fmt(r.rate / 1000, r.rate % 1000 ? (r.rate % 100 ? 2 : 1) : 0), kind: t(r.kind === "neutral" ? "sal_kind_neutral" : "sal_kind_personal") }) + "</span><b>− " + e(r.withheld) + "</b></div>";
      h += "<div class='kv'><span><b>" + t("sal_net_paid") + "</b></span><b>" + e(r.netPaid) + "</b></div>";
      h += chart([{ l: t("ch_net"), v: r.netPaid }, { l: t("ch_contrib"), v: r.social }, { l: t("ch_tax"), v: r.withheld }]);
      h += "<p class='small'>" + t("sal_per_year") + (CP.lang === "fr" ? " : " : ": ") + t("sal_gross") + " " + e(gross * 12) + " · " + t("sal_net_before") + " " + e(r.netBefore * 12) + " · " + t("sal_net_paid") + " " + e(r.netPaid * 12) + "</p>";
      h += "<h3>" + t("sal_table") + "</h3><div class='table-wrap'><table class='data'><thead><tr><th>" + t("sal_col_line") + "</th><th>" + t("sal_col_base") + "</th><th>" + t("sal_col_rate") + "</th><th>" + t("sal_col_amount") + "</th></tr></thead><tbody>";
      r.lines.forEach(function (l) {
        h += "<tr><td>" + esc(t("sal_l_" + l.code)) + "</td><td>" + e(l.base) + "</td><td>" + fmt(l.rate / 1000, l.rate % 10 ? 3 : 2) + " %</td><td>" + e(l.amount) + "</td></tr>";
      });
      h += "<tr><th>" + t("sal_total") + "</th><td></td><td></td><th>" + e(r.social) + "</th></tr></tbody></table></div>";
      h += "<p class='small'>" + t("sal_rate_total", { rate: fmt(r.social / gross * 100, 2) }) + " " + t("sal_note") + "</p>";
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French employer cost (coût employeur, 2026)
  // Same rules as the employercostfr engine of the CalcPronto AI tools: employer contributions line by line (integer
  // cents, rates in thousandths of a percent, half-up rounding per line), the general reduction (réduction générale
  // dégressive unique) with x^1.75 = x × √x × √√x like the engine, and the employee side by Salary.compute.
  var Employer = {
    PMSS: 400500, SMIC: 2187640, AT: 2080, ATCAP: 490, TMIN: 200, TD: [3781, 3821], TM: [3981, 4021], US: [3380, 3420],
    R: { maladie: 13000, vieillesse_plafonnee: 8550, vieillesse_deplafonnee: 2110, allocations_familiales: 5250, csa: 300,
         fnal_under_50: 100, fnal_50: 500, dialogue_social: 16, chomage: 4000, ags: 250, agirc_arrco_t1: 4720, ceg_t1: 1290,
         agirc_arrco_t2: 12950, ceg_t2: 1620, cet: 210, apec: 36, prevoyance_cadre: 1500, forfait_social: 8000,
         cfp_under_11: 550, cfp_11: 1000, ta: 590, ta_am: 440, ta_solde: 90, cpf_cdd: 1000, peec: 450 },
    ELIG: ["maladie", "vieillesse_plafonnee", "vieillesse_deplafonnee", "allocations_familiales", "atmp", "csa", "fnal", "chomage",
           "agirc_arrco_t1", "ceg_t1"],
    MAX: 1000000000,
    div: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    pct: function (base, r) { return Employer.div(base * r, 100000); },
    // coefficient in ten-thousandths; annual pay in cents, smicX = annual Smic in cents × 10 000 (× ratio in basis points)
    coef: function (annual, smicX, large) {
      if (annual <= 0) return 0;
      var num = 3 * smicX, den = annual * 10000;
      if (den >= num) return 0;
      var x = (num / den - 1) / 2, p = x * Math.sqrt(x) * Math.sqrt(Math.sqrt(x));
      return Math.min(Math.floor(Employer.TMIN + Employer.TD[large ? 1 : 0] * p + 0.5), Employer.TM[large ? 1 : 0]);
    },
    // o: {cadre, hc, at, vm, am, ratioBp, cdd, ta, empH} (amounts in cents, rates in thousandths of a percent)
    employer: function (g, o) {
      var E = Employer, R = E.R, ceil = E.div(E.PMSS * o.ratioBp, 10000), lines = [];
      var t1 = Math.min(g, ceil), t2 = Math.max(0, Math.min(g, 8 * ceil) - ceil), cap4 = Math.min(g, 4 * ceil);
      var small = o.hc < 11, large = o.hc >= 50;
      function add(code, base, rate, amount) {
        var a = amount === undefined ? E.pct(base, rate) : amount;
        lines.push({ code: code, base: base, rate: rate, amount: a });
        return a;
      }
      add("maladie", g, R.maladie); add("vieillesse_plafonnee", t1, R.vieillesse_plafonnee);
      add("vieillesse_deplafonnee", g, R.vieillesse_deplafonnee); add("allocations_familiales", g, R.allocations_familiales);
      add("atmp", g, o.at); add("csa", g, R.csa);
      if (large) add("fnal", g, R.fnal_50); else add("fnal", t1, R.fnal_under_50);
      add("dialogue_social", g, R.dialogue_social); add("chomage", cap4, R.chomage); add("ags", cap4, R.ags);
      add("agirc_arrco_t1", t1, R.agirc_arrco_t1); add("ceg_t1", t1, R.ceg_t1);
      if (t2 > 0) { add("agirc_arrco_t2", t2, R.agirc_arrco_t2); add("ceg_t2", t2, R.ceg_t2); add("cet", t1 + t2, R.cet); }
      if (o.cadre) add("apec", cap4, R.apec);
      var prov = o.cadre ? add("prevoyance_cadre", t1, R.prevoyance_cadre) : 0;
      if (o.empH > 0) add("mutuelle", null, null, o.empH);
      if (!small && prov + o.empH > 0) add("forfait_social", prov + o.empH, R.forfait_social);
      add("cfp", g, small ? R.cfp_under_11 : R.cfp_11);
      if (o.ta) {
        var tb = E.div(g, 100) * 100;
        add("taxe_apprentissage", tb, o.am ? R.ta_am : R.ta);
        if (!o.am) add("taxe_apprentissage_solde", tb, R.ta_solde);
      }
      if (o.cdd) add("cpf_cdd", g, R.cpf_cdd);
      if (!small && o.vm > 0) add("versement_mobilite", g, o.vm);
      if (large) add("peec", g, R.peec);
      var total = 0; lines.forEach(function (l) { total += l.amount; });
      var coef = E.coef(12 * g, E.SMIC * o.ratioBp, large), red = E.div(g * coef, 10000);
      if (o.at < E.ATCAP) {
        var elig = 0; lines.forEach(function (l) { if (E.ELIG.indexOf(l.code) >= 0) elig += l.amount; });
        red = Math.min(red, elig);
      }
      var toU = E.div(red * E.US[large ? 1 : 0], E.TM[large ? 1 : 0]);
      return { lines: lines, total: total, coef: coef, red: red, toU: toU, toI: red - toU, ceil: ceil, large: large, small: small,
               threshold: E.div(3 * E.SMIC * o.ratioBp, 120000), max: E.TM[large ? 1 : 0] };
    },
    cost: function (g, o) { var e = Employer.employer(g, o); return g + e.total - e.red; },
    grossForCost: function (budget, o) {
      var E = Employer;
      if (E.cost(1, o) > budget) return null;
      var lo = 1, hi = budget;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (E.cost(mid, o) <= budget) lo = mid; else hi = mid; }
      return E.cost(hi, o) <= budget ? hi : lo;
    },
    // o: employer options plus {dir: 'gross'|'net'|'cost', amount (cents a month), after, pasMilli, eeH}
    compute: function (o) {
      var E = Employer, g = o.amount;
      if (o.dir === "net") g = Salary.grossFor(o.amount, o.after, o.cadre, o.am, o.ratioBp, o.pasMilli, o.empH, o.eeH);
      else if (o.dir === "cost") g = E.grossForCost(o.amount, o);
      if (g === null) return null;
      var e = E.employer(g, o), s = Salary.compute(g, o.cadre, o.am, o.ratioBp, o.pasMilli, o.empH, o.eeH);
      var contrib = e.total - e.red, cost = g + contrib;
      return { gross: g, e: e, s: s, contrib: contrib, cost: cost, ee: s.social + o.eeH, netBefore: s.netBefore, netPaid: s.netPaid,
               rate: E.div(contrib * 10000, g), per100: s.netBefore > 0 ? E.div(cost * 10000, s.netBefore) : null };
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? v : NaN;
    },
    toggle: function () {
      var d = $("#ec-dir").value;
      $("#ec-nt-box").hidden = d !== "net";
      $("#ec-amount-label").textContent = t("ec_amount_" + d);
    },
    render: function () {
      var E = Employer, out = $("#result"), amount = val("ec-amount");
      if (!isFinite(amount) || amount <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var at = E.opt("ec-at"), vm = E.opt("ec-vm"), mEr = E.opt("ec-mut-er"), mEe = E.opt("ec-mut-ee");
      if ([at, vm, mEr, mEe].some(function (x) { return x !== null && isNaN(x); })) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var annual = $("#ec-period").value === "annual", cents = Math.round(amount * 100), monthly = annual ? E.div(cents, 12) : cents;
      if (monthly > E.MAX || (at !== null && at > 30) || (vm !== null && vm > 5) || (mEr !== null && mEr > 1000) || (mEe !== null && mEe > 1000)) {
        out.innerHTML = "<p class='hint'>" + esc(t("ec_max")) + "</p>"; return;
      }
      var timePct = val("ec-time"); if (!isFinite(timePct) || timePct <= 0 || timePct > 100) timePct = 100;
      var pasRaw = $("#ec-pas").value.trim(), pas = pasRaw === "" ? null : num(pasRaw);
      if (pas !== null && (!isFinite(pas) || pas < 0 || pas > 43)) pas = null;
      var o = { dir: $("#ec-dir").value, amount: monthly, after: $("#ec-nt").value === "after", cadre: $("#ec-status").value === "cadre",
                hc: +$("#ec-hc").value, at: at === null ? E.AT : Math.round(at * 1000), vm: vm === null ? 0 : Math.round(vm * 1000),
                am: $("#ec-am").checked, ratioBp: Math.round(timePct * 100), cdd: $("#ec-cdd").checked, ta: $("#ec-ta").checked,
                empH: mEr === null ? 0 : Math.round(mEr * 100), eeH: mEe === null ? 0 : Math.round(mEe * 100),
                pasMilli: pas === null ? null : Math.round(pas * 1000) };
      var r = E.compute(o);
      if (r === null) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); }, pc = function (bp) { return fmt(bp / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var co = fmt(r.e.coef / 10000, 4), s = r.s;
      var h = "<div class='big'><span>" + t("ec_big") + "</span><strong>" + e(r.cost) + "</strong></div>";
      h += offerLine("main", { x: e(r.cost) });
      h += kv(t("ec_gross"), e(r.gross));
      h += kv(t("ec_before"), "+\u00a0" + e(r.e.total));
      if (r.e.red > 0) h += kv(t("ec_rgdu", { c: co }), "−\u00a0" + e(r.e.red));
      h += kv(t("ec_contrib"), "+\u00a0" + e(r.contrib));
      h += kv(t("ec_cost"), e(r.cost), "total");
      h += kv(t("ec_ee"), "−\u00a0" + e(r.ee));
      h += kv(t("ec_net"), e(r.netBefore));
      h += kv(t("sal_withheld", { rate: fmt(s.rate / 1000, s.rate % 1000 ? (s.rate % 100 ? 2 : 1) : 0), kind: t(s.kind === "neutral" ? "sal_kind_neutral" : "sal_kind_personal") }), "−\u00a0" + e(s.withheld));
      h += kv(t("sal_net_paid"), e(r.netPaid));
      h += chart([{ l: t("ch_net"), v: r.netBefore }, { l: t("ec_ch_ee"), v: r.ee }, { l: t("ec_ch_er"), v: r.contrib }]);
      h += "<p class='small'>" + esc(t("ec_ratio", { r: pc(r.rate), x: r.per100 === null ? "—" : e(r.per100) })) + "</p>";
      h += "<p class='small'>" + esc(t("ec_year", { c: e(12 * r.cost), g: e(12 * r.gross), n: e(12 * r.netBefore) })) + "</p>";
      h += "<h3>" + t("ec_table") + "</h3><div class='table-wrap'><table class='data'><thead><tr><th>" + t("sal_col_line") + "</th><th>" + t("sal_col_base") + "</th><th>" + t("sal_col_rate") + "</th><th>" + t("sal_col_amount") + "</th></tr></thead><tbody>";
      r.e.lines.forEach(function (l) {
        h += "<tr><td>" + esc(t("ec_l_" + l.code)) + "</td><td>" + (l.base === null ? "" : e(l.base)) + "</td><td>" + (l.rate === null ? "" : fmt(l.rate / 1000, l.rate % 10 ? 3 : 2) + "\u00a0%") + "</td><td>" + e(l.amount) + "</td></tr>";
      });
      if (r.e.red > 0) h += "<tr><td>" + esc(t("ec_rgdu_row")) + "</td><td>" + e(r.gross) + "</td><td>" + co + "</td><td>−\u00a0" + e(r.e.red) + "</td></tr>";
      h += "<tr><th>" + t("sal_total") + "</th><td></td><td></td><th>" + e(r.contrib) + "</th></tr></tbody></table></div>";
      var notes = [];
      if (r.e.coef > 0) notes.push(t("ec_note_rgdu", { c: co, m: fmt(r.e.max / 10000, 4), t: e(r.e.threshold) }));
      else notes.push(t("ec_note_rgdu_none", { t: e(r.e.threshold) }));
      if (at === null) notes.push(t("ec_note_at"));
      if (o.vm > 0 && o.hc < 11) notes.push(t("ec_note_vm"));
      if (o.cdd) notes.push(t("ec_note_cdd"));
      if (!o.empH) notes.push(t("ec_note_mut"));
      notes.push(t("ec_note_round"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French portage salarial (du TJM au salaire net, 2026)
  // Same rules as the portagefr engine of the CalcPronto AI tools: turnover − management fees (contract rate, never
  // presumed) − professional expenses = available amount (IDCC 3219 art. 21.2); the gross pay is the highest whose
  // employer cost fits in it (Employer.compute in 'cost' mode, the employercostfr rules), split into base salary,
  // business indemnity 5 % of base, paid leave 1/10 of base + indemnity and the CDI reserve 10 % of base (CDD: end of
  // contract indemnity 10 % of base + indemnity, leave 1/10 of the total); the last part absorbs the rounding. Collective
  // agreement minimums: 63 / 70 / 75 / 85 % of the 2017 monthly ceiling (3 269 €). Cents in, cents out.
  var Portage = {
    PASS17: 326900, TOTAL: 69, MAX_RATE: 1000000, MAX_HALVES: 62, MAX_REV: 100000000, MAX_FEE: 50,
    LEVELS: [["premier_niveau", 63], ["junior", 70], ["senior", 75], ["expert", 85]],
    min: function (p) { return Employer.div(Portage.PASS17 * p, 100); },
    revenue: function (rate, halves) { return Employer.div(rate * halves, 2); },
    split: function (g, cdd) {
      var D = Employer.div;
      if (cdd) {
        var b = D(g * 10000, 12705), bi = D(b * 5, 100), eoc = D((b + bi) * 10, 100);
        return { base: b, bi: bi, leave: g - b - bi - eoc, reserve: 0, eoc: eoc };
      }
      var b2 = D(g * 1000, 1255), bi2 = D(b2 * 5, 100), lv = D((b2 + bi2) * 10, 100);
      return { base: b2, bi: bi2, leave: lv, reserve: g - b2 - bi2 - lv, eoc: 0 };
    },
    // o: {revenue, feeMilli, exp (cents), cdd, cadre, hc, at, vm (thousandths of %), am, empH, eeH (cents), pasMilli}
    compute: function (o) {
      var E = Employer, P = Portage, fees = E.pct(o.revenue, o.feeMilli), avail = o.revenue - fees - o.exp;
      if (avail <= 0) return null;
      var r = E.compute({ dir: "cost", amount: avail, cadre: o.cadre, hc: o.hc, at: o.at, vm: o.vm, am: o.am, ratioBp: 10000,
                          cdd: o.cdd, ta: true, empH: o.empH, eeH: o.eeH, pasMilli: o.pasMilli, after: false });
      if (r === null) return null;
      var s = P.split(r.gross, o.cdd), cmp = s.base + s.bi + s.leave;
      return { revenue: o.revenue, fees: fees, exp: o.exp, available: avail, gross: r.gross, employer: r.contrib, cost: r.cost,
               left: avail - r.cost, employee: r.ee, net: r.netBefore, withheld: r.s.withheld, netPaid: r.netPaid,
               received: r.netPaid + o.exp, base: s.base, bi: s.bi, leave: s.leave, reserve: s.reserve, eoc: s.eoc, compared: cmp,
               coef: r.e.coef, red: r.e.red, s: r.s,
               levels: P.LEVELS.map(function (l) { return { level: l[0], pct: l[1], minimum: P.min(l[1]), reached: cmp >= P.min(l[1]) }; }) };
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? v : NaN;
    },
    toggle: function () {
      var ca = $("#pg-mode").value === "ca";
      $("#pg-tjm-box").hidden = ca; $("#pg-ca-box").hidden = !ca;
    },
    render: function () {
      var P = Portage, E = Employer, out = $("#result"), ca = $("#pg-mode").value === "ca";
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var fee = P.opt("pg-fee"), exp = P.opt("pg-exp"), at = P.opt("pg-at"), vm = P.opt("pg-vm"), mEr = P.opt("pg-mut-er"), mEe = P.opt("pg-mut-ee");
      if ([fee, exp, at, vm, mEr, mEe].some(function (x) { return x !== null && isNaN(x); })) { hint("fill_fields"); return; }
      var rate = null, halves = null, revenue;
      if (ca) {
        var c = val("pg-ca");
        if (!isFinite(c) || c <= 0) { hint("fill_fields"); return; }
        revenue = Math.round(c * 100);
        if (revenue > P.MAX_REV) { hint("pg_max"); return; }
      } else {
        var tj = val("pg-tjm"), d = val("pg-days");
        if (!isFinite(tj) || tj <= 0 || !isFinite(d) || d <= 0 || Math.round(d * 2) !== d * 2) { hint("fill_fields"); return; }
        rate = Math.round(tj * 100); halves = Math.round(d * 2);
        if (rate > P.MAX_RATE || halves > P.MAX_HALVES) { hint("pg_max"); return; }
        revenue = P.revenue(rate, halves);
      }
      if (fee === null) { hint("pg_need_fee"); return; }
      if (fee > P.MAX_FEE || (exp !== null && exp * 100 > P.MAX_REV) || (at !== null && at > 30) || (vm !== null && vm > 5) || (mEr !== null && mEr > 1000) || (mEe !== null && mEe > 1000)) { hint("pg_max"); return; }
      var pasRaw = $("#pg-pas").value.trim(), pas = pasRaw === "" ? null : num(pasRaw);
      if (pas !== null && (!isFinite(pas) || pas < 0 || pas > 43)) pas = null;
      var o = { revenue: revenue, feeMilli: Math.round(fee * 1000), exp: exp === null ? 0 : Math.round(exp * 100), cdd: $("#pg-contract").value === "cdd",
                cadre: $("#pg-status").value === "cadre", hc: +$("#pg-hc").value, at: at === null ? E.AT : Math.round(at * 1000),
                vm: vm === null ? 0 : Math.round(vm * 1000), am: $("#pg-am").checked, empH: mEr === null ? 0 : Math.round(mEr * 100),
                eeH: mEe === null ? 0 : Math.round(mEe * 100), pasMilli: pas === null ? null : Math.round(pas * 1000) };
      var r = P.compute(o);
      if (r === null) { hint("pg_low"); return; }
      var e = function (x) { return money(x / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pc = function (bp) { return fmt(bp / 100, 2) + sp + "%"; };
      var pf = function (m) { return fmt(m / 1000, m % 1000 ? (m % 100 ? (m % 10 ? 3 : 2) : 1) : 0) + sp + "%"; };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("pg_big")) + "</span><strong>" + e(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("pg_share", { p: pc(E.div(r.net * 10000, r.revenue)) })) + "</p>";
      if (r.net > 0) h += offerLine("main", { x: e(r.net) });
      h += kv(ca ? t("pg_revenue") : t("pg_revenue_tjm", { t: e(rate), d: fmt(halves / 2, halves % 2 ? 1 : 0) }), e(r.revenue));
      h += kv(t("pg_fees", { r: pf(o.feeMilli) }), "− " + e(r.fees));
      if (r.exp > 0) h += kv(t("pg_expenses"), "− " + e(r.exp));
      h += kv(t("pg_available"), e(r.available), "total");
      h += kv(t("pg_employer"), "− " + e(r.employer));
      h += kv(t("pg_gross"), e(r.gross), "total");
      h += kv(t("pg_base"), e(r.base)) + kv(t("pg_bi"), e(r.bi)) + kv(t("pg_leave"), e(r.leave));
      h += o.cdd ? kv(t("pg_eoc"), e(r.eoc)) : kv(t("pg_reserve"), e(r.reserve));
      h += kv(t("pg_employee"), "− " + e(r.employee));
      h += kv(t("pg_net"), e(r.net), "total");
      var s = r.s;
      h += kv(t("sal_withheld", { rate: fmt(s.rate / 1000, s.rate % 1000 ? (s.rate % 100 ? 2 : 1) : 0), kind: t(s.kind === "neutral" ? "sal_kind_neutral" : "sal_kind_personal") }), "− " + e(r.withheld));
      h += kv(t("pg_net_paid"), e(r.netPaid));
      if (r.exp > 0) h += kv(t("pg_received"), e(r.received));
      if (r.left > 0) h += kv(t("pg_left"), e(r.left));
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("pg_ch_ee"), v: r.employee }, { l: t("pg_ch_er"), v: r.employer }, { l: t("pg_ch_fees"), v: r.fees }]);
      h += "<p class='small'>" + esc(t("pg_year", { c: e(12 * r.revenue), g: e(12 * r.gross), n: e(12 * r.net) })) + "</p>";
      h += "<h3>" + esc(t("pg_min_h")) + "</h3><div class='table-wrap'><table class='data' id='pg-min'><thead><tr><th>" + esc(t("pg_min_level")) + "</th><th>" + esc(t("pg_min_amount")) + "</th><th></th></tr></thead><tbody>";
      r.levels.forEach(function (l) {
        h += "<tr><td>" + esc(t("pg_l_" + l.level, { p: String(l.pct) })) + "</td><td>" + e(l.minimum) + "</td><td>" + esc(t(l.reached ? "pg_min_ok" : "pg_min_no")) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'>" + esc(t("pg_min_note", { x: e(r.compared), p: e(P.PASS17) })) + "</p>";
      var notes = [t("pg_n_fee", { r: pf(o.feeMilli) }), t("pg_n_avail"), t(o.cdd ? "pg_n_cdd" : "pg_n_cdi"), t("pg_n_timing")];
      if (r.coef > 0) notes.push(t("pg_n_rgdu", { c: fmt(r.coef / 10000, 4) }));
      if (at === null) notes.push(t("pg_n_at"));
      if (!o.empH && !o.eeH) notes.push(t("pg_n_mut"));
      if (!o.vm && o.hc >= 11) notes.push(t("pg_n_vm"));
      if (r.left > 0) notes.push(t("pg_n_left", { x: e(r.left) }));
      if (o.pasMilli === null) notes.push(t("pg_n_pas"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Micro-entreprise or SASU, salary or dividends (2026)
  // Same rules as the sasufr engine of the CalcPronto AI tools: the président's pay by Employer.employer without the
  // unemployment, AGS, APEC and social dialogue lines and without the general reduction (assimilé salarié), the
  // employee side by Salary.compute (cadre, without the APEC line), corporate tax 15 % / 25 % with base and tax rounded
  // to the euro, 18.6 % of social levies on dividends, 12.8 % flat tax or progressive scale (40 % abatement, 6.8 % of
  // deductible CSG), the household's income tax by IncomeTax (tax with minus tax without), the micro by Micro.compute.
  var Sasu = {
    EXCL: ["chomage", "ags", "apec", "dialogue_social"],
    IS_CEIL: 42500, PS: 18600, PFU: 12800, CSGD: 6800, ABAT: 40000, QUARTER: 180300, MAX: 1000000000,
    ACT: { liberal: ["liberal", "liberal"], services: ["services", "commercant"], artisan: ["services", "artisan"], sales: ["sales", "commercant"] },
    div: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    pct: function (b, r) { return Sasu.div(b * r, 100000); },
    eo: function (at, am) { return { cadre: true, hc: 1, at: at, vm: 0, am: am, ratioBp: 10000, cdd: false, ta: true, empH: 0 }; },
    lines: function (g, eo) { return Employer.employer(g, eo).lines.filter(function (l) { return Sasu.EXCL.indexOf(l.code) < 0; }); },
    cost: function (g, eo) { if (g <= 0) return 0; var c = g; Sasu.lines(g, eo).forEach(function (l) { c += l.amount; }); return c; },
    month: function (g, eo) {
      if (g <= 0) return { gross: 0, employer: 0, cost: 0, employee: 0, net: 0, taxable: 0, lines: [] };
      var L = Sasu.lines(g, eo), er = 0, apec = 0;
      L.forEach(function (l) { er += l.amount; });
      var s = Salary.compute(g, true, eo.am, 10000, null);
      s.lines.forEach(function (l) { if (l.code === "apec") apec = l.amount; });
      return { gross: g, employer: er, cost: g + er, employee: s.social - apec, net: s.netBefore + apec, taxable: s.taxable + apec, lines: L };
    },
    grossFor: function (budget, eo) { // highest monthly gross (cents) whose cost fits the monthly budget
      if (budget <= 0 || Sasu.cost(1, eo) > budget) return 0;
      var lo = 1, hi = budget;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (Sasu.cost(mid, eo) <= budget) lo = mid; else hi = mid; }
      return Sasu.cost(hi, eo) <= budget ? hi : lo;
    },
    is: function (profit, reduced) {
      if (profit <= 0) return 0;
      var b = Sasu.div(profit, 100), t;
      if (reduced) { var low = Math.min(b, Sasu.IS_CEIL); t = low * 15000 + (b - low) * 25000; } else t = b * 25000;
      return Sasu.div(t, 100000) * 100;
    },
    tax: function (salTaxable, other, hh) { // household income tax in cents (salary before the 10 % deduction)
      var sal = Sasu.div(salTaxable, 100), inc = Sasu.div(other, 100);
      if (sal > 0) inc += IncomeTax.deductions([sal], []).income;
      return IncomeTax.compute(inc, hh).due * 100;
    },
    scenario: function (margin, g, c) {
      var m = Sasu.month(g, c.eo), cost = 12 * m.cost, profit = margin - cost;
      if (profit < 0) return null;
      var is = Sasu.is(profit, c.reduced), dv = profit - is, ps = Sasu.pct(dv, Sasu.PS), ts = 12 * m.taxable;
      var flat = Sasu.tax(ts, c.other, c.hh) - c.tax0, pfu = Sasu.div(dv * Sasu.PFU, 10000000) * 100;
      var csgd = Sasu.pct(dv, Sasu.CSGD), dtax = Math.max(0, dv - Sasu.pct(dv, Sasu.ABAT) - csgd);
      var scale = Sasu.tax(ts, c.other + dtax, c.hh) - c.tax0, ft = flat + pfu, mode;
      if (dv <= 0) mode = "flat"; else if (c.dt === "best") mode = scale < ft ? "scale" : "flat"; else mode = c.dt;
      var it = mode === "flat" ? ft : scale, ns = 12 * m.net;
      return { g: g, gross: 12 * g, employer: 12 * m.employer, employee: 12 * m.employee, cost: cost, netSalary: ns,
               profit: profit, is: is, div: dv, ps: ps, it: it, itFlat: ft, itScale: scale, mode: mode, net: ns + dv - ps - it,
               quarters: Math.min(4, Math.floor(12 * g / Sasu.QUARTER)), levies: 12 * m.employer + 12 * m.employee + is + ps + it };
    },
    // EURL: gérant travailleur non salarié, 2025 reform of the base (26 % abatement); same rules as the sasufr engine
    PASS: 4806000, SMIC_H: 1202, CAPITAL: 100000, CFP: { commercant: 250, artisan: 290 },
    HP: [[2, 0], [4, 1500], [6, 4000], [11, 6500], [20, 7700], [30, 8500]],  // D621-2: tenths of the PASS, rate
    eu: function (n, d) { return Sasu.div(n, d * 100) * 100; },              // n / d cents, half up to the euro
    divB: function (n, d) { var D = BigInt(d); return Number((2n * n + D) / (2n * D)); },   // BigInt n >= 0
    abat: function (g) {
      var P = Sasu.PASS, lo = Sasu.div(P * 1760, 10000000) * 100, hi = Sasu.div(P * 130000, 10000000) * 100;
      return Math.min(Math.max(Sasu.pct(g, 26000), lo), hi);
    },
    health: function (a) {
      var P = Sasu.PASS, top = 3 * P, H = Sasu.HP;
      if (a >= top) return Sasu.eu(top * 8500 + (a - top) * 6500, 100000);
      if (a < Math.floor(P * H[0][0] / 10)) return 0;
      for (var i = 0; i + 1 < H.length; i++) {
        var lo = Math.floor(P * H[i][0] / 10), hi = Math.floor(P * H[i + 1][0] / 10);
        if (a < hi) return Sasu.divB(BigInt(a) * (BigInt(H[i][1]) * BigInt(hi - lo) + BigInt(H[i + 1][1] - H[i][1]) * BigInt(a - lo)), (hi - lo) * 10000000) * 100;
      }
      return 0;
    },
    family: function (a) {
      var lo = Math.floor(Sasu.PASS * 11 / 10), hi = Math.floor(Sasu.PASS * 14 / 10);
      if (a <= lo) return 0;
      if (a >= hi) return Sasu.eu(a * 3100, 100000);
      return Sasu.divB(BigInt(a) * 3100n * BigInt(a - lo), (hi - lo) * 10000000) * 100;
    },
    tns: function (g, trade) { // contributions (cents) on the gross social income g (cents, before the abatement)
      var S = Sasu, P = S.PASS; g = Math.max(0, g);
      var ab = Math.min(S.abat(g), g), a = g - ab, pb = Math.max(a, 450 * S.SMIC_H);
      var L = [["health", S.health(a)],
               ["daily_allowances", S.eu(Math.min(Math.max(a, Math.floor(P * 4 / 10)), 5 * P) * 500, 100000)],
               ["basic_pension", S.eu(Math.min(pb, P) * 17870 + Math.max(0, pb - P) * 720, 100000)],
               ["supplementary_pension", S.eu(Math.min(a, P) * 8100 + Math.max(0, Math.min(a, 4 * P) - P) * 9100, 100000)],
               ["invalidity_death", S.eu(Math.min(Math.max(a, 552700), P) * 1300, 100000)],
               ["family", S.family(a)], ["csg", S.eu(a * 9200, 100000)], ["crds", S.eu(a * 500, 100000)],
               ["training", S.eu(P * S.CFP[trade], 100000)]];
      var tot = 0; L.forEach(function (l) { tot += l[1]; });
      var cc = L[6][1] + L[7][1];
      return { gross: g, abat: ab, base: a, lines: L, total: tot, contrib: tot - cc, csgCrds: cc,
               csgd: S.eu(a * 6800, 100000), quarters: Math.min(4, Math.floor(pb / S.QUARTER)) };
    },
    eurl: function (margin, pay, c) { // pay: what the company spends on the gérant a year (net pay + contributions)
      var S = Sasu, profit = margin - pay, is = S.is(profit, c.reduced), dv = profit - is;
      var thr = S.div(c.capital * 10000, 100000), dx = Math.max(0, dv - thr), ds = dv - dx;
      var t = S.tns(pay + dx, c.cfp), np = pay - t.total, ps = S.pct(ds, S.PS);
      var share = t.gross > 0 ? S.divB(BigInt(t.csgd) * BigInt(pay), t.gross) : 0, tp = Math.max(0, pay - t.contrib - share);
      var flat = S.tax(tp, c.other, c.hh) - c.tax0, pfu = S.div(dv * S.PFU, 10000000) * 100;
      var dtax = Math.max(0, dv - S.pct(dv, S.ABAT) - S.pct(ds, S.CSGD));
      var scale = S.tax(tp, c.other + dtax, c.hh) - c.tax0, ft = flat + pfu, mode;
      if (dv <= 0) mode = "flat"; else if (c.dt === "best") mode = scale < ft ? "scale" : "flat"; else mode = c.dt;
      var it = mode === "flat" ? ft : scale;
      return { pay: pay, t: t, contrib: t.total, netPay: np, taxablePay: tp, profit: profit, is: is, div: dv, dx: dx, thr: thr,
               ps: ps, it: it, mode: mode, net: np + dv - ps - it, quarters: t.quarters, levies: t.total + is + ps + it };
    },
    eurlMin: function (margin, c) { // smallest pay that covers the gérant's contributions (bisection, like the engine)
      var ok = function (b) { return Sasu.eurl(margin, b, c).netPay >= 0; };
      if (ok(0)) return 0;
      if (!ok(margin)) return margin;
      var lo = 0, hi = margin;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (ok(mid)) hi = mid; else lo = mid; }
      return hi;
    },
    micro: function (ca, ex, c) {
      var r = Micro.compute(ca, 12, c.act, c.trade, 0, c.vl, true, "mainland"), y = r.annual;
      var it = c.vl ? y.flat : Sasu.tax(0, c.other + r.taxable, c.hh) - c.tax0;
      return { contrib: y.total, social: y.social, cfp: y.cfp, chamber: y.chamber, taxable: r.taxable, abat: Micro.AB[r.act],
               it: it, net: ca - ex - y.total - it, levies: y.total + it, above: r.aboveCeiling, ceil: Micro.CEIL[r.act] * 100,
               rate: Micro.SOCIAL[r.act] };
    },
    // o: {ca, ex, cc, salary (cents a month or null), act, couple, children, other, at, am, dt, vl, reduced} (cents)
    compute: function (o) {
      var S = Sasu, margin = o.ca - o.ex - o.cc;
      if (o.ca <= 0 || margin <= 0 || o.ex >= o.ca) return null;
      var a = S.ACT[o.act], hh = { couple: o.couple, children: o.children, shared: 0, alone: false, disabled: 0, veteran: false, caseL: false, dchildren: 0, dshared: 0 };
      var c = { eo: S.eo(o.at, o.am), act: a[0], trade: a[1], vl: o.vl, hh: hh, other: o.other, dt: o.dt, reduced: o.reduced };
      c.tax0 = S.tax(0, o.other, hh);
      var micro = S.micro(o.ca, o.ex, c), gAll = S.grossFor(Math.floor(margin / 12), c.eo);
      var all = S.scenario(margin, gAll, c), none = S.scenario(margin, 0, c), best = null, curve = [];
      for (var k = 0; k <= 100; k++) {
        var s = S.scenario(margin, S.grossFor(Math.floor(Math.floor(margin * k / 100) / 12), c.eo), c);
        s.k = k; curve.push(s);
        if (best === null || s.net >= best.net) best = s;
      }
      var custom = null, err = null;
      if (o.salary !== null) {
        if (o.salary > margin || 12 * S.cost(o.salary, c.eo) > margin) err = gAll;
        else custom = S.scenario(margin, o.salary, c);
      }
      c.capital = o.capital === undefined || o.capital === null ? S.CAPITAL : o.capital;
      c.cfp = a[1] === "artisan" ? "artisan" : "commercant";
      var pmin = S.eurlMin(margin, c), ePay = S.eurl(margin, margin, c), eDiv = S.eurl(margin, pmin, c), eBest = null, eCurve = [];
      for (var k2 = 0; k2 <= 100; k2++) {
        var x = S.eurl(margin, Math.max(pmin, Math.floor(margin * k2 / 100)), c);
        x.k = k2; eCurve.push(x);
        if (eBest === null || x.net >= eBest.net) eBest = x;
      }
      var opts = [["micro", micro.net], ["sasu_all_salary", all.net], ["sasu_all_dividends", none.net], ["sasu_best_mix", best.net],
                  ["eurl_all_pay", ePay.net], ["eurl_all_dividends", eDiv.net], ["eurl_best_mix", eBest.net]];
      if (micro.above) opts.shift();
      var win = opts[0];
      opts.forEach(function (x) { if (x[1] > win[1]) win = x; });
      return { margin: margin, micro: micro, all: all, none: none, best: best, custom: custom, err: err, curve: curve,
               ePay: ePay, eDiv: eDiv, eBest: eBest, eCurve: eCurve, winner: win[0] };
    },
    amt: function (id, dflt) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return dflt;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    render: function () {
      var S = Sasu, out = $("#result"), ca = S.amt("sa-ca", NaN), ex = S.amt("sa-ex", 0), cc = S.amt("sa-cc", 0), other = S.amt("sa-other", 0);
      var sal = S.amt("sa-salary", null), atRaw = $("#sa-at").value.trim(), at = atRaw === "" ? Employer.AT : num(atRaw);
      var cap = S.amt("sa-capital", S.CAPITAL);
      if ([ca, ex, cc, other, sal, cap].some(function (x) { return x !== null && isNaN(x); }) || !(ca > 0)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (atRaw !== "" && !(isFinite(at) && at >= 0)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (atRaw !== "") at = Math.round(at * 1000);
      if (ca > S.MAX || ex >= ca || ca - ex - cc <= 0 || at > 30000 || other > S.MAX || cap > S.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("sa_err")) + "</p>"; return; }
      var ch = val("sa-children"); ch = isFinite(ch) && ch > 0 ? Math.min(20, Math.floor(ch)) : 0;
      var o = { ca: ca, ex: ex, cc: cc, salary: sal, act: $("#sa-act").value, couple: $("#sa-sit").value === "couple", children: ch,
                other: other, at: at, am: $("#sa-am").checked, dt: $("#sa-dt").value, vl: $("#sa-vl").checked, reduced: $("#sa-reduced").checked, capital: cap };
      var r = S.compute(o);
      if (r === null) { out.innerHTML = "<p class='hint'>" + esc(t("sa_err")) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); }, pc = function (bp) { return fmt(bp / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var monthly = function (c) { return c >= 0 ? S.div(c, 12) : -S.div(-c, 12); };
      var label = { micro: t("sa_opt_micro"), sasu_all_salary: t("sa_opt_salary"), sasu_all_dividends: t("sa_opt_div"), sasu_best_mix: t("sa_opt_best"),
                    eurl_all_pay: t("sa_opt_eurl_pay"), eurl_all_dividends: t("sa_opt_eurl_div"), eurl_best_mix: t("sa_opt_eurl_best") };
      var sc = { sasu_all_salary: r.all, sasu_all_dividends: r.none, sasu_best_mix: r.best, eurl_all_pay: r.ePay, eurl_all_dividends: r.eDiv, eurl_best_mix: r.eBest };
      var wnet = r.winner === "micro" ? r.micro.net : sc[r.winner].net;
      var h = "<div class='big'><span>" + esc(t("sa_big", { o: label[r.winner] })) + "</span><strong>" + e(wnet) + "</strong></div>";
      h += "<p class='small'>" + esc(t("sa_col_month")) + (CP.lang === "fr" ? " : " : ": ") + e(monthly(wnet)) + "</p>";
      if (r.err !== null) h += "<p class='warn'>" + esc(t("sa_err_salary", { g: e(r.err) })) + "</p>";
      if (wnet > 0) h += offerLine(r.winner === "micro" ? "micro" : "company", { x: e(wnet) });
      h += "<div class='table-wrap'><table class='data' id='sa-compare'><thead><tr><th>" + t("sa_col_option") + "</th><th>" + t("sa_col_net") + "</th><th>" + t("sa_col_month") + "</th><th>" + t("sa_col_levies") + "</th><th>" + t("sa_col_q") + "</th></tr></thead><tbody>";
      function row(key, lab, x, q, off) {
        var strong = key === r.winner;
        var cell = function (v) { return "<td>" + (strong ? "<b>" + v + "</b>" : v) + "</td>"; };
        h += "<tr data-k='" + key + "'><th>" + esc(lab) + "</th>" + (off ? "<td colspan='4'>" + esc(t("sa_micro_out", { c: e(r.micro.ceil) })) + "</td>" :
          cell(e(x.net)) + cell(e(monthly(x.net))) + cell(e(x.levies)) + cell(q === null ? "—" : String(q))) + "</tr>";
      }
      row("micro", label.micro, r.micro, null, r.micro.above);
      row("sasu_all_salary", label.sasu_all_salary, r.all, r.all.quarters);
      row("sasu_all_dividends", label.sasu_all_dividends, r.none, r.none.quarters);
      row("sasu_best_mix", label.sasu_best_mix, r.best, r.best.quarters);
      if (r.custom) row("sasu_chosen_salary", t("sa_opt_custom"), r.custom, r.custom.quarters);
      row("eurl_all_pay", label.eurl_all_pay, r.ePay, r.ePay.quarters);
      row("eurl_all_dividends", label.eurl_all_dividends, r.eDiv, r.eDiv.quarters);
      row("eurl_best_mix", label.eurl_best_mix, r.eBest, r.eBest.quarters);
      h += "</tbody></table></div>";
      h += "<p class='small'>" + esc(t("sa_best_desc", { g: e(r.best.g), p: pc(S.div(r.best.cost * 10000, r.margin)) })) + "</p>";
      h += "<p class='small'>" + esc(t("sa_eurl_best_desc", { p: pc(S.div(r.eBest.pay * 10000, r.margin)), n: e(r.eBest.netPay) })) + "</p>";
      var w = r.winner === "micro" ? null : sc[r.winner];
      if (w && w.t) h += chart([{ l: t("ch_net"), v: w.net }, { l: t("ch_contrib"), v: w.contrib }, { l: t("sa_ch_is"), v: w.is }, { l: t("ch_tax"), v: w.ps + w.it }]);
      else if (w) h += chart([{ l: t("ch_net"), v: w.net }, { l: t("ch_contrib"), v: w.employer + w.employee }, { l: t("sa_ch_is"), v: w.is }, { l: t("ch_tax"), v: w.ps + w.it }]);
      else h += chart([{ l: t("ch_net"), v: r.micro.net }, { l: t("ch_contrib"), v: r.micro.contrib }, { l: t("ch_tax"), v: r.micro.it }]);
      var d = r.custom || r.best, dl = r.custom ? t("sa_opt_custom") : label.sasu_best_mix;
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      h += "<h3>" + esc(t("sa_detail", { o: dl })) + "</h3>";
      h += kv(t("sa_r_profit"), e(r.margin));
      if (d.cost > 0) {
        h += kv(t("sa_r_cost"), "− " + e(d.cost));
        h += kv(t("sa_r_gross"), e(d.gross)) + kv(t("sa_r_er"), e(d.employer)) + kv(t("sa_r_ee"), "− " + e(d.employee));
        h += kv(t("sa_r_netsal"), e(d.netSalary));
      }
      h += kv(t("sa_r_is_base"), e(d.profit)) + kv(t("sa_r_is"), "− " + e(d.is)) + kv(t("sa_r_div"), e(d.div));
      if (d.div > 0) h += kv(t("sa_r_ps"), "− " + e(d.ps));
      h += kv(t("sa_r_it", { m: t(d.div > 0 ? (d.mode === "flat" ? "sa_m_flat" : "sa_m_scale") : "sa_m_none") }), "− " + e(d.it));
      h += kv(t("sa_r_net"), e(d.net), "total");
      var u = r.eBest;
      h += "<h3>" + esc(t("sa_detail", { o: label.eurl_best_mix })) + "</h3>";
      h += kv(t("sa_r_profit"), e(r.margin));
      h += kv(t("sa_r_pay"), "− " + e(u.pay));
      h += kv(t("sa_r_tns_gross"), e(u.t.gross)) + kv(t("sa_r_tns_base"), e(u.t.base));
      h += kv(t("sa_r_tns"), "− " + e(u.contrib)) + kv(t("sa_r_netpay"), e(u.netPay));
      h += kv(t("sa_r_is_base"), e(u.profit)) + kv(t("sa_r_is"), "− " + e(u.is)) + kv(t("sa_r_div"), e(u.div));
      if (u.div > 0) h += kv(t("sa_r_div_tns", { t: e(u.thr) }), e(u.dx)) + kv(t("sa_r_ps_small", { t: e(u.thr) }), "− " + e(u.ps));
      h += kv(t("sa_r_it", { m: t(u.div > 0 ? (u.mode === "flat" ? "sa_m_flat" : "sa_m_scale") : "sa_m_none") }), "− " + e(u.it));
      h += kv(t("sa_r_net"), e(u.net), "total");
      var mi = r.micro;
      h += "<h3>" + esc(t("sa_detail", { o: label.micro })) + "</h3>";
      h += kv(t("sa_r_ca"), e(o.ca));
      if (o.ex > 0) h += kv(t("sa_r_ex"), "− " + e(o.ex));
      h += kv(t("sa_r_contrib", { r: pc(mi.rate / 10) }), "− " + e(mi.contrib));
      if (!o.vl) h += kv(t("sa_r_taxable", { a: mi.abat }), e(mi.taxable));
      h += kv(o.vl ? t("sa_r_vl") : t("sa_r_it", { m: t("sa_m_none") }), "− " + e(mi.it));
      h += kv(t("sa_r_net"), e(mi.net), "total");
      if (mi.above) h += "<p class='small'>" + esc(t("sa_micro_out", { c: e(mi.ceil) })) + "</p>";
      h += "<h3>" + t("sa_split") + "</h3><div class='table-wrap'><table class='data' id='sa-split'><thead><tr><th>" + t("sa_col_share") + "</th><th>" + t("sa_col_gross") + "</th><th>" + t("sa_col_net") + "</th><th>" + t("sa_col_q") + "</th></tr></thead><tbody>";
      r.curve.forEach(function (x) {
        if (x.k % 10) return;
        h += "<tr><td>" + x.k + (CP.lang === "en" ? "%" : " %") + "</td><td>" + e(x.gross) + "</td><td>" + e(x.net) + "</td><td>" + x.quarters + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<h3>" + t("sa_split_eurl") + "</h3><div class='table-wrap'><table class='data' id='sa-esplit'><thead><tr><th>" + t("sa_col_share_eurl") + "</th><th>" + t("sa_col_pay") + "</th><th>" + t("sa_col_net") + "</th><th>" + t("sa_col_q") + "</th></tr></thead><tbody>";
      r.eCurve.forEach(function (x) {
        if (x.k % 10) return;
        h += "<tr><td>" + x.k + (CP.lang === "en" ? "%" : " %") + "</td><td>" + e(x.pay) + "</td><td>" + e(x.net) + "</td><td>" + x.quarters + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var t0 = S.tns(0, "commercant");
      var notes = [t("sa_note_officer"), t("sa_note_div"), t("sa_note_eurl", { lo: e(S.abat(0)), hi: e(S.abat(10 * S.PASS)), m: e(t0.total), c: e(o.capital) }),
                   t(o.reduced ? "sa_note_is" : "sa_note_is_normal"), t("sa_note_dt_" + o.dt), t("sa_note_ir"), t("sa_note_best"), t("sa_note_costs"), t("sa_note_eurl_scope")];
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French income tax 2026 (on 2025 income)
  // Same rules as the incometaxfr engine of the CalcPronto AI tools. Exact integer arithmetic: incomes in euros,
  // caps in cents, scale tax in 1/10000 €, parts in quarters. Rounding half up to the euro at the same steps.
  var IncomeTax = {
    B: [[0, 0], [11600, 11], [29579, 30], [84577, 41], [181917, 45]], // one-part scale: lower bound (€), rate %
    CAP: 180700, CAP_T1: 426200, CAP_L: 107900, COMP: 180100,          // cents
    DEC: { single: 897, couple: 1483 }, DEC_RATE: 4525,                 // décote ceiling (€), 45.25 % in 1/100 %
    SAL: [509, 14555], PEN: [454, 4439],
    rhu: function (n, d) { return n >= 0 ? Math.floor((2 * n + d) / (2 * d)) : -Math.floor((-2 * n + d) / (2 * d)); },
    scale: function (inc, q4) { // tax in 1/10000 € for income inc (€) and q4 quarter parts
      var B = IncomeTax.B, incC = inc * 100, t = 0;
      for (var i = 0; i < B.length; i++) {
        var lo = B[i][0] * q4 * 25, top = i + 1 < B.length ? Math.min(incC, B[i + 1][0] * q4 * 25) : incC;
        if (top > lo) t += (top - lo) * B[i][1];
      }
      return t;
    },
    rows: function (inc, q4) {
      var B = IncomeTax.B, incC = inc * 100, out = [];
      for (var i = 0; i < B.length; i++) {
        var lo = B[i][0] * q4 * 25, top = i + 1 < B.length ? Math.min(incC, B[i + 1][0] * q4 * 25) : incC;
        var s = Math.max(0, top - lo);
        out.push({ from: B[i][0], to: i + 1 < B.length ? B[i + 1][0] : null, rate: B[i][1], income: s, tax: IncomeTax.rhu(s * B[i][1], 100) });
      }
      return out;
    },
    // o: {couple, children, shared, alone, disabled, veteran, caseL, dchildren, dshared}
    parts: function (o) {
      var c = [], rank = 0, k, CAP = IncomeTax.CAP, dep = o.children + o.shared;
      function add(code, q4, cap, comp) { c.push({ code: code, q4: q4, cap: cap, comp: comp || 0 }); }
      for (k = 0; k < o.children; k++) { rank++; var q = rank <= 2 ? 2 : 4; add("child", q, CAP / 2 * q); }
      for (k = 0; k < o.shared; k++) { rank++; var qs = rank <= 2 ? 1 : 2; add("shared_child", qs, CAP / 2 * qs); }
      if (!o.couple && o.alone && dep) {
        if (o.children) add("single_parent", 2, IncomeTax.CAP_T1 - CAP);
        else { var n = Math.min(o.shared, 2); add("single_parent", n, (IncomeTax.CAP_T1 - CAP) / 2 * n); }
      }
      for (k = 0; k < (o.dchildren || 0); k++) add("disabled_child", 2, CAP, IncomeTax.COMP);
      for (k = 0; k < (o.dshared || 0); k++) add("disabled_shared_child", 1, CAP / 2, IncomeTax.COMP / 2);
      if (!o.couple) {
        if (o.disabled || (o.veteran && !dep)) add(o.disabled ? "disability" : "veteran", 2, CAP, IncomeTax.COMP);
        else if (o.caseL && !dep) add("raised_children_alone", 2, IncomeTax.CAP_L);
      } else {
        for (k = 0; k < o.disabled; k++) add("disability", 2, CAP, IncomeTax.COMP);
        if (o.veteran && !o.disabled) add("veteran", 2, CAP, IncomeTax.COMP);
      }
      var base4 = o.couple ? 8 : 4, q4 = base4, cap = 0, comp = 0;
      c.forEach(function (x) { q4 += x.q4; cap += x.cap; comp += x.comp; });
      return { base4: base4, q4: q4, cap: cap, comp: comp, items: c };
    },
    deductions: function (sal, pen) {
      var sd = 0, pd = 0, S = IncomeTax.SAL, P = IncomeTax.PEN;
      sal.forEach(function (s) { var a = IncomeTax.rhu(s, 10); sd += Math.max(Math.min(a, S[1]), Math.min(S[0], s)); });
      pen.forEach(function (p) { pd += Math.max(IncomeTax.rhu(p, 10), Math.min(P[0], p)); });
      pd = Math.min(pd, P[1]);
      var tot = 0; sal.concat(pen).forEach(function (x) { tot += x; });
      return { salary: sd, pension: pd, income: Math.max(0, tot - sd - pd), base: tot };
    },
    compute: function (inc, o) {
      var p = IncomeTax.parts(o), rhu = IncomeTax.rhu;
      var all = rhu(IncomeTax.scale(inc, p.q4), 10000), base = null, gross = all, capped = false;
      if (p.q4 > p.base4) {
        base = rhu(IncomeTax.scale(inc, p.base4), 10000);
        var limit = rhu(base * 100 - p.cap - p.comp, 100);
        capped = limit > all; gross = Math.max(all, limit);
      }
      var dec = rhu(IncomeTax.DEC[o.couple ? "couple" : "single"] * 10000 - gross * IncomeTax.DEC_RATE, 10000);
      dec = Math.max(0, Math.min(dec, gross));
      var after = gross - dec, used4 = capped ? p.base4 : p.q4, marginal = 0;
      IncomeTax.B.forEach(function (b) { if (inc * 4 > b[0] * used4) marginal = b[1]; });
      return { income: inc, parts: p, all: all, base: base, capped: capped, gross: gross, decote: dec, after: after,
               due: after >= 61 ? after : 0, used4: used4, marginal: marginal };
    },
    pas: function (after, base) { return base > 0 ? IncomeTax.rhu(after * 1000, base) / 10 : null; },
    int: function (id) { var v = val(id); return isFinite(v) && v > 0 ? Math.min(20, Math.floor(v)) : 0; },
    euros: function (id) { var v = val(id); return isFinite(v) && v > 0 ? IncomeTax.rhu(Math.round(v * 100), 100) : 0; },
    opts: function () {
      var sit = $("#ir-situation").value, couple = sit === "couple";
      var o = { couple: couple, widowed: sit === "widowed", children: IncomeTax.int("ir-children"), shared: IncomeTax.int("ir-shared"),
                alone: $("#ir-alone").checked, disabled: Math.min(couple ? 2 : 1, +$("#ir-disabled").value || 0),
                veteran: $("#ir-veteran").checked, caseL: $("#ir-casel").checked, dchildren: 0, dshared: 0 };
      o.dchildren = Math.min(IncomeTax.int("ir-dchildren"), o.children);
      return o;
    },
    toggle: function () {
      var sal = $("#ir-mode").value === "salaries", sit = $("#ir-situation").value, couple = sit === "couple";
      var dep = IncomeTax.int("ir-children") + IncomeTax.int("ir-shared");
      $("#ir-taxable-box").hidden = sal; $("#ir-salaries-box").hidden = !sal; $("#ir-decl2-box").hidden = !couple;
      $("#ir-alone-box").hidden = couple || !dep; $("#ir-casel-box").hidden = couple || dep > 0;
      $("#ir-veteran-box").hidden = !couple && dep > 0;
      $("#ir-disabled-2").disabled = !couple; if (!couple && $("#ir-disabled").value === "2") $("#ir-disabled").value = "1";
    },
    render: function () {
      IncomeTax.toggle();
      var out = $("#result"), o = IncomeTax.opts(), sal = $("#ir-mode").value === "salaries", inc, base = null, d = null;
      if (o.widowed && (o.children || o.shared)) { out.innerHTML = "<p class='warn'>" + esc(t("ir_widow_kids")) + "</p>"; return; }
      if (sal) {
        var s = [IncomeTax.euros("ir-sal1")], p = [IncomeTax.euros("ir-pen1")];
        if (o.couple) { s.push(IncomeTax.euros("ir-sal2")); p.push(IncomeTax.euros("ir-pen2")); }
        s = s.filter(function (x) { return x > 0; }); p = p.filter(function (x) { return x > 0; });
        if (!s.length && !p.length) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
        d = IncomeTax.deductions(s, p); inc = d.income; base = d.base;
      } else {
        var raw = val("ir-income");
        if (!isFinite(raw) || raw < 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
        inc = IncomeTax.euros("ir-income");
      }
      if (o.veteran && !o.couple && (o.children || o.shared)) o.veteran = false;
      if (o.caseL && (o.couple || o.children || o.shared)) o.caseL = false;
      var r = IncomeTax.compute(inc, o), P = r.parts;
      var e0 = function (x) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(x); };
      var ec = function (c) { return money(c / 100, "EUR"); };
      var fp = function (q4) { return fmt(q4 / 4, q4 % 4 ? 2 : (q4 % 2 ? 1 : 0)).replace(/([.,]\d)0$/, "$1"); };
      var h = "<div class='big'><span>" + t("ir_tax") + "</span><strong>" + e0(r.due) + "</strong></div>";
      h += chart([{ l: t("ch_after"), v: inc - r.due }, { l: t("ch_tax"), v: r.due }]);
      if (d) h += "<div class='kv'><span>" + t("ir_deduction") + "</span><b>− " + e0(d.salary + d.pension) + "</b></div>";
      h += "<div class='kv'><span>" + t("ir_taxable") + "</span><b>" + e0(inc) + "</b></div>";
      h += "<div class='kv'><span>" + t("ir_parts") + "</span><b>" + fp(P.q4) + "</b></div>";
      h += "<div class='kv'><span>" + t("ir_quotient") + "</span><b>" + money(inc * 4 / P.q4, "EUR") + "</b></div>";
      h += "<div class='kv'><span>" + t("ir_tax_all") + "</span><b>" + e0(r.all) + "</b></div>";
      if (r.base !== null) h += "<div class='kv'><span>" + t("ir_tax_base", { parts: fp(P.base4), cap: ec(P.cap + P.comp) }) + "</span><b>" + e0(Math.max(0, IncomeTax.rhu(r.base * 100 - P.cap - P.comp, 100))) + "</b></div>";
      if (r.capped) h += "<p class='small'>" + t("ir_cap_applies") + "</p>";
      h += "<div class='kv'><span>" + t("ir_gross") + "</span><b>" + e0(r.gross) + "</b></div>";
      if (r.decote) h += "<div class='kv'><span>" + t("ir_decote") + "</span><b>− " + e0(r.decote) + "</b></div>";
      h += "<div class='kv'><span><b>" + t("ir_after") + "</b></span><b>" + e0(r.after) + "</b></div>";
      if (r.after > 0 && r.after < 61) h += "<p class='small'>" + t("ir_not_collected") + "</p>";
      h += "<div class='kv'><span>" + t("ir_avg") + "</span><b>" + fmt(inc > 0 ? r.after / inc * 100 : 0, 2) + " %</b></div>";
      h += "<div class='kv'><span>" + t("ir_marginal") + "</span><b>" + r.marginal + " %</b></div>";
      if (base) h += "<div class='kv'><span>" + t("ir_pas") + "</span><b>" + fmt(IncomeTax.pas(r.after, base), 1) + " %</b></div>";
      if (r.decote && r.marginal) h += "<p class='small'>" + t("ir_decote_marginal", { rate: fmt(r.marginal * 1.4525, 2) }) + "</p>";
      h += "<h3>" + t("ir_table", { parts: fp(r.used4) }) + "</h3><div class='table-wrap'><table class='data'><thead><tr><th>" + t("ir_col_bracket") + "</th><th>" + t("ir_col_rate") + "</th><th>" + t("ir_col_income") + "</th><th>" + t("ir_col_tax") + "</th></tr></thead><tbody>";
      IncomeTax.rows(inc, r.used4).forEach(function (b) {
        var label = b.to === null ? t("ir_above", { x: e0(b.from) }) : (b.from === 0 ? t("ir_upto", { x: e0(b.to) }) : e0(b.from) + " – " + e0(b.to));
        h += "<tr><td>" + label + "</td><td>" + b.rate + "\u00a0%</td><td>" + ec(b.income) + "</td><td>" + ec(b.tax) + "</td></tr>";
      });
      h += "</tbody></table></div><p class='small'>" + t("ir_note") + "</p>";
      h += tips({ per: r.due > 0 });                                    // French pages only (CP.tips): a PER payment lowers the tax
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French notary fees 2026 (frais de notaire)
  // Same rules as the notaryfeesfr engine of the CalcPronto AI tools. Exact integer arithmetic: amounts in cents,
  // rates in 1/1000 % (5.00 % -> 5000), each line rounded half up to the cent.
  var Notary = {
    SCALE: [[0, 3870], [650000, 1596], [1700000, 1064], [6000000, 799]], // lower bound (cents), rate (1/1000 %)
    COMMUNAL: 1200, FEE: 2370, NEW_RATE: 700, NEW_FEE: 2140, CSI: 100, CSI_MIN: 1500, VAT: 20000,
    AM: { "57": 1, "67": 1, "68": 1 }, MIN: 1000000, MAX: 10000000000,
    rhu: function (n, d) { return n >= 0 ? Math.floor((2 * n + d) / (2 * d)) : -Math.floor((-2 * n + d) / (2 * d)); },
    pct: function (c, r) { return Notary.rhu(c * r, 100000); },
    dept: function (code) {
      var L = CP.nfDepts || [];
      for (var i = 0; i < L.length; i++) if (L[i][0] === code) return { code: L[i][0], name: L[i][1], std: L[i][2], ftb: L[i][3] };
      return null;
    },
    brackets: function (P) {
      var S = Notary.SCALE, out = [];
      for (var i = 0; i < S.length; i++) {
        var lo = S[i][0], hi = i + 1 < S.length ? S[i + 1][0] : null, top = hi === null ? P : Math.min(P, hi);
        var part = Math.max(0, top - lo);
        out.push({ from: lo, to: hi, rate: S[i][1], base: part, fee: Notary.pct(part, S[i][1]) });
      }
      return out;
    },
    // P: price in cents; share: % of the price bought by first-time buyers (0, 50, 100); extra: cents
    compute: function (P, code, kind, share, extra) {
      var d = Notary.dept(code), r = { price: P, dept: d, kind: kind, share: share };
      if (kind === "new") {
        r.rate = Notary.NEW_RATE; r.deptTax = Notary.pct(P, Notary.NEW_RATE); r.communal = 0; r.feeRate = Notary.NEW_FEE;
      } else {
        var mix = share * d.ftb + (100 - share) * d.std;            // rate x 100, in 1/1000 %
        r.rate = mix / 100; r.deptTax = Notary.rhu(P * mix, 100 * 100000);
        r.communal = Notary.pct(P, Notary.COMMUNAL); r.feeRate = Notary.FEE;
      }
      r.collection = Notary.pct(r.deptTax, r.feeRate);
      r.transfer = r.deptTax + r.communal + r.collection;
      r.rows = Notary.brackets(P);
      r.feeHT = 0; r.rows.forEach(function (b) { r.feeHT += b.fee; });
      r.vat = Notary.pct(r.feeHT, Notary.VAT); r.feeTTC = r.feeHT + r.vat;
      r.csi = Notary.AM[code] ? 0 : Math.max(Notary.pct(P, Notary.CSI), Notary.CSI_MIN);
      r.extra = extra || 0;
      r.total = r.transfer + r.feeTTC + r.csi + r.extra;
      r.pct = Notary.rhu(r.total * 10000, P) / 100;                  // % of the price, 2 decimals, half up
      if (kind !== "new" && share === 0 && d.ftb < d.std) {
        var alt = Notary.pct(P, d.ftb);
        r.saving = r.deptTax + r.collection - (alt + Notary.pct(alt, Notary.FEE));
      }
      return r;
    },
    render: function () {
      var out = $("#result"), kind = $("#nf-type").value, code = $("#nf-dept").value;
      $("#nf-ftb-box").hidden = kind === "new";
      var v = val("nf-price");
      if (!isFinite(v) || v <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var P = Math.round(v * 100);
      if (P < Notary.MIN || P > Notary.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("nf_min")) + "</p>"; return; }
      var ex = val("nf-extra"), extra = isFinite(ex) && ex > 0 ? Math.round(ex * 100) : 0;
      var share = kind === "new" ? 0 : (+$("#nf-ftb").value || 0);
      var r = Notary.compute(P, code, kind, share, extra);
      var ec = function (c) { return money(c / 100, "EUR"); };
      var rp = function (milli) { return fmt(milli / 1000, 2).replace(/[.,]00$/, "").replace(/([.,]\d)0$/, "$1"); };
      var h = "<div class='big'><span>" + t("nf_total") + "</span><strong>" + ec(r.total) + "</strong></div>";
      h += "<p class='small'>" + t("nf_pct", { pct: fmt(r.pct, 2) }) + "</p>";
      h += chart([{ l: t(kind === "new" ? "nf_tpf" : "nf_dmto"), v: r.transfer }, { l: t("ch_notary"), v: r.feeTTC }, { l: t("ch_other"), v: r.csi + r.extra }]);
      h += "<h3>" + (kind === "new" ? t("nf_tpf") : t("nf_dmto")) + "</h3>";
      h += "<div class='kv'><span>" + (kind === "new" ? t("nf_tpf_tax") : t("nf_dept_tax", { rate: rp(r.rate) })) + "</span><b>" + ec(r.deptTax) + "</b></div>";
      if (kind !== "new") h += "<div class='kv'><span>" + t("nf_comm_tax") + "</span><b>" + ec(r.communal) + "</b></div>";
      h += "<div class='kv'><span>" + t("nf_fee", { rate: fmt(r.feeRate / 1000, 2) }) + "</span><b>" + ec(r.collection) + "</b></div>";
      h += "<div class='kv total'><span><b>" + (kind === "new" ? t("nf_tpf") : t("nf_dmto")) + "</b></span><b>" + ec(r.transfer) + "</b></div>";
      h += "<h3>" + t("nf_notary_total") + "</h3>";
      h += "<div class='kv'><span>" + t("nf_emol") + "</span><b>" + ec(r.feeHT) + "</b></div>";
      h += "<div class='kv'><span>" + t("nf_vat") + "</span><b>" + ec(r.vat) + "</b></div>";
      h += "<div class='kv'><span>" + t("nf_csi") + "</span><b>" + (Notary.AM[code] ? esc(t("nf_csi_none")) : ec(r.csi)) + "</b></div>";
      if (r.extra) h += "<div class='kv'><span>" + t("nf_extra_line") + "</span><b>" + ec(r.extra) + "</b></div>";
      h += "<div class='kv total'><span><b>" + t("nf_cost") + "</b></span><b>" + ec(P + r.total) + "</b></div>";
      if (r.saving) h += "<p class='small'>" + t("nf_saving", { x: ec(r.saving) }) + "</p>";
      var notes = [];
      if (kind === "new") notes.push(t("nf_note_new"));
      else {
        if (code === "14") notes.push(t("nf_note_14"));
        if (code === "65") notes.push(t("nf_note_65"));
        if (code === "73") notes.push(t("nf_note_73"));
      }
      if (Notary.AM[code]) notes.push(t("nf_note_am"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      var e0 = function (c) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(c / 100); };
      h += "<h3>" + t("nf_table") + "</h3><div class='table-wrap'><table class='data'><thead><tr><th>" + t("nf_col_bracket") + "</th><th>" + t("nf_col_rate") + "</th><th>" + t("nf_col_base") + "</th><th>" + t("nf_col_fee") + "</th></tr></thead><tbody>";
      r.rows.forEach(function (b) {
        var label = b.to === null ? t("nf_above", { x: e0(b.from) }) : (b.from === 0 ? t("nf_upto", { x: e0(b.to) }) : e0(b.from) + " – " + e0(b.to));
        h += "<tr><td>" + label + "</td><td>" + fmt(b.rate / 1000, 3) + " %</td><td>" + ec(b.base) + "</td><td>" + ec(b.fee) + "</td></tr>";
      });
      h += "</tbody></table></div><p class='small'>" + t("nf_note") + "</p>";
      h += tips();                                                       // French pages only (CP.tips)
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French micro-entrepreneur 2026
  // Same rules as the microfr engine of the CalcPronto AI tools. Exact integer arithmetic: amounts in cents, rates
  // in thousandths of a percent (12.3 % -> 12300), each line rounded half up to the cent.
  var Micro = {
    SOCIAL: { sales: 12300, services: 21200, liberal: 25600, liberal_cipav: 23200 },
    FLOOR: { liberal_cipav: 13400 },                                       // ACRE minimum rate (Urssaf table)
    CFP: { commercant: 100, artisan: 300, liberal: 200 },
    CH: { commercant_sales: { mainland: 15, alsace: 15, moselle: 15 }, commercant_services: { mainland: 44, alsace: 44, moselle: 44 },
          artisan_sales: { mainland: 220, alsace: 290, moselle: 370 }, artisan_services: { mainland: 480, alsace: 650, moselle: 830 } },
    VL: { sales: 1000, services: 1700, liberal: 2200, liberal_cipav: 2200 },
    AB: { sales: 71, services: 50, liberal: 34, liberal_cipav: 34 }, AB_MIN: 30500,
    PASS: 4806000,                                                          // 48 060 € in cents
    CEIL: { sales: 203100, services: 83600, liberal: 83600, liberal_cipav: 83600 },
    VAT: { sales: [85000, 93500], services: [37500, 41250], liberal: [37500, 41250], liberal_cipav: [37500, 41250] },
    MAX: 100000000,
    pct: function (c, r) { return Math.floor((2 * c * r + 100000) / 200000); },
    acreRate: function (act, frac) {
      var r = Math.ceil(Micro.SOCIAL[act] * frac / 10000) * 100;
      return Math.max(r, Micro.FLOOR[act] || 0);
    },
    acreCeil: function (act) { return Math.floor(Micro.PASS * 100 / (100 - Micro.AB[act])); },
    lines: function (ca, months, act, trade, acre, flat, chamber, zone) {
      var full = Micro.SOCIAL[act], social, base = 0;
      if (acre) {
        base = Math.min(ca, Math.floor(Micro.acreCeil(act) * months / 12));
        social = Micro.pct(base, acre) + Micro.pct(ca - base, full);
      } else social = Micro.pct(ca, full);
      var cfp = Micro.pct(ca, Micro.CFP[trade]);
      var chRate = chamber && trade !== "liberal" ? Micro.CH[trade + "_" + act][zone] : 0;
      var ch = Micro.pct(ca, chRate), total = social + cfp + ch, vl = flat ? Micro.pct(ca, Micro.VL[act]) : 0;
      return { turnover: ca, social: social, acreBase: base, cfp: cfp, chamber: ch, chamberRate: chRate, total: total,
               net: ca - total, flat: vl, netAfter: ca - total - vl };
    },
    // ca in cents over `months` (1, 3 or 12); acreFrac 0 (none), 50 (started up to 30 June 2026) or 75 (from 1 July 2026)
    compute: function (ca, months, act, trade, acreFrac, flat, chamber, zone) {
      if (act === "liberal" || act === "liberal_cipav") trade = "liberal";
      var acre = acreFrac ? Micro.acreRate(act, acreFrac) : 0;
      var p = Micro.lines(ca, months, act, trade, acre, flat, chamber, zone);
      var annualCa = Math.floor(ca * 12 / months), y = Micro.lines(annualCa, 12, act, trade, acre, flat, chamber, zone);
      var abat = Math.min(annualCa, Math.max(Micro.pct(annualCa, Micro.AB[act] * 1000), Micro.AB_MIN));
      return { act: act, trade: trade, months: months, acre: acre, full: Micro.SOCIAL[act], period: p, annual: y,
               abatement: abat, taxable: annualCa - abat, acreCeiling: Micro.acreCeil(act),
               aboveCeiling: annualCa > Micro.CEIL[act] * 100, aboveVat: annualCa > Micro.VAT[act][0] * 100,
               aboveVatHigh: annualCa > Micro.VAT[act][1] * 100 };
    },
    toggle: function () {
      var act = $("#me-activity").value, lib = act === "liberal" || act === "liberal_cipav";
      $("#me-trade-box").hidden = lib;
      $("#me-chamber-box").hidden = lib;
      $("#me-zone-box").hidden = lib || $("#me-trade").value !== "artisan";
    },
    render: function () {
      Micro.toggle();
      var out = $("#result"), v = val("me-amount");
      if (!isFinite(v) || v <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var ca = Math.round(v * 100);
      if (ca > Micro.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("me_max")) + "</p>"; return; }
      var act = $("#me-activity").value, months = +$("#me-period").value, flat = $("#me-flat").checked;
      var r = Micro.compute(ca, months, act, $("#me-trade").value, +$("#me-acre").value, flat, $("#me-chamber").checked, $("#me-zone").value);
      var e = function (c) { return money(c / 100, "EUR"); };
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n); };
      var rp = function (m) { return fmt(m / 1000, m % 10 ? 3 : (m % 100 ? 2 : (m % 1000 ? 1 : 0))); };
      var p = r.period, h = "";
      h += "<div class='big'><span>" + t(flat ? "me_net_vl" : "me_net") + "</span><strong>" + e(flat ? p.netAfter : p.net) + "</strong></div>";
      h += chart([{ l: t(flat ? "me_net_vl" : "me_net"), v: flat ? p.netAfter : p.net }, { l: t("ch_contrib"), v: p.total }, { l: t("ch_tax"), v: flat ? p.flat : 0 }]);
      if ((flat ? p.netAfter : p.net) > 0) h += offerLine((flat ? "vl_" : "net_") + months, { x: e(flat ? p.netAfter : p.net) });
      h += "<div class='kv'><span>" + t("me_turnover") + "</span><b>" + e(p.turnover) + "</b></div>";
      if (r.acre) {
        h += "<div class='kv'><span>" + t("me_social_acre", { rate: rp(r.acre) }) + "</span><b>− " + e(Micro.pct(p.acreBase, r.acre)) + "</b></div>";
        if (p.turnover > p.acreBase) h += "<div class='kv'><span>" + t("me_social_full", { rate: rp(r.full) }) + "</span><b>− " + e(p.social - Micro.pct(p.acreBase, r.acre)) + "</b></div>";
      } else h += "<div class='kv'><span>" + t("me_social", { rate: rp(r.full) }) + "</span><b>− " + e(p.social) + "</b></div>";
      h += "<div class='kv'><span>" + t("me_cfp", { rate: rp(Micro.CFP[r.trade]) }) + "</span><b>− " + e(p.cfp) + "</b></div>";
      if (p.chamberRate) h += "<div class='kv'><span>" + t("me_chamber_line", { rate: rp(p.chamberRate) }) + "</span><b>− " + e(p.chamber) + "</b></div>";
      h += "<div class='kv total'><span><b>" + t("me_total") + "</b></span><b>" + e(p.total) + "</b></div>";
      h += "<p class='small'>" + t("me_pct", { pct: fmt(p.total / p.turnover * 100, 2) }) + "</p>";
      if (flat) {
        h += "<div class='kv'><span>" + t("me_net_before") + "</span><b>" + e(p.net) + "</b></div>";
        h += "<div class='kv'><span>" + t("me_flat_line", { rate: rp(Micro.VL[act]) }) + "</span><b>− " + e(p.flat) + "</b></div>";
      }
      if (months !== 12) {
        h += "<h3>" + t("me_annual") + "</h3><p class='small'>" + t("me_annual_line", { ca: e(r.annual.turnover), c: e(r.annual.total), n: e(flat ? r.annual.netAfter : r.annual.net) }) + "</p>";
      }
      var notes = [];
      if (!flat) notes.push(t("me_taxable", { x: e(r.taxable), ab: String(Micro.AB[act]) }));
      else notes.push(t("me_note_vl"));
      if (r.acre) notes.push(t("me_note_acre", { x: e(r.acreCeiling) }));
      if (r.aboveCeiling) notes.push(t("me_ceiling", { x: e0(Micro.CEIL[act]) }));
      if (r.aboveVatHigh) notes.push(t("me_vat_high", { y: e0(Micro.VAT[act][1]) }));
      else if (r.aboveVat) notes.push(t("me_vat", { x: e0(Micro.VAT[act][0]), y: e0(Micro.VAT[act][1]) }));
      notes.push(t("me_note_expenses"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      h += tips({ ca10k: r.annual.turnover > 1000000, acre: !!r.acre, vat: r.aboveVat });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French zero-interest home loan (same rules as the ptzfr engine)
  var Ptz = {
    CEIL: { A: [49000, 73500, 88200, 102900, 117600, 132300, 147000, 161700], B1: [34500, 51750, 62100, 72450, 82800, 93150, 103500, 113850],
            B2: [31500, 47250, 56700, 66150, 75600, 85050, 94500, 103950], C: [28500, 42750, 51300, 59850, 68400, 76950, 85500, 94050] },
    COEF10: [10, 15, 18, 21, 24, 27, 30, 33],                               // family coefficient x 10, 1 to 8+ persons
    LIMIT: { A: [25000, 31000, 37000, 49000], B1: [21500, 26000, 30000, 34500], B2: [18000, 22500, 27000, 31500], C: [15000, 19500, 24000, 28500] },
    COST: { A: [150000, 225000, 270000, 315000, 360000], B1: [135000, 202500, 243000, 283500, 324000],
            B2: [110000, 165000, 198000, 231000, 264000], C: [100000, 150000, 180000, 210000, 240000] },
    Q: { new_collective: [50, 40, 40, 20], new_individual: [30, 20, 20, 10], new_assisted: [50, 40, 40, 20],
         old_with_works: [50, 40, 40, 20], social_sale: [20, 20, 20, 20] },
    DUR: [[10, 15], [8, 12], [2, 13], [0, 10]],                              // [deferral, repayment] years by tranche
    MAX: 1000000000,                                                          // 10 000 000 € in cents
    halfUp: function (num, den) { return Math.floor((2 * num + den) / (2 * den)); },
    // Amounts in cents; zone "A" (also A bis), "B1", "B2" or "C"; works in cents or null when not given.
    compute: function (zone, persons, rfr, cost, op, works) {
      var i8 = Math.min(persons, 8) - 1, c = Ptz.COEF10[i8];
      var scaled = Math.max(rfr * 9, cost), tranche = null;                   // resources x 9, exact
      for (var k = 0; k < 4; k++) if (scaled * 10 <= Ptz.LIMIT[zone][k] * 100 * 9 * c) { tranche = k + 1; break; }
      var ceiling = Ptz.CEIL[zone][i8], cap = Ptz.COST[zone][Math.min(persons, 5) - 1];
      var costTaken = Math.min(cost, cap * 100), reasons = [];
      if (scaled >= ceiling * 100 * 9) reasons.push("ceiling");                    // strictly below (CCH L31-10-3 II)
      if (op === "old_with_works" && zone !== "B2" && zone !== "C") reasons.push("zone");
      if (op === "old_with_works" && works !== null && works * 100 < cost * 25) reasons.push("works");
      var r = { tranche: tranche, ceiling: ceiling, cap: cap, coef: c, retained: Ptz.halfUp(scaled, 9),
                perCoef: Ptz.halfUp(scaled * 10, 9 * c), floorApplies: cost > rfr * 9, costTaken: costTaken, reasons: reasons,
                eligible: !reasons.length && tranche !== null, amount: 0, quotite: null, deferral: null, years: null,
                months: null, monthly: null, last: null, others: null };
      if (r.eligible) {
        var q = Ptz.Q[op][tranche - 1], amount = Math.floor(costTaken * q / 100), d = Ptz.DUR[tranche - 1];
        r.quotite = q; r.amount = amount; r.deferral = d[0]; r.years = d[1]; r.months = d[1] * 12;
        r.monthly = Ptz.halfUp(amount, r.months); r.last = amount - r.monthly * (r.months - 1);
        r.others = q === 50 ? Math.ceil(amount * 100 / 125) : amount;
      }
      return r;
    },
    render: function () {
      var op = $("#pz-type").value;
      $("#pz-works-box").hidden = op !== "old_with_works";
      var out = $("#result"), rfr = val("pz-rfr"), cost = val("pz-cost"), w = val("pz-works");
      if (!isFinite(rfr) || rfr < 0 || !isFinite(cost) || cost <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var rc = Math.round(cost * 100), works = (op === "old_with_works" && isFinite(w) && w > 0) ? Math.round(w * 100) : null;
      if (Math.round(rfr * 100) > Ptz.MAX || rc > Ptz.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("pz_max")) + "</p>"; return; }
      if (works !== null && works > rc) { out.innerHTML = "<p class='hint'>" + esc(t("pz_works_max")) + "</p>"; return; }
      var zv = $("#pz-zone").value, zone = zv === "Abis" ? "A" : zv;
      var r = Ptz.compute(zone, +$("#pz-persons").value, Math.round(rfr * 100), rc, op, works);
      var e = function (c) { return money(c / 100, "EUR"); };
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n); };
      var pc = function (x) { return fmt(x, 0) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v) { return "<div class='kv'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var h = "", notes = [];
      if (!r.eligible) {
        h += "<div class='big'><span>" + t("pz_amount") + "</span><strong>" + t("pz_none") + "</strong></div>";
        r.reasons.forEach(function (x) {
          var s = x === "ceiling" ? t("pz_reason_ceiling", { x: e(r.retained), y: e0(r.ceiling) })
            : x === "zone" ? t("pz_reason_zone") : t("pz_reason_works", { x: e(Math.ceil(rc * 25 / 100)) });
          h += "<p class='warn'>" + esc(s) + "</p>";
        });
        h += kv(t("pz_resources"), e(r.retained));
      } else {
        h += "<div class='big'><span>" + t("pz_amount") + "</span><strong>" + e(r.amount) + "</strong></div>";
        h += chart([{ l: t("pz_ch_ptz"), v: r.amount }, { l: t("pz_ch_rest"), v: rc - r.amount }]);   // financing of the whole cost
        h += kv(t("pz_resources"), e(r.retained));
        h += kv(t("pz_per_coef", { c: fmt(r.coef / 10, r.coef % 10 ? 1 : 0) }), e(r.perCoef));
        h += kv(t("pz_tranche"), t("pz_tranche_val", { t: String(r.tranche) }));
        h += kv(t("pz_cost_taken"), e(r.costTaken));
        h += kv(t("pz_quotite"), pc(r.quotite));
        h += kv(t("pz_duration"), r.deferral ? t("pz_duration_def", { n: String(r.deferral + r.years), d: String(r.deferral) }) : t("pz_duration_nodef", { n: String(r.years) }));
        h += "<div class='kv total'><span><b>" + t("pz_monthly") + "</b></span><b>" + t("pz_monthly_val", { m: e(r.monthly), k: String(r.months) }) + "</b></div>";
        notes.push(r.deferral ? t("pz_after_def", { d: String(r.deferral), k: String(r.months), m: e(r.monthly), l: e(r.last) })
                              : t("pz_no_def", { k: String(r.months), m: e(r.monthly), l: e(r.last) }));
        notes.push(t("pz_others", { x: e(r.others) }));
        if (r.costTaken < rc) notes.push(t("pz_note_cap", { x: e0(r.cap) }));
        if (op === "new_individual") notes.push(t("pz_note_house"));
      }
      if (r.floorApplies) notes.push(t("pz_note_floor", { x: e(r.retained) }));
      if (op === "old_with_works") notes.push(t("pz_note_old"));
      notes.push(t("pz_note_conditions"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French severance pay 2026
  // Same rules as the severancefr engine of the CalcPronto AI tools. Exact integer arithmetic: amounts in cents,
  // rates in thousandths of a percent (9.2 % -> 9200), each line rounded half up to the cent, exempt halves down.
  var Severance = {
    PASS: 4806000,                          // 48 060 € in cents (plafond annuel de la Sécurité sociale 2026)
    CSG: 9200, CRDS: 500, EMP: 40, MIN_MONTHS: 8,
    MAX_SALARY: 100000000, MAX_AMOUNT: 2000000000,
    pct: function (c, r) { return Math.floor((2 * c * r + 100000) / 200000); },
    units: function (m) { return 3 * Math.min(m, 120) + 4 * Math.max(m - 120, 0); },     // 144ths of a month
    legal: function (s, m) { return Math.floor((2 * s * Severance.units(m) + 144) / 288); },
    // kind 'rupture_conventionnelle' or 'licenciement'; cents; s3, paid, conv, prev: null when not given
    compute: function (kind, s12, s3, months, paid, conv, prev, pension) {
      var S = Severance, P = S.PASS, salary = Math.max(s12, s3 || 0), eligible = months >= S.MIN_MONTHS;
      var legal = eligible ? S.legal(salary, months) : (kind === "licenciement" ? 0 : null);
      var minimum = legal === null && conv === null ? null : Math.max(legal || 0, conv || 0);
      if (paid === null) paid = minimum;
      if (paid === null) return null;                                   // rupture conventionnelle under 8 months
      var lc = Math.max(legal || 0, conv || 0), prevEst = prev === null;
      if (prevEst) prev = 12 * s12;
      var alt = Math.min(Math.max(2 * prev, Math.floor(paid / 2)), 6 * P);
      var taxEx = Math.min(paid, Math.max(lc, alt)), full = paid > 10 * P;
      var socEx = full ? 0 : Math.min(taxEx, 2 * P), csgEx = Math.min(lc, socEx);
      var rcPension = kind === "rupture_conventionnelle" && pension;
      if (rcPension) taxEx = 0;
      var base = paid - csgEx, csg = S.pct(base, S.CSG), crds = S.pct(base, S.CRDS);
      var empPct = kind === "rupture_conventionnelle" ? S.EMP : 0, emp = S.pct(socEx, empPct * 1000);
      return { kind: kind, salary: salary, method: s3 !== null && s3 > s12 ? "3" : "12", eligible: eligible, legal: legal,
               factor: S.units(months) / 144, minimum: minimum, paid: paid, below: minimum !== null && paid < minimum,
               legalConv: lc, prev: prev, prevEst: prevEst, alt: alt, taxExempt: taxEx, taxable: paid - taxEx,
               rcPension: rcPension, socExempt: socEx, subject: paid - socEx, full: full, csgExempt: csgEx, csgBase: base,
               csg: csg, crds: crds, net: paid - csg - crds, empPct: empPct, employer: emp, cost: paid + emp };
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    render: function () {
      var S = Severance, out = $("#result"), kind = $("#sv-type").value;
      $("#sv-pension-box").hidden = kind !== "rupture_conventionnelle";
      var s12 = val("sv-salary"), years = val("sv-years"), months = +$("#sv-months").value;
      var s3 = S.opt("sv-salary3"), paid = S.opt("sv-paid"), conv = S.opt("sv-conv"), prev = S.opt("sv-prev");
      if (!isFinite(s12) || s12 <= 0 || !isFinite(years) || years < 0 || years > 60 || years !== Math.floor(years) ||
          12 * years + months < 1 || [s3, paid, conv, prev].some(function (x) { return x !== null && isNaN(x); })) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      s12 = Math.round(s12 * 100);
      if (s12 > S.MAX_SALARY || (s3 || 0) > S.MAX_SALARY || [paid, conv, prev].some(function (x) { return x !== null && x > S.MAX_AMOUNT; })) {
        out.innerHTML = "<p class='hint'>" + esc(t("sv_max")) + "</p>"; return;
      }
      var total = 12 * years + months, pension = $("#sv-pension").checked;
      var r = S.compute(kind, s12, s3, total, paid, conv, prev, pension);
      if (!r) { out.innerHTML = "<p class='hint'>" + esc(t("sv_need_paid")) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var e0 = function (c) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(c / 100); };
      var unit = function (n, one, many) { return n + " " + t(n === 1 ? one : many); };
      var sen = [years ? unit(years, "sv_y1", "sv_yn") : "", months ? unit(months, "sv_m1", "sv_mn") : ""].filter(Boolean).join(" " + t("sv_and") + " ");
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var h = "";
      h += "<div class='big'><span>" + t("sv_min") + "</span><strong>" + (r.minimum === null ? t("sv_min_none") : e(r.minimum)) + "</strong></div>";
      if (r.eligible) h += "<p class='small'>" + esc(t("sv_months_of", { m: fmt(r.factor, r.factor * 100 % 1 ? 2 : (r.factor * 10 % 1 ? 2 : (r.factor % 1 ? 1 : 0))) })) + "</p>";
      // Split of what the employer pays: net for the employee, CSG-CRDS, employer contribution (rupture conventionnelle)
      h += chart([{ l: t("sv_ch_net"), v: r.net }, { l: "CSG-CRDS", v: r.csg + r.crds }, { l: t("sv_emp", { rate: String(r.empPct) }), v: r.employer }]);
      h += kv(t("sv_ref"), e(r.salary) + " (" + t(r.method === "3" ? "sv_ref_3" : "sv_ref_12") + ")");
      h += kv(t("sv_seniority"), esc(sen));
      if (conv !== null) { h += kv(t("sv_legal"), r.legal === null ? "—" : e(r.legal)); h += kv(t("sv_conv_line"), e(conv)); }
      h += kv(t("sv_paid_line"), e(r.paid));
      h += kv(t("sv_tax_ex"), e(r.taxExempt)) + kv(t("sv_taxable"), e(r.taxable));
      h += kv(t("sv_soc_ex"), e(r.socExempt)) + kv(t("sv_soc_sub"), e(r.subject));
      h += kv(t("sv_csg", { rate: fmt(9.2, 1) }), "− " + e(r.csg)) + kv(t("sv_crds", { rate: fmt(0.5, 1) }), "− " + e(r.crds));
      h += kv("<b>" + t("sv_net") + "</b>", e(r.net), "total");
      if (r.empPct) { h += kv(t("sv_emp", { rate: String(r.empPct) }), e(r.employer)) + kv(t("sv_cost"), e(r.cost)); }
      var notes = [];
      if (!r.eligible && kind === "licenciement") notes.push(t("sv_note_lt8"));
      if (r.below) notes.push(t(kind === "rupture_conventionnelle" ? "sv_note_below" : "sv_note_below_lic", { x: e(r.minimum) }));
      if (r.csgBase === 0 && r.subject === 0 && r.taxable === 0) notes.push(t("sv_note_min"));
      else if (r.csgBase > 0) notes.push(t("sv_note_supra", { x: e(r.csgBase) }));
      if (r.prevEst && r.paid > r.legalConv) notes.push(t("sv_note_prev", { x: e0(r.prev), y: e0(Math.max(r.legalConv, Math.min(2 * r.prev, 6 * S.PASS))) }));
      if (r.full) notes.push(t("sv_note_full"));
      else if (r.subject > 0) notes.push(t("sv_note_subject", { x: e(r.subject) }));
      if (r.rcPension) notes.push(t("sv_note_pension"));
      notes.push(t(kind === "rupture_conventionnelle" ? "sv_note_rc" : "sv_note_faute"));
      notes.push(t("sv_note_seniority"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French retirement indemnity 2026
  // Same rules as the retirefr engine of the CalcPronto AI tools: départ volontaire (code du travail D1237-1: 1/2 month
  // of salary after 10 years, 1 after 15, 1.5 after 20, 2 after 30; taxable and subject to contributions in full, CSG-CRDS
  // on 100 %) and mise à la retraite (L1237-7: legal dismissal formula of Severance, not computed below 8 months; income
  // tax exemption capped at 5 PASS, social exclusion up to 2 PASS, full subjection above 10 PASS, CSG-CRDS above the
  // legal or conventional amount, employer contribution of 40 % on the excluded part). Cents in, cents out.
  var Retraite = {
    TAX_PASS: 5, EMP: 40, MAX_YEARS: 60,
    STEPS: [[120, 1], [180, 2], [240, 3], [360, 4]],      // seniority in months -> half-months of salary
    half: function (m) { var h = 0; Retraite.STEPS.forEach(function (s) { if (m >= s[0]) h = s[1]; }); return h; },
    legal: function (kind, s, m) {
      if (kind === "depart_volontaire") return Math.floor((Retraite.half(m) * s + 1) / 2);
      return m >= Severance.MIN_MONTHS ? Severance.legal(s, m) : null;
    },
    next: function (m) {
      for (var i = 0; i < Retraite.STEPS.length; i++) if (m < Retraite.STEPS[i][0]) return { wait: Retraite.STEPS[i][0] - m, years: Retraite.STEPS[i][0] / 12, half: Retraite.STEPS[i][1] };
      return null;
    },
    // kind 'depart_volontaire' or 'mise_a_la_retraite'; cents; paid and conv null when not given; prev in cents
    compute: function (kind, salary, months, paid, conv, prev) {
      var S = Severance, P = S.PASS, R = Retraite, legal = R.legal(kind, salary, months);
      var minimum = legal === null && conv === null ? null : Math.max(legal || 0, conv || 0);
      if (paid === null) paid = minimum;
      if (paid === null) return null;                                   // mise à la retraite under 8 months
      var lc = Math.max(legal || 0, conv || 0), alt = 0, taxEx = 0, full = false, socEx = 0, csgEx = 0, empPct = 0;
      if (kind === "mise_a_la_retraite") {
        alt = Math.min(Math.max(2 * prev, Math.floor(paid / 2)), R.TAX_PASS * P);
        taxEx = Math.min(paid, Math.max(lc, alt)); full = paid > 10 * P;
        socEx = full ? 0 : Math.min(taxEx, 2 * P); csgEx = Math.min(lc, socEx); empPct = R.EMP;
      }
      var base = paid - csgEx, csg = S.pct(base, S.CSG), crds = S.pct(base, S.CRDS), emp = S.pct(socEx, empPct * 1000);
      return { kind: kind, salary: salary, months: months, legal: legal, half: kind === "depart_volontaire" ? R.half(months) : null,
               units: S.units(months), minimum: minimum, paid: paid, below: minimum !== null && paid < minimum, legalConv: lc,
               prev: prev, alt: alt, taxExempt: taxEx, taxable: paid - taxEx, full: full, socExempt: socEx, subject: paid - socEx,
               csgExempt: csgEx, csgBase: base, csg: csg, crds: crds, net: paid - csg - crds, empPct: empPct, employer: emp, cost: paid + emp };
    },
    render: function () {
      var S = Severance, R = Retraite, out = $("#result"), kind = $("#xr-type").value;
      var s12 = val("xr-salary"), years = val("xr-years"), months = +$("#xr-months").value;
      var s3 = S.opt("xr-salary3"), paid = S.opt("xr-paid"), conv = S.opt("xr-conv"), prev = S.opt("xr-prev");
      if (!isFinite(s12) || s12 <= 0 || !isFinite(years) || years < 0 || years !== Math.floor(years) ||
          [s3, paid, conv, prev].some(function (x) { return x !== null && isNaN(x); })) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      s12 = Math.round(s12 * 100);
      if (years > R.MAX_YEARS || s12 > S.MAX_SALARY || (s3 || 0) > S.MAX_SALARY || [paid, conv, prev].some(function (x) { return x !== null && x > S.MAX_AMOUNT; })) {
        out.innerHTML = "<p class='hint'>" + esc(t("xr_max")) + "</p>"; return;
      }
      var total = 12 * years + months;
      if (total < 1) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var salary = Math.max(s12, s3 || 0), prevEst = prev === null;
      var r = R.compute(kind, salary, total, paid, conv, prevEst ? 12 * s12 : prev);
      if (!r) { out.innerHTML = "<p class='hint'>" + esc(t("xr_need_paid")) + "</p>"; return; }
      var mise = kind === "mise_a_la_retraite", other = R.legal(mise ? "depart_volontaire" : "mise_a_la_retraite", salary, total);
      var e = function (c) { return money(c / 100, "EUR"); };
      var e0 = function (c) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(c / 100); };
      var dur = function (m) {
        var y = Math.floor(m / 12), mo = m % 12, parts = [];
        if (y) parts.push(t(y === 1 ? "xr_y1" : "xr_yn", { n: String(y) }));
        if (mo) parts.push(t(mo === 1 ? "xr_mo1" : "xr_mo", { n: String(mo) }));
        return parts.join(t("xr_and"));
      };
      var mo = function (x) { var d = Math.round(x * 100) % 100 === 0 ? 0 : (Math.round(x * 100) % 10 === 0 ? 1 : 2); return t(x === 1 ? "xr_mo1" : "xr_mo", { n: fmt(x, d) }); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var caps = { cap2: e0(2 * S.PASS), cap5: e0(R.TAX_PASS * S.PASS), cap10: e0(10 * S.PASS), rate: String(R.EMP) };
      var factor = mise ? r.units / 144 : r.half / 2, hasLegal = mise ? r.legal !== null : r.half > 0;
      var h = "<div class='big'><span>" + esc(t("xr_big")) + "</span><strong>" + (r.minimum === null ? "—" : (r.minimum === 0 ? esc(t("xr_big_none")) : e(r.minimum))) + "</strong></div>";
      if (hasLegal) h += "<p class='small'>" + esc(t("xr_months_of", { m: mo(factor) })) + "</p>";
      if (mise) h += chart([{ l: t("xr_ch_net"), v: r.net }, { l: "CSG-CRDS", v: r.csg + r.crds }, { l: t("xr_emp", { rate: String(r.empPct) }), v: r.employer }]);
      h += kv(esc(t("xr_ref")), e(r.salary) + " (" + esc(t(s3 !== null && s3 > s12 ? "xr_ref_3" : "xr_ref_12")) + ")");
      h += kv(esc(t("xr_seniority")), esc(dur(total)));
      if (conv !== null) { h += kv(esc(t("xr_legal")), r.legal === null ? "—" : e(r.legal)); h += kv(esc(t("xr_conv_line")), e(conv)); }
      h += kv(esc(t("xr_paid_line")), e(r.paid));
      h += kv(esc(t("xr_tax_ex")), e(r.taxExempt)) + kv(esc(t("xr_taxable")), e(r.taxable));
      h += kv(esc(t("xr_soc_ex")), e(r.socExempt)) + kv(esc(t("xr_soc_sub")), e(r.subject));
      h += kv(esc(t("xr_csg", { rate: fmt(9.2, 1) })), "− " + e(r.csg)) + kv(esc(t("xr_crds", { rate: fmt(0.5, 1) })), "− " + e(r.crds));
      h += kv("<b>" + esc(t(mise ? "xr_net" : "xr_net_dv")) + "</b>", e(r.net), "total");
      if (mise) h += kv(esc(t("xr_emp", { rate: String(r.empPct) })), e(r.employer)) + kv(esc(t("xr_cost")), e(r.cost));
      if (other !== null) h += kv(esc(t(mise ? "xr_cmp_depart_volontaire" : "xr_cmp_mise_a_la_retraite")), e(other));
      var notes = [], nx = R.next(total);
      if (!mise) {
        notes.push(hasLegal ? t("xr_n_dv", { s: dur(total), m: mo(factor) }) : t("xr_n_dv_lt10"));
        if (nx) notes.push(t("xr_n_next", { y: dur(nx.years * 12), w: dur(nx.wait), m: mo(nx.half / 2), x: e(Math.floor((nx.half * salary + 1) / 2)) }));
        notes.push(t("xr_n_dv_tax"));
        if (r.taxable > 0) notes.push(t("xr_n_quotient"));
        if (other !== null && other > r.legal) notes.push(t("xr_n_dv_cmp", { x: e(other) }));
      } else {
        notes.push(hasLegal ? t("xr_n_mise", { s: dur(total), m: mo(factor) }) : t("xr_n_lt8"));
        notes.push(t("xr_n_age"));
        notes.push(t("xr_n_mise_tax", caps));
        if (r.csgBase === 0 && r.subject === 0 && r.taxable === 0) notes.push(t("xr_n_min"));
        else if (r.csgBase > 0) notes.push(t("xr_n_supra", { x: e(r.csgBase) }));
        if (r.full) notes.push(t("xr_n_full", caps));
        else if (r.subject > 0) notes.push(t("xr_n_subject", { x: e(r.subject), cap2: caps.cap2 }));
        if (r.employer > 0) notes.push(t("xr_n_emp", caps));
        if (r.taxable > 0) notes.push(t("xr_n_quotient"));
        if (hasLegal && other < r.legal) notes.push(t("xr_n_mise_cmp", { x: e(other) }));
      }
      if (r.below) notes.push(t("xr_n_below", { x: e(r.minimum) }));
      if (mise && prevEst && r.paid > r.legalConv) notes.push(t("xr_n_prev", { x: e0(12 * s12) }));
      notes.push(t("xr_n_once"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ German salary, gross to net (Brutto-Netto 2026)
  // Wage tax, solidarity surcharge and church tax base: the BMF Programmablaufplan 2026, generated from the official XML
  // pseudo-code by agent-factory/salary-germany/pap/gen_pap.py (the same translation as the salaryde engine).
  // --- BEGIN GENERATED PAP 2026 --- Generated by agent-factory/salary-germany/pap/gen_pap.py from the BMF XML Lohnsteuer2026 version 1.0 (sha256 24df202e5176d7b8). Do not edit.
  // Java BigDecimal subset used by the BMF pseudo-code: unscaled BigInt + scale, exact arithmetic.
  function BD(u, s) { this.u = u; this.s = s; }
  BD.ROUND_UP = 0; BD.ROUND_DOWN = 1; BD.ROUND_HALF_UP = 4;
  BD.p10 = function (n) { return 10n ** BigInt(n); };
  BD.valueOf = function (x) {
    if (x instanceof BD) return x;
    var t = String(x);
    if (/e/i.test(t)) throw new Error("exponent notation not supported: " + t);
    var neg = t.charAt(0) === "-", parts = t.replace("-", "").split("."), frac = (parts[1] || "").replace(/0+$/, "");
    var u = BigInt(parts[0] + frac);
    return new BD(neg ? -u : u, frac.length);
  };
  BD.q = function (n, d, rm) {
    var an = n < 0n ? -n : n, ad = d < 0n ? -d : d, q = an / ad, r = an % ad, neg = (n < 0n) !== (d < 0n);
    if (r !== 0n) {
      if (rm === BD.ROUND_UP || (rm === BD.ROUND_HALF_UP && 2n * r >= ad)) q += 1n;
      else if (rm !== BD.ROUND_DOWN && rm !== BD.ROUND_HALF_UP) throw new Error("unsupported rounding mode");
    }
    return neg ? -q : q;
  };
  BD.prototype.al = function (o) { var s = Math.max(this.s, o.s); return [this.u * BD.p10(s - this.s), o.u * BD.p10(s - o.s), s]; };
  BD.prototype.add = function (o) { var a = this.al(o); return new BD(a[0] + a[1], a[2]); };
  BD.prototype.subtract = function (o) { var a = this.al(o); return new BD(a[0] - a[1], a[2]); };
  BD.prototype.multiply = function (o) { return new BD(this.u * o.u, this.s + o.s); };
  BD.prototype.nd = function (o, k) { var e = k - this.s + o.s; return e >= 0 ? [this.u * BD.p10(e), o.u] : [this.u, o.u * BD.p10(-e)]; };
  BD.prototype.divide = function (o, scale, rm) {
    if (o.u === 0n) throw new Error("division by zero");
    if (scale === undefined) {
      for (var k = 0; k < 60; k++) { var x = this.nd(o, k); if (x[0] % x[1] === 0n) return new BD(x[0] / x[1], k); }
      throw new Error("non-terminating decimal expansion");
    }
    var y = this.nd(o, scale); return new BD(BD.q(y[0], y[1], rm), scale);
  };
  BD.prototype.setScale = function (k, rm) {
    if (k >= this.s) return new BD(this.u * BD.p10(k - this.s), k);
    return new BD(BD.q(this.u, BD.p10(this.s - k), rm), k);
  };
  BD.prototype.compareTo = function (o) { var a = this.al(o); return a[0] > a[1] ? 1 : (a[0] < a[1] ? -1 : 0); };
  BD.prototype.longValue = function () { return Number(BD.q(this.u, BD.p10(this.s), BD.ROUND_DOWN)); };
  BD.prototype.intValue = BD.prototype.longValue;
  BD.prototype.cents = function () { return Number(this.setScale(0, BD.ROUND_DOWN).u); };
  BD.ZERO = new BD(0n, 0); BD.ONE = new BD(1n, 0); BD.TEN = new BD(10n, 0);
  // BMF Programmablaufplan 2026, statement by statement. Amounts of inputs and outputs in cents.
  function Lohnsteuer2026(inputs) {
    var s = this;
    s.TAB1 = [BD.ZERO, BD.valueOf( 0.4), BD.valueOf( 0.384), BD.valueOf( 0.368), BD.valueOf( 0.352), BD.valueOf( 0.336), BD.valueOf( 0.32), BD.valueOf( 0.304), BD.valueOf( 0.288), BD.valueOf( 0.272), BD.valueOf( 0.256), BD.valueOf( 0.24), BD.valueOf( 0.224), BD.valueOf( 0.208), BD.valueOf( 0.192), BD.valueOf( 0.176), BD.valueOf( 0.16), BD.valueOf( 0.152), BD.valueOf( 0.144), BD.valueOf( 0.14), BD.valueOf( 0.136), BD.valueOf( 0.132), BD.valueOf( 0.128), BD.valueOf( 0.124), BD.valueOf( 0.12), BD.valueOf( 0.116), BD.valueOf( 0.112), BD.valueOf( 0.108), BD.valueOf( 0.104), BD.valueOf( 0.1), BD.valueOf( 0.096), BD.valueOf( 0.092), BD.valueOf( 0.088), BD.valueOf( 0.084), BD.valueOf( 0.08), BD.valueOf( 0.076), BD.valueOf( 0.072), BD.valueOf( 0.068), BD.valueOf( 0.064), BD.valueOf( 0.06), BD.valueOf( 0.056), BD.valueOf( 0.052), BD.valueOf( 0.048), BD.valueOf( 0.044), BD.valueOf( 0.04), BD.valueOf( 0.036), BD.valueOf( 0.032), BD.valueOf( 0.028), BD.valueOf( 0.024), BD.valueOf( 0.02), BD.valueOf( 0.016), BD.valueOf( 0.012), BD.valueOf( 0.008), BD.valueOf( 0.004), BD.valueOf( 0)];
    s.TAB2 = [BD.ZERO, BD.valueOf( 3000), BD.valueOf( 2880), BD.valueOf( 2760), BD.valueOf( 2640), BD.valueOf( 2520), BD.valueOf( 2400), BD.valueOf( 2280), BD.valueOf( 2160), BD.valueOf( 2040), BD.valueOf( 1920), BD.valueOf( 1800), BD.valueOf( 1680), BD.valueOf( 1560), BD.valueOf( 1440), BD.valueOf( 1320), BD.valueOf( 1200), BD.valueOf( 1140), BD.valueOf( 1080), BD.valueOf( 1050), BD.valueOf( 1020), BD.valueOf( 990), BD.valueOf( 960), BD.valueOf( 930), BD.valueOf( 900), BD.valueOf( 870), BD.valueOf( 840), BD.valueOf( 810), BD.valueOf( 780), BD.valueOf( 750), BD.valueOf( 720), BD.valueOf( 690), BD.valueOf( 660), BD.valueOf( 630), BD.valueOf( 600), BD.valueOf( 570), BD.valueOf( 540), BD.valueOf( 510), BD.valueOf( 480), BD.valueOf( 450), BD.valueOf( 420), BD.valueOf( 390), BD.valueOf( 360), BD.valueOf( 330), BD.valueOf( 300), BD.valueOf( 270), BD.valueOf( 240), BD.valueOf( 210), BD.valueOf( 180), BD.valueOf( 150), BD.valueOf( 120), BD.valueOf( 90), BD.valueOf( 60), BD.valueOf( 30), BD.valueOf( 0) ];
    s.TAB3 = [BD.ZERO, BD.valueOf( 900), BD.valueOf( 864), BD.valueOf( 828), BD.valueOf( 792), BD.valueOf( 756), BD.valueOf( 720), BD.valueOf( 684), BD.valueOf( 648), BD.valueOf( 612), BD.valueOf( 576), BD.valueOf( 540), BD.valueOf( 504), BD.valueOf( 468), BD.valueOf( 432), BD.valueOf( 396), BD.valueOf( 360), BD.valueOf( 342), BD.valueOf( 324), BD.valueOf( 315), BD.valueOf( 306), BD.valueOf( 297), BD.valueOf( 288), BD.valueOf( 279), BD.valueOf( 270), BD.valueOf( 261), BD.valueOf( 252), BD.valueOf( 243), BD.valueOf( 234), BD.valueOf( 225), BD.valueOf( 216), BD.valueOf( 207), BD.valueOf( 198), BD.valueOf( 189), BD.valueOf( 180), BD.valueOf( 171), BD.valueOf( 162), BD.valueOf( 153), BD.valueOf( 144), BD.valueOf( 135), BD.valueOf( 126), BD.valueOf( 117), BD.valueOf( 108), BD.valueOf( 99), BD.valueOf( 90), BD.valueOf( 81), BD.valueOf( 72), BD.valueOf( 63), BD.valueOf( 54), BD.valueOf( 45), BD.valueOf( 36), BD.valueOf( 27), BD.valueOf( 18), BD.valueOf( 9), BD.valueOf( 0)];
    s.TAB4 = [BD.ZERO, BD.valueOf( 0.4), BD.valueOf( 0.384), BD.valueOf( 0.368), BD.valueOf( 0.352), BD.valueOf( 0.336), BD.valueOf( 0.32), BD.valueOf( 0.304), BD.valueOf( 0.288), BD.valueOf( 0.272), BD.valueOf( 0.256), BD.valueOf( 0.24), BD.valueOf( 0.224), BD.valueOf( 0.208), BD.valueOf( 0.192), BD.valueOf( 0.176), BD.valueOf( 0.16), BD.valueOf( 0.152), BD.valueOf( 0.144), BD.valueOf( 0.14), BD.valueOf( 0.136), BD.valueOf( 0.132), BD.valueOf( 0.128), BD.valueOf( 0.124), BD.valueOf( 0.12), BD.valueOf( 0.116), BD.valueOf( 0.112), BD.valueOf( 0.108), BD.valueOf( 0.104), BD.valueOf( 0.1), BD.valueOf( 0.096), BD.valueOf( 0.092), BD.valueOf( 0.088), BD.valueOf( 0.084), BD.valueOf( 0.08), BD.valueOf( 0.076), BD.valueOf( 0.072), BD.valueOf( 0.068), BD.valueOf( 0.064), BD.valueOf( 0.06), BD.valueOf( 0.056), BD.valueOf( 0.052), BD.valueOf( 0.048), BD.valueOf( 0.044), BD.valueOf( 0.04), BD.valueOf( 0.036), BD.valueOf( 0.032), BD.valueOf( 0.028), BD.valueOf( 0.024), BD.valueOf( 0.02), BD.valueOf( 0.016), BD.valueOf( 0.012), BD.valueOf( 0.008), BD.valueOf( 0.004), BD.valueOf( 0)];
    s.TAB5 = [BD.ZERO, BD.valueOf( 1900), BD.valueOf( 1824), BD.valueOf( 1748), BD.valueOf( 1672), BD.valueOf( 1596), BD.valueOf( 1520), BD.valueOf( 1444), BD.valueOf( 1368), BD.valueOf( 1292), BD.valueOf( 1216), BD.valueOf( 1140), BD.valueOf( 1064), BD.valueOf( 988), BD.valueOf( 912), BD.valueOf( 836), BD.valueOf( 760), BD.valueOf( 722), BD.valueOf( 684), BD.valueOf( 665), BD.valueOf( 646), BD.valueOf( 627), BD.valueOf( 608), BD.valueOf( 589), BD.valueOf( 570), BD.valueOf( 551), BD.valueOf( 532), BD.valueOf( 513), BD.valueOf( 494), BD.valueOf( 475), BD.valueOf( 456), BD.valueOf( 437), BD.valueOf( 418), BD.valueOf( 399), BD.valueOf( 380), BD.valueOf( 361), BD.valueOf( 342), BD.valueOf( 323), BD.valueOf( 304), BD.valueOf( 285), BD.valueOf( 266), BD.valueOf( 247), BD.valueOf( 228), BD.valueOf( 209), BD.valueOf( 190), BD.valueOf( 171), BD.valueOf( 152), BD.valueOf( 133), BD.valueOf( 114), BD.valueOf( 95), BD.valueOf( 76), BD.valueOf( 57), BD.valueOf( 38), BD.valueOf( 19), BD.valueOf( 0)];
    s.ZAHL1 = BD.ONE;
    s.ZAHL2 = BD.valueOf(2);
    s.ZAHL5 = BD.valueOf(5);
    s.ZAHL7 = BD.valueOf(7);
    s.ZAHL12 = BD.valueOf(12);
    s.ZAHL100 = BD.valueOf(100);
    s.ZAHL360 = BD.valueOf(360);
    s.ZAHL500 = BD.valueOf(500);
    s.ZAHL700 = BD.valueOf(700);
    s.ZAHL1000 = BD.valueOf(1000);
    s.ZAHL10000 = BD.valueOf(10000);
    s.af = 1;
    s.AJAHR = 0;
    s.ALTER1 = 0;
    s.ALV = 0;
    s.f = 1.0;
    s.JFREIB = BD.ZERO;
    s.JHINZU = BD.ZERO;
    s.JRE4 = BD.ZERO;
    s.JRE4ENT = BD.ZERO;
    s.JVBEZ = BD.ZERO;
    s.KRV = 0;
    s.KVZ = BD.ZERO;
    s.LZZ = 1;
    s.LZZFREIB = BD.ZERO;
    s.LZZHINZU = BD.ZERO;
    s.MBV = BD.ZERO;
    s.PKPV = BD.ZERO;
    s.PKPVAGZ = BD.ZERO;
    s.PKV = 0;
    s.PVA = BD.ZERO;
    s.PVS = 0;
    s.PVZ = 0;
    s.R = 0;
    s.RE4 = BD.ZERO;
    s.SONSTB = BD.ZERO;
    s.SONSTENT = BD.ZERO;
    s.STERBE = BD.ZERO;
    s.STKL = 1;
    s.VBEZ = BD.ZERO;
    s.VBEZM = BD.ZERO;
    s.VBEZS = BD.ZERO;
    s.VBS = BD.ZERO;
    s.VJAHR = 0;
    s.ZKF = BD.ZERO;
    s.ZMVB = 0;
    s.BK = BD.ZERO;
    s.BKS = BD.ZERO;
    s.LSTLZZ = BD.ZERO;
    s.SOLZLZZ = BD.ZERO;
    s.SOLZS = BD.ZERO;
    s.STS = BD.ZERO;
    s.VFRB = BD.ZERO;
    s.VFRBS1 = BD.ZERO;
    s.VFRBS2 = BD.ZERO;
    s.WVFRB = BD.ZERO;
    s.WVFRBO = BD.ZERO;
    s.WVFRBM = BD.ZERO;
    s.ALTE = BD.ZERO;
    s.ANP = BD.ZERO;
    s.ANTEIL1 = BD.ZERO;
    s.AVSATZAN = BD.ZERO;
    s.BBGKVPV = BD.ZERO;
    s.BBGRVALV = BD.ZERO;
    s.BMG = BD.ZERO;
    s.DIFF = BD.ZERO;
    s.EFA = BD.ZERO;
    s.FVB = BD.ZERO;
    s.FVBSO = BD.ZERO;
    s.FVBZ = BD.ZERO;
    s.FVBZSO = BD.ZERO;
    s.GFB = BD.ZERO;
    s.HBALTE = BD.ZERO;
    s.HFVB = BD.ZERO;
    s.HFVBZ = BD.ZERO;
    s.HFVBZSO = BD.ZERO;
    s.HOCH = BD.ZERO;
    s.J = 0;
    s.JBMG = BD.ZERO;
    s.JLFREIB = BD.ZERO;
    s.JLHINZU = BD.ZERO;
    s.JW = BD.ZERO;
    s.K = 0;
    s.KFB = BD.ZERO;
    s.KVSATZAN = BD.ZERO;
    s.KZTAB = 0;
    s.LSTJAHR = BD.ZERO;
    s.LSTOSO = BD.ZERO;
    s.LSTSO = BD.ZERO;
    s.MIST = BD.ZERO;
    s.PKPVAGZJ = BD.ZERO;
    s.PVSATZAN = BD.ZERO;
    s.RVSATZAN = BD.ZERO;
    s.RW = BD.ZERO;
    s.SAP = BD.ZERO;
    s.SOLZFREI = BD.ZERO;
    s.SOLZJ = BD.ZERO;
    s.SOLZMIN = BD.ZERO;
    s.SOLZSBMG = BD.ZERO;
    s.SOLZSZVE = BD.ZERO;
    s.ST = BD.ZERO;
    s.ST1 = BD.ZERO;
    s.ST2 = BD.ZERO;
    s.VBEZB = BD.ZERO;
    s.VBEZBSO = BD.ZERO;
    s.VERGL = BD.ZERO;
    s.VSPHB = BD.ZERO;
    s.VSP = BD.ZERO;
    s.VSPN = BD.ZERO;
    s.VSPALV = BD.ZERO;
    s.VSPKVPV = BD.ZERO;
    s.VSPR = BD.ZERO;
    s.W1STKL5 = BD.ZERO;
    s.W2STKL5 = BD.ZERO;
    s.W3STKL5 = BD.ZERO;
    s.X = BD.ZERO;
    s.Y = BD.ZERO;
    s.ZRE4 = BD.ZERO;
    s.ZRE4J = BD.ZERO;
    s.ZRE4VP = BD.ZERO;
    s.ZRE4VPR = BD.ZERO;
    s.ZTABFB = BD.ZERO;
    s.ZVBEZ = BD.ZERO;
    s.ZVBEZJ = BD.ZERO;
    s.ZVE = BD.ZERO;
    s.ZX = BD.ZERO;
    s.ZZX = BD.ZERO;
    Object.keys(inputs || {}).forEach(function (k) {
      if (!(k in s)) throw new Error("unknown input " + k);
      s[k] = inputs[k];
    });
    s.run = function () {
      s.MPARA();
      s.MRE4JL();
      s.VBEZBSO= BD.ZERO;
      s.MRE4();
      s.MRE4ABZ();
      s.MBERECH();
      s.MSONST();
      return s;
    };
    s.MPARA = function () {
      s.BBGRVALV = BD.valueOf(101400);
      s.AVSATZAN = BD.valueOf(0.013);
      s.RVSATZAN = BD.valueOf(0.093);
      s.BBGKVPV = BD.valueOf(69750);
      s.KVSATZAN = (s.KVZ.divide(s.ZAHL2).divide(s.ZAHL100)).add(BD.valueOf(0.07));
      if (s.PVS == 1) {
        s.PVSATZAN = BD.valueOf(0.023);
      } else {
        s.PVSATZAN = BD.valueOf(0.018);
      }
      if (s.PVZ == 1) {
        s.PVSATZAN = s.PVSATZAN.add(BD.valueOf(0.006));
      } else {
        s.PVSATZAN = s.PVSATZAN.subtract(s.PVA.multiply(BD.valueOf(0.0025)));
      }
      s.W1STKL5 = BD.valueOf(14071);
      s.W2STKL5 = BD.valueOf(34939);
      s.W3STKL5 = BD.valueOf(222260);
      s.GFB = BD.valueOf(12348);
      s.SOLZFREI = BD.valueOf(20350);
    };
    s.MRE4JL = function () {
      if (s.LZZ == 1) {
        s.ZRE4J= s.RE4.divide (s.ZAHL100, 2, BD.ROUND_DOWN);
        s.ZVBEZJ= s.VBEZ.divide (s.ZAHL100, 2, BD.ROUND_DOWN);
        s.JLFREIB= s.LZZFREIB.divide (s.ZAHL100, 2, BD.ROUND_DOWN);
        s.JLHINZU= s.LZZHINZU.divide (s.ZAHL100, 2, BD.ROUND_DOWN);
      } else {
        if (s.LZZ == 2) {
          s.ZRE4J= (s.RE4.multiply (s.ZAHL12)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
          s.ZVBEZJ= (s.VBEZ.multiply (s.ZAHL12)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
          s.JLFREIB= (s.LZZFREIB.multiply (s.ZAHL12)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
          s.JLHINZU= (s.LZZHINZU.multiply (s.ZAHL12)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
        } else {
          if (s.LZZ == 3) {
            s.ZRE4J= (s.RE4.multiply (s.ZAHL360)).divide (s.ZAHL700, 2, BD.ROUND_DOWN);
            s.ZVBEZJ= (s.VBEZ.multiply (s.ZAHL360)).divide (s.ZAHL700, 2, BD.ROUND_DOWN);
            s.JLFREIB= (s.LZZFREIB.multiply (s.ZAHL360)).divide (s.ZAHL700, 2, BD.ROUND_DOWN);
            s.JLHINZU= (s.LZZHINZU.multiply (s.ZAHL360)).divide (s.ZAHL700, 2, BD.ROUND_DOWN);
          } else {
            s.ZRE4J= (s.RE4.multiply (s.ZAHL360)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
            s.ZVBEZJ= (s.VBEZ.multiply (s.ZAHL360)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
            s.JLFREIB= (s.LZZFREIB.multiply (s.ZAHL360)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
            s.JLHINZU= (s.LZZHINZU.multiply (s.ZAHL360)).divide (s.ZAHL100, 2, BD.ROUND_DOWN);
          }
        }
      }
      if (s.af == 0) {
        s.f= 1;
      }
    };
    s.MRE4 = function () {
      if (s.ZVBEZJ.compareTo (BD.ZERO) == 0) {
        s.FVBZ= BD.ZERO;
        s.FVB= BD.ZERO;
        s.FVBZSO= BD.ZERO;
        s.FVBSO= BD.ZERO;
      } else {
        if (s.VJAHR < 2006) {
          s.J= 1;
        } else {
          if (s.VJAHR < 2058) {
            s.J= s.VJAHR - 2004;
          } else {
            s.J= 54;
          }
        }
        if (s.LZZ == 1) {
          s.VBEZB= (s.VBEZM.multiply (BD.valueOf(s.ZMVB))).add (s.VBEZS);
          s.HFVB= s.TAB2[s.J].divide (s.ZAHL12).multiply (BD.valueOf(s.ZMVB)).setScale (0, BD.ROUND_UP);
          s.FVBZ= s.TAB3[s.J].divide (s.ZAHL12).multiply (BD.valueOf(s.ZMVB)).setScale (0, BD.ROUND_UP);
        } else {
          s.VBEZB= ((s.VBEZM.multiply (s.ZAHL12)).add (s.VBEZS)).setScale (2, BD.ROUND_DOWN);
          s.HFVB= s.TAB2[s.J];
          s.FVBZ= s.TAB3[s.J];
        }
        s.FVB= ((s.VBEZB.multiply (s.TAB1[s.J]))).divide (s.ZAHL100).setScale (2, BD.ROUND_UP);
        if (s.FVB.compareTo (s.HFVB) == 1) {
          s.FVB = s.HFVB;
        }
        if (s.FVB.compareTo (s.ZVBEZJ) == 1) {
          s.FVB = s.ZVBEZJ;
        }
        s.FVBSO= (s.FVB.add((s.VBEZBSO.multiply (s.TAB1[s.J])).divide (s.ZAHL100))).setScale (2, BD.ROUND_UP);
        if (s.FVBSO.compareTo (s.TAB2[s.J]) == 1) {
          s.FVBSO = s.TAB2[s.J];
        }
        s.HFVBZSO= (((s.VBEZB.add(s.VBEZBSO)).divide (s.ZAHL100)).subtract (s.FVBSO)).setScale (2, BD.ROUND_DOWN);
        s.FVBZSO= (s.FVBZ.add((s.VBEZBSO).divide (s.ZAHL100))).setScale (0, BD.ROUND_UP);
        if (s.FVBZSO.compareTo (s.HFVBZSO) == 1) {
          s.FVBZSO = s.HFVBZSO.setScale(0, BD.ROUND_UP);
        }
        if (s.FVBZSO.compareTo (s.TAB3[s.J]) == 1) {
          s.FVBZSO = s.TAB3[s.J];
        }
        s.HFVBZ= ((s.VBEZB.divide (s.ZAHL100)).subtract (s.FVB)).setScale (2, BD.ROUND_DOWN);
        if (s.FVBZ.compareTo (s.HFVBZ) == 1) {
          s.FVBZ = s.HFVBZ.setScale (0, BD.ROUND_UP);
        }
      }
      s.MRE4ALTE();
    };
    s.MRE4ALTE = function () {
      if (s.ALTER1 == 0) {
        s.ALTE= BD.ZERO;
      } else {
        if (s.AJAHR < 2006) {
          s.K= 1;
        } else {
          if (s.AJAHR < 2058) {
            s.K= s.AJAHR - 2004;
          } else {
            s.K= 54;
          }
        }
        s.BMG= s.ZRE4J.subtract (s.ZVBEZJ);
        s.ALTE = (s.BMG.multiply(s.TAB4[s.K])).setScale(0, BD.ROUND_UP);
        s.HBALTE= s.TAB5[s.K];
        if (s.ALTE.compareTo (s.HBALTE) == 1) {
          s.ALTE= s.HBALTE;
        }
      }
    };
    s.MRE4ABZ = function () {
      s.ZRE4= (s.ZRE4J.subtract (s.FVB).subtract (s.ALTE).subtract (s.JLFREIB).add (s.JLHINZU)).setScale (2, BD.ROUND_DOWN);
      if (s.ZRE4.compareTo (BD.ZERO) == -1) {
        s.ZRE4= BD.ZERO;
      }
      s.ZRE4VP= s.ZRE4J;
      s.ZVBEZ = s.ZVBEZJ.subtract(s.FVB).setScale(2, BD.ROUND_DOWN);
      if (s.ZVBEZ.compareTo(BD.ZERO) == -1) {
        s.ZVBEZ = BD.ZERO;
      }
    };
    s.MBERECH = function () {
      s.MZTABFB();
      s.VFRB = ((s.ANP.add(s.FVB.add(s.FVBZ))).multiply(s.ZAHL100)).setScale(0, BD.ROUND_DOWN);
      s.MLSTJAHR();
      s.WVFRB = ((s.ZVE.subtract(s.GFB)).multiply(s.ZAHL100)).setScale(0, BD.ROUND_DOWN);
      if (s.WVFRB.compareTo(BD.ZERO) == -1) {
        s.WVFRB = BD.ZERO;
      }
      s.LSTJAHR = (s.ST.multiply(BD.valueOf(s.f))).setScale(0,BD.ROUND_DOWN);
      s.UPLSTLZZ();
      if (s.ZKF.compareTo(BD.ZERO) == 1) {
        s.ZTABFB = s.ZTABFB.add(s.KFB);
        s.MRE4ABZ();
        s.MLSTJAHR();
        s.JBMG = (s.ST.multiply(BD.valueOf(s.f))).setScale(0,BD.ROUND_DOWN);
      } else {
        s.JBMG = s.LSTJAHR;
      }
      s.MSOLZ();
    };
    s.MZTABFB = function () {
      s.ANP= BD.ZERO;
      if (s.ZVBEZ.compareTo (BD.ZERO) >= 0 && s.ZVBEZ.compareTo(s.FVBZ) == -1) {
        s.FVBZ = BD.valueOf(s.ZVBEZ.longValue());
      }
      if (s.STKL < 6) {
        if (s.ZVBEZ.compareTo (BD.ZERO) == 1) {
          if ((s.ZVBEZ.subtract (s.FVBZ)).compareTo (BD.valueOf(102)) == -1) {
            s.ANP= (s.ZVBEZ.subtract (s.FVBZ)).setScale (0, BD.ROUND_UP);
          } else {
            s.ANP= BD.valueOf(102);
          }
        }
      } else {
        s.FVBZ= BD.ZERO;
        s.FVBZSO= BD.ZERO;
      }
      if (s.STKL < 6) {
        if (s.ZRE4.compareTo(s.ZVBEZ) == 1) {
          if (s.ZRE4.subtract(s.ZVBEZ).compareTo(BD.valueOf(1230)) == -1) {
            s.ANP = s.ANP.add(s.ZRE4).subtract(s.ZVBEZ).setScale(0,BD.ROUND_UP);
          } else {
            s.ANP = s.ANP.add(BD.valueOf(1230));
          }
        }
      }
      s.KZTAB= 1;
      if (s.STKL == 1) {
        s.SAP= BD.valueOf(36);
        s.KFB= (s.ZKF.multiply (BD.valueOf(9756))).setScale (0, BD.ROUND_DOWN);
      } else {
        if (s.STKL == 2) {
          s.EFA= BD.valueOf(4260);
          s.SAP= BD.valueOf(36);
          s.KFB= (s.ZKF.multiply (BD.valueOf(9756))).setScale (0, BD.ROUND_DOWN);
        } else {
          if (s.STKL == 3) {
            s.KZTAB= 2;
            s.SAP= BD.valueOf(36);
            s.KFB= (s.ZKF.multiply (BD.valueOf(9756))).setScale (0, BD.ROUND_DOWN);
          } else {
            if (s.STKL == 4) {
              s.SAP= BD.valueOf(36);
              s.KFB= (s.ZKF.multiply (BD.valueOf(4878))).setScale (0, BD.ROUND_DOWN);
            } else {
              if (s.STKL == 5) {
                s.SAP= BD.valueOf(36);
                s.KFB= BD.ZERO;
              } else {
                s.KFB= BD.ZERO;
              }
            }
          }
        }
      }
      s.ZTABFB= (s.EFA.add (s.ANP).add (s.SAP).add (s.FVBZ)).setScale (2, BD.ROUND_DOWN);
    };
    s.MLSTJAHR = function () {
      s.UPEVP();
      s.ZVE= s.ZRE4.subtract (s.ZTABFB).subtract(s.VSP);
      s.UPMLST();
    };
    s.UPLSTLZZ = function () {
      s.JW = s.LSTJAHR.multiply(s.ZAHL100);
      s.UPANTEIL();
      s.LSTLZZ = s.ANTEIL1;
    };
    s.UPMLST = function () {
      if (s.ZVE.compareTo (s.ZAHL1) == -1) {
        s.ZVE= BD.ZERO;
        s.X= BD.ZERO;
      } else {
        s.X= (s.ZVE.divide (BD.valueOf(s.KZTAB))).setScale (0, BD.ROUND_DOWN);
      }
      if (s.STKL < 5) {
        s.UPTAB26();
      } else {
        s.MST5_6();
      }
    };
    s.UPEVP = function () {
      if (s.KRV == 1) {
        s.VSPR = BD.ZERO;
      } else {
        if (s.ZRE4VP.compareTo(s.BBGRVALV) == 1) {
          s.ZRE4VPR = s.BBGRVALV;
        } else {
          s.ZRE4VPR = s.ZRE4VP;
        }
        s.VSPR = (s.ZRE4VPR.multiply(s.RVSATZAN)).setScale(2,BD.ROUND_DOWN);
      }
      s.MVSPKVPV();
      if (s.ALV == 1) {
      } else {
        if (s.STKL == 6) {
        } else {
          s.MVSPHB();
        }
      }
    };
    s.MVSPKVPV = function () {
      if (s.ZRE4VP.compareTo(s.BBGKVPV) == 1) {
        s.ZRE4VPR = s.BBGKVPV;
      } else {
        s.ZRE4VPR = s.ZRE4VP;
      }
      if (s.PKV > 0) {
        if (s.STKL == 6) {
          s.VSPKVPV = BD.ZERO;
        } else {
          s.PKPVAGZJ = s.PKPVAGZ.multiply(s.ZAHL12).divide(s.ZAHL100).setScale(2,BD.ROUND_DOWN);
          s.VSPKVPV = s.PKPV.multiply(s.ZAHL12).divide(s.ZAHL100).setScale(2, BD.ROUND_DOWN);
          s.VSPKVPV = s.VSPKVPV.subtract(s.PKPVAGZJ);
          if (s.VSPKVPV.compareTo(BD.ZERO) == -1) {
            s.VSPKVPV = BD.ZERO;
          }
        }
      } else {
        s.VSPKVPV = s.ZRE4VPR.multiply(s.KVSATZAN.add(s.PVSATZAN)).setScale(2, BD.ROUND_DOWN);
      }
      s.VSP = s.VSPKVPV.add(s.VSPR).setScale(0, BD.ROUND_UP);
    };
    s.MVSPHB = function () {
      if (s.ZRE4VP.compareTo(s.BBGRVALV) == 1) {
        s.ZRE4VPR = s.BBGRVALV;
      } else {
        s.ZRE4VPR = s.ZRE4VP;
      }
      s.VSPALV = s.AVSATZAN.multiply(s.ZRE4VPR).setScale(2, BD.ROUND_DOWN);
      s.VSPHB = s.VSPALV.add(s.VSPKVPV).setScale(2, BD.ROUND_DOWN);
      if (s.VSPHB.compareTo(BD.valueOf(1900)) == 1) {
        s.VSPHB = BD.valueOf(1900);
      }
      s.VSPN = s.VSPR.add(s.VSPHB).setScale(0, BD.ROUND_UP);
      if (s.VSPN.compareTo(s.VSP) == 1) {
        s.VSP = s.VSPN;
      }
    };
    s.MST5_6 = function () {
      s.ZZX= s.X;
      if (s.ZZX.compareTo(s.W2STKL5) == 1) {
        s.ZX= s.W2STKL5;
        s.UP5_6();
        if (s.ZZX.compareTo (s.W3STKL5) == 1) {
          s.ST= (s.ST.add ((s.W3STKL5.subtract (s.W2STKL5)).multiply (BD.valueOf(0.42)))).setScale (0, BD.ROUND_DOWN);
          s.ST= (s.ST.add ((s.ZZX.subtract (s.W3STKL5)).multiply (BD.valueOf(0.45)))).setScale (0, BD.ROUND_DOWN);
        } else {
          s.ST= (s.ST.add ((s.ZZX.subtract (s.W2STKL5)).multiply (BD.valueOf(0.42)))).setScale (0, BD.ROUND_DOWN);
        }
      } else {
        s.ZX= s.ZZX;
        s.UP5_6();
        if (s.ZZX.compareTo (s.W1STKL5) == 1) {
          s.VERGL= s.ST;
          s.ZX= s.W1STKL5;
          s.UP5_6();
          s.HOCH= (s.ST.add ((s.ZZX.subtract (s.W1STKL5)).multiply (BD.valueOf(0.42)))).setScale (0, BD.ROUND_DOWN);
          if (s.HOCH.compareTo (s.VERGL) == -1) {
            s.ST= s.HOCH;
          } else {
            s.ST= s.VERGL;
          }
        }
      }
    };
    s.UP5_6 = function () {
      s.X= (s.ZX.multiply (BD.valueOf(1.25))).setScale (0, BD.ROUND_DOWN);
      s.UPTAB26();
      s.ST1= s.ST;
      s.X= (s.ZX.multiply (BD.valueOf(0.75))).setScale (0, BD.ROUND_DOWN);
      s.UPTAB26();
      s.ST2= s.ST;
      s.DIFF= (s.ST1.subtract (s.ST2)).multiply (s.ZAHL2);
      s.MIST= (s.ZX.multiply (BD.valueOf(0.14))).setScale (0, BD.ROUND_DOWN);
      if (s.MIST.compareTo (s.DIFF) == 1) {
        s.ST= s.MIST;
      } else {
        s.ST= s.DIFF;
      }
    };
    s.MSOLZ = function () {
      s.SOLZFREI = (s.SOLZFREI.multiply(BD.valueOf(s.KZTAB)));
      if (s.JBMG.compareTo (s.SOLZFREI) == 1) {
        s.SOLZJ= (s.JBMG.multiply (BD.valueOf(5.5))).divide(s.ZAHL100).setScale(2, BD.ROUND_DOWN);
        s.SOLZMIN= (s.JBMG.subtract (s.SOLZFREI)).multiply (BD.valueOf(11.9)).divide (s.ZAHL100).setScale (2, BD.ROUND_DOWN);
        if (s.SOLZMIN.compareTo (s.SOLZJ) == -1) {
          s.SOLZJ= s.SOLZMIN;
        }
        s.JW= s.SOLZJ.multiply (s.ZAHL100).setScale (0, BD.ROUND_DOWN);
        s.UPANTEIL();
        s.SOLZLZZ= s.ANTEIL1;
      } else {
        s.SOLZLZZ= BD.ZERO;
      }
      if (s.R > 0) {
        s.JW= s.JBMG.multiply (s.ZAHL100);
        s.UPANTEIL();
        s.BK= s.ANTEIL1;
      } else {
        s.BK= BD.ZERO;
      }
    };
    s.UPANTEIL = function () {
      if (s.LZZ == 1) {
        s.ANTEIL1= s.JW;
      } else {
        if (s.LZZ == 2) {
          s.ANTEIL1= s.JW.divide (s.ZAHL12, 0, BD.ROUND_DOWN);
        } else {
          if (s.LZZ == 3) {
            s.ANTEIL1= (s.JW.multiply (s.ZAHL7)).divide (s.ZAHL360, 0, BD.ROUND_DOWN);
          } else {
            s.ANTEIL1= s.JW.divide (s.ZAHL360, 0, BD.ROUND_DOWN);
          }
        }
      }
    };
    s.MSONST = function () {
      s.LZZ = 1;
      if (s.ZMVB == 0) {
        s.ZMVB = 12;
      }
      if (s.SONSTB.compareTo (BD.ZERO) == 0 && s.MBV.compareTo (BD.ZERO) == 0) {
        s.LSTSO= BD.ZERO;
        s.STS= BD.ZERO;
        s.SOLZS= BD.ZERO;
        s.BKS= BD.ZERO;
      } else {
        s.MOSONST();
        s.ZRE4J= ((s.JRE4.add (s.SONSTB)).divide (s.ZAHL100)).setScale (2, BD.ROUND_DOWN);
        s.ZVBEZJ= ((s.JVBEZ.add (s.VBS)).divide (s.ZAHL100)).setScale (2, BD.ROUND_DOWN);
        s.VBEZBSO= s.STERBE;
        s.MRE4SONST();
        s.MLSTJAHR();
        s.WVFRBM = (s.ZVE.subtract(s.GFB)).multiply(s.ZAHL100).setScale(2,BD.ROUND_DOWN);
        if (s.WVFRBM.compareTo(BD.ZERO) == -1) {
          s.WVFRBM = BD.ZERO;
        }
        s.LSTSO= s.ST.multiply (s.ZAHL100);
        s.STS = s.LSTSO.subtract(s.LSTOSO).multiply(BD.valueOf(s.f)).divide(s.ZAHL100, 0, BD.ROUND_DOWN).multiply(s.ZAHL100);
        s.STSMIN();
      }
    };
    s.STSMIN = function () {
      if (s.STS.compareTo(BD.ZERO) == -1) {
        if (s.MBV.compareTo(BD.ZERO) == 0) {
        } else {
          s.LSTLZZ = s.LSTLZZ.add(s.STS);
          if (s.LSTLZZ.compareTo(BD.ZERO) == -1) {
            s.LSTLZZ = BD.ZERO;
          }
          s.SOLZLZZ = s.SOLZLZZ.add(s.STS.multiply(BD.valueOf(5.5).divide(s.ZAHL100))).setScale(0, BD.ROUND_DOWN);
          if (s.SOLZLZZ.compareTo(BD.ZERO) == -1) {
            s.SOLZLZZ = BD.ZERO;
          }
          s.BK = s.BK.add(s.STS);
          if (s.BK.compareTo(BD.ZERO) == -1) {
            s.BK = BD.ZERO;
          }
        }
        s.STS = BD.ZERO;
        s.SOLZS = BD.ZERO;
      } else {
        s.MSOLZSTS();
      }
      if (s.R > 0) {
        s.BKS = s.STS;
      } else {
        s.BKS = BD.ZERO;
      }
    };
    s.MSOLZSTS = function () {
      if (s.ZKF.compareTo(BD.ZERO) == 1) {
        s.SOLZSZVE= s.ZVE.subtract(s.KFB);
      } else {
        s.SOLZSZVE= s.ZVE;
      }
      if (s.SOLZSZVE.compareTo(BD.ONE) == -1) {
        s.SOLZSZVE= BD.ZERO;
        s.X= BD.ZERO;
      } else {
        s.X= s.SOLZSZVE.divide(BD.valueOf(s.KZTAB), 0, BD.ROUND_DOWN);
      }
      if (s.STKL < 5) {
        s.UPTAB26();
      } else {
        s.MST5_6();
      }
      s.SOLZSBMG= s.ST.multiply(BD.valueOf(s.f)).setScale(0,BD.ROUND_DOWN);
      if (s.SOLZSBMG.compareTo(s.SOLZFREI) == 1) {
        s.SOLZS= s.STS.multiply(BD.valueOf(5.5)).divide(s.ZAHL100, 0, BD.ROUND_DOWN);
      } else {
        s.SOLZS= BD.ZERO;
      }
    };
    s.MOSONST = function () {
      s.ZRE4J= (s.JRE4.divide (s.ZAHL100)).setScale (2, BD.ROUND_DOWN);
      s.ZVBEZJ= (s.JVBEZ.divide (s.ZAHL100)).setScale (2, BD.ROUND_DOWN);
      s.JLFREIB= s.JFREIB.divide (s.ZAHL100, 2, BD.ROUND_DOWN);
      s.JLHINZU= s.JHINZU.divide (s.ZAHL100, 2, BD.ROUND_DOWN);
      s.MRE4();
      s.MRE4ABZ();
      s.ZRE4VP = s.ZRE4VP.subtract(s.JRE4ENT.divide(s.ZAHL100));
      s.MZTABFB();
      s.VFRBS1 = ((s.ANP.add(s.FVB.add(s.FVBZ))).multiply(s.ZAHL100)).setScale(2,BD.ROUND_DOWN);
      s.MLSTJAHR();
      s.WVFRBO = ((s.ZVE.subtract(s.GFB)).multiply(s.ZAHL100)).setScale(2, BD.ROUND_DOWN);
      if (s.WVFRBO.compareTo(BD.ZERO) == -1) {
        s.WVFRBO = BD.ZERO;
      }
      s.LSTOSO= s.ST.multiply (s.ZAHL100);
    };
    s.MRE4SONST = function () {
      s.MRE4();
      s.FVB= s.FVBSO;
      s.MRE4ABZ();
      s.ZRE4VP = s.ZRE4VP.add(s.MBV.divide(s.ZAHL100)).subtract(s.JRE4ENT.divide(s.ZAHL100)).subtract(s.SONSTENT.divide(s.ZAHL100));
      s.FVBZ= s.FVBZSO;
      s.MZTABFB();
      s.VFRBS2 = ((((s.ANP.add(s.FVB).add(s.FVBZ))).multiply(s.ZAHL100))).subtract(s.VFRBS1);
    };
    s.UPTAB26 = function () {
      if (s.X.compareTo(s.GFB.add(s.ZAHL1)) == -1) {
        s.ST= BD.ZERO;
      } else {
        if (s.X.compareTo (BD.valueOf(17800)) == -1) {
          s.Y = (s.X.subtract(s.GFB)).divide(s.ZAHL10000, 6,BD.ROUND_DOWN);
          s.RW= s.Y.multiply (BD.valueOf(914.51));
          s.RW= s.RW.add (BD.valueOf(1400));
          s.ST= (s.RW.multiply (s.Y)).setScale (0, BD.ROUND_DOWN);
        } else {
          if (s.X.compareTo (BD.valueOf(69879)) == -1) {
            s.Y= (s.X.subtract (BD.valueOf(17799))).divide (s.ZAHL10000, 6, BD.ROUND_DOWN);
            s.RW= s.Y.multiply (BD.valueOf(173.1));
            s.RW= s.RW.add (BD.valueOf(2397));
            s.RW= s.RW.multiply (s.Y);
            s.ST= (s.RW.add (BD.valueOf(1034.87))).setScale (0, BD.ROUND_DOWN);
          } else {
            if (s.X.compareTo (BD.valueOf(277826)) == -1) {
              s.ST= ((s.X.multiply (BD.valueOf(0.42))).subtract (BD.valueOf(11135.63))).setScale (0, BD.ROUND_DOWN);
            } else {
              s.ST= ((s.X.multiply (BD.valueOf(0.45))).subtract (BD.valueOf(19470.38))).setScale (0, BD.ROUND_DOWN);
            }
          }
        }
      }
      s.ST= s.ST.multiply (BD.valueOf(s.KZTAB));
    };
  }
  // --- END GENERATED PAP 2026 ---

  // Social contributions of the employee in cents, rates in thousandths of a percent, each rounded half up to the cent
  // (same rules as the salaryde engine).
  var SalaryDE = {
    STATES: { BW: [8, false], BY: [8, false], BE: [9, false], BB: [9, false], HB: [9, false], HH: [9, false], HE: [9, false],
              MV: [9, false], NI: [9, false], NW: [9, false], RP: [9, false], SL: [9, false], SN: [9, true], ST: [9, false],
              SH: [9, false], TH: [9, false] },
    BBG_RV: { month: 845000, year: 10140000 }, BBG_KV: { month: 581250, year: 6975000 },
    MIN: { month: 200000, year: 2400000 }, MAX: { month: 10000000, year: 120000000 }, JAEG: 7740000,
    contrib: function (base, milli) { return Math.floor((2 * base * milli + 100000) / 200000); },
    // o: {gross (cents), period ('month'|'year'), cls (1-6), state, church (bool), children, zkf10 (child allowances x 10,
    // or null = automatic), under25 (or null = all), age23 (bool), extra100 (extra rate in hundredths of a percent)}
    compute: function (o) {
      var D = SalaryDE, st = D.STATES[o.state], saxony = st[1];
      if (o.gross < D.MIN[o.period]) return { error: "min" };
      if (o.gross > D.MAX[o.period]) return { error: "max" };
      if (o.cls === 2 && o.children < 1) return { error: "cls2" };
      var zkf10 = o.zkf10 === null ? (o.cls <= 4 ? 10 * o.children : 0) : o.zkf10;
      var under25 = o.under25 === null ? o.children : Math.min(o.under25, o.children);
      if (o.cls >= 5 && zkf10 > 0) return { error: "extra" };
      var childless = o.children === 0 && o.age23;
      var red = o.children === 0 ? 0 : Math.max(0, Math.min(under25, 5) - 1);
      var pap = new Lohnsteuer2026({ LZZ: o.period === "year" ? 1 : 2, RE4: new BD(BigInt(o.gross), 0), STKL: o.cls,
        ZKF: new BD(BigInt(zkf10), 1), R: o.church ? 1 : 0, KVZ: new BD(BigInt(o.extra100), 2), PVS: saxony ? 1 : 0,
        PVZ: childless ? 1 : 0, PVA: new BD(BigInt(red), 0) }).run();
      var lst = pap.LSTLZZ.cents(), soli = pap.SOLZLZZ.cents(), bk = pap.BK.cents();
      var church = o.church ? Math.floor(bk * st[0] / 100) : 0;
      var baseRv = Math.min(o.gross, D.BBG_RV[o.period]), baseKv = Math.min(o.gross, D.BBG_KV[o.period]);
      var kvRate = 7300 + 5 * o.extra100;
      var pvRate = (saxony ? 2300 : 1800) + (childless ? 600 : 0) - 250 * red;
      var rv = D.contrib(baseRv, 9300), av = D.contrib(baseRv, 1300), kv = D.contrib(baseKv, kvRate), pv = D.contrib(baseKv, pvRate);
      var social = rv + av + kv + pv, taxes = lst + soli + church;
      return { gross: o.gross, period: o.period, lst: lst, soli: soli, bk: bk, church: church, churchRate: o.church ? st[0] : 0,
               rv: rv, av: av, kv: kv, pv: pv, baseRv: baseRv, baseKv: baseKv, kvRate: kvRate, pvRate: pvRate,
               social: social, taxes: taxes, net: o.gross - taxes - social, childless: childless, red: red, zkf10: zkf10,
               under25: under25, cls: o.cls, state: o.state };
    },
    render: function () {
      var D = SalaryDE, out = $("#result");
      var gross = val("bn-gross"), extra = val("bn-extra"), zkfRaw = $("#bn-zkf").value.trim(), u25Raw = $("#bn-under25").value.trim();
      var zkf = zkfRaw === "" ? null : num(zkfRaw), u25 = u25Raw === "" ? null : num(u25Raw);
      if (!isFinite(gross) || gross <= 0 || !isFinite(extra)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100), extra100 = Math.round(extra * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("bn_err_max")) + "</p>"; return; }
      if (extra < 0 || extra > 10 || Math.abs(extra * 100 - extra100) > 1e-6 || (zkf !== null && (!isFinite(zkf) || zkf < 0 || zkf > 30 || Math.abs(zkf * 2 - Math.round(zkf * 2)) > 1e-9)) ||
          (u25 !== null && (!isFinite(u25) || u25 < 0 || u25 !== Math.floor(u25)))) {
        out.innerHTML = "<p class='hint'>" + esc(t("bn_err_extra")) + "</p>"; return;
      }
      var r = D.compute({ gross: cents, period: $("#bn-period").value, cls: +$("#bn-class").value, state: $("#bn-state").value,
                          church: $("#bn-church").checked, children: +$("#bn-children").value, zkf10: zkf === null ? null : Math.round(zkf * 10),
                          under25: u25, age23: $("#bn-age23").checked, extra100: extra100 });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("bn_err_" + r.error)) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var pc = function (m) { return fmt(m / 1000, m % 100 ? 2 : (m % 1000 ? 1 : 0)) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var monthly = r.period === "month";
      var h = "<div class='big'><span>" + t(monthly ? "bn_big_month" : "bn_big_year") + "</span><strong>" + e(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("bn_share", { p: fmt(r.net / r.gross * 100, 1) })) + "</p>";
      h += kv(t("bn_gross_l"), e(r.gross));
      h += kv(t("bn_lst"), "− " + e(r.lst));
      h += kv(t("bn_soli"), "− " + e(r.soli));
      if (r.churchRate) h += kv(t("bn_kist", { r: r.churchRate }), "− " + e(r.church));
      h += kv(t("bn_rv") + " (" + pc(9300) + ")", "− " + e(r.rv));
      h += kv(t("bn_av") + " (" + pc(1300) + ")", "− " + e(r.av));
      h += kv(t("bn_kv") + " (" + pc(r.kvRate) + ")", "− " + e(r.kv));
      h += kv(t("bn_pv") + " (" + pc(r.pvRate) + ")", "− " + e(r.pv));
      h += kv(t("bn_total"), "− " + e(r.taxes + r.social));
      h += kv(t("bn_net_l"), e(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("ch_contrib"), v: r.social }, { l: t("ch_tax"), v: r.taxes }]);
      if (monthly) h += "<p class='small'>" + esc(t("bn_year_line", { g: e(r.gross * 12), t: e(r.taxes * 12), s: e(r.social * 12), n: e(r.net * 12) })) + "</p>";
      h += "<h3>" + esc(t("bn_table")) + "</h3><div class='table-wrap'><table class='data'><thead><tr><th>" + esc(t("bn_col_line")) + "</th><th>" + esc(t("bn_col_base")) + "</th><th>" + esc(t("bn_col_rate")) + "</th><th>" + esc(t("bn_col_amount")) + "</th></tr></thead><tbody>";
      [["bn_rv", r.baseRv, 9300, r.rv], ["bn_av", r.baseRv, 1300, r.av], ["bn_kv", r.baseKv, r.kvRate, r.kv], ["bn_pv", r.baseKv, r.pvRate, r.pv]].forEach(function (l) {
        h += "<tr><td>" + esc(t(l[0])) + "</td><td>" + e(l[1]) + "</td><td>" + pc(l[2]) + "</td><td>" + e(l[3]) + "</td></tr>";
      });
      h += "<tr><th>" + esc(t("bn_social")) + "</th><td></td><td></td><th>" + e(r.social) + "</th></tr></tbody></table></div>";
      var notes = [], mult = monthly ? 12 : 1;
      if (r.cls === 4) notes.push(t("bn_note_class4"));
      if (r.cls === 3 || r.cls === 5) notes.push(t("bn_note_class35"));
      if (r.cls === 6) notes.push(t("bn_note_class6"));
      if (r.soli) notes.push(t("bn_note_soli"));
      if (r.gross > D.BBG_KV[r.period]) notes.push(t("bn_note_kv_cap"));
      if (r.gross > D.BBG_RV[r.period]) notes.push(t("bn_note_rv_cap"));
      if (r.gross * mult > D.JAEG) notes.push(t("bn_note_jaeg"));
      if (r.childless) notes.push(t("bn_note_childless"));
      if (r.red) notes.push(t("bn_note_red", { n: r.red }));
      if (r.churchRate) notes.push(t("bn_note_church", { r: r.churchRate, s: t("bn_st_" + r.state) }));
      notes.push(t("bn_note_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ UK take-home pay 2026/27
  // Same rules as the salaryuk engine of the CalcPronto AI tools: Income Tax due for the year (allowance and taxable
  // income in half-pence, each band rounded down to the penny); National Insurance and student loans on each month's
  // pay, the year's pay being x pence so that a month is x / 12 (NI rounded to the nearest penny, half a penny down;
  // loans rounded down to the pound).
  var SalaryUK = {
    PA: 1257000, TAPER: 10000000, MAX: 1000000000, MAX_BP: 5000, PT: 104800, UEL: 418900,
    BANDS: { ruk: [[37700, 20, "basic"], [125140, 40, "higher"], [null, 45, "additional"]],
             scotland: [[3967, 19, "starter"], [16956, 20, "basic"], [31092, 21, "intermediate"], [62430, 42, "higher"],
                        [125140, 45, "advanced"], [null, 48, "top"]] },
    REGIONS: { england: "ruk", wales: "ruk", northern_ireland: "ruk", scotland: "scotland" },
    // plan: [annual threshold (pounds), monthly threshold (pence), rate %]
    PLANS: { plan_1: [26900, 224166, 9], plan_2: [29385, 244875, 9], plan_4: [33795, 281625, 9], plan_5: [25000, 208333, 9],
             postgraduate: [21000, 175000, 6] },
    ORDER: ["plan_1", "plan_2", "plan_4", "plan_5", "postgraduate"],
    rhu: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    rhd: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r > d ? q + 1 : q; },
    tax: function (income, region) {
      var U = SalaryUK, allowU = Math.max(0, 2 * U.PA - Math.max(0, income - U.TAPER)), taxableU = Math.max(0, 2 * income - allowU);
      var bands = [], lower = 0, total = 0, list = U.BANDS[U.REGIONS[region]];
      for (var i = 0; i < list.length; i++) {
        var upperU = list[i][0] === null ? null : list[i][0] * 200;
        var part = Math.max(0, (upperU === null ? taxableU : Math.min(taxableU, upperU)) - lower);
        var tx = Math.floor(part * list[i][1] / 200);
        bands.push({ band: list[i][2], rate: list[i][1], u: part, tax: tx });
        total += tx;
        if (upperU === null || taxableU <= upperU) break;
        lower = upperU;
      }
      return { allowU: allowU, taxableU: taxableU, bands: bands, total: total };
    },
    ni: function (x) {
      var U = SalaryUK, n = Math.max(0, Math.min(x, 12 * U.UEL) - 12 * U.PT) * 8 + Math.max(0, x - 12 * U.UEL) * 2;
      return U.rhd(n, 1200);
    },
    loan: function (x, plan) { var p = SalaryUK.PLANS[plan], over = x - 12 * p[1]; return over <= 0 ? 0 : Math.floor(over * p[2] / 120000) * 100; },
    // o: {salary (pence a year), region, plans (keys), bp (pension % x 100), method, spa (over State Pension age)}
    compute: function (o) {
      var U = SalaryUK;
      if (!(o.salary > 0) || o.salary > U.MAX) return { error: "max" };
      if (!(o.bp >= 0 && o.bp <= U.MAX_BP)) return { error: "pension" };
      var method = o.bp ? o.method : null;
      var contribution = U.rhu(o.salary * o.bp, 10000);
      var relief = method === "relief_at_source" ? U.rhu(contribution * 20, 100) : 0;
      var fromPay = method ? contribution - relief : 0;
      var taxable = (method === "net_pay" || method === "salary_sacrifice") ? o.salary - contribution : o.salary;
      var niPay = method === "salary_sacrifice" ? o.salary - contribution : o.salary;
      var it = U.tax(taxable, o.region), niM = o.spa ? 0 : U.ni(niPay);
      var plans = U.ORDER.filter(function (k) { return o.plans.indexOf(k) >= 0; });
      var under = plans.filter(function (k) { return k !== "postgraduate"; }), loans = [];
      if (under.length) {
        var low = under.reduce(function (a, b) { return U.PLANS[b][0] < U.PLANS[a][0] ? b : a; });
        loans.push({ plan: low, plans: under, m: U.loan(niPay, low) });
      }
      if (plans.indexOf("postgraduate") >= 0) loans.push({ plan: "postgraduate", plans: ["postgraduate"], m: U.loan(niPay, "postgraduate") });
      var slM = loans.reduce(function (s, l) { return s + l.m; }, 0);
      var takeHome = o.salary - it.total - 12 * niM - 12 * slM - fromPay;
      return { salary: o.salary, region: o.region, allowU: it.allowU, taxableU: it.taxableU, bands: it.bands, tax: it.total,
               niM: niM, ni: 12 * niM, loans: loans, slM: slM, sl: 12 * slM, contribution: contribution, relief: relief,
               fromPay: fromPay, method: method, taxable: taxable, niPay: niPay, plans: plans, under: under, spa: !!o.spa,
               deductions: it.total + 12 * niM + 12 * slM + fromPay, takeHome: takeHome, monthly: U.rhu(takeHome, 12),
               weekly: U.rhu(takeHome, 52), share10: U.rhu(takeHome * 1000, o.salary) };
    },
    render: function () {
      var U = SalaryUK, out = $("#result");
      var gross = val("uk-gross"), pRaw = $("#uk-pension").value.trim(), pct = pRaw === "" ? 0 : num(pRaw);
      if (!isFinite(gross) || gross <= 0 || !isFinite(pct)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var pence = Math.round(gross * 100), bp = Math.round(pct * 100);
      if (Math.abs(gross * 100 - pence) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("uk_err_max")) + "</p>"; return; }
      if (pct < 0 || pct > 50 || Math.abs(pct * 100 - bp) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("uk_err_pension")) + "</p>"; return; }
      var period = $("#uk-period").value, salary = period === "month" ? 12 * pence : pence;
      var r = U.compute({ salary: salary, region: $("#uk-region").value, bp: bp, method: $("#uk-method").value, spa: $("#uk-spa").checked,
                          plans: U.ORDER.filter(function (k) { return $("#uk-" + k).checked; }) });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("uk_err_" + r.error)) + "</p>"; return; }
      var GBP = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "GBP", currencyDisplay: "narrowSymbol" });
      var g = function (p) { return GBP.format(p / 100); };
      var ps = CP.lang === "en" ? "%" : " %";
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var monthly = period === "month";
      var h = "<div class='big'><span>" + t(monthly ? "uk_big_month" : "uk_big_year") + "</span><strong>" + g(monthly ? r.monthly : r.takeHome) + "</strong></div>";
      h += "<p class='small'>" + esc(t("uk_share", { p: fmt(r.share10 / 10, 1) })) + "</p>";
      h += "<p class='small'>" + esc(t("uk_line", { m: g(r.monthly), w: g(r.weekly), y: g(r.takeHome) })) + "</p>";
      h += kv(t("uk_gross_l"), g(r.salary));
      h += kv(t("uk_tax"), "− " + g(r.tax));
      h += kv(t("uk_ni"), "− " + g(r.ni));
      if (r.plans.length) h += kv(t("uk_sl"), "− " + g(r.sl));
      if (r.method) h += kv(t(r.method === "salary_sacrifice" ? "uk_pen_ss" : (r.method === "net_pay" ? "uk_pen_np" : "uk_pen_ras")), "− " + g(r.fromPay));
      h += kv(t("uk_total"), "− " + g(r.deductions));
      h += kv(t("uk_net_l"), g(r.takeHome), "total");
      var parts = [{ l: t("ch_net"), v: r.takeHome }, { l: t("ch_tax"), v: r.tax }, { l: t("uk_ni"), v: r.ni }];
      if (r.sl && r.fromPay) parts.push({ l: t("uk_ch_slpen"), v: r.sl + r.fromPay });
      else parts.push({ l: t(r.sl ? "uk_ch_sl" : "uk_ch_pen"), v: r.sl + r.fromPay });
      h += chart(parts);
      h += "<h3>" + esc(t("uk_bands_h")) + "</h3><div class='table-wrap'><table class='data' id='uk-bands'><thead><tr><th>" + esc(t("uk_col_band")) + "</th><th>"
         + esc(t("uk_col_amount")) + "</th><th>" + esc(t("uk_col_tax")) + "</th></tr></thead><tbody>";
      h += "<tr><td>" + esc(t("uk_pa")) + " (0" + ps + ")</td><td>" + g(Math.min(r.allowU, 2 * r.taxable) / 2) + "</td><td>" + g(0) + "</td></tr>";
      r.bands.forEach(function (b) {
        if (b.u > 0) h += "<tr><td>" + esc(t("uk_b_" + b.band)) + " (" + b.rate + ps + ")</td><td>" + g(b.u / 2) + "</td><td>" + g(b.tax) + "</td></tr>";
      });
      h += "<tr><th>" + esc(t("uk_tax")) + "</th><td></td><th>" + g(r.tax) + "</th></tr></tbody></table></div>";
      var notes = [];
      if (r.allowU < 2 * U.PA) notes.push(t("uk_note_taper", { a: g(r.allowU / 2) }));
      if (r.region === "scotland") notes.push(t("uk_note_scot"));
      if (r.region === "wales") notes.push(t("uk_note_wales"));
      if (r.spa) notes.push(t("uk_note_spa"));
      else if (r.niPay > 12 * U.UEL) notes.push(t("uk_note_uel"));
      if (r.under.length > 1) notes.push(t("uk_note_multi"));
      if (r.method === "relief_at_source") notes.push(t("uk_note_ras", { c: g(r.contribution) }));
      if (r.method === "net_pay") notes.push(t("uk_note_np"));
      if (r.method === "salary_sacrifice") notes.push(t("uk_note_ss", { g: g(r.niPay) }));
      notes.push(t("uk_note_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Spanish net pay 2026 (sueldo bruto a neto)
  // Same rules as the salaryes engine of the CalcPronto AI tools: the employee's Social Security on annual gross / 12
  // (rounded to the cent, at most 5,101.20 EUR; each line rounded half up to the cent; solidarity above the cap) and the
  // IRPF withholding of the AEAT general procedure 2026, in integers: cents, and hundredths of a cent (u) for the scale,
  // the quota and the 43 % limit; the rate in hundredths of a percent, truncated (TRUNCAR).
  var SalaryES = {
    MIN: 1709280, MAX: 1000000000, BASE_MAX: 510120, BASE_MIN: 142440,
    CC: 470, UNEMP: { indefinido: 155, temporal: 160 }, FP: 10, MEI: 15,
    SOL: [[561132, 19], [765180, 21], [null, 24]],
    OTHER: 200000, RED_MAX: 730200, T1: 1485200, T2: 1767352, T3: 1974750, RED_MID: 236434,
    HIJOS: 60000, MINP: 555000, M65: 115000, M75: 140000, MCHILD: [240000, 270000, 400000, 450000], M3: 280000,
    SCALE: [[1245000, 19], [2020000, 24], [3520000, 30], [6000000, 37], [30000000, 45], [null, 47]],
    THR: { 1: [null, 1764400, 1869400], 2: [1719700, 1813000, 1926200], 3: [1587600, 1634200, 1686700] },
    LIM: 3520000,
    rhu: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    scale: function (base) {   // cents -> hundredths of a cent
      var S = SalaryES.SCALE, total = 0, lower = 0;
      for (var i = 0; i < S.length; i++) {
        var up = S[i][0], part = (up === null ? base : Math.min(base, up)) - lower;
        if (part <= 0) break;
        total += part * S[i][1];
        if (up === null || base <= up) break;
        lower = up;
      }
      return total;
    },
    red20: function (rnt) {
      var E = SalaryES;
      if (rnt <= E.T1) return E.RED_MAX;
      if (rnt <= E.T2) return E.rhu(E.RED_MAX * 100 - 175 * (rnt - E.T1), 100);
      if (rnt < E.T3) return E.rhu(E.RED_MID * 100 - 114 * (rnt - E.T2), 100);
      return 0;
    },
    minimum: function (age, children, under3, whole) {
      var E = SalaryES, personal = E.MINP + (age >= 65 ? E.M65 : 0) + (age >= 75 ? E.M75 : 0), sum = 0, d = whole ? 1 : 2;
      for (var i = 0; i < children; i++) sum += E.MCHILD[Math.min(i, 3)];
      var gen = E.rhu(sum, d), u3 = E.rhu(E.M3 * under3, d);
      return { personal: personal, desc: gen + u3, total: personal + gen + u3 };
    },
    ss: function (gross, contract) {
      var E = SalaryES, pay = E.rhu(gross, 12), base = Math.min(Math.max(pay, E.BASE_MIN), E.BASE_MAX);
      var lines = [["contingencias_comunes", E.CC], ["desempleo", E.UNEMP[contract]], ["formacion_profesional", E.FP], ["mei", E.MEI]]
        .map(function (l) { return { k: l[0], bp: l[1], base: base, m: E.rhu(base * l[1], 10000) }; });
      var lower = E.BASE_MAX;
      for (var i = 0; i < E.SOL.length; i++) {
        var up = E.SOL[i][0], part = Math.max(0, (up === null ? pay : Math.min(pay, up)) - lower);
        if (part > 0) lines.push({ k: "solidaridad", bp: E.SOL[i][1], base: part, m: E.rhu(part * E.SOL[i][1], 10000) });
        if (up === null || pay <= up) break;
        lower = up;
      }
      var m = lines.reduce(function (s, l) { return s + l.m; }, 0);
      return { pay: pay, base: base, lines: lines, m: m, y: 12 * m };
    },
    // o: {gross (cents a year), contract, situation (1 to 3), children, under3, whole (bool), age}
    compute: function (o) {
      var E = SalaryES;
      if (!(o.gross >= E.MIN)) return { error: "min" };
      if (o.gross > E.MAX) return { error: "max" };
      if (o.situation === 1 && o.children < 1) return { error: "s1" };
      if (o.under3 > o.children) return { error: "u3" };
      var ss = E.ss(o.gross, o.contract), whole = o.situation === 1 || !!o.whole;
      var thr = E.THR[o.situation][Math.min(o.children, 2)];
      var rnt = Math.max(0, o.gross - ss.y), other = Math.min(E.OTHER, rnt), red = E.red20(rnt);
      var rntredu = Math.max(0, rnt - other - red), redu = o.children > 2 ? E.HIJOS : 0;
      var base = rntredu > redu ? rntredu - redu : 0;
      var mn = E.minimum(o.age, o.children, o.under3, whole);
      var c1 = E.scale(base), c2 = E.scale(mn.total), cuota = c1 > c2 ? c1 - c2 : 0;
      var exempt = o.gross <= thr, limit = null, limited = false, tipo = 0, importe = 0;
      if (exempt) cuota = 0;
      else {
        if (o.gross <= E.LIM) { limit = (o.gross - thr) * 43; if (cuota > limit) { cuota = limit; limited = true; } }
        tipo = Math.floor(cuota * 100 / o.gross);
        importe = E.rhu(o.gross * tipo, 10000);
      }
      var net = o.gross - ss.y - importe;
      return { gross: o.gross, contract: o.contract, children: o.children, ss: ss, whole: whole, thr: thr, rnt: rnt, other: other,
               red20: red, redu: redu, base: base, min: mn, c1: c1, c2: c2, cuota: cuota, exempt: exempt, limit: limit,
               limited: limited, tipo: tipo, importe: importe, net: net, m12: E.rhu(net, 12),
               m14: E.rhu(o.gross - importe - 14 * ss.m, 14), x14: E.rhu(o.gross - importe, 14), share10: E.rhu(net * 1000, o.gross) };
    },
    render: function () {
      var E = SalaryES, out = $("#result");
      var gross = val("sn-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("sn_err_min")) + "</p>"; return; }
      var period = $("#sn-period").value, payments = Number($("#sn-payments").value);
      var r = E.compute({ gross: period === "month" ? cents * payments : cents, contract: $("#sn-contract").value,
                          situation: Number($("#sn-situation").value), children: Number($("#sn-children").value),
                          under3: Number($("#sn-under3").value), whole: $("#sn-whole").checked, age: Number($("#sn-age").value) });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("sn_err_" + r.error)) + "</p>"; return; }
      var EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
      var g = function (c) { return EUR.format(c / 100); };
      var ps = CP.lang === "en" ? "%" : " %";
      var pc = function (h) { return fmt(h / 100, 2) + ps; };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var monthly = period === "month";
      var h = "<div class='big'><span>" + t(monthly ? "sn_big_month" : "sn_big_year") + "</span><strong>" + g(monthly ? (payments === 12 ? r.m12 : r.m14) : r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("sn_share", { p: fmt(r.share10 / 10, 1) })) + "</p>";
      h += "<p class='small'>" + esc(t("sn_line", { m12: g(r.m12), m14: g(r.m14), x: g(r.x14) })) + "</p>";
      h += kv(t("sn_gross_l"), g(r.gross));
      h += kv(t("sn_ss"), "− " + g(r.ss.y));
      h += kv(t("sn_irpf", { r: pc(r.tipo) }), "− " + g(r.importe));
      h += kv(t("sn_total"), "− " + g(r.ss.y + r.importe));
      h += kv(t("sn_net_l"), g(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("sn_ch_irpf"), v: r.importe }, { l: t("sn_ss"), v: r.ss.y }]);
      h += "<h3>" + esc(t("sn_ss_h")) + "</h3><div class='table-wrap'><table class='data' id='sn-ss'><thead><tr><th>" + esc(t("sn_col_concept")) + "</th><th>"
         + esc(t("sn_col_rate")) + "</th><th>" + esc(t("sn_col_month")) + "</th><th>" + esc(t("sn_col_year")) + "</th></tr></thead><tbody>";
      r.ss.lines.forEach(function (l) { h += "<tr><td>" + esc(t("sn_l_" + l.k)) + "</td><td>" + pc(l.bp) + "</td><td>" + g(l.m) + "</td><td>" + g(12 * l.m) + "</td></tr>"; });
      h += "<tr><th>" + esc(t("sn_l_total")) + "</th><td></td><th>" + g(r.ss.m) + "</th><th>" + g(r.ss.y) + "</th></tr></tbody></table></div>";
      var row = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
      h += "<h3>" + esc(t("sn_irpf_h")) + "</h3><div class='table-wrap'><table class='data' id='sn-irpf'><tbody>";
      h += row(t("sn_r_retrib"), g(r.gross)) + row(t("sn_r_cot"), "− " + g(r.ss.y)) + row(t("sn_r_other"), "− " + g(r.other)) + row(t("sn_r_red20"), "− " + g(r.red20));
      if (r.redu) h += row(t("sn_r_hijos"), "− " + g(r.redu));
      h += row(t("sn_r_base"), g(r.base)) + row(t("sn_r_min"), g(r.min.total));
      h += row(t("sn_r_c1"), g(E.rhu(r.c1, 100))) + row(t("sn_r_c2"), "− " + g(E.rhu(r.c2, 100)));
      if (r.limited) h += row(t("sn_r_limit"), g(E.rhu(r.limit, 100)));
      h += row(t("sn_r_cuota"), g(E.rhu(r.cuota, 100))) + row(t("sn_r_tipo"), pc(r.tipo));
      h += "<tr><th>" + esc(t("sn_r_importe")) + "</th><th>" + g(r.importe) + "</th></tr></tbody></table></div>";
      var notes = [];
      if (r.exempt) notes.push(t("sn_note_exempt", { t: g(r.thr) }));
      else if (r.limited) notes.push(t("sn_note_limit", { t: g(r.thr) }));
      if (r.ss.pay > E.BASE_MAX) notes.push(t("sn_note_max"));
      if (r.contract === "temporal") notes.push(t("sn_note_temp"));
      if (r.children && !r.whole) notes.push(t("sn_note_half"));
      if (r.redu) notes.push(t("sn_note_hijos"));
      if (payments === 14) notes.push(t("sn_note_14"));
      notes.push(t("sn_note_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Italian net pay 2026 (stipendio netto)
  // Same rules as the salaryit engine of the CalcPronto AI tools: INPS 9.19 % (+ 1 % above 56,224 EUR, ceiling 122,295
  // EUR for an employee first insured after 1995), IRPEF 23 / 33 / 43 %, employment tax credit (TUIR art. 13, ratios
  // to four decimals), tax-free sum and further credit of legge 207/2024, trattamento integrativo, regional surtax 2026
  // (MEF list) and municipal surtax. Integers: cents; ten-thousandths of a cent (u) before each rounding, half up.
  var SalaryIT = {
    MIN: 100, MAX: 1000000000, RATE: 919, FIRST: 5622400, CEIL: 12229500,
    SCALE: [[2800000, 23], [5000000, 33], [null, 43]],
    T1: 1500000, T2: 2800000, T3: 5000000, D_LOW: 195500, D_BASE: 191000, D_EXTRA: 119000, BONUS: 6500,
    WEDGE: 2000000, WBANDS: [[850000, 71], [1500000, 53], [null, 48]], EXTRA: 100000, TI: 120000,
    R: {
      abruzzo: { scale: [[2800000, 167], [5000000, 287], [null, 333]] },
      basilicata: { flat: 123 },
      bolzano: { scale: [[5000000, 123], [null, 173]], credits: [[null, 9000000, 43050]], taper: [5000000, 2500000, 12500] },
      calabria: { flat: 173 },
      campania: { scale: [[1500000, 173], [2800000, 296], [5000000, 320], [null, 333]] },
      emilia_romagna: { scale: [[1500000, 133], [2800000, 193], [5000000, 278], [null, 333]] },
      friuli_venezia_giulia: { flat: 123, below: [1500000, 70] },
      lazio: { scale: [[1500000, 173], [null, 333]], below: [2800000, 173], credits: [[2800000, 3000000, 6000]] },
      liguria: { scale: [[2800000, 123], [5000000, 318], [null, 323]] },
      lombardia: { scale: [[1500000, 123], [2800000, 158], [5000000, 172], [null, 173]] },
      marche: { scale: [[1500000, 123], [2800000, 153], [5000000, 170], [null, 173]] },
      molise: { scale: [[1500000, 203], [2800000, 223], [null, 363]] },
      piemonte: { scale: [[1500000, 162], [2800000, 268], [5000000, 331], [null, 333]] },
      puglia: { scale: [[1500000, 133], [2800000, 213], [5000000, 323], [null, 333]] },
      sardegna: { flat: 123 },
      sicilia: { flat: 123 },
      toscana: { scale: [[1500000, 142], [2800000, 143], [5000000, 332], [null, 333]] },
      trento: { scale: [[5000000, 123], [null, 173]], below: [3000000, 0] },
      umbria: { scale: [[1500000, 173], [2800000, 302], [5000000, 312], [null, 333]], below: [2800000, 123], credits: [[2800000, 5000000, 15000]] },
      valle_d_aosta: { flat: 123, below: [1500000, 0] },
      veneto: { flat: 123 }
    },
    rhu: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    bands: function (income, S, unit) {   // sum of part x rate, in cents x unit
      var total = 0, lower = 0;
      for (var i = 0; i < S.length; i++) {
        var up = S[i][0], part = (up === null ? income : Math.min(income, up)) - lower;
        if (part <= 0) break;
        total += part * S[i][1];
        if (up === null || income <= up) break;
        lower = up;
      }
      return total;
    },
    inps: function (g, after95) {
      var E = SalaryIT, base = after95 ? Math.min(g, E.CEIL) : g, main = E.rhu(base * E.RATE, 10000);
      var xb = Math.max(0, base - E.FIRST), extra = E.rhu(xb, 100);
      return { base: base, main: main, xb: xb, extra: extra, total: main + extra, capped: after95 && g > E.CEIL };
    },
    d13: function (rc) {   // ten-thousandths of a cent, then rounded
      var E = SalaryIT, u;
      if (rc <= E.T1) u = E.D_LOW * 10000;
      else if (rc <= E.T2) u = E.D_BASE * 10000 + E.D_EXTRA * Math.floor((E.T2 - rc) * 10000 / (E.T2 - E.T1));
      else if (rc <= E.T3) u = E.D_BASE * Math.floor((E.T3 - rc) * 10000 / (E.T3 - E.T2));
      else u = 0;
      if (rc > 2500000 && rc <= 3500000) u += E.BONUS * 10000;
      return E.rhu(u, 10000);
    },
    extra: function (rc) {
      var E = SalaryIT;
      if (rc <= 2000000 || rc > 4000000) return 0;
      return rc <= 3200000 ? E.EXTRA : E.rhu(E.EXTRA * (4000000 - rc), 800000);
    },
    wedge: function (rc) {
      var E = SalaryIT;
      if (rc > E.WEDGE || rc <= 0) return { p: 0, a: 0 };
      var p = rc <= 850000 ? 71 : rc <= 1500000 ? 53 : 48;
      return { p: p, a: E.rhu(rc * p, 1000) };
    },
    ti: function (rc, lorda, d) {
      if (rc <= 1500000) return lorda > d - 7500 ? SalaryIT.TI : 0;
      if (rc <= 2800000 && d > lorda) return Math.min(SalaryIT.TI, d - lorda);
      return 0;
    },
    regional: function (inc, region) {
      var E = SalaryIT, R = E.R[region], gross;
      if (R.below && inc <= R.below[0]) gross = E.rhu(inc * R.below[1], 10000);
      else if (R.flat !== undefined) gross = E.rhu(inc * R.flat, 10000);
      else gross = E.rhu(E.bands(inc, R.scale), 10000);
      var credit = 0;
      (R.credits || []).forEach(function (c) { if ((c[0] === null || inc > c[0]) && inc <= c[1]) credit += c[2]; });
      if (R.taper && inc > R.taper[0]) credit += E.rhu(Math.min(R.taper[2] * R.taper[1], R.taper[2] * (inc - R.taper[0])), R.taper[1]);
      return { gross: gross, credit: Math.min(credit, gross), amount: Math.max(0, gross - credit) };
    },
    // o: {gross (cents a year), region, com (hundredths of a percent), ex (cents), after95 (bool)}
    compute: function (o) {
      var E = SalaryIT;
      if (!(o.gross >= E.MIN)) return { error: "min" };
      if (o.gross > E.MAX) return { error: "max" };
      if (!(o.com >= 0 && o.com <= 90)) return { error: "com" };
      if (!(o.ex >= 0)) return { error: "ex" };
      var ins = E.inps(o.gross, o.after95), rc = o.gross - ins.total;
      var lorda = E.rhu(E.bands(rc, E.SCALE), 100), d = E.d13(rc), x = E.extra(rc);
      var credits = Math.min(lorda, d + x), netta = lorda - credits, w = E.wedge(rc), ti = E.ti(rc, lorda, d);
      var reg = { gross: 0, credit: 0, amount: 0 }, com = 0;
      if (netta > 0) { reg = E.regional(rc, o.region); com = rc <= o.ex ? 0 : E.rhu(rc * o.com, 10000); }
      var net = o.gross - ins.total - netta - reg.amount - com + w.a + ti;
      return { gross: o.gross, inps: ins, rc: rc, lorda: lorda, d13: d, extra: x, credits: credits, netta: netta, wedge: w, ti: ti,
               reg: reg, com: com, net: net, m12: E.rhu(net, 12), m13: E.rhu(net, 13), m14: E.rhu(net, 14), share10: E.rhu(net * 1000, o.gross) };
    },
    render: function () {
      var E = SalaryIT, out = $("#result");
      var gross = val("si-gross"), com = val("si-com"), ex = val("si-exempt");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("si_err_min")) + "</p>"; return; }
      var bp = Math.round(com * 100);
      if (!isFinite(com) || Math.abs(com * 100 - bp) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("si_err_com")) + "</p>"; return; }
      if (!isFinite(ex)) ex = 0;
      var exc = Math.round(ex * 100);
      if (Math.abs(ex * 100 - exc) > 1e-6 || exc < 0) { out.innerHTML = "<p class='hint'>" + esc(t("si_err_ex")) + "</p>"; return; }
      var payments = Number($("#si-payments").value);
      var r = E.compute({ gross: cents, region: $("#si-region").value, com: bp, ex: exc, after95: $("#si-after95").checked });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("si_err_" + r.error)) + "</p>"; return; }
      var EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
      var g = function (c) { return EUR.format(c / 100); };
      var ps = CP.lang === "en" ? "%" : " %";
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var mp = payments === 12 ? r.m12 : payments === 14 ? r.m14 : r.m13;
      var h = "<div class='big'><span>" + t("si_big_year") + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("si_share", { p: fmt(r.share10 / 10, 1) })) + "</p>";
      h += "<p class='small'>" + esc(t("si_line", { m12: g(r.m12), m13: g(r.m13), m14: g(r.m14) })) + "</p>";
      h += kv(t("si_gross_l"), g(r.gross));
      h += kv(t("si_inps"), "− " + g(r.inps.total));
      h += kv(t("si_irpef"), "− " + g(r.netta));
      h += kv(t("si_reg"), "− " + g(r.reg.amount));
      h += kv(t("si_com_l", { p: fmt(bp / 100, 2) + ps }), "− " + g(r.com));
      if (r.wedge.a) h += kv(t("si_wedge"), "+ " + g(r.wedge.a));
      if (r.ti) h += kv(t("si_ti"), "+ " + g(r.ti));
      h += kv(t("si_net_l"), g(r.net), "total");
      h += kv(t("si_month_l", { n: payments }), g(mp));
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("si_ch_tax"), v: r.netta + r.reg.amount + r.com }, { l: t("si_inps"), v: r.inps.total }]);
      var row = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
      h += "<h3>" + esc(t("si_irpef_h")) + "</h3><div class='table-wrap'><table class='data' id='si-irpef'><tbody>";
      h += row(t("si_r_rc"), g(r.rc)) + row(t("si_r_lorda"), g(r.lorda)) + row(t("si_r_d13"), "− " + g(r.d13));
      if (r.extra) h += row(t("si_r_extra"), "− " + g(r.extra));
      h += "<tr><th>" + esc(t("si_r_netta")) + "</th><th>" + g(r.netta) + "</th></tr></tbody></table></div>";
      h += "<h3>" + esc(t("si_inps_h")) + "</h3><div class='table-wrap'><table class='data' id='si-inps'><thead><tr><th>" + esc(t("si_col_concept")) + "</th><th>"
         + esc(t("si_col_base")) + "</th><th>" + esc(t("si_col_amount")) + "</th></tr></thead><tbody>";
      h += "<tr><td>" + esc(t("si_l_main")) + "</td><td>" + g(r.inps.base) + "</td><td>" + g(r.inps.main) + "</td></tr>";
      if (r.inps.extra) h += "<tr><td>" + esc(t("si_l_extra")) + "</td><td>" + g(r.inps.xb) + "</td><td>" + g(r.inps.extra) + "</td></tr>";
      h += "<tr><th>" + esc(t("si_l_total")) + "</th><td></td><th>" + g(r.inps.total) + "</th></tr></tbody></table></div>";
      var notes = [];
      if (r.wedge.a) notes.push(t("si_note_wedge", { p: fmt(r.wedge.p / 10, 1) + ps }));
      if (r.extra) notes.push(t("si_note_extra"));
      if (r.ti) notes.push(t("si_note_ti"));
      if (r.netta === 0) notes.push(t("si_note_zero"));
      if (r.inps.extra) notes.push(t("si_note_extra1"));
      if (r.inps.capped) notes.push(t("si_note_cap"));
      notes.push(t("si_note_reg"));
      notes.push(t("si_note_years"));
      notes.push(t("si_note_month"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Belgian net pay (rules in force on 1 December 2026)
  // Same rules as the salarybe engine of the CalcPronto AI tools: ONSS 13.07 % (108 % for a blue-collar worker),
  // employment bonus from 1 September 2026 (volets A and B, cut to the contribution on B first), withholding tax by the
  // key formula of annex III of the AR/CIR 92 for pay from 1 November 2026 (every amount rounded to the cent at each
  // step), fiscal employment bonus (33.14 % of A, 63 % of B), special social security contribution. Integers: cents.
  var SalaryBE = {
    MIN: 100, MAX: 100000000, RATE: 1307,
    BONUS: { employee: { A: [12754, 293793, 340362, 2739], B: [17199, 230062, 293793, 2699] },
             blue_collar: { A: [13774, 293793, 340362, 2958], B: [18575, 230062, 293793, 2915] } },
    FA: 3314, FB: 6300,
    SCALE: [[1671000, 2675], [2950000, 4280], [5105000, 4815], [null, 5350]], FIXED: [0, 446993, 994405, 2032038],
    EXP_MAX: 607000, EXEMPT_TAX: 308963, COUPLE_TAX: 617926, IMP_MAX: 1178000,
    CHILD: [0, 68400, 164400, 434400, 748800, 1088400, 1429200, 1771200, 2149200], CHILD_EXTRA: 378000, PARENT: 63600,
    rhu: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    volet: function (s, p) {
      if (s <= p[1]) return p[0];
      if (s > p[2]) return 0;
      return Math.max(0, SalaryBE.rhu(p[0] * 10000 - p[3] * (s - p[1]), 10000));
    },
    base: function (g, w) { return w === "blue_collar" ? SalaryBE.rhu(g * 108, 100) : g; },
    bonus: function (g, w) {
      var E = SalaryBE, contrib = E.rhu(E.base(g, w) * E.RATE, 10000), a = E.volet(g, E.BONUS[w].A), b = E.volet(g, E.BONUS[w].B);
      var bu = Math.min(b, contrib), au = Math.min(a, contrib - bu);
      return { contrib: contrib, a: a, b: b, au: au, bu: bu, total: au + bu };
    },
    scale: function (x) {
      var E = SalaryBE, lower = 0;
      for (var i = 0; i < E.SCALE.length; i++) {
        var up = E.SCALE[i][0];
        if (up === null || x <= up) return E.FIXED[i] + E.rhu((x - lower) * E.SCALE[i][1], 10000);
        lower = up;
      }
      return NaN;
    },
    children: function (n) {
      var E = SalaryBE, last = E.CHILD.length - 1;
      return n <= last ? E.CHILD[n] : E.CHILD[last] + (n - last) * E.CHILD_EXTRA;
    },
    wt: function (taxable, sit, kids, parent, ba, bb) {
      var E = SalaryBE, annual = taxable * 12, exp = Math.min(E.rhu(annual * 30, 100), E.EXP_MAX), net = annual - exp, imp = 0, sc, ex;
      if (sit === "couple_one_income") { imp = Math.min(E.rhu(net * 30, 100), E.IMP_MAX); sc = E.scale(imp) + E.scale(net - imp); ex = E.COUPLE_TAX; }
      else { sc = E.scale(net); ex = E.EXEMPT_TAX; }
      var basic = Math.max(0, sc - ex), cr = E.children(kids), pr = parent ? E.PARENT : 0, red = Math.min(basic, cr + pr), yearly = basic - red;
      var monthly = E.rhu(yearly, 12), fa = E.rhu(ba * E.FA, 10000), fb = E.rhu(bb * E.FB, 10000), fiscal = Math.min(monthly, fa + fb);
      return { annual: annual, exp: exp, net: net, imp: imp, scale: sc, exempt: ex, basic: basic, cr: cr, pr: pr, red: red, yearly: yearly,
               monthly: monthly, fiscal: fiscal, tax: monthly - fiscal };
    },
    css: function (b, sit) {
      var E = SalaryBE, p = function (rate, over) { return E.rhu((b - over) * rate, 10000); };
      if (sit === "single") {
        if (b <= 194538) return 0;
        if (b <= 219018) return p(422, 194538);
        if (b <= 373700) return 1033 + p(110, 219018);
        if (b <= 410000) return 2735 + p(338, 373700);
        if (b <= 603882) return 3961 + p(110, 410000);
        return 6094;
      }
      if (sit === "couple_two_incomes") {
        if (b < 109510) return 0;
        if (b <= 194538) return 515;
        if (b <= 219018) return Math.max(515, p(590, 194538));
        return Math.min(5164, 1444 + p(110, 219018));
      }
      if (b <= 194538) return 0;
      if (b <= 219018) return p(590, 194538);
      return Math.min(6094, 1444 + p(110, 219018));
    },
    // o: {gross (cents a month), worker, sit, kids, disabled, parent (bool)}
    compute: function (o) {
      var E = SalaryBE;
      if (!(o.gross >= E.MIN)) return { error: "min" };
      if (o.gross > E.MAX) return { error: "max" };
      if (!(o.kids >= 0 && o.kids <= 15 && o.kids === Math.floor(o.kids))) return { error: "children" };
      if (!(o.disabled >= 0 && o.disabled <= o.kids && o.disabled === Math.floor(o.disabled))) return { error: "disabled" };
      var base = E.base(o.gross, o.worker), b = E.bonus(o.gross, o.worker), contributions = b.contrib - b.total, taxable = o.gross - contributions;
      var parent = !!o.parent && o.sit === "single" && o.kids > 0;
      var w = E.wt(taxable, o.sit, o.kids + o.disabled, parent, b.au, b.bu), css = E.css(base, o.sit);
      var net = o.gross - contributions - w.tax - css;
      return { gross: o.gross, base: base, bonus: b, contributions: contributions, taxable: taxable, wt: w, css: css, net: net,
               year: net * 12, share10: E.rhu(net * 1000, o.gross) };
    },
    render: function () {
      var E = SalaryBE, out = $("#result");
      var gross = val("be-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("be_err_min")) + "</p>"; return; }
      var kids = $("#be-children").value.trim() === "" ? 0 : val("be-children");
      var dis = $("#be-disabled").value.trim() === "" ? 0 : val("be-disabled");
      var sit = $("#be-situation").value, worker = $("#be-worker").value;
      var r = E.compute({ gross: cents, worker: worker, sit: sit, kids: kids, disabled: dis, parent: $("#be-parent").checked });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("be_err_" + r.error)) + "</p>"; return; }
      var EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
      var g = function (c) { return EUR.format(c / 100); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var b = r.bonus, w = r.wt;
      var h = "<div class='big'><span>" + t("be_big") + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("be_share", { p: fmt(r.share10 / 10, 1) })) + "</p>";
      h += "<p class='small'>" + esc(t("be_year", { y: g(r.year) })) + "</p>";
      h += kv(t("be_gross_l"), g(r.gross));
      h += kv(t("be_contrib"), "− " + g(b.contrib));
      if (b.total) h += kv(t("be_bonus"), "+ " + g(b.total));
      h += kv(t("be_pp"), "− " + g(w.tax));
      h += kv(t("be_css"), "− " + g(r.css));
      h += kv(t("be_net_l"), g(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("be_ch_tax"), v: w.tax + r.css }, { l: t("be_ch_onss"), v: r.contributions }]);
      var row = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
      h += "<h3>" + esc(t("be_wt_h")) + "</h3><div class='table-wrap'><table class='data' id='be-wt'><tbody>";
      h += row(t("be_r_taxable"), g(r.taxable)) + row(t("be_r_annual"), g(w.annual)) + row(t("be_r_exp"), "− " + g(w.exp)) + row(t("be_r_net"), g(w.net));
      if (sit === "couple_one_income") h += row(t("be_r_imputed"), g(w.imp));
      h += row(t("be_r_scale"), g(w.scale)) + row(t("be_r_exempt"), "− " + g(w.exempt)) + row(t("be_r_basic"), g(w.basic));
      if (w.cr) h += row(t("be_r_children"), "− " + g(w.cr));
      if (w.pr) h += row(t("be_r_parent"), "− " + g(w.pr));
      h += row(t("be_r_yearly"), g(w.yearly)) + row(t("be_r_monthly"), g(w.monthly));
      if (w.fiscal) h += row(t("be_r_fiscal"), "− " + g(w.fiscal));
      h += "<tr><th>" + esc(t("be_r_final")) + "</th><th>" + g(w.tax) + "</th></tr></tbody></table></div>";
      h += "<h3>" + esc(t("be_onss_h")) + "</h3><div class='table-wrap'><table class='data' id='be-onss'><thead><tr><th>" + esc(t("be_col_concept")) + "</th><th>"
         + esc(t("be_col_base")) + "</th><th>" + esc(t("be_col_amount")) + "</th></tr></thead><tbody>";
      h += "<tr><td>" + esc(t("be_l_contrib")) + "</td><td>" + g(r.base) + "</td><td>" + g(b.contrib) + "</td></tr>";
      if (b.au) h += "<tr><td>" + esc(t("be_l_a")) + "</td><td></td><td>− " + g(b.au) + "</td></tr>";
      if (b.bu) h += "<tr><td>" + esc(t("be_l_b")) + "</td><td></td><td>− " + g(b.bu) + "</td></tr>";
      h += "<tr><th>" + esc(t("be_l_total")) + "</th><td></td><th>" + g(r.contributions) + "</th></tr></tbody></table></div>";
      var notes = [];
      if (b.total) notes.push(t("be_note_bonus"));
      if (b.total < b.a + b.b) notes.push(t("be_note_cap"));
      if (worker === "blue_collar") notes.push(t("be_note_blue"));
      if (sit === "couple_one_income") notes.push(t("be_note_quotient"));
      if (w.pr) notes.push(t("be_note_parent"));
      if (dis > 0) notes.push(t("be_note_disabled"));
      if (w.red < w.cr + w.pr) notes.push(t("be_note_redcap"));
      if (w.tax === 0) notes.push(t("be_note_zero"));
      notes.push(t("be_note_rules"));
      notes.push(t("be_note_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Luxembourg net pay (2026)
  // Same rules as the salarylu engine of the CalcPronto AI tools: CCSS employee rates of 2026 (health 2.80 %, cash
  // benefits 0.25 %, pension 8.50 % up to 13,856.63 EUR; long-term care 1.40 % of the pay minus 692.83 EUR), monthly
  // withholding scale of the règlement grand-ducal du 20 décembre 2024 (pay rounded down to 5 EUR, scale of the class on
  // 12 x pay - 1,020 EUR, / 12 rounded down to 0.10 EUR, employment fund 7 % or 9 %), CIS, CI-CO2 and CISSM credits.
  // Integers: cents; scale tax x 10,000 in euros.
  var SalaryLU = {
    MIN: 277133, MAX: 100000000, CEILING: 1385663, ABAT: 69283, RATES: { health: 280, cash: 25, pension: 850, care: 140 },
    S1: [[13230, 800], [15435, 900], [17640, 1000], [19845, 1100], [22050, 1200], [24255, 1400], [26550, 1600], [28845, 1800],
         [31140, 2000], [33435, 2200], [35730, 2400], [38025, 2600], [40320, 2800], [42615, 3000], [44910, 3200], [47205, 3400],
         [49500, 3600], [51795, 3800], [54090, 3900], [117450, 4000], [176160, 4100], [234870, 4200]],
    S1A: [[26460, 1000], [28224, 1125], [29988, 1250], [31752, 1375], [33516, 1500], [35280, 1750], [37116, 2000], [38952, 2250],
          [40788, 2500], [42624, 2750], [44460, 3000], [46296, 3250], [48132, 3500], [49968, 3750], [51804, 3900], [117450, 4000],
          [176160, 4100], [234870, 4200]],
    LIMIT: { "1": 150000, "1a": 150000, "2": 300000 }, HIGH: { "1": 7765, "1a": 7378, "2": 15530 },
    idiv: function (n, d) { var q = Math.floor(n / d); if (q * d > n) q--; else if ((q + 1) * d <= n) q++; return q; },
    rhu: function (n, d) { var q = SalaryLU.idiv(n, d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    ceil: function (n, d) { return -SalaryLU.idiv(-n, d); },
    contributions: function (g) {
      var E = SalaryLU, base = Math.min(g, E.CEILING), cb = Math.max(0, g - E.ABAT);
      var o = { base: base, careBase: cb, health: E.rhu(base * E.RATES.health, 10000), cash: E.rhu(base * E.RATES.cash, 10000),
                pension: E.rhu(base * E.RATES.pension, 10000), care: E.rhu(cb * E.RATES.care, 10000) };
      o.deductible = o.health + o.cash + o.pension; o.total = o.deductible + o.care;
      return o;
    },
    scale: function (income, cls) {
      if (income <= 0) return 0;
      var bands = cls === "1a" ? SalaryLU.S1A : SalaryLU.S1, k = cls === "2" ? 2 : 1, total = 0;
      for (var i = 0; i < bands.length; i++) {
        var lo = k * bands[i][0];
        if (income <= lo) break;
        var hi = i + 1 < bands.length ? Math.min(income, k * bands[i + 1][0]) : income;
        total += (hi - lo) * bands[i][1];
      }
      return total;
    },
    withholding: function (taxable, cls) {
      var E = SalaryLU, rounded = E.idiv(Math.max(0, taxable), 500) * 500, income = E.idiv(rounded * 12, 100) - 1020;
      var t = E.scale(income, cls), tax = E.idiv(t, 12000) * 10, fund;
      if (tax < 100) tax = 0;
      if (tax === 0) fund = 0;
      else if (income <= E.LIMIT[cls]) fund = E.idiv(tax * 107, 1000) * 10 - tax;
      else fund = Math.max(0, E.idiv(9 * tax - 100 * E.HIGH[cls], 1000) * 10);
      return { rounded: rounded, income: income, scale: t, tax: tax, fund: fund, total: tax + fund };
    },
    credits: function (g) {
      var E = SalaryLU, a = E.idiv(g * 12, 100), cis = 0, co2 = 0, cissm = 0;
      if (a >= 936 && a < 80000) {
        cis = a <= 11265 ? 3000000 + 290 * (a - 936) : (a <= 40000 ? 6000000 : 6000000 - 150 * (a - 40000));
        co2 = a <= 40000 ? 2160000 : 2160000 - 54 * (a - 40000);
      }
      if (g >= 180000 && g <= 300000) cissm = 8100;
      else if (g > 300000 && g < 360000) cissm = E.ceil(8100 * (360000 - g), 60000);
      var o = { annual: a, cisY: cis, co2Y: co2, cis: E.ceil(cis, 1200), co2: E.ceil(co2, 1200), cissm: cissm };
      o.total = o.cis + o.co2 + o.cissm;
      return o;
    },
    // o: {gross (cents a month), cls ("1", "1a", "2"), deduction (cents a month)}
    compute: function (o) {
      var E = SalaryLU;
      if (!(o.gross >= E.MIN)) return { error: "min" };
      if (o.gross > E.MAX) return { error: "max" };
      if (!(o.deduction >= 0 && o.deduction <= o.gross)) return { error: "deduction" };
      if (!E.LIMIT[o.cls]) return { error: "class" };
      var ss = E.contributions(o.gross), taxable = Math.max(0, o.gross - ss.deductible - o.deduction);
      var w = E.withholding(taxable, o.cls), cr = E.credits(o.gross), taxNet = w.total - cr.total, net = o.gross - ss.total - taxNet;
      return { gross: o.gross, cls: o.cls, deduction: o.deduction, ss: ss, taxable: taxable, wt: w, cr: cr, taxNet: taxNet, net: net,
               year: net * 12, share10: E.rhu(net * 1000, o.gross) };
    },
    render: function () {
      var E = SalaryLU, out = $("#result");
      var gross = val("lu-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("lu_err_min")) + "</p>"; return; }
      var dv = $("#lu-deduction").value.trim() === "" ? 0 : val("lu-deduction"), ded = Math.round(dv * 100);
      if (!isFinite(dv) || Math.abs(dv * 100 - ded) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("lu_err_deduction")) + "</p>"; return; }
      var cls = $("#lu-class").value;
      var r = E.compute({ gross: cents, cls: cls, deduction: ded });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("lu_err_" + r.error)) + "</p>"; return; }
      var EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
      var g = function (c) { return EUR.format(c / 100); };
      var kv = function (k, v, cls2) { return "<div class='kv" + (cls2 ? " " + cls2 : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var ss = r.ss, w = r.wt, cr = r.cr;
      var h = "<div class='big'><span>" + t("lu_big") + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("lu_share", { p: fmt(r.share10 / 10, 1) })) + "</p>";
      h += "<p class='small'>" + esc(t("lu_year", { y: g(r.year) })) + "</p>";
      h += kv(t("lu_gross_l"), g(r.gross));
      h += kv(t("lu_ss"), "− " + g(ss.total));
      h += kv(t("lu_wt"), "− " + g(w.total));
      if (cr.total) h += kv(t("lu_cr"), "+ " + g(cr.total));
      h += kv(t("lu_net_l"), g(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("lu_ch_tax"), v: Math.max(0, r.taxNet) }, { l: t("lu_ch_ss"), v: ss.total }]);
      h += "<h3>" + esc(t("lu_ss_h")) + "</h3><div class='table-wrap'><table class='data' id='lu-ss'><thead><tr><th>" + esc(t("lu_col_concept")) + "</th><th>"
         + esc(t("lu_col_base")) + "</th><th>" + esc(t("lu_col_amount")) + "</th></tr></thead><tbody>";
      var tr3 = function (k, b, v) { return "<tr><td>" + esc(k) + "</td><td>" + b + "</td><td>" + v + "</td></tr>"; };
      h += tr3(t("lu_l_health"), g(ss.base), g(ss.health)) + tr3(t("lu_l_cash"), g(ss.base), g(ss.cash)) + tr3(t("lu_l_pension"), g(ss.base), g(ss.pension));
      h += tr3(t("lu_l_care"), g(ss.careBase), g(ss.care));
      h += "<tr><th>" + esc(t("lu_l_total")) + "</th><td></td><th>" + g(ss.total) + "</th></tr></tbody></table></div>";
      var row = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
      h += "<h3>" + esc(t("lu_wt_h")) + "</h3><div class='table-wrap'><table class='data' id='lu-wt'><tbody>";
      h += row(t("lu_r_taxable"), g(r.gross - ss.deductible));
      if (r.deduction) h += row(t("lu_r_deduction"), "− " + g(r.deduction));
      h += row(t("lu_r_rounded"), g(w.rounded)) + row(t("lu_r_income"), g(Math.max(0, w.income) * 100));
      h += row(t("lu_r_scale", { c: cls }), g(E.idiv(w.scale, 100))) + row(t("lu_r_monthly"), g(w.tax)) + row(t("lu_r_fund"), g(w.fund));
      h += "<tr><th>" + esc(t("lu_r_final")) + "</th><th>" + g(w.total) + "</th></tr></tbody></table></div>";
      h += "<h3>" + esc(t("lu_cr_h")) + "</h3><div class='table-wrap'><table class='data' id='lu-cr'><tbody>";
      h += row(t("lu_l_cis"), g(cr.cis)) + row(t("lu_l_co2"), g(cr.co2)) + row(t("lu_l_cissm"), g(cr.cissm));
      h += "<tr><th>" + esc(t("lu_l_crtotal")) + "</th><th>" + g(cr.total) + "</th></tr>";
      h += "<tr><th>" + esc(t("lu_l_after")) + "</th><th>" + g(r.taxNet) + "</th></tr></tbody></table></div>";
      var notes = [];
      if (r.gross > E.CEILING) notes.push(t("lu_note_ceiling"));
      if (r.deduction) notes.push(t("lu_note_deduction"));
      if (w.total === 0) notes.push(t("lu_note_zero"));
      else if (w.income > E.LIMIT[cls]) notes.push(t("lu_note_fund9"));
      if (cr.cissm) notes.push(t("lu_note_cissm"));
      if (cr.cis === 0) notes.push(t("lu_note_nocis"));
      else if (cr.annual > 40000) notes.push(t("lu_note_cisdec"));
      if (r.taxNet < 0) notes.push(t("lu_note_negative"));
      if (cls === "1a") notes.push(t("lu_note_1a"));
      if (cls === "2") notes.push(t("lu_note_2"));
      notes.push(t("lu_note_rules"));
      notes.push(t("lu_note_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Portuguese net pay (mainland, 2026)
  // Same rules as the salarypt engine of the CalcPronto AI tools: Segurança Social 11 %, IRS withholding tables I, II and
  // III of Despacho n.º 233-A/2026 (R x marginal rate - deduction - deduction per dependant x dependants, rate - 1 point
  // with 3 or more dependants, never below 0, truncated to the euro as in the AT worked examples; deduction formula of
  // the first rows rounded to the cent), IRS Jovem (effective rate of the whole pay rounded to 0.01 %, applied to the
  // non-exempt part; exempt part at most 55 x IAS / 14 = 2,110.15 EUR), 14 payments a year.
  // Integers: cents; withholding before truncation in 1/10,000 of a cent; rates in hundredths of a percent.
  var SalaryPT = {
    MIN: 92000, MAX: 100000000, SS: 1100, CAP: 211015, MAXDEPS: 15,
    T: {
      I: [[92000, 0, 0], [104200, 1250, [260, 127385]], [110800, 1570, [135, 155483]], [115400, 1570, 9471], [121200, 2120, 15818],
          [181900, 2410, 19333], [211900, 3110, 32066], [249900, 3490, 40119], [330500, 3836, 48766], [554700, 3969, 53162],
          [2022100, 4495, 82340], [null, 4717, 127231]],
      III: [[99100, 0, 0], [104200, 1250, [260, 137215]], [110800, 1250, [135, 167785]], [111900, 1250, 9617], [143200, 1272, 9864],
            [196200, 1570, 14132], [224000, 1938, 21353], [277300, 2277, 28947], [338900, 2570, 37072], [596500, 2881, 47612],
            [2026500, 3843, 104996], [null, 4717, 282113]]
    },
    PER: { I: 2143, II: 3429, III: 4286 },
    PCT: { 1: 100, 2: 75, 3: 75, 4: 75, 5: 50, 6: 50, 7: 50, 8: 25, 9: 25, 10: 25 },
    SITS: ["single", "married_two", "married_one"],
    idiv: function (n, d) { var q = Math.floor(n / d); if (q * d > n) q--; else if ((q + 1) * d <= n) q++; return q; },
    rhu: function (n, d) { var q = SalaryPT.idiv(n, d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    table: function (sit, deps) { return sit === "married_one" ? "III" : (sit === "single" && deps > 0 ? "II" : "I"); },
    rows: function (t) { return SalaryPT.T[t === "II" ? "I" : t]; },
    withholding: function (g, sit, deps) {
      var E = SalaryPT, t = E.table(sit, deps), rows = E.rows(t), i = 0;
      while (rows[i][0] !== null && g > rows[i][0]) i++;
      var row = rows[i], rate = row[1], reduced = deps >= 3 && rate > 0;
      if (reduced) rate -= 100;
      var ded = E.ded(row, g), extra = E.PER[t] * deps, a = E.apply(g, rate, ded, extra);
      return { table: t, row: i, upper: row[0], prevUpper: i ? rows[i - 1][0] : 0, rate: rate, reduced: reduced, ded: ded, per: E.PER[t],
               extra: extra, exact: a.exact, amount: a.amount };
    },
    // parcela a abater (cents): fixed, or rate x k x (C - R) rounded to the cent
    ded: function (row, g) { return typeof row[2] === "number" ? row[2] : SalaryPT.rhu(row[1] * row[2][0] * (row[2][1] - g), 1000000); },
    apply: function (g, rate, ded, extra) {
      var exact = Math.max(0, g * rate - (ded + (extra || 0)) * 10000);
      return { exact: exact, amount: SalaryPT.idiv(exact, 1000000) * 100 };
    },
    jovem: function (g, exact, year, cap) {
      var E = SalaryPT, c = cap || E.CAP, pct = E.PCT[year], share = E.rhu(g * pct, 100), exempt = Math.min(share, c);
      var rate = exact > 0 ? E.rhu(exact, g) : 0, taxed = g - exempt;
      return { year: year, pct: pct, exempt: exempt, capped: share > c, rate: rate, taxed: taxed, amount: E.idiv(taxed * rate, 1000000) * 100 };
    },
    // o: {gross (cents a month), sit ("single", "married_two", "married_one"), deps (0-15), year (0 or 1-10, IRS Jovem)}
    compute: function (o) {
      var E = SalaryPT;
      if (!(o.gross >= E.MIN)) return { error: "min" };
      if (o.gross > E.MAX) return { error: "max" };
      if (!(Math.floor(o.deps) === o.deps && o.deps >= 0 && o.deps <= E.MAXDEPS)) return { error: "deps" };
      if (E.SITS.indexOf(o.sit) < 0 || !(o.year === 0 || E.PCT[o.year])) return { error: "input" };
      var ss = E.rhu(o.gross * E.SS, 10000), w = E.withholding(o.gross, o.sit, o.deps);
      var jv = o.year ? E.jovem(o.gross, w.exact, o.year) : null, irs = jv ? jv.amount : w.amount, net = o.gross - ss - irs;
      return { gross: o.gross, sit: o.sit, deps: o.deps, year: o.year, ss: ss, wt: w, jv: jv, irs: irs, net: net,
               eff: E.rhu(irs * 10000, o.gross), yGross: 14 * o.gross, ySs: 14 * ss, yIrs: 14 * irs, yNet: 14 * net,
               avg: E.rhu(14 * net, 12), share10: E.rhu(net * 1000, o.gross) };
    },
    render: function () {
      var E = SalaryPT, out = $("#result");
      var gross = val("spt-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("spt_err_min")) + "</p>"; return; }
      var dv = $("#spt-deps").value.trim() === "" ? 0 : val("spt-deps");
      if (!isFinite(dv)) { out.innerHTML = "<p class='hint'>" + esc(t("spt_err_deps")) + "</p>"; return; }
      var r = E.compute({ gross: cents, sit: $("#spt-sit").value, deps: dv, year: parseInt($("#spt-jovem").value, 10) || 0 });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("spt_err_" + r.error)) + "</p>"; return; }
      var g = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pct = function (bp) { return fmt(bp / 100, 2) + sp + "%"; };
      var kv = function (k, v, cls2) { return "<div class='kv" + (cls2 ? " " + cls2 : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var w = r.wt, jv = r.jv;
      var h = "<div class='big'><span>" + esc(t("spt_big")) + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("spt_share", { p: fmt(r.share10 / 10, 1) })) + "</p>";
      h += "<p class='small'>" + esc(t("spt_year", { y: g(r.yNet), m: g(r.avg) })) + "</p>";
      h += kv(t("spt_gross_l"), g(r.gross));
      h += kv(t("spt_ss"), "− " + g(r.ss));
      h += kv(t("spt_irs"), "− " + g(r.irs));
      h += kv(t("spt_net_l"), g(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("spt_ch_irs"), v: r.irs }, { l: t("spt_ch_ss"), v: r.ss }]);
      var row = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
      h += "<h3>" + esc(t("spt_wt_h")) + "</h3><div class='table-wrap'><table class='data' id='spt-wt'><tbody>";
      h += row(t("spt_r_table"), esc(t("spt_t_" + w.table)));
      h += row(t("spt_r_bracket"), esc(w.upper === null ? t("spt_r_above", { v: g(w.prevUpper) }) : t("spt_r_upto", { v: g(w.upper) })));
      h += row(t("spt_r_rate"), esc(w.reduced ? t("spt_r_rate_red", { r: pct(w.rate) }) : pct(w.rate)));
      h += row(t("spt_r_product"), g(E.rhu(r.gross * w.rate, 10000)));
      h += row(t("spt_r_ded"), "− " + g(w.ded));
      if (r.deps) h += row(t("spt_r_deps", { n: r.deps, v: g(w.per) }), "− " + g(w.extra));
      h += row(t("spt_r_exact"), g(E.rhu(w.exact, 10000)));
      h += row(t("spt_r_tables"), g(w.amount));
      if (jv) {
        h += row(t("spt_r_jrate"), pct(jv.rate));
        h += row(t("spt_r_jexempt", { p: jv.pct }), "− " + g(jv.exempt));
        h += row(t("spt_r_jtaxed"), g(jv.taxed));
      }
      h += "<tr><th>" + esc(t("spt_r_final")) + "</th><th>" + g(r.irs) + "</th></tr>";
      h += row(t("spt_r_eff"), pct(r.eff));
      h += "</tbody></table></div>";
      h += "<h3>" + esc(t("spt_y_h")) + "</h3><div class='table-wrap'><table class='data' id='spt-yr'><thead><tr><th>" + esc(t("spt_col_item")) + "</th><th>"
         + esc(t("spt_col_pay")) + "</th><th>" + esc(t("spt_col_year")) + "</th></tr></thead><tbody>";
      var tr3 = function (k, a, b) { return "<tr><td>" + esc(k) + "</td><td>" + a + "</td><td>" + b + "</td></tr>"; };
      h += tr3(t("spt_gross_l"), g(r.gross), g(r.yGross)) + tr3(t("spt_ss"), g(r.ss), g(r.ySs)) + tr3(t("spt_irs"), g(r.irs), g(r.yIrs));
      h += "<tr><th>" + esc(t("spt_net_l")) + "</th><th>" + g(r.net) + "</th><th>" + g(r.yNet) + "</th></tr>";
      h += tr3(t("spt_y_avg"), "", g(r.avg));
      h += "</tbody></table></div>";
      var notes = [];
      if (w.amount === 0 && !jv) notes.push(t("spt_note_zero"));
      if (w.reduced) notes.push(t("spt_note_reduced"));
      if (jv) { notes.push(t("spt_note_jovem", { p: jv.pct })); if (jv.capped) notes.push(t("spt_note_capped")); }
      if (r.sit === "married_one") notes.push(t("spt_note_m1"));
      if (r.sit === "married_two" && r.deps) notes.push(t("spt_note_m2"));
      notes.push(t("spt_note_rules"));
      notes.push(t("spt_note_14"));
      notes.push(t("spt_note_mainland"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Irish take-home pay (tax year 2026, PAYE employee)
  // Same rules as the salaryie engine of the CalcPronto AI tools: income tax 20 % on the standard rate band (44,000,
  // 48,000 or 53,000 EUR) and 40 % above, each rounded to the cent, less the tax credits (personal 2,000 or 4,000 EUR,
  // Employee 2,000 EUR capped at 20 % of pay, Single Person Child Carer 1,900 EUR, Rent at its maximum), never below 0;
  // pension contributions relieved up to 15-40 % of pay (by age) counted up to 115,000 EUR; USC (none up to 13,000 EUR,
  // else 0.5 %, 2 %, 3 %, 8 % on the whole income, reduced 0.5 % / 2 % with a medical card up to 60,000 EUR), each band
  // rounded to the cent; PRSI Class A on the weekly pay (salary / 52 rounded to the cent): none up to 352 EUR, else 4.2 %
  // (39 weeks) then 4.35 % (13 weeks) less the PRSI Credit (12 EUR less one sixth of the pay above 352.01 EUR, up to
  // 424 EUR, exact sixth rounded half up), Class J under 38 EUR. Integers: cents; rates in hundredths of a percent.
  var SalaryIE = {
    MIN: 10000, MAX: 1000000000,
    BAND: { single: 4400000, single_parent: 4800000, married_one_income: 5300000 },
    PERSONAL: { single: 200000, single_parent: 200000, married_one_income: 400000 },
    EMPLOYEE: 200000, SPCCC: 190000, RENT: { single: 100000, single_parent: 100000, married_one_income: 200000 },
    PLIM: [[30, 15], [40, 20], [50, 25], [55, 30], [60, 35], [null, 40]], PCAP: 11500000,
    USC_EXEMPT: 1300000, USC: [[1201200, 50], [2870000, 200], [7004400, 300], [null, 800]], USC_RED: [[1201200, 50], [null, 200]], USC_RED_MAX: 6000000,
    // [label, weeks, employee rate, employer up to 552 EUR, employer above, Class J employer]
    PERIODS: [["until_30_september", 39, 420, 900, 1125, 70], ["from_1_october", 13, 435, 915, 1140, 85]],
    STATUSES: ["single", "single_parent", "married_one_income"],
    idiv: function (n, d) { var q = Math.floor(n / d); if (q * d > n) q--; else if ((q + 1) * d <= n) q++; return q; },
    rhu: function (n, d) { var q = SalaryIE.idiv(n, d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    limitPct: function (age) { var L = SalaryIE.PLIM; for (var i = 0; i < L.length; i++) if (L[i][0] === null || age < L[i][0]) return L[i][1]; },
    usc: function (inc, card) {
      var E = SalaryIE;
      if (inc <= E.USC_EXEMPT) return { exempt: true, reduced: false, bands: [], total: 0 };
      var reduced = !!card && inc <= E.USC_RED_MAX, B = reduced ? E.USC_RED : E.USC, lo = 0, total = 0, rows = [];
      for (var i = 0; i < B.length; i++) {
        var hi = B[i][0] === null ? inc : Math.min(inc, B[i][0]);
        if (hi <= lo) break;
        var ch = E.rhu((hi - lo) * B[i][1], 10000);
        rows.push({ from: lo, to: hi, rate: B[i][1], charge: ch }); total += ch; lo = hi;
      }
      return { exempt: false, reduced: reduced, bands: rows, total: total };
    },
    credit: function (w) { return (w <= 35200 || w > 42400) ? 0 : Math.min(1200, Math.max(0, SalaryIE.rhu(7200 - (w - 35201), 6))); },
    week: function (w, rate) {
      if (w < 3800) return { sub: "J", prsi: 0, credit: 0, charge: 0 };
      if (w <= 35200) return { sub: "A0", prsi: 0, credit: 0, charge: 0 };
      var p = SalaryIE.rhu(w * rate, 10000), c = SalaryIE.credit(w);
      return { sub: w <= 42400 ? "AX" : (w <= 55200 ? "AL" : "A1"), prsi: p, credit: c, charge: Math.max(0, p - c) };
    },
    prsi: function (gross) {
      var E = SalaryIE, w = E.rhu(gross, 52), out = [], total = 0, emp = 0;
      E.PERIODS.forEach(function (P) {
        var x = E.week(w, P[2]), er = w < 3800 ? P[5] : (w <= 55200 ? P[3] : P[4]), ew = E.rhu(w * er, 10000);
        out.push({ label: P[0], weeks: P[1], rate: P[2], sub: x.sub, prsi: x.prsi, credit: x.credit, charge: x.charge, total: P[1] * x.charge,
                   erate: er, eweek: ew, etotal: P[1] * ew });
        total += P[1] * x.charge; emp += P[1] * ew;
      });
      return { week: w, sub: out[0].sub, periods: out, total: total, employer: emp };
    },
    // o: {gross (cents a year), status, age (16-64), pct (pension, hundredths of a percent), card, rent (booleans)}
    compute: function (o, noMarginal) {
      var E = SalaryIE;
      if (!(o.gross >= E.MIN)) return { error: "min" };
      if (o.gross > E.MAX) return { error: "max" };
      if (!(Math.floor(o.age) === o.age && o.age >= 16 && o.age <= 64)) return { error: "age" };
      if (!(Math.floor(o.pct) === o.pct && o.pct >= 0 && o.pct <= 10000)) return { error: "pension" };
      if (E.STATUSES.indexOf(o.status) < 0) return { error: "input" };
      var g = o.gross, pension = E.rhu(g * o.pct, 10000), lp = E.limitPct(o.age), limit = E.idiv(Math.min(g, E.PCAP) * lp, 100);
      var relieved = Math.min(pension, limit), taxable = g - relieved, band = E.BAND[o.status];
      var std = Math.min(taxable, band), high = Math.max(0, taxable - band), t20 = E.rhu(std * 20, 100), t40 = E.rhu(high * 40, 100), gt = t20 + t40;
      var cr = { personal: E.PERSONAL[o.status], employee: Math.min(E.EMPLOYEE, E.rhu(g * 20, 100)), spccc: o.status === "single_parent" ? E.SPCCC : 0,
                 rent: o.rent ? E.RENT[o.status] : 0 };
      cr.total = cr.personal + cr.employee + cr.spccc + cr.rent;
      var tax = Math.max(0, gt - cr.total), u = E.usc(g, o.card), p = E.prsi(g), ded = tax + u.total + p.total, net = g - pension - ded;
      var r = { gross: g, status: o.status, age: o.age, pct: o.pct, card: !!o.card, rent: !!o.rent, pension: pension, limitPct: lp, limit: limit,
                relieved: relieved, notRelieved: pension - relieved, taxable: taxable, band: band, std: std, high: high, t20: t20, t40: t40, grossTax: gt,
                cr: cr, tax: tax, usc: u, prsi: p, ded: ded, net: net, monthly: E.rhu(net, 12), weekly: E.rhu(net, 52),
                monthlyOct: E.rhu(g - pension - tax - u.total - 52 * p.periods[1].charge, 12), eff: E.rhu(ded * 10000, g),
                employerPrsi: p.employer, employerCost: g + p.employer };
      if (!noMarginal) {
        var b = E.compute({ gross: g + 10000, status: o.status, age: o.age, pct: o.pct, card: o.card, rent: o.rent }, true);
        r.marginal = b.ded - ded;          // tax, USC and PRSI on 100 EUR more, in cents = rate in hundredths of a percent
      }
      return r;
    },
    render: function () {
      var E = SalaryIE, out = $("#result");
      var gross = val("sie-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("sie_err_min")) + "</p>"; return; }
      var age = $("#sie-age").value.trim() === "" ? 35 : val("sie-age");
      if (!isFinite(age)) { out.innerHTML = "<p class='hint'>" + esc(t("sie_err_age")) + "</p>"; return; }
      var pv = $("#sie-pension").value.trim() === "" ? 0 : val("sie-pension"), pct = Math.round(pv * 100);
      if (!isFinite(pv) || Math.abs(pv * 100 - pct) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("sie_err_pension")) + "</p>"; return; }
      var r = E.compute({ gross: cents, status: $("#sie-status").value, age: age, pct: pct, card: $("#sie-card").checked, rent: $("#sie-rent").checked });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("sie_err_" + r.error)) + "</p>"; return; }
      var g = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pc = function (bp) { return fmt(bp / 100, 2) + sp + "%"; };
      var kv = function (k, v, cls2) { return "<div class='kv" + (cls2 ? " " + cls2 : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("sie_big")) + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("sie_month", { m: g(r.monthly), w: g(r.weekly) })) + "</p>";
      h += "<p class='small'>" + esc(t("sie_oct", { m: g(r.monthlyOct) })) + "</p>";
      h += kv(t("sie_gross_l"), g(r.gross));
      if (r.pension) h += kv(t("sie_pension_l"), "− " + g(r.pension));
      h += kv(t("sie_tax"), "− " + g(r.tax));
      h += kv(t("sie_usc"), "− " + g(r.usc.total));
      h += kv(t("sie_prsi"), "− " + g(r.prsi.total));
      h += kv(t("sie_net_l"), g(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("sie_ch_tax"), v: r.tax }, { l: t("sie_ch_usc") + " + " + t("sie_ch_prsi"), v: r.usc.total + r.prsi.total },
                  { l: t("sie_ch_pension"), v: r.pension }]);
      var row = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
      h += "<h3>" + esc(t("sie_it_h")) + "</h3><div class='table-wrap'><table class='data' id='sie-it'><tbody>";
      h += row(t("sie_r_taxable"), g(r.taxable)) + row(t("sie_r_band"), g(r.band));
      h += row(t("sie_r_20", { v: g(r.std) }), g(r.t20)) + row(t("sie_r_40", { v: g(r.high) }), g(r.t40));
      h += row(t("sie_r_gross_tax"), g(r.grossTax));
      h += row(t("sie_r_personal"), "− " + g(r.cr.personal)) + row(t("sie_r_employee"), "− " + g(r.cr.employee));
      if (r.cr.spccc) h += row(t("sie_r_spccc"), "− " + g(r.cr.spccc));
      if (r.cr.rent) h += row(t("sie_r_rent"), "− " + g(r.cr.rent));
      h += "<tr><th>" + esc(t("sie_r_tax")) + "</th><th>" + g(r.tax) + "</th></tr></tbody></table></div>";
      h += "<h3>" + esc(t("sie_usc_h")) + "</h3><div class='table-wrap'><table class='data' id='sie-usc'><tbody>";
      if (r.usc.exempt) h += row(t("sie_u_exempt"), g(0));
      r.usc.bands.forEach(function (b) { h += row(t("sie_u_band", { r: pc(b.rate), a: g(b.from), b: g(b.to) }), g(b.charge)); });
      h += "<tr><th>" + esc(t("sie_u_total")) + "</th><th>" + g(r.usc.total) + "</th></tr></tbody></table></div>";
      h += "<h3>" + esc(t("sie_prsi_h", { w: g(r.prsi.week) })) + "</h3><div class='table-wrap'><table class='data' id='sie-prsi'><thead><tr><th>" + esc(t("sie_col_period"))
         + "</th><th>" + esc(t("sie_col_weekly")) + "</th><th>" + esc(t("sie_col_weeks")) + "</th><th>" + esc(t("sie_col_total")) + "</th></tr></thead><tbody>";
      r.prsi.periods.forEach(function (x) {
        h += "<tr><td>" + esc(t("sie_p_" + x.label, { r: pc(x.rate) })) + "</td><td>" + g(x.charge) + "</td><td>" + x.weeks + "</td><td>" + g(x.total) + "</td></tr>";
      });
      h += "<tr><th>" + esc(t("sie_p_total")) + "</th><th></th><th>52</th><th>" + g(r.prsi.total) + "</th></tr></tbody></table></div>";
      h += "<h3>" + esc(t("sie_rates_h")) + "</h3><div class='table-wrap'><table class='data' id='sie-rates'><tbody>";
      h += row(t("sie_eff"), pc(r.eff)) + row(t("sie_marg"), pc(r.marginal)) + row(t("sie_emp_prsi"), g(r.employerPrsi)) + row(t("sie_emp_cost"), g(r.employerCost));
      h += "</tbody></table></div>";
      var notes = [];
      if (r.tax === 0) notes.push(t("sie_note_notax"));
      if (r.usc.exempt) notes.push(t("sie_note_nousc"));
      if (r.usc.reduced) notes.push(t("sie_note_reduced")); else if (r.card) notes.push(t("sie_note_card_over"));
      if (r.prsi.sub === "A0") notes.push(t("sie_note_a0"));
      if (r.prsi.sub === "AX") notes.push(t("sie_note_ax"));
      if (r.prsi.sub === "J") notes.push(t("sie_note_j"));
      if (r.notRelieved) notes.push(t("sie_note_pen_cap", { v: g(r.relieved), p: r.limitPct })); else if (r.pension) notes.push(t("sie_note_pen"));
      if (r.rent) notes.push(t("sie_note_rent"));
      if (r.status === "single_parent") notes.push(t("sie_note_sp"));
      if (r.status === "married_one_income") notes.push(t("sie_note_married"));
      notes.push(t("sie_note_prsi"));
      notes.push(t("sie_note_year"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Dutch net pay (rules of 2027 and 2026)
  // Same rules as the salarynl engine of the CalcPronto AI tools: monthly wage tax and national insurance contributions
  // (loonheffing) of the white monthly table of the year of the Belastingdienst (annual wage = monthly wage x 12
  // rounded down to a multiple of 54 EUR, bands, credits rounded up to whole euros and cut in the order AOK, ARK, OUK,
  // AHK, monthly amount to the cent; above Lmax / 12 a month, 49.50 % of the excess rounded down to the cent), holiday
  // allowance at the rate of the white table for special rewards of the year, expat ruling (2026: 30 %; 2027: 27 %, or
  // 30 % for a ruling started before 2024). Integers: cents, the annual table amounts in euros, percentages in
  // hundredths. Y[year]: LMAX, bands BR, credits AHK, ARK, OUK, AOK, special rewards BB, expat X = {n: [max percent,
  // norm, norm under 30 with a master's degree] for a ruling from 2024, o: the same before 2024, w: WNT cap (cents)}.
  var SalaryNL = {
    MIN: 100, MAX: 100000000, LV: 54, BMAX: 4950, DEF: 2027,
    Y: {
      2026: {
        LMAX: 133110,
        BR: { under_aow: [[0, 3575, 0], [38883, 3756, 13900], [78426, 4950, 28752]],
              aow_born_1946_or_later: [[0, 1785, 0], [38883, 3756, 6940], [78426, 4950, 21792]],
              aow_born_1945_or_earlier: [[0, 1785, 0], [41123, 3756, 7340], [78426, 4950, 21351]] },
        AHK: { under: [3115, 29736, 78426, 6398], aow: [1556, 29736, 78426, 3195] },
        ARK: { under: [8324, 31009, 1950, 6510, 11965, 25845, 45592, 132920, 996, 5300, 5685],
               aow: [4156, 15483, 974, 3250, 11965, 25845, 45592, 132920, 498, 2647, 2840] },
        OUK: [2067, 46002, 59782, 15000], AOK: 540,
        // white table for special rewards 2026: annual wage from, then [without credit, standard, adjustment] (under the
        // AOW age) and [without, standard excl. AOK, adjustment excl. AOK, standard incl. AOK, adjustment incl. AOK]
        BB: [[0, [3575, 0, 0], [1785, 0, 0, 0, 0], [1785, 0, 0, 0, 0]],
             [11358, [3575, 3575, -832], [1785, 0, 0, 0, 0], [1785, 0, 0, 0, 0]],
             [12923, [3575, 3575, -3101], [1785, 0, 0, 0, 0], [1785, 0, 0, 0, 0]],
             [23931, [3575, 3575, -195], [1785, 0, 0, 0, 0], [1785, 0, 0, 0, 0]],
             [29737, [3575, 3575, 445], [1785, 0, 0, 0, 0], [1785, 0, 0, 0, 0]],
             [34719, [3575, 3575, 445], [1785, 1785, 222, 0, 0], [1785, 1785, 222, 0, 0]],
             [37409, [3575, 3575, 445], [1785, 1785, 222, 1785, 222], [1785, 1785, 222, 1785, 222]],
             [38884, [3756, 3756, 445], [1785, 1785, 222, 1785, 222], [3756, 3756, 222, 3756, 222]],
             [41124, [3756, 3756, 445], [3756, 3756, 222, 3756, 222], [3756, 3756, 222, 3756, 222]],
             [45593, [3756, 3756, 1291], [3756, 3756, 645, 3756, 645], [3756, 3756, 645, 3756, 645]],
             [46003, [3756, 3756, 1291], [3756, 3756, 2145, 3756, 2145], [3756, 3756, 2145, 3756, 2145]],
             [59783, [3756, 3756, 1291], [3756, 3756, 645, 3756, 645], [3756, 3756, 645, 3756, 645]],
             [78427, [4950, 4950, 651], [4950, 4950, 325, 4950, 325], [4950, 4950, 325, 4950, 325]],
             [143555, [4950, 4950, 0], [4950, 4950, 0, 4950, 0], [4950, 4950, 0, 4950, 0]]],
        X: { n: [3000, 4801300, 3649700], o: [3000, 4801300, 3649700], w: 26200000 }
      },
      2027: {
        LMAX: 136944,
        BR: { under_aow: [[0, 3584, 0], [39337, 3802, 14098], [80819, 4950, 29869]],
              aow_born_1946_or_later: [[0, 1794, 0], [39337, 3802, 7057], [80819, 4950, 22828]],
              aow_born_1945_or_earlier: [[0, 1794, 0], [41763, 3802, 7492], [80819, 4950, 22341]] },
        AHK: { under: [3164, 30910, 80819, 6340], aow: [1585, 30910, 80819, 3174] },
        ARK: { under: [8273, 30297, 1869, 6510, 12438, 26865, 47784, 136740, 1029, 5400, 5791],
               aow: [4142, 15165, 935, 3259, 12438, 26865, 47784, 136740, 516, 2705, 2900] },
        OUK: [2100, 46718, 60718, 15000], AOK: 549,
        BB: [[0, [3584, 0, 0], [1794, 0, 0, 0, 0], [1794, 0, 0, 0, 0]],
             [11478, [3584, 3584, -827], [1794, 0, 0, 0, 0], [1794, 0, 0, 0, 0]],
             [13434, [3584, 3584, -3030], [1794, 0, 0, 0, 0], [1794, 0, 0, 0, 0]],
             [24876, [3584, 3584, -187], [1794, 0, 0, 0, 0], [1794, 0, 0, 0, 0]],
             [30911, [3584, 3584, 447], [1794, 0, 0, 0, 0], [1794, 0, 0, 0, 0]],
             [35284, [3584, 3584, 447], [1794, 1794, 224, 0, 0], [1794, 1794, 224, 0, 0]],
             [38005, [3584, 3584, 447], [1794, 1794, 224, 1794, 224], [1794, 1794, 224, 1794, 224]],
             [39338, [3802, 3802, 447], [1794, 1794, 224, 1794, 224], [3802, 3802, 224, 3802, 224]],
             [41764, [3802, 3802, 447], [3802, 3802, 224, 3802, 224], [3802, 3802, 224, 3802, 224]],
             [46719, [3802, 3802, 447], [3802, 3802, 1724, 3802, 1724], [3802, 3802, 1724, 3802, 1724]],
             [47785, [3802, 3802, 1285], [3802, 3802, 2143, 3802, 2143], [3802, 3802, 2143, 3802, 2143]],
             [60719, [3802, 3802, 1285], [3802, 3802, 643, 3802, 643], [3802, 3802, 643, 3802, 643]],
             [80820, [4950, 4950, 651], [4950, 4950, 326, 4950, 326], [4950, 4950, 326, 4950, 326]],
             [147680, [4950, 4950, 0], [4950, 4950, 0, 4950, 0], [4950, 4950, 0, 4950, 0]]],
        X: { n: [2700, 5388700, 4096100], o: [3000, 4926200, 3744600], w: 27300000 }
      }
    },
    BBCOL: { under_aow: 1, aow_born_1945_or_earlier: 2, aow_born_1946_or_later: 3 },
    P: function (y) { return SalaryNL.Y[y] || SalaryNL.Y[SalaryNL.DEF]; },
    lmaxM: function (y) { return Math.floor(SalaryNL.P(y).LMAX * 100 / 12); },
    // expat ruling of the year: max percent, salary norm (cents), maximum allowance a year and a month (cents)
    xr: function (y, old, young) {
      var X = SalaryNL.P(y).X, r = old ? X.o : X.n, maxY = Math.floor(X.w * r[0] / 10000);
      return { pct: r[0], norm: young ? r[2] : r[1], maxY: maxY, maxM: Math.floor(maxY / 12) };
    },
    rhu: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    ceilDiv: function (a, b) { return -Math.floor(-a / b); },
    grp: function (age) { return age === "under_aow" ? "under" : "aow"; },
    tableWage: function (tvl, y) {
      if (tvl <= 0) return 0;
      if (tvl > SalaryNL.lmaxM(y)) return null;
      return Math.floor(tvl * 12 / 5400) * 54;
    },
    x1: function (L, age, y) {
      var b = SalaryNL.P(y).BR[age], r = b[0];
      for (var i = 1; i < b.length; i++) if (L > b[i][0]) r = b[i];
      return Math.max(0, Math.floor((L - r[0]) * r[1] / 10000) + r[2]);
    },
    general: function (L, age, y) {
      var p = SalaryNL.P(y).AHK[SalaryNL.grp(age)];
      if (L <= p[1]) return p[0];
      if (L > p[2]) return 0;
      return Math.max(0, SalaryNL.ceilDiv(p[0] * 100000 - (L - p[1]) * p[3], 100000));
    },
    labour: function (L, age, y) {
      var p = SalaryNL.P(y).ARK[SalaryNL.grp(age)], u = 100000;
      if (L > p[7]) return 0;
      var x = Math.min(p[0] * L, p[8] * u);
      x = Math.min(x + p[1] * Math.max(0, L - p[4]), p[9] * u);
      x = Math.min(x + p[2] * Math.max(0, L - p[5]), p[10] * u);
      x -= p[3] * Math.max(0, L - p[6]);
      return Math.max(0, SalaryNL.ceilDiv(x, u));
    },
    elderly: function (L, y) {
      var p = SalaryNL.P(y).OUK;
      if (L <= p[1]) return p[0];
      if (L > p[2]) return 0;
      return Math.max(0, SalaryNL.ceilDiv(p[0] * 100000 - (L - p[1]) * p[3], 100000));
    },
    annual: function (L, age, credit, single, y) {
      var E = SalaryNL, tax = E.x1(L, age, y), aow = age !== "under_aow";
      var c = credit ? { ahk: E.general(L, age, y), ark: E.labour(L, age, y), ouk: aow ? E.elderly(L, y) : 0, aok: aow && single ? E.P(y).AOK : 0 }
                     : { ahk: 0, ark: 0, ouk: 0, aok: 0 };
      var total = c.ahk + c.ark + c.ouk + c.aok;
      if (tax >= total) return { x1: tax, c: c, x: tax - total };
      var left = total - tax;
      ["aok", "ark", "ouk", "ahk"].forEach(function (k) { var cut = Math.min(c[k], left); c[k] -= cut; left -= cut; });
      return { x1: tax, c: c, x: 0 };
    },
    withholding: function (tvl, age, credit, single, yr) {
      var E = SalaryNL, L = E.tableWage(tvl, yr);
      if (L !== null) {
        var a = E.annual(L, age, credit, single, yr);
        return { L: L, above: false, x1: a.x1, c: a.c, annualTax: a.x, without: E.rhu(E.x1(L, age, yr) * 100, 12),
                 tax: E.rhu(a.x * 100, 12), arkM: E.rhu(a.c.ark * 100, 12), over: 0, top: 0 };
      }
      var LM = E.P(yr).LMAX, top = E.annual(LM, age, credit, single, yr), over = Math.floor((tvl - E.lmaxM(yr)) * E.BMAX / 10000);
      var y = E.rhu(top.x * 100, 12), yw = E.rhu(E.x1(LM, age, yr) * 100, 12);
      return { L: null, above: true, x1: top.x1, c: top.c, annualTax: null, without: yw + over, tax: y + over, arkM: 0, over: over, top: y };
    },
    bbRate: function (wage, age, credit, single, y) {
      var E = SalaryNL, BB = E.P(y).BB, row = BB[0];
      for (var i = 0; i < BB.length; i++) if (wage >= BB[i][0]) row = BB[i];
      var c = row[E.BBCOL[age]];
      if (!credit) return { from: row[0], std: c[0], adj: 0, rate: c[0] };
      var s = age === "under_aow" ? [c[1], c[2]] : (single ? [c[3], c[4]] : [c[1], c[2]]);
      return { from: row[0], std: s[0], adj: s[1], rate: s[0] + s[1] };
    },
    bbTax: function (amount, rate) { var x = amount * rate; return x >= 0 ? Math.floor(x / 10000) : -Math.floor(-x / 10000); },
    // o: {gross, pension (cents a month), holiday, expat (hundredths of a percent), age, credit, single, young, prev (euros or
    // null), year (2026 | 2027, default 2027), old (ruling started before 2024)}
    compute: function (o) {
      var E = SalaryNL, yr = E.Y[o.year] ? +o.year : E.DEF, xr = E.xr(yr, !!o.old, !!o.young);
      if (!(o.gross >= E.MIN)) return { error: "min" };
      if (o.gross > E.MAX) return { error: "max" };
      if (!(o.holiday >= 0 && o.holiday <= 2000 && o.holiday === Math.floor(o.holiday))) return { error: "holiday" };
      if (!(o.pension >= 0 && o.pension <= o.gross && o.pension === Math.floor(o.pension))) return { error: "pension" };
      if (!(o.expat >= 0 && o.expat <= xr.pct && o.expat === Math.floor(o.expat))) return { error: "expat" };
      var single = !!o.single && o.age !== "under_aow", credit = !!o.credit;
      var wage = o.gross - o.pension, holiday = E.rhu(o.gross * 12 * o.holiday, 10000);
      var ru = { requested: o.expat, applied: false, allowance: 0, holidayFree: 0, norm: xr.norm, maxY: xr.maxY, pct: xr.pct, taxableAnnual: null };
      var allowance = 0, holFree = 0;
      if (o.expat) {
        allowance = Math.min(E.rhu(wage * o.expat, 10000), xr.maxM);
        holFree = Math.min(E.rhu(holiday * o.expat, 10000), Math.max(0, xr.maxY - 12 * allowance));
        ru.taxableAnnual = 12 * (wage - allowance) + holiday - holFree;
        if (ru.taxableAnnual > ru.norm) { ru.applied = true; ru.allowance = allowance; ru.holidayFree = holFree; }
        else { allowance = 0; holFree = 0; }
      }
      var taxable = wage - allowance, w = E.withholding(taxable, o.age, credit, single, yr), net = o.gross - o.pension - w.tax, hol = null;
      if (holiday) {
        var ht = holiday - holFree, jl = o.prev !== null && o.prev !== undefined ? o.prev : Math.floor((12 * taxable + ht) / 100);
        var rate = E.bbRate(jl, o.age, credit, single, yr), tax = E.bbTax(ht, rate.rate);
        hol = { gross: holiday, free: holFree, taxable: ht, wage: jl, rate: rate, tax: tax, net: holiday - tax };
      }
      var annualGross = 12 * o.gross + holiday, annualNet = 12 * net + (hol ? hol.net : 0);
      return { year: yr, gross: o.gross, pension: o.pension, wage: wage, allowance: allowance, taxable: taxable, w: w, net: net, hol: hol, ru: ru,
               annualGross: annualGross, annualNet: annualNet, annualTax: 12 * w.tax + (hol ? hol.tax : 0),
               share10: E.rhu(annualNet * 1000, annualGross) };
    },
    render: function () {
      var E = SalaryNL, out = $("#result");
      var gross = val("nl-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("nl_err_min")) + "</p>"; return; }
      var hv = $("#nl-holiday").value.trim() === "" ? 0 : val("nl-holiday"), hh = Math.round(hv * 100);
      if (!isFinite(hv) || Math.abs(hv * 100 - hh) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("nl_err_holiday")) + "</p>"; return; }
      var pv = $("#nl-pension").value.trim() === "" ? 0 : val("nl-pension"), pc = Math.round(pv * 100);
      if (!isFinite(pv) || Math.abs(pv * 100 - pc) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("nl_err_pension")) + "</p>"; return; }
      var age = $("#nl-age").value, ex = $("#nl-expat").value, credit = $("#nl-credit").checked;
      var ys = $("#nl-yr"), yr = ys && E.Y[ys.value] ? +ys.value : E.DEF, ob = $("#nl-old"), old = !!(ob && ob.checked);
      var r = E.compute({ gross: cents, pension: pc, holiday: hh, expat: ex === "no" ? 0 : E.xr(yr, old, false).pct, young: ex === "young",
                          age: age, credit: credit, single: false, prev: null, year: yr, old: old });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("nl_err_" + r.error)) + "</p>"; return; }
      var EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
      var g = function (c) { return EUR.format(c / 100); };
      var ge = function (e) { return EUR.format(e); };
      var pc2 = function (h) { return fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var pc0 = function (h) { return fmt(h / 100, h % 100 ? 2 : 0) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var w = r.w, h = "<div class='big'><span>" + t("nl_big") + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("nl_year", { y: g(r.annualNet), p: fmt(r.share10 / 10, 1) })) + "</p>";
      h += kv(t("nl_gross_l"), g(r.gross));
      if (r.pension) h += kv(t("nl_pension_l"), "− " + g(r.pension));
      if (r.allowance) h += kv(t("nl_free_l"), g(r.allowance));
      h += kv(t("nl_tax_l"), "− " + g(w.tax));
      h += kv(t("nl_net_l"), g(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("nl_ch_tax"), v: w.tax }, { l: t("nl_ch_pension"), v: r.pension }]);
      var row = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
      h += "<h3>" + esc(t("nl_wt_h")) + "</h3><div class='table-wrap'><table class='data' id='nl-wt'><tbody>";
      h += row(t("nl_r_taxable"), g(r.taxable));
      if (!w.above) {
        h += row(t("nl_r_annual"), ge(w.L)) + row(t("nl_r_x1"), ge(w.x1));
        if (w.c.ahk) h += row(t("nl_r_ahk"), "− " + ge(w.c.ahk));
        if (w.c.ark) h += row(t("nl_r_ark"), "− " + ge(w.c.ark));
        if (w.c.ouk) h += row(t("nl_r_ouk"), "− " + ge(w.c.ouk));
        if (w.c.aok) h += row(t("nl_r_aok"), "− " + ge(w.c.aok));
        h += row(t("nl_r_yearly"), ge(w.annualTax));
      } else {
        h += row(t("nl_r_top", { m: g(E.lmaxM(yr)) }), g(w.top)) + row(t("nl_r_above"), "+ " + g(w.over));
      }
      h += "<tr><th>" + esc(t("nl_r_monthly")) + "</th><th>" + g(w.tax) + "</th></tr></tbody></table></div>";
      if (r.hol) {
        var hl = r.hol;
        h += "<h3>" + esc(t("nl_hol_h")) + "</h3><div class='table-wrap'><table class='data' id='nl-hol'><tbody>";
        h += row(t("nl_h_gross"), g(hl.gross));
        if (hl.free) h += row(t("nl_h_free"), "− " + g(hl.free));
        h += row(t("nl_h_wage"), ge(hl.wage)) + row(t("nl_h_rate"), pc2(hl.rate.rate)) + row(t("nl_h_tax"), "− " + g(hl.tax));
        h += "<tr><th>" + esc(t("nl_h_net")) + "</th><th>" + g(hl.net) + "</th></tr></tbody></table></div>";
      }
      h += "<h3>" + esc(t("nl_year_h")) + "</h3><div class='table-wrap'><table class='data' id='nl-year'><tbody>";
      h += row(t("nl_y_gross"), g(r.annualGross)) + row(t("nl_y_tax"), "− " + g(r.annualTax));
      h += "<tr><th>" + esc(t("nl_y_net")) + "</th><th>" + g(r.annualNet) + "</th></tr></tbody></table></div>";
      var notes = [];
      if (w.above) notes.push(t("nl_note_above", { m: g(E.lmaxM(yr)) }));
      if (!credit) notes.push(t("nl_note_nocredit"));
      else if (w.tax === 0) notes.push(t("nl_note_zero"));
      if (age !== "under_aow") notes.push(t("nl_note_aow", { a: pc2(E.P(yr).BR[age][0][1]), b: pc2(E.P(yr).BR.under_aow[0][1]) }));
      if (r.pension) notes.push(t("nl_note_pension"));
      var ge0 = function (e) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(e); };
      if (r.ru.requested) notes.push(r.ru.applied ? t("nl_note_expat", { p: pc0(r.ru.requested), x: ge0(r.ru.maxY / 100) }) : t("nl_note_expat_no", { t: g(r.ru.taxableAnnual), n: ge(r.ru.norm / 100) }));
      if (r.ru.requested && yr === 2027) notes.push(t("nl_note_x27"));
      if (r.hol) notes.push(t("nl_note_holiday"));
      notes.push(t("nl_note_social"));
      notes.push(t("nl_note_rules", { y: yr }));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Swiss net pay (rules of 2026)
  // Same rules as the salarych engine of the CalcPronto AI tools: employee's AHV/IV/EO 5.3 % of the whole salary
  // (retirees: on the part above 16,800 CHF a year), unemployment insurance 1.1 % up to 148,200 CHF a year (not from the
  // reference age), non-occupational accident insurance at the insurer's rate up to 148,200 CHF, occupational pension:
  // the contribution given (12 a year) or half the age credit of the LPP minimum on the coordinated salary. The year's
  // contributions are spread over the 12 or 13 payments, each rounded to 5 centimes (half up). Integers: centimes,
  // rates in thousandths of a percent.
  var SalaryCH = {
    DEN: 100000, AHV: 5300, ALV: 1100, ALV_CAP: 14820000, UVG_CAP: 14820000, FRANCHISE: 1680000,
    LPP_MIN: 2268000, LPP_COORD: 2646000, LPP_UP: 9072000, LPP_MINC: 378000,
    CREDITS: [[25, 34, 7000], [35, 44, 10000], [45, 54, 15000], [55, 65, 18000]],
    NBU_DEF: 1000, NBU_MAX: 5000, MIN_Y: 300000, MAX_Y: 1000000000,
    // age groups of the form: [LPP age used, reference age reached]
    GROUPS: { "18-24": [20, false], "25-34": [30, false], "35-44": [40, false], "45-54": [50, false], "55-65": [60, false], retired: [66, true] },
    rhu: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    r05: function (n, d) { return 5 * SalaryCH.rhu(n, d * 5); },
    credit: function (age, retired) {
      if (retired) return 0;
      for (var i = 0; i < SalaryCH.CREDITS.length; i++) { var c = SalaryCH.CREDITS[i]; if (age >= c[0] && age <= c[1]) return c[2]; }
      return 0;
    },
    coord: function (annual) {
      var E = SalaryCH;
      if (annual <= E.LPP_MIN) return 0;
      return Math.max(Math.min(annual, E.LPP_UP) - E.LPP_COORD, E.LPP_MINC);
    },
    // o: {annual (centimes a year), payments (12 or 13), age, retired, nbu (thousandths of a percent), bvg (centimes a month or null)}
    compute: function (o) {
      var E = SalaryCH, n = o.payments;
      if (!(o.annual >= E.MIN_Y)) return { error: "min" };
      if (o.annual > E.MAX_Y) return { error: "max" };
      if (!(o.nbu >= 0 && o.nbu <= E.NBU_MAX && o.nbu === Math.floor(o.nbu))) return { error: "nbu" };
      if (o.bvg !== null && !(o.bvg >= 0 && 12 * o.bvg <= o.annual && o.bvg === Math.floor(o.bvg))) return { error: "bvg" };
      var ahvBase = o.retired ? Math.max(0, o.annual - E.FRANCHISE) : o.annual;
      var alvBase = o.retired ? 0 : Math.min(o.annual, E.ALV_CAP), nbuBase = Math.min(o.annual, E.UVG_CAP);
      var coord = o.retired ? 0 : E.coord(o.annual), credit = coord ? E.credit(o.age, o.retired) : 0, rate = Math.floor(credit / 2);
      var lines = { ahv: E.r05(ahvBase * E.AHV, E.DEN * n), alv: E.r05(alvBase * E.ALV, E.DEN * n), nbu: E.r05(nbuBase * o.nbu, E.DEN * n),
                    bvg: o.bvg === null ? E.r05(coord * rate, E.DEN * n) : E.rhu(12 * o.bvg, n) };
      var total = lines.ahv + lines.alv + lines.nbu + lines.bvg, annualTotal = total * n, annualNet = o.annual - annualTotal;
      return { annual: o.annual, payments: n, gross: E.rhu(o.annual, n), ahvBase: ahvBase, alvBase: alvBase, nbuBase: nbuBase,
               coord: coord, credit: credit, rate: rate, given: o.bvg !== null, mandatory: o.annual > E.LPP_MIN && !o.retired,
               lines: lines, total: total, net: E.rhu(annualNet, n), annualTotal: annualTotal, annualNet: annualNet,
               ded10: E.rhu(annualTotal * 1000, o.annual), net10: E.rhu(annualNet * 1000, o.annual) };
    },
    render: function () {
      var E = SalaryCH, out = $("#result");
      var gross = val("sw-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("sw_err_min")) + "</p>"; return; }
      var nv = $("#sw-nbu").value.trim() === "" ? 0 : val("sw-nbu"), nm = Math.round(nv * 1000);
      if (!isFinite(nv) || Math.abs(nv * 1000 - nm) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("sw_err_nbu")) + "</p>"; return; }
      var bs = $("#sw-bvg").value.trim(), bv = bs === "" ? null : val("sw-bvg"), bc = bv === null ? null : Math.round(bv * 100);
      if (bv !== null && (!isFinite(bv) || Math.abs(bv * 100 - bc) > 1e-6)) { out.innerHTML = "<p class='hint'>" + esc(t("sw_err_bvg")) + "</p>"; return; }
      var period = $("#sw-period").value, n = Number($("#sw-payments").value), grp = E.GROUPS[$("#sw-age").value] || E.GROUPS["35-44"];
      var r = E.compute({ annual: period === "year" ? cents : cents * n, payments: n, age: grp[0], retired: grp[1], nbu: nm, bvg: bc });
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("sw_err_" + r.error)) + "</p>"; return; }
      var CHF = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "CHF" });
      var g = function (c) { return CHF.format(c / 100); };
      var pm = function (m) { return fmt(m / 1000, m % 1000 === 0 ? 0 : (m % 100 === 0 ? 1 : (m % 10 === 0 ? 2 : 3))) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var L = r.lines, h = "<div class='big'><span>" + t(n === 13 ? "sw_big13" : "sw_big") + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("sw_year", { y: g(r.annualNet), p: fmt(r.net10 / 10, 1) })) + "</p>";
      h += kv(t("sw_gross_l"), g(r.gross));
      h += kv(t("sw_ahv_l"), "−\u00a0" + g(L.ahv));
      h += kv(t("sw_alv_l"), "−\u00a0" + g(L.alv));
      h += kv(t("sw_nbu_l", { r: pm(nm) }), "−\u00a0" + g(L.nbu));
      h += kv(t(r.given ? "sw_bvg_given_l" : "sw_bvg_l"), "−\u00a0" + g(L.bvg));
      h += kv(t("sw_net_l"), g(r.net), "total");
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("sw_ch_social"), v: L.ahv + L.alv + L.nbu }, { l: t("sw_ch_bvg"), v: L.bvg }]);
      var row = function (cells, th) { var tag = th ? "th" : "td"; return "<tr>" + cells.map(function (c) { return "<" + tag + ">" + c + "</" + tag + ">"; }).join("") + "</tr>"; };
      h += "<h3>" + esc(t("sw_tab_h")) + "</h3><div class='table-wrap'><table class='data' id='sw-tab'><thead>" + row([esc(t("sw_c_item")), esc(t("sw_c_base")), esc(t(n === 13 ? "sw_c_pp13" : "sw_c_pp")), esc(t("sw_c_year"))], true) + "</thead><tbody>";
      h += row([esc(t("sw_r_ahv")), g(r.ahvBase), g(L.ahv), g(L.ahv * n)]);
      h += row([esc(t("sw_r_alv")), g(r.alvBase), g(L.alv), g(L.alv * n)]);
      h += row([esc(t("sw_r_nbu", { r: pm(nm) })), g(r.nbuBase), g(L.nbu), g(L.nbu * n)]);
      h += row([esc(t(r.given ? "sw_r_bvg_given" : "sw_r_bvg", { r: pm(r.rate) })), r.given ? "—" : g(r.coord), g(L.bvg), g(L.bvg * n)]);
      h += row([esc(t("sw_r_total")), "", g(r.total), g(r.annualTotal)], true);
      h += row([esc(t("sw_r_net")), "", g(r.net), g(r.annualNet)], true);
      h += "</tbody></table></div>";
      if (!r.given && r.coord) {
        h += "<h3>" + esc(t("sw_lpp_h")) + "</h3><div class='table-wrap'><table class='data' id='sw-lpp'><tbody>";
        var r2 = function (k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; };
        h += r2(t("sw_l_salary"), g(Math.min(r.annual, E.LPP_UP))) + r2(t("sw_l_coord"), "−\u00a0" + g(E.LPP_COORD)) + r2(t("sw_l_coordsal"), g(r.coord));
        h += r2(t("sw_l_credit"), pm(r.credit)) + r2(t("sw_l_share"), pm(r.rate));
        h += "<tr><th>" + esc(t("sw_l_year")) + "</th><th>" + g(L.bvg * n) + "</th></tr></tbody></table></div>";
      }
      var notes = [];
      if (n === 13) notes.push(t("sw_note_13"));
      if (grp[1]) notes.push(t("sw_note_retired"));
      else if (r.annual > E.ALV_CAP) notes.push(t("sw_note_cap"));
      if (r.given) notes.push(t("sw_note_given"));
      else if (!grp[1] && !r.mandatory) notes.push(t("sw_note_nolpp"));
      else if (!grp[1] && r.credit === 0) notes.push(t("sw_note_young"));
      else if (!grp[1]) notes.push(t("sw_note_lpp"));
      notes.push(t(nm === E.NBU_DEF ? "sw_note_nbu_def" : "sw_note_nbu"));
      notes.push(t("sw_note_tax"));
      notes.push(t("sw_note_round"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Geneva tax at source (impôt à la source)
  // Same rules as the qstge engine of the CalcPronto AI tools: official tariffs A0, B0-B5, C0-C5, H1-H5 of the Geneva
  // tax administration (ASCII files tar26GE and tar27GE, generated block below), annual model: rate of the annual income
  // (salary x payments + family allowances x 12) looked up against 12 x the monthly bracket starts, applied to the income
  // paid in the month; tax rounded to the centime (half up). Net after the 2026 social contributions of SalaryCH (2027:
  // tax only). Integers: centimes, rates in hundredths of a percent.
  var QstGE = {
    // BEGIN GENERATED QSTGE TARIFFS (agent-factory/withholding-tax-geneva/tariffs/gen_tariffs.py; do not edit)
    T: {
      2026: { g: "245000*1,5000*344,10000*287,20000*384,40000*104,80000*105,160000*71,320000*39,640000*31,1280000*25,2560000*14,5120000*11,10240000*13,20480000*8,40960000*8", r: {
        A0: [1, "914lkkjiihhiihgihhhgighghhggffffedededddcccbcdcccbcdcdccccccbbbbbbabaabaaa9a9999999988988788787777777767667666566656776878787777777777767676766666666566565655655555555554554545454545555555545555454464554455445445445544554454454445444444444443454454454445345443543534444344344344334433434334334333334343433433333433333343234234333434343334333343566676666665665656565555646455554555454545444544535354353444434434434343434333434334333343333334343343343333343333333333333233332333233233232323232332232322322322322223222232222222222231312222222222212222221222222223131222222222222212222122221222212212221212212212212122121212121212122113323333233233323232323232322322322232222232222222222222222221222222122212222222122222122212212221212212212121221212121211212121121211211222221212212122121212121212112121211212112112112112111211211121111211112111112111111121111111111211111111111111111111111111110111111111111011111110111111011111011111011110111011110111011101110111011011101101110110110110110110110110101101101101011011111211111211111111211111111111111111111111111011111111101111110111110111101111011101110111011101101101111211121121112111112111111112111111111111111011111111101111101111011110111011101101110110110110110101101102111112111111111111111110111111101111011101110111011011011010110101101111111111111111111011111011101101110110112111111111111111011110111011011211111111111011101101101111111111101111111111011111111101011011011010101010100"],
        B0: [36, "51110111101110101109baaaaaa999998999a9999899a9aa9999aa9a99999ba9aa9a9999989888988788888787877777877788788778777777767776776767676767667676676666756666656656665656566566565655565556565555565555455555555554555455455554545545545554545555465456555555555655655555555555545554554545544554454445444444544444444353444678778686876767767666766666666565656556556555555555455454545545455545545454454454445444444444434444343443434344334343334333343333333333333333323333333333323333332333233233233232323232323232233223232232232232223222232222223222222222222222222222212222221222212222122212212221221221212212122343333333233333233323323232323323232323232232233323323233232233223232223223222322222322222222222222222222212222212221222212212212212212222232223222322222232222232322322232223222232222223222222222222222222212212121221212121212121121212112121121121121121121121112111211121112111112111121111112111111112111111111111111112111111111111101111111111111111101111111110111111111111110111111111222212221221222122121221212122121212121121212112112121121112112111211121111211112111111121111111111211112222222222222122212221221221212212121212112121121211211121121111211112111111121111111111111111111111111112212221221212212121121211211211211121111121111111111111111111111111110212212212121121211211121111121111111111122221221212121121112111111111122212212121121112111111111221211211112112212112111122121111111012111011111101010"],
        B1: [85, "288888787777777a8988988798899898899998988989989889888788787877788787877778677776777777777767677767767776767766667666766767667667666666666566656656666556655655655565565556555555555655555555546555555555655655565565555556455555554655555555555545554554554455454454789898888888878787777877767767676766766666665665656566555646555555554554554545555545545454554454454444544444444443444434344344343434334343334333343333333333333333334333333333323333332333323233323323232332323232323232322323223223222322322222322222322222222222222222222222122222221222221223343343433343333334333333233333233323332332332323323232333332333233232332323232323223223223222322223222222222322222212222222222122222122223232322322322322322232222232232322323223223222322232222322222223222222222122122122121212212121221212121211212121212112112121121121121121121112111211121112111121111121111121111111211111111112111111111111111111111111111111111111011111111111111111111222222222122222122212212221221212212122121212121212112121211211211212111211211121112111121111121111112113222222222222222222212222122212212212122121212121121212112112112111211121111211111211111111121111111111112222212222122122121212121212112112112111211112111111211111111111111111122122212122121211211211211121111111211122222212212121212112111121111122221221221121211112111111222121211121112222112111222121111111111120111111101101"],
        B2: [115, "1776766666666666666676978788778778878877878788788787878777777777777767767676676767777777776776767676767676767676667667666675675667657656665665665566566565656555655656555565565556556555665656566565565556556555555555464555455455555579a9aa8a8a98989898897897887878786877777677767667667666666656666565655655655555555555545554545555554554554545454454454444454444434444444344344344343433434343343333433334333333333343333433333333333332333332333233323233233323323232332322323232322323223222322322223222232222222232222222222223443444344344343343433433433333333333423333333233333233233323333323333332333323323323233232233223223232232223222322222322222222222222222232332323233223232323223223223222322323232232323223223232223222322223222232222212221222122122122122121221212212121212121212121212112121211211212112112112112111211211121112111121111211111211111211111111211111111112111111111111111111111111111111111112222222222222222122222212222122212212212212212122121212121212121212112121121211211121121121112111121111213223222322222222222222222222122212221221221221212121212121212112112112112112111211112111112111111112111112222222222212222122121221212121211212112111211211112111111121111111111122222212212212121212121121121112111111222222222212212121211211211121122222212212211212111121111222212121211122221221121122221112110112111111111110110"],
        B3: [145, "156655655565555556556555876776767778777777777877777677767776767686777676767666766776767667676766766766766666666676666667665756665666666566566565656656565565665565656566565666656566565656556555655655557aaa9a9a99a8a99a9a8a8999989889888878888787787777867777677676766675766666656566565656556555555555555554554555455555455545454544545445444453544444443444434444343443434433433434334333433333433334333433333343333333333333233333323332332333233233233233232323232323232232322323223222322223222233445444444444444434443434434334343343334333333333432333333333333233333333333333332333323332333233232323233223232322322322322232222322222233332333233233232332323232323223223232232232323232323232322323223223223222322223122222212221222212221221221221221221212212121221212121212121212112121211212112112112121112112112111211121112111121112111112111112111111121111111112111111111111111111112222322222222223131312222222221222221222122212212212212122121221212121212121121212112112112121112112111222322322322322223222222222222222222122221222122122121221212121212121211212112112111211211121111211111121113222222222222221222212212212122121212112121121121112111121111121111111222222221222122122121212121121121112111222322222122221212121212112111213222222122212121121112112221222121211213221221211222212121111111211111111111011"],
        B4: [175, "055554554545454455554545867766676776767667767767777676776676667667666666666766576676667666666666666676666666657566666666656665666566656656655666565665666566666656665665668bbabbab9baaa9a9aa999999989999999989989888897888878788777877777677776767667666676657656665665655656555565555555455554555455554555545545454545454454444544444444444444434443443443434433443343343433343334333343334334333333433333333333333332333332333323332333233233232332323233232232323223233545545454445444544444444443443444343443343433433433334333333343333333323333333433333333333333323333323323323323323232323232322322322322333333233333323332333233233232323323232322323223223323323232323232323223232232232232222222212222222122222122212221222122122122122122121221212121221212121212112121212112121121211211211211211211121121112111211121111211112111112111111121111111211111112222223222322222322222222222222222222122222212221222122212212212212122121212121212121212112121211211211222323323223232232223222223222222222222122222212221222122121221212122121211212121121121121121112111211121122223222223222221222222122212212212121212121212112112112111211112111111222322222122222122122121212121121211121223222222222222122121212121121123222222222212121212111212222221221212122222221212132212121111121121111111111101"],
        B5: [205, "145444544444444545446665666665666676666766766766676666656667656766665666656656567666666666656665666666656666566566665666665656666565756666669bcccbcbbbbbbababaab9aaaa99a999a8999989889899989889888888887887877877868777677767676767666675756666665665656556556555646465464555545545464555545554545545445454454444544444444444444344443444344343443433434343334334333433343343343333433333343333333333332333333323333233332333233233233232333555555554555454545445445444444444444443443444343434343343433343333433333433333333333343333433333333333333332333323323332323323232332322333343333333333332333333233323332332332323233232323223232332323323323232323232323223232222222222222222222212222221222221222212221221222122122121221221212122121212121212121212121211212112121121121211211211211121121112111211121112111112111121111112112222322223223222322232222222322222222222222212222222122221222122122212212122121221212121212121212121121223233233232323232322322232222322222222222222222212222122212212212212122121212121212112121121121121121112122322322232222222222222222212221221221221212121212112121121112111211121132223222222221222212212212121212112112223223222222222221221221211212122323222222212212121211212222222221212123222221212222222121121112112111112101110"],
        C0: [4, "2jkiihgghhlhgihhhhihghhhhggfffeefefeeededeeeeeeddcddcdccccccccbcbb76766676666666666665665656565655565555555555555555554554554545445455454454454445444444454444444444444454545544545544545545454645555556554645555464554545545445454544544444454444444443534443444344353344343433443433343343334334333333333432343242333333323332423323332332323323232455555546555555555545555454545445445444453535434444443443443434343434334333433334243333333333343333333333333332333332332333233232332323232323232332232232232232223223222223222222231313222222221222222222122222212221222122212212221212212122121221212121212121212121211212112121121211121121122233232332323232232332332333232323322323232232322232223222223222222222222222222221222221222212221221222121221221212121212212112121212122222323223223223222322223222222322222222222222222222221212212121212121212112121211212112121121121121121112111211121112111121111121111121111111211111111111211111111111111111111111111111101111111111111011111111111111111011111111111110111111111101111111212212212212122121212121212121121212112112112112112111211121111211112111111211111111121111111111111111112222222212221222122122121212121212121211211212111211211121111121111112111111111111111111111111111111101121221221212212121121211211211121112111111211111111111111111111110111111121212121212112112111121111111211111111122122121212112112111121111111112221212121121111121111012122112111211112212112111122112111101111111101111101100"],
        C1: [20, "9ffeeeddeeddeeeddeeedeeeegffeeeeeeeedecddcedcdccdc88787878777787677776777676767767766766766666665666565656656656556556555555555555555555455554554545455454554545454545454545444554455456555655655656565556556455654654645554555455445544554544454454444444445434444444344443444344334434343434343343334334333433333423343333324324233466565656556555555555555555564645555455455454545444544444454443453444344434434343434343334334333343333333343333433333333333333333233332333323233233233232332323232323223223232232232223222232222223222222222222222222222222212222221222122221221222122122122122122121212212121212121212121121212333323332332332332323232323333323332323323233232323223223223222322232222222322222222222222122222221222212221222122122122121221212122121222232323223232232322232232222322223222222232222222222221221221212122121212121212121212112121211211212112112112111211211121112111211111211112111111211111112111111111111211111111111111111111111111111011111111111110211111011111111111111111111101111111222122212212212212212121221212121211212121121211211211211211121112111211112111111211111112111111111111122222222212222212221222122121221212121212112121121211121121112111121111121111111121111111111111111111110122122212212122121212121121121121121111211111211111111111111111111111011212212121212121211211121111121111111111122221221212121211211112111111112222121212121111211111111221211211121112212121111221211211101111111111111011010"],
        C2: [35, "1dcccbbbcbcbccccbcccccdccccdedddddd78787878777877888787878778777777777777777677776776777676767666766666666666666566656565656556555656555655556555456456545654555545555555555555555555465456555565565565665565565556556554654654555554555445545544545454454444445444445344444444353444344344343443434433434343334334333576676666666566665656556555655555555455655555555455554545455445454444454444444444344443444344343433434343343334333334333333433433333333333423333333323333233233323233233233232323232323232232322322322232223222223222222313222222222222222122222222122222122221222122212212212212212212122121213333333333233333233332332332332323333233332333233233232323323223232232232232223222223222222222222222222222122222212222122212212221212212222322322223232323232322322322322232223222322222232222222222212212212212122121221212121212121212121121212112112121121121121121112111211211112111121111211111211111121111111121111111111111111111111111111111111111111111111111111111111111111111111011112212222212221222122122121221221212121212121212121121211211211211211121121112111121111121111121111111112112232222222122222212222122122122122121212121212112121121121121112111211112111112111111111112111111111111022212222122122121221212112121121121112111211111211111111111111111111111122122122121212112121112111211111111121122221221221212112112111211111122212221212112111211111112122121211121112221212111212211211110112111101111110101"],
        C3: [51, "6baaaa9aaaaaabababb67676777677767767697787777878787877778776777778777777777677776777777767767667667676666766766667666566665666566566656565656555655656565655655655565565556555565555655655565665565656555655555555565565556555555555555455554545545545454544544454454444445443544443534444344434434434587776777767667666766666665665656655655565555555554565555555554555455454545454445445444444444444443443444344343434334343343334333343333433343333343333333333333333233333233323323332323323323323232323232232322323222322322232222322222232222222222222222222222222122222212222122212222122122123334333343333333333333233333233323332332333333233333233323323323323232323223232232232223222322222223222222222222222212222221222221222122223223223223223222323232323232232322322322322232222232222223222212212221221221221212212122121212121212121212121211212112121121121121121121112111211211112111121111211111211111121111111112111111111111111111202111110111111111111111111112021111111111111222221222222122212221222122122121221212121212121212121211212112112112112112111211112111211112111111211122222223222222221222222122212221221221212122121212112121121211211121121111211112111112111111111111211111112222212222122122121221212112121121121121112111112111111111211111111110222122122122121211212112111211112111111222212222122121211211211121111122222122121212112111111112221221121121112222121112122211211111021111111111011101"],
        C4: [66, "199955545555556565565666656666666766666767676667666687877777777777777767767667777876777767767676767676766767667676676676666666666666666666666665665666665656656565665656565565566556556655665756566565656556556555555654564555546555556455555554555455455454545454544544454444445444444688788787877787776777677667676666666665666565656565555655555554555555555555554545554545445544454444544444444443444434443443434343433434334333433333433334333433334243333333333333233333233323332332333232332323323232323223232322322322232232222322223222222223132222222222222122222222122222213434343433433433334333333333333234233333233323323333333333332333233323323233232323232232322322322232223222222322222222222222222212222221323223232323223223223223232323232323223223232232232223222322222322221222122212221221221221212212212121221212121212121211212121121211211212112112112111211211121112111121111211111211111211111112111111111112111111111111111111111111111111111111211111111222222222222212222212222122212212212212122121212121212121212121121211211211211211211121112111121112111122232222322222222222222212222122212212212212122121212121121211212112111211211121111211111211111111112111112222222221222122212122121212121121211211211121111211111121111111111111212222212212122121211212111211121111121122222222122122121121121121111122222221221212112111121111222212121121122212212111222121211111111111111111111010"],
        C5: [94, "55556555555555556565565656665665666666666667666666667777776776777777677767676766777767677667767676767676767667667667766767667666666666666765756665666566656656656656566566575666657566656656565656556556555555555645555554555455454654645554554554545545445699898988978888878787877777777767767676766666757566665656565655655556465455555545555555545555455454545445445444544444444444434444344434434343434343433343343333433333433433334333333333423333333333323332333233323332332323323232332323223232322322322322322223222322222322222222222222223122223444344344343434343343343333343333333333332333333323332333333333333332333323332323323233232322323232232232223222232222223222222222222222232323323232323232322323223222323232323322323232232322322322232222322222212222212221222122122212212212122121221212121221122112121212121121211212112112112112112112111211121112111121111211112111111211111112111111111121111111111111111111111111112111111322222222222222212222222122221222122122122122121221212121212121212121121211211212112111211211121112111123223222322222232222222212222222122212221221212212121212121212121121211211121121112111121111211111111211113222222122222212212212212122121121212112112112111121111211111111121111122222212221212212121211211211211121111222222222212212212112121112111122231222212212112111211112222122112121122221221121222121211111111211110121101101"],
        H1: [72, "8998989888787878888c89899999999999a99a9899a99999899888988788787887888787877777777878777777777676768776777677676676676667666666676676666666656665665665665656556556555565565555555555555556455554655464565456555656555654655555555456556554655554645554554545545454544544454454444688888787887778678677767667667666666656665655656555565555545555454554545555454554545454454454444444444444434443443443434334343343343334333333333333333333333333333333333233332333233233323233232323232323232322323223223223222322232222223222222222222312222222222222122222212222122212221222122433343333334333233333332333233233232332323323223233233332323323323232323223232232223222322223222222222222222222222221222221222212221221232232232232223222322223222232322322322322232223222223222222222223222212221221221212122121212121212121121212121121121211211211211211121112112111121111211112111112111111211111111112111111111111111111111111111111111111111111101111111111111110111111112212222221222122212221221212212122121212121212121121211212112112112111211121112111211111211111211111111122222232222122222221222122212212212121212211212121211211211211211121111211111211111112111111111111111111112222122212212212121212121211211211121112111121111111111112110111111111122212212121212112112112111121111111111222212221212121211211121111111212221221212121112111111112122121211112112212121112122121111111111111110111110110"],
        H2: [102, "6777777676766766777667676a888888888888887988888878887888778778777877777677677676777777777686767676777767676767676767676676667666665766666575666566556565665656565565556556555655565556555655656566556655655565565555555555545554555555555545555455569a899998988988888788787877778677767767676676666666666565656655565555646545555545545545554555545455454454454445444444444444344434443443434343434333433433433333342433333333342433333333333323333332333233233233233233232323323223233223223232232232223222232222322222222231322222221321222222223344343434343433433343333333333333333323332333323323323233332333332333233233233232323232322323223223222232222322222222222222312222222221323232323232322322322322322232223223232322323223223223222322223222223222222221222122122122122121221212122121212121212112121212112121121121121211121121121112111211121111211112111112111111211111111211111111111111121111111111111111111011111111111111112222222222212222221222212221221222121221221212121212121212121211212112112121112112111211211112111121111122322223222222222222222212222122212212212212121212121212121121121211121121112111121111121111111121111111112222222221222122122121221121212121121121112111211111121111111111111111221222212212121212121211211121111211111222222122212212121121121112111122222212212121121121111112212212121121122122121211221212111111112111110111111010"],
        H3: [132, "5665666565656556656656566666877777778787787887787877777776777667767777767776767677767767766767766776776676667666666766766666675666666566665665665665566566556565656565565665656657566565665655655655556555555555555557999a99aa9a9999999899898888888887878877778686777767676676667666665666566565565655556555554555554554555554555455454554544454454444544444444434444344434434434343343433433433343333343333343333343333333333333333333323333233323323323332323323232332323232232322323223222322322223222232222223223444444444344434434433434343343334333333333423333333333233332333233333333333332333323323323323232323232323223223223222322222322222232222232332332332323323232232323223223223223223233223322323223232232223223222232222222222122212221222122122122122121221212122121212121212121212112121211211212112112112112111211211121112111121111211112111112111111121111111112111111111111111111111111111112222322222222222222221222222122221222122212212212212121221212121212121211212112121121121121121112112111123223223222322222232222222122222221222122212212122121221212121121212112112112112111211121111121111112111122222222222212222212212212122121212112121121121112111211112111111111112122222212221221212212112121121112111211222222222212212212121211211121122222222122121211211211112222122121121122222121211222212112111021121101121101101"],
        H4: [162, "4555555554555455555555456557767677677767777777776777767777676767676676676666667676767676766666676666676666766666666575676666656665666656665665656656656566656665675666656656656655655658baaab9b9aa9a99999998aa8a8a899898988988888788787877787777767776767676667666666665665665655665555565555555545555454555555455545545454545444544544444453534444444344434443434434334343433433433343333433334334333334333333333333333333233333323323332333233233233232323323232322323232232232232233454544544445444444434444344343443433434334333433333333343333333332333333333333333333333332333323332332332323233223232322323223222322232233333233332333233232332332323232322323232232232323323232323232232323223223222322222222222212222212222122212221221221221221212212122121212122121211221121212112121211211212112112112111211211121112111211121111211111211111211111112111111111211111111112222223222223222222222222222222221222221222212221221221221221221212122121212121121212112121121211211211123322323232232223222223222222222222212222212221221222121221212121212121212112121121121112111211121111211122223222222222222212222122122122121212121211212112112111211112111111211132222221222212221212122112121121121112132223222212222121221211212111213222222222121212121121112222221221211213222122112222212121111112111111121110110"],
        H5: [192, "3454545445444544554545457666666666767676677767676766766666666676676666666665666666676666675666666666666666665666657566666656665666575665666657566765756669bcbbbbbbababaaaaaa9a9a9a8a8a9898989999899898889888888787878877777786777767676766766766665765665665656565655556555555555455554545555455554554554545454454445444544444444444443444344434434434343433434334334333433334334334333433333343333333333333323333332333323333233233323233233232323233224555455545454544544544444444444444434434434433434343343343333343333334333333323343333343333333333333323333323323332332323323232322323232333333333323333333233332332333232332323232323232323223233232332323323223232323223223222222222222222212222221222221222122212221221221221221221212212121221212121212121211212121121212112112121121121112112112111211121112111121111211112111111211111121112222223222322232222322222222222222222222222212222212222122122212212212122121221212121212121211212121121132332323232323232232223222223222222222222212222212222122122122122121212121212121211212112112112111211121122322232222322222222122222122212212212121212121211212112111211211112111222232222221222221221221212121211211211232232222222222212212212121121123223222222122121212112112222222212211222231222121223122121111121211111121111011"]
      } },
      2027: { g: "245000*1,5000*344,10000*287,20000*384,40000*104,80000*105,160000*71,320000*39,640000*31,1280000*25,2560000*14,5120000*11,10240000*13,20480000*8,40960000*8", r: {
        A0: [1, "9118lkjjihhhihhgihhghhggghhgfgfefededdecdccbccdccbccdcdcccccbbbbbbbababaaaa9a999999989888888787877777767676666666656677687877787777777767767666766666566566556556555555545554554544554555555554645454555455445545445444545544545454445444444444444344454544544445434543534444344434434344334433433343343334334333433433433333342334234234433433343343334467667666665665656565565555555554554554545445444544444444434444343443434433433433434333343333334334343334333343333333333333332333323323332323323232323223232232232232223222232222223131322222222131222222212222212222223131312312222222212222221222212221221222122122121221221212121221212121212333333233233323233232232323223223222322222322222222222222212222221222212222212222221222122212212212212212122121212121212112121211212112122231221212212121212121212121211212112121121121121112112111211121111211112111112111111112111111111111111211111111111011111111111111111011111111101111110111110111110111101111011101111011101110111011011101101110110110110110110110110110101101101101011112111112111111121111111111111111111111111111111101111111101111110111101111011110111011101110110111011012112112112111121111121111111111112111011111111111110111111011111011110111011101101110110110110110101101111111121111111111111111111101111110111101110111011011011011011011010110111111211110111111110111101110111011011111112111111111011111011101110111112111111011111011011011111111111011012111110111111111011010110110101011010010"],
        B0: [37, "51111110110111010113abaaaa99a9989899a9999898aaa9a9999a9a99999aaaa9a9999999889888887888887877787777778788787787777767767776776766776766766766766666666665665666566566566565656555655655655555565455555555554645455554555455455454554644555555456555555555556555565465546455545554554545454454544544444544444444444353678787786876777676676676666666565656656555565555555455455454545455455545454544544544445353543444444343444343434343433433343333433333333333333323333333324323333332333323323323323232332232323232232323223223223222322232222223222222222222312222222222222122222122221222122212212221221212212123333333333333233332333233232323233232323223232232332332332323232322323223223222232222322222222222222222222222212222122221222122122122121232232223222232222232222223223223223222232223222222223222222222222222221221221212121212121212121211212112121121121121121121112112111211112111211111211111211111112111111111121111111111111111111111111111111111110111111111110111111110111111111111111012212222122212221221221212212121212121212121212112112121121121112112111211112111121111112111111112111111122222222221222221222212212212212121212121212121121121121121112111211112111111211111111111111111111111111112221222122121212121212121121121112111121111112111111111111111111111011122212121212121121121112111112111111111122221221212121121121111121111112221221211211211111111112122121121111122121211211122112111110111210111111011010"],
        B1: [87, "48888787777777a898888888889989898989988988989898888888878778778787878777777777676787767776776777676867767676676667666767667676676666666566665656666565656655565565565556555555555655555555555555555555655655565565556546554654645555555555555546454645545454554454789898897987888778787777777677676766766666666656656565655655555555555545545454555545554554545445445444544444444444443444344343434434334343334334333342433333333332433333333333333333233332333233233323233232323232323233223223232232232223223222232222223222222222222222222222222122222212222123433434334334333334333333323333323332333233233232332323233332333233233232332322332232232322232223222232222222223222212312222222212222212232323223232232223223222322223222323223232232223222322232222232222222222231312212212122121221212122121212121211212121121212112112112112112112111211211121112111121111121111121111112111111111211111111111111111111111111111111111111111111101111111111112221222222221222221222122122122122121221212121212121212121121211211211211211211121112111121111211111121113222223222222222122222212221221221221221212121212121121211211211211211112111211111121111111121111111111112222221222122212122121212121121121121121112111112111111111112111110111221222122121212121211211211112111111211122222212212121212112111211111122222122121212111211111112212212112111122221211211221212111111111111111111101101"],
        B2: [117, "1776676666665666666697778788778778787877878787888787877787777677777767767667676767777777677767676767676767676766676676666666666756765756665665656566565665655565565655655556556555655656565656656556565565555565465456455545554554557aa9a99a8a98999889888897888787787778777677767766766676666656666565665565556555555555545554554555455554554545454544544544444444444444444344434434343443433434333433433334333333333334333343333333333332333333233323332333232323332323323232323232232322323222322322322222322222232222222222223133344444344344343434334334333433333333333333332333332333233323233333333323333233233233233232323223232322322322232222322222232222222222222232332323233232322323232232232223222322323232323223223232223223222232222322222222212221222122122122122121221212121221212121212121121212112121121121211211121121121112111211121112111121111121111121111111211111111112111111111111111111111111111111111111322222222222222212222221222212221221221221221212212121212121212121211212112121121121112112111211121111213223222322222223222221222222212222122122122122121212121212121211211211211211211112111211111211111111121112222222222221222122122121212121212112121121112111211111211111111111111222221222122122121212112112112111211111222222222212212121212112111211122222221221212121112111112221221212112113122212111222212111111112111111111110101"],
        B3: [148, "5655655655555555655565776776767777777777777787776777776776767767776776767667666676767676767676667667667666666666666676666666566665666665665656566565656565656565565665656657565665665566565556556555589aaaa9a9999999a9a999998998989888888878878787778777677776767766676666666666565665656556555565555465455554545465455554554545454545445444454444444444444344443443443434434334343343343333433333343333433334333333333423333333333233332332333233233323323323232323232323232232322232232232223222233454444544444434444434344343434343343343333433333333333333333233333233333333333333323333323323332323323232323232322322322322322223222222332333323323323323323232323232323223232232223232323232323232232322322322322232223222122222212221222122212212221221212212212121221212121212121212121121212112121121121211211121121121112111211121112111112111121111121111111211111111112111111111111111112222223222222222222222222222221222221222212212221221221212212121221212121121212121121211211211211211211123232322322322223222222222222222222212222122212212212122121212121212112121121211211121112111211112111111212322222222222221222212212212212121212121121121121121112111121111111121122222222212221221212121212112112111211222232222122212212121212112111213222222212212121211211112222212212112122222212112222122111211021211111111111010"],
        B4: [178, "354555454545445455455666767676667676767667767776776776676766667666675766666666667667666666666666667666666666566656756666666566566656656656656656566566566666665666656659acabbabaab9aaa9aa9999a8999899999989989898888888878878787777868677776767766676666666666665665656565565555655555554555545455464555545545545454544544544445444444444444434444344434344343434343343343343334333343334333433333433333333333333333332333323333233332332332332332323233232322323232234454554545445444544444444444344434434434343433433433334333333343333333333233333343333333333333332333323332332332332323232323232232322322333333233333323333233323323233232323323232232322323223323232332323223232322323223223222222222122222221222212222122212221221221221221212212122121212121221121212121212112121121211211212112111211211211121121111211121111211111211112111111121111111121111322222232222322222322222222222222221222222122221222122212212212212122121212212121212112121211212112112123233232322323223222322222322222222222122222212222122122122121221212121212121211211212112111211211112111123222322222222222222221222212212212121212121212112121112112111121111211132222222222212221221212121212112121112132322222222221222121212121121123222231222212212121121112222222212121123222212121222222112111112112110211111101"],
        B5: [208, "254445444444444544756566566656667666666766766676666666666666666666566666566565666666756666665665666666656665665666575666566566656665756669ccbccbcbbcabbbabaaaaaaaa9a9a9999999989898898989989888897888878787877877777776776767767666676666666566656656556565565555555555555455455455545555455455454545454454445444453544444344444443444344343443434343343433433343343333433433343334333333343333333332333333332333332333233323332323323234555555554555454545454454445444444444443444344343443433434334334333343333343333333333333433333433333333333233333323323332332332323232323333333333333423333333332333323332332332323323232323232322323323233233232323232323223232232222222222222222212222222122222122212221222122122212212212122121221212121212212121121212121211212121121121211211211211121121112112111211112111121111211111211112223222232223223222322223222222222222222222222222122222122221222122122122122121221212121212121212121212123323323323232323223223223222223222222222222222122222122212221221212212121212211212121211211211211211211123223232222322222222222222122212221221212212121212112121121121112111211222322222222222212221221221212121211211232322322222222212221212121212122323222222212212212112112232222122121222232122211232222121111121211210211111110"],
        C0: [5, "6kiiihggglhhgihhhhhhghhhgggffeefefefdedeedeeeeddddcdcdccccccccbcbb7667666666666766656665665656556555556555555555555554555454545454545544545445444444454445444444444444445454545445545454554545555456555555555554555455455455444554544544444454444444444443444353443443434434343433443343343334333334333333432342342333333323333323332332332323323323365554555555556455555545454554544544454444444444444443443443434343434334343333433333342423423343333333423333333332333323332332323323232332323232323223232232232223223222223222223222222222222222222212222222212222122221222122122122212122121221212122121212121212121211212121121211211211211212233233232323232322323332332332323322323232322322322232222322222222322222221312222222122222122212221221221221212212121212212112211212121232232322322322232223222322222232222222222222222222222122121212121212121212121121211212112112112112112112111211121112111121111121111121111112111111111112111111111111111111111111111111111111011111111111011111111111111111011111111111110111111110111111221221221221212212121212121212112121121211211211211211121111211121111121111112111111111211111111111111112222222212221222122122121221212121121212112112112112111211112111112111111112111111111111111111110111111112212212212121212121121121121121111211111121111111111111111111101111111121212121212112112111211111121111111111122122122121121121112111111111122122121212111211111111111221211211111122121211111221211111111111111101111101010"],
        C1: [21, "bfeeedddeedddeeddeeedeeegfefeeeeeeeeddddccddddccdc8788787787777777767767776767767676766766666666656656656566565656556555565555545555555555455545455454554545545454545454545445454545545555655656565565655565555555645555554555455454545454544454454444445444444444443444353434434434434343434343343334334333433333433333333333333332566565655655565555555555555555555555455455454455444544535444444444434444343443434344334334334333343333333333433334333333333333333233333233323332332323233232332323232232322323223222322322223222222322222222222222222222222212222221222212221222212212221221212212212121221212121212121212121212333233323323332332323232323323333233233233232323232323223223222322232222232222222222222222222122222221222122212212221212212212122121212222222323232322323223222322322223222223222222222223123212222122121212212121212121212121211212121121121211211211211211121112111211121111211111211111211111111211111111112111111111111111111111111111111111011111111111012012011111111111111111111110111111222212212221221221212212121212121212121211212112121112112112111211121112111112111112111111112111111111122222222122222212221222122121221212121212121121211211211211121112111112111111211111111111111111111111111112221221221221212121212112112112111211121111112111111111111111111110111122212121212121211211121111211111111111221222122121212112111211111111122212212121211211111111112122121121111122122112111212211111111111111110111110110"],
        C2: [36, "1ccccbbbbccbbcccbccccbdccccfdddddcd8878787778778787878878778777777777777777677776776777676767667666666666667656666656565656565556565565556555555555555555654555554555555555555555555555555556555655655655665565556556545655554555555455455455445454544454454445444444444444444353444344434434433443434343343433433433567666766666566665656565565555555555555555555555554555455454454544544454444444444443444344434344343343434333433343333342433334333342433333333333332333332333233323233233233232323232323232323223223223222322223222232222222223131322213122222222222122222122221222122212212221221212212212122122333333333333233332333323323323233233323333323332323323233232322323223232223222322222322222222222222222222222122222122212221222122122121232223223222233223232322323223223222322223222232222222223222221221221212212122121212212121212121121212121121211211211211212111211211121112111211112111112111121111111211111111121111111111111111111111111111111111111111111102111111111111111111101111112122222212221222122122122122121212122121211212121211212112112112112111211211112111121111211111121111111122222222222222222122221222122122122121212121212112121121211121121112111121111211111111211111111111111111112222212221221212212121211212112112111211112111112111111111111111111111122122122121212112121112111211111112111122222122121212121121112111111122222122121121121111211111221212121111122212121121122121112011111211011111101101"],
        C3: [52, "5aaaaa9aaaaa9babaab7676767776776776788778777878778787777777777777777777777767777777767776776766766766676676676666666666666566656656665656655655655566565655656555565655655556555655555655665565656556565555655555555565556555555645645555455455545455445544544454454445435444444444443444443444344343678677777677676676666666666656656565565565555555555455556465455554555455454454544454444445444345344434443443443434343343433433334333342433343333433333333333333333333233332333233233323323233232323323223232322323222322322322222322223222222222313132221321222222222212222212222212212222122123334333343333333333333323333332333233233233324233333323323332332323232332232323222323222232223222222232222222222222212222222122221222212223232232232232223223232323232232322322322322232223222222322222222212221221221221221212122121212212121212112121212112121121211211211211211211121112111211121111211112111112111111121111111112111111111111111111111111111111111111111111111111111111111112222212222221222212221222122122121221212122121212121121212112121121121121121112111211121111211111211111122232222222222222222221222212212221212212121221211212121121211211211121112111121111121111111121111111111112222222122212212212122121211212112112111211121111121111111111111111111221222122121221211212112111211112111111222221222122121212112111211111212222212212121121112111111222122112111122221212111222121121110112111110111111010"],
        C4: [68, "8994555455555565655656666566657666666676766766766688777777777777777767767677677777776777677676676776676767667676667667666666666666667666665756665666665665656655665656655565665565656565656665665665566556556555555655555464555546555555554645555455455455445454544544544454444445444688788787877787777767767676766766666665666656565565655555556455555545555555555455455454545445454444544444444444434444344344343434343433433433343333433333433343333343333333333333233333323333232333233233233232332323232323223232232232232223222322223222222223222222222222222222212222222212223343434343343343333433333333333324233333323323332333333332423332333323323233232323232322323223223222322223222222223222222222212222222221232323322323232232232223223232323232323223232232223223222322222322222221222122212212212212212212122121212212121212121211212121121212112112112112112112112111211121112111121111211111211111211111111211111111111121111111111111111111111111111111111111112222222222221222222122221222122122212122122121212121221211212121211211212112112112111211121112111121111213222322222223222221222222212222122212212122121212211212121211212112112111211121111211111211111112111111112312222222212221221212212121212112112121112111211112111111121111111111122222122122121221121211211211121111121122222222212212121211211211112112222222122121121121111112221221212111122222121121221221121111021111111111110110"],
        C5: [95, "1555655555555555565565565665665666666566666667666667777777767767777776776767676677677676776767766767676767676676676767676676667666666666666666665666656666565665665665665666657566665756656565656556556556555555555555455545555454554645554555455455445544799898988889788887878778777777767767676766766666665666656565655655556555554645554555554645555455454545454454454444544444444434444344443434344343433434334333433334333333433433334333333333333333323333332333233323323332323323233232323232322323223223223223222232223222223222222222222222222223444434434434343433434333433333334333233333333333233332332433333332333333233323323233232332322323232232232232223222232222222223222222222223323233232323232322323223222322323323223232323223232232223223222322222222212222122212221222122122121221221212212121212121212121212112121211212112112112121112112112111211121111211121111211111211111121111111121111111111111211111111111111111111111112222222222222222222222122222122212221221221221221212212121212121212121121211212112112112111211211121111213223223222232222222222222222122222122122212212122121212121212112121121121121121112111121111211111112111122222222221222221221221221212121212121121211121121111211111211111111111222221222212212122121121211211211112111222222222212221212121121121112113222221221212121121111211222212211211212222212112122221121111111121101121011101"],
        H1: [73, "6999898888787878888b9989999989999a999a899999999998989888887887878788878787777777778787777776776767777776776776676766667666666676676667657566665656656665566556565555655655556465555546555555545555555555555556556555655555555555555555555654654645555455455455445454544454454444689788887877877778677776766676675757656656656556556555555555545554554545455545554545445454444544444444444434444344344343434343334334334333333424242342333333333333333333233333323332332332323323232323232323232322323223222322322232222322222222232222222222222212222222221222212221222212221222433343333343333333323333323323323323323232332322323323332332332323233223232322322322322232222232222222222222222222221222222122212222122222323223222322232222322222232322322322322322232222322222222322222222222222121221212212121212121212121212121121211212112112112112112112111211121111211121111121111121111112111111111211111111111111111111111111111111111111111110111111111101111111111112122222221222122212221221221212212121212122112121212112121121121121121112111211121111211111211111121111122222222222222222212222122122122122121212121212121211211211211211121112111121111112111111111111111111111122122221222122121212121212121121121112111211111211111111111111111111111122122122121212112112112111121111111111222221221221212112112111112111112222212121211211112111111221212112111122122121111221212111111012111101111110101"],
        H2: [103, "3777777676766667767676676a888888798888878888888887888788787787777877777677677676677877767777676776776776767667767676766766766666666666666666566656566556656655655655565655655556556555556565565566566556555655655555564555555455545555555464555455799999998989888888887887877778776777767676676666666666566565656555655555645555554545545554555545455454454544454444454435344444434443443434343434343343334333343333333424233433333334242342333333323333233233323323233232332323232323232232322322322322232222322222322222222223132221321222222223344344343434334334333433333333333332423332333323332323323233333323333233233233232323232323223232223223222322222322222222222222222222212232332323232322322323223222322232222332232322323223222322232223222223222222222221221222121221221212212121221212121212121121212121121121211211211211211211121112111211121111211112111112111111121111111112111111111111111111111111111111111111111111111111222222222222222122222122212221221221221212212121212212112121212112121121121121121112112111121112111112122223222222322222222122222221222122122122122121212121212112121121121121121112111211111211111112111111111122222212222212212212212121212121211211211211121112111111121111111111111122222122122121212121121121121111211111222222212221212121211211211111122222221221211211211112111222121212111122222121112122212111111111211101111111010"],
        H3: [133, "1665666565656555666565656666877777778778778787878777777777677676767777776776776677677767676767676767766767666766666667666766666666566657566656656656565665656556565655656655666566575656656556655655565465555555555579a99a8a9aa9999999998988988888887878877787777767777676676766666666665665656565655655555555555545455545555545545545545445454454444544444444444434443443443443434343433433433343333343333333433334333333333333333333333233332332333233233233233232323232323232322323223222322322232222322223222223444445434444434434343434343343343333433333333333333233333323332332343332333333332332333233233232323232322323223223222322223222222322222233233233233232323323232232323223223222322323232323232232322322322322232222322222222212222122212212221221212212212122121212212121212121121212121121211212112112112112111211211121112111211121111121111211111121111111121111111111112111111111111111111111232222222222222222222222122222212221222122122122122121212212121212121121212112121121121121121121112111213232232232222232222222222222212222212221222121221221212121212121211212112112111211211112111121111112111122222222222222122221221221212122112121211211211211211112111111211111111222221222212212212121212121121112111211222222222212221212121211211211122222222212212121121111121222221212112113221221121222212111111112111111111111101"],
        H4: [164, "45555555545545555555455555867676767776777687686777677777676767676676766667666666776767667666676567667666766666575666666666666665666656665665656656656656656665666666566656656655665658abaab9b9aa9a9a9999989a9999999898988988888878878787778777767777676766766766666665666566565565655556465555545555454555545555455455454545454445444454444444444443444434443443434343434334343334334333333433343333433334243333333333333233333323332332333323233323233232323322323232322323223223224454544544445444444444344443434434343434333433433333343333333333333242333243333333333333333233332333233233232323232323232232322322322223233333233332333233233233232323232323232322323222323323232323232322323223232223223222222222212222212222122212221222122122122121221212212121212212121211212121212112121121211211211211211211121121112111211121111211111211111211111121111111112111111111112222223222232222222222222222222222221222212222122212212212212212121221212121212121211212112121121121121123232323232232232222322222222222222222122222122212212212212121221212112121211212112112112111211112111121122223222222222222221222122212212122121212112121121121112111211112111111222222222222122212122121212112121121112132223222212222122121212112112122223222122212121211211121222222122112122222221211222222112111111211111112101101"],
        H5: [194, "25454454454454445545454766666666667676676767767676676666666667666667666665756656676666676666657566666666666575666566666665666656665666566657566666756759bcbcbbbabbabaaaab9a9aa999a99989989898a899898988888888887878787777877767777676766766766666666656656565665565556555555555555455455455554555455545454544545445444454444444444444434444343443443434343434334334334333433334333433433334333333333333333333333233332333323332333233233232332323233233555545554545454454454444444444444434443443434343434333433433333433333333342333333343333333433333324233333233323332332332323232323232322333333333333333323333323332332332323323232323232323223232332323233232323232322323223223222222222212222222212222212222122212221221221222121221221212212121212121212121212121212112121121211211211211211211211121121112111211112111121111211111211111112111322223222232223222232222222222222222222222221222221222122212221221221212212122121212121212121211212112123323323232323223223223222232222222222222222122222122212212221212212121212121212121121211211211211121112122232232222232222222122222122212212212122121211212121121121112111211111223222222222222122212212121212121211211232232222222222212212212121121123232222222212212121121121322222122121123222221212222222112111112211111121110110"]
      } }
    },
    // END GENERATED QSTGE TARIFFS
    D: "0123456789abcdefghijklmnopqrstuvwxyz", MAX_FA: 1000000, SOCIAL_YEAR: 2026,
    CMP: ["A0", "B0", "B1", "B2", "B3", "C0", "C1", "C2", "H1", "H2"],
    tables: {},
    table: function (y) {
      var E = QstGE;
      if (E.tables[y]) return E.tables[y];
      var src = E.T[y];
      if (!src) return null;
      var grid = [0], rates = {};
      src.g.split(",").forEach(function (p) {
        var a = p.split("*"), s = Number(a[0]), n = Number(a[1]);
        for (var i = 0; i < n; i++) grid.push(grid[grid.length - 1] + s);
      });
      Object.keys(src.r).forEach(function (code) {
        var k = src.r[code][0], ch = src.r[code][1], r = [], acc = 0, i;
        for (i = 0; i < k; i++) r.push(0);
        for (i = 0; i < ch.length; i++) { acc += E.D.indexOf(ch.charAt(i)); r.push(acc); }
        rates[code] = r;
      });
      E.tables[y] = { grid: grid, rates: rates };
      return E.tables[y];
    },
    index: function (y, annual) {
      var g = QstGE.table(y).grid, lo = 0, hi = g.length - 1;
      while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (12 * g[mid] <= annual) lo = mid; else hi = mid - 1; }
      return lo;
    },
    rate: function (y, code, annual) { return QstGE.table(y).rates[code][QstGE.index(y, annual)]; },
    code: function (sit, kids) {
      if (sit === "A") return kids ? null : "A0";
      if (sit === "H" && kids < 1) return null;
      return sit + Math.min(kids, 5);
    },
    // o: {annual (centimes a year), payments (12 or 13), code, year, fa (family allowances, centimes a month), age,
    // retired, nbu (thousandths of a percent), bvg (centimes a month or null)}
    compute: function (o) {
      var E = QstGE, S = SalaryCH, n = o.payments;
      if (!(o.annual >= S.MIN_Y)) return { error: "min" };
      if (o.annual > S.MAX_Y) return { error: "max" };
      if (!(o.fa >= 0 && o.fa <= E.MAX_FA && o.fa === Math.floor(o.fa))) return { error: "fa" };
      var tb = E.table(o.year);
      if (!tb || !tb.rates[o.code]) return { error: "tariff" };
      var gross = S.rhu(o.annual, n), baseYear = o.annual + 12 * o.fa, i = E.index(o.year, baseYear), bp = tb.rates[o.code][i];
      var nxt = i + 1 < tb.grid.length ? tb.grid[i + 1] : null;
      var r = { year: o.year, code: o.code, annual: o.annual, payments: n, gross: gross, fa: o.fa, baseYear: baseYear,
                baseMonth: gross + o.fa, rate: bp, index: i, mFrom: tb.grid[i], mTo: nxt === null ? null : nxt - 5,
                aFrom: 12 * tb.grid[i], aTo: nxt === null ? null : 12 * nxt - 100,
                taxMonth: S.rhu((gross + o.fa) * bp, 10000), tax13: n === 13 ? S.rhu(gross * bp, 10000) : 0,
                taxYear: S.rhu(baseYear * bp, 10000), social: null };
      if (o.year === E.SOCIAL_YEAR) {
        var s = S.compute({ annual: o.annual, payments: n, age: o.age, retired: o.retired, nbu: o.nbu, bvg: o.bvg });
        if (s.error) return { error: s.error };
        r.social = s;
        r.netMonth = gross + o.fa - s.total - r.taxMonth;
        r.net13 = n === 13 ? gross - s.total - r.tax13 : 0;
        r.netYear = baseYear - s.annualTotal - r.taxYear;
      }
      return r;
    },
    render: function () {
      var E = QstGE, out = $("#result");
      var gross = val("qg-gross");
      if (!isFinite(gross) || gross <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(gross * 100);
      if (Math.abs(gross * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("qg_err_min")) + "</p>"; return; }
      var fs = $("#qg-fa").value.trim(), fv = fs === "" ? 0 : val("qg-fa"), fc = Math.round(fv * 100);
      if (!isFinite(fv) || fv < 0 || Math.abs(fv * 100 - fc) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("qg_err_fa")) + "</p>"; return; }
      var nv = $("#qg-nbu").value.trim() === "" ? 0 : val("qg-nbu"), nm = Math.round(nv * 1000);
      if (!isFinite(nv) || Math.abs(nv * 1000 - nm) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("sw_err_nbu")) + "</p>"; return; }
      var bs = $("#qg-bvg").value.trim(), bv = bs === "" ? null : val("qg-bvg"), bc = bv === null ? null : Math.round(bv * 100);
      if (bv !== null && (!isFinite(bv) || Math.abs(bv * 100 - bc) > 1e-6)) { out.innerHTML = "<p class='hint'>" + esc(t("sw_err_bvg")) + "</p>"; return; }
      var n = Number($("#qg-payments").value), sit = $("#qg-sit").value, kids = Number($("#qg-kids").value), year = Number($("#qg-year").value);
      var code = E.code(sit, kids);
      if (!code) { out.innerHTML = "<p class='hint'>" + esc(t(sit === "A" ? "qg_err_a" : "qg_err_h")) + "</p>"; return; }
      var grp = SalaryCH.GROUPS[$("#qg-age").value] || SalaryCH.GROUPS["35-44"];
      var o = { annual: cents * n, payments: n, code: code, year: year, fa: fc, age: grp[0], retired: grp[1], nbu: nm, bvg: bc };
      var r = E.compute(o);
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t(r.error === "nbu" || r.error === "bvg" ? "sw_err_" + r.error : "qg_err_" + r.error)) + "</p>"; return; }
      var CHF = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "CHF" });
      var g = function (c) { return CHF.format(c / 100); };
      var pc = function (bp) { return fmt(bp / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var pm = function (m) { return fmt(m / 1000, m % 1000 === 0 ? 0 : (m % 100 === 0 ? 1 : (m % 10 === 0 ? 2 : 3))) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var row = function (cells, th) { var tag = th ? "th" : "td"; return "<tr>" + cells.map(function (c) { return "<" + tag + ">" + c + "</" + tag + ">"; }).join("") + "</tr>"; };
      var h = "<div class='big'><span>" + esc(t("qg_big")) + "</span><strong>" + g(r.taxMonth) + "</strong></div>";
      h += "<p class='small'>" + esc(t("qg_rate_line", { r: pc(r.rate), c: code, y: String(year), a: g(r.taxYear), i: g(r.baseYear) })) + "</p>";
      h += kv(t("qg_gross_l"), g(r.gross));
      if (r.fa) h += kv(t("qg_fa_l"), g(r.fa));
      h += kv(t("qg_tax_l", { r: pc(r.rate) }), "− " + g(r.taxMonth));
      if (r.social) {
        var L = r.social.lines;
        h += kv(t("sw_ahv_l"), "− " + g(L.ahv));
        h += kv(t("sw_alv_l"), "− " + g(L.alv));
        h += kv(t("sw_nbu_l", { r: pm(nm) }), "− " + g(L.nbu));
        h += kv(t(r.social.given ? "sw_bvg_given_l" : "sw_bvg_l"), "− " + g(L.bvg));
        h += kv(t("qg_net_l"), g(r.netMonth), "total");
        h += chart([{ l: t("ch_net"), v: r.netMonth }, { l: t("qg_ch_tax"), v: r.taxMonth }, { l: t("sw_ch_social"), v: L.ahv + L.alv + L.nbu }, { l: t("sw_ch_bvg"), v: L.bvg }]);
        h += "<p class='small'>" + esc(t("qg_year_line", { n: g(r.netYear), x: g(r.taxYear), s: g(r.social.annualTotal) })) + "</p>";
        if (n === 13) h += "<p class='small'>" + esc(t("qg_13_line", { g: g(r.gross), x: g(r.tax13), n: g(r.net13) })) + "</p>";
      } else if (n === 13) {
        h += "<p class='small'>" + esc(t("qg_13_line_tax", { g: g(r.gross), x: g(r.tax13) })) + "</p>";
      }
      h += "<h3>" + esc(t("qg_line_h", { c: code, y: String(year) })) + "</h3><div class='table-wrap'><table class='data' id='qg-line'><thead>" + row([esc(t("qg_c_month")), esc(t("qg_c_year")), esc(t("qg_c_rate"))], true) + "</thead><tbody>";
      h += row([g(r.mFrom) + " – " + (r.mTo === null ? "…" : g(r.mTo)), g(r.aFrom) + " – " + (r.aTo === null ? "…" : g(r.aTo)), pc(r.rate)]);
      h += "</tbody></table></div>";
      h += "<h3>" + esc(t("qg_cmp_h")) + "</h3><div class='table-wrap'><table class='data' id='qg-cmp'><thead>" + row([esc(t("qg_c_sit")), esc(t("qg_c_rate")), esc(t("qg_c_tax"))].concat(r.social ? [esc(t("qg_c_net"))] : []), true) + "</thead><tbody>";
      E.CMP.forEach(function (c) {
        var bp = E.rate(year, c, r.baseYear), tx = SalaryCH.rhu(r.baseMonth * bp, 10000);
        var cells = [esc(c + " · " + t("qg_cmp_" + c)), pc(bp), g(tx)];
        if (r.social) cells.push(g(r.baseMonth - r.social.total - tx));
        h += c === code ? row(cells.map(function (x) { return "<b>" + x + "</b>"; })) : row(cells);
      });
      h += "</tbody></table></div>";
      var notes = [t("qg_note_annual")];
      if (r.fa) notes.push(t("qg_note_fa"));
      if (n === 13) notes.push(t("qg_note_13"));
      if (sit === "C") notes.push(t(year === 2026 ? "qg_note_c" : "qg_note_c27"));
      if (kids > 5) notes.push(t("qg_note_kids"));
      notes.push(t("qg_note_cross"));
      if (r.social) notes.push(t(nm === SalaryCH.NBU_DEF ? "qg_note_social_def" : "qg_note_social"));
      else notes.push(t("qg_note_2027"));
      notes.push(t("qg_note_round"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French paid leave (congés payés)
  // Same rules as the congesfr engine of the CalcPronto AI tools (code du travail art. L3141-3 to L3141-24, law of
  // 22 April 2024). Days in half-days; amounts in cents, the reference pay in fifths of a cent (80 % of a salary),
  // each indemnity rounded half up to the cent once.
  var Conges = {
    MAX_SALARY: 100000000, MAX_REF: 1200000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    halfDays: function (work, sick) { return Math.min(5 * work + Math.min(4 * sick, 48), 60); },
    days: function (work, sick) { return Math.ceil(Conges.halfDays(work, sick || 0) / 2); },
    // o: {worked, sick, at (whole months), salary, ref (cents or null), leave (whole days or null = all the days
    // acquired, counted in jours ouvrables), unit ('ouvres' or 'ouvrables'), md100 (days of the month x 100 or null)}
    compute: function (o) {
      var C = Conges, work = o.worked + o.at, counted = work + o.sick;
      if (counted > 12 || counted < 1) return { error: "months" };
      var x2 = C.halfDays(work, o.sick), days = Math.ceil(x2 / 2);
      var r = { x2: x2, days: days, fromWork: 5 * work / 2, fromSick: Math.min(4 * o.sick, 48) / 2, without: C.days(work, 0),
                gap: 12 - counted, work: work, sick: o.sick, at: o.at };
      if (o.salary === null && o.ref === null) return r;
      var r5 = o.ref !== null ? 5 * o.ref : o.salary * (5 * work + 4 * o.sick);
      var unit = o.leave === null ? "ouvrables" : o.unit, leave = o.leave === null ? days : o.leave;
      var leave5 = leave * (unit === "ouvres" ? 6 : 5);
      if (leave5 > 5 * days) return { error: "leave", days: days };
      r.ref = C.rdiv(r5, 5); r.refEst = o.ref === null; r.unit = unit; r.leave = leave; r.all = o.leave === null;
      r.tenthFull = C.rdiv(r5, 50); r.tenth = C.rdiv(r5 * leave5, 250 * days);
      r.avg = o.md100 === null; r.md100 = o.md100; r.maint = null;
      if (o.salary !== null) {
        if (r.avg) r.maint = unit === "ouvres" ? C.rdiv(o.salary * leave * 12, 260) : C.rdiv(o.salary * leave * 100, 2600);
        else r.maint = C.rdiv(o.salary * leave * 100, o.md100);
      }
      r.due = r.maint === null ? r.tenth : Math.max(r.tenth, r.maint);
      r.rule = r.maint === null ? "one_tenth" : (r.tenth === r.maint ? "equal" : (r.tenth > r.maint ? "one_tenth" : "salary_maintenance"));
      r.perDay = C.rdiv(r.due, leave);
      return r;
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) && v > 0 ? v : NaN;
    },
    weeks: function (d) {
      var w = Math.floor(d / 6), e = d % 6, ws = w === 1 ? t("cg_w1") : t("cg_w", { w: w });
      if (!e) return ws;
      if (!w) return t("cg_d", { e: e });
      return t(e === 1 ? "cg_wd1" : "cg_wd", { w: ws, e: e });
    },
    render: function () {
      var C = Conges, out = $("#result");
      var worked = +$("#cg-worked").value, sick = +$("#cg-sick").value, at = +$("#cg-at").value, unit = $("#cg-unit").value;
      var salary = C.opt("cg-salary"), ref = C.opt("cg-ref"), leave = C.opt("cg-leave"), md = C.opt("cg-month");
      if ([salary, ref, leave, md].some(function (x) { return x !== null && isNaN(x); }) || (salary === null && ref === null)) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      if ((salary !== null && Math.round(salary * 100) > C.MAX_SALARY) || (ref !== null && Math.round(ref * 100) > C.MAX_REF) ||
          (leave !== null && (leave !== Math.floor(leave) || leave > 366)) || (md !== null && (md > 31 || Math.abs(md * 100 - Math.round(md * 100)) > 1e-6))) {
        out.innerHTML = "<p class='hint'>" + esc(t("cg_max")) + "</p>"; return;
      }
      var r = C.compute({ worked: worked, sick: sick, at: at, salary: salary === null ? null : Math.round(salary * 100),
                          ref: ref === null ? null : Math.round(ref * 100), leave: leave, unit: unit, md100: md === null ? null : Math.round(md * 100) });
      if (r.error === "months") { out.innerHTML = "<p class='hint'>" + esc(t("cg_err_months")) + "</p>"; return; }
      if (r.error === "leave") { out.innerHTML = "<p class='hint'>" + esc(t("cg_err_leave", { d: r.days, o: fmt(r.days * 5 / 6, 2) })) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var dd = function (x) { return t("cg_days_unit", { x: fmt(x, x % 1 ? 1 : 0) }); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("cg_big") + "</span><strong>" + e(r.due) + "</strong></div>";
      h += "<p class='small'>" + esc(t(r.maint === null ? "cg_rule_tenth_only" : "cg_rule_" + r.rule)) + "</p>";
      h += kv(t("cg_days"), esc(t("cg_days_val", { d: r.days }) + (r.days >= 6 ? " (" + C.weeks(r.days) + ")" : "")));
      if (r.work) h += kv(t("cg_from_work", { m: r.work }), esc(dd(r.fromWork)));
      if (r.sick) h += kv(t("cg_from_sick", { m: r.sick }), esc(dd(r.fromSick)));
      if (r.x2 % 2 && r.work && r.sick) h += kv(t("cg_exact"), esc(dd(r.x2 / 2)));
      h += kv(t("cg_ref_line") + (r.refEst ? " (" + t("cg_ref_est") + ")" : ""), e(r.ref));
      h += kv(t("cg_leave_line"), esc(r.all ? t("cg_leave_all", { d: r.days }) : t("cg_leave_" + r.unit, { n: r.leave })));
      h += kv(t("cg_tenth_line"), e(r.tenth));
      if (r.maint !== null) h += kv(t("cg_maint_line"), e(r.maint));
      h += kv(t("cg_due"), e(r.due), "total");
      h += kv(t("cg_per_day"), e(r.perDay));
      var notes = [];
      if (r.x2 % 2) notes.push(t("cg_note_round", { x: fmt(r.x2 / 2, 1), d: r.days }));
      if (r.sick) notes.push(t("cg_note_sick", { d: r.without }));
      if (r.at) notes.push(t("cg_note_at"));
      if (r.gap) notes.push(t("cg_note_gap", { n: r.gap }));
      if (r.maint !== null) {
        if (r.avg) notes.push(t(r.unit === "ouvres" ? "cg_note_avg_ouvres" : "cg_note_avg_ouvrables"));
        else {
          notes.push(t("cg_note_month", { md: fmt(r.md100 / 100, r.md100 % 100 ? 2 : 0) }));
          if (r.leave * 100 > r.md100) notes.push(t("cg_note_long"));
        }
      }
      if (r.refEst) notes.push(t("cg_note_ref"));
      notes.push(t("cg_note_end"));
      notes.push(t("cg_note_units"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French daily allowances (indemnités journalières)
  // Same rules as the ijfr engine of the CalcPronto AI tools (code de la sécurité sociale art. R323-1, R323-4, R331-5,
  // R331-5-1; code du travail art. D1226-1 to D1226-5): sick leave = last 3 pays (each within 1.4 Smic) / 91.25 x 50 %;
  // maternity and paternity = last 3 pays (each within the PMSS) / 91.25 x 0.79, at least 11.12 €; supplementary birth
  // leave = the maternity allowance x 0.7, then x 0.6; CSG + CRDS = 6.7 %. Integer cents, each amount rounded half up once.
  var IJ = {
    MAX_SALARY: 100000000, FIRST: "2026-01-01", LAST: "2027-01-31", CSN_FROM: "2026-07-01", MIN: 1112,
    SMIC: [["2024-11-01", 1188], ["2026-01-01", 1202], ["2026-06-01", 1231], ["2026-12-01", 1251]],
    PMSS: { 2025: 392500, 2026: 400500 },
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    iso: function (dt) { return dt.toISOString().slice(0, 10); },
    ref: function (start) { return IJ.iso(new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, 0))); },
    smicOn: function (d) { var v = null; IJ.SMIC.forEach(function (x) { if (d >= x[0]) v = x[1]; }); return v; },
    smicMonthly: function (h) { return IJ.rdiv(h * 1820, 12); },
    sickCeiling: function (start) { return IJ.rdiv(14 * IJ.smicMonthly(IJ.smicOn(IJ.ref(start))), 10); },
    pmss: function (start) { return IJ.PMSS[+IJ.ref(start).slice(0, 4)]; },
    empDays: function (sen) { return sen < 12 ? 0 : Math.min(90, 30 + 10 * Math.floor((sen - 12) / 60)); },
    weeks: function (children, births) {
      if (births >= 3) return [24, 22];
      if (births === 2) return [12, 22];
      return children >= 2 ? [8, 18] : [6, 10];
    },
    contrib: function (g) { return IJ.rdiv(g * 67, 1000); },
    addMonths: function (start, k) {
      var y = +start.slice(0, 4), m = +start.slice(5, 7) - 1 + k, d = +start.slice(8, 10);
      var yy = y + Math.floor(m / 12), mm = m % 12, last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
      return IJ.iso(new Date(Date.UTC(yy, mm, Math.min(d, last))));
    },
    days: function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); },
    birth: function (sal, start, coef, withMin) {
      var c = IJ.pmss(start), taken = sal.map(function (s) { return Math.min(s, c); });
      var tot = taken.reduce(function (a, b) { return a + b; }, 0);
      var g = IJ.rdiv(tot * 4 * 79 * coef, 365 * 100 * 100), floored = withMin && g < IJ.MIN;
      return { ceiling: c, taken: taken, base: IJ.rdiv(tot * 4, 365), gross: floored ? IJ.MIN : g, floored: floored,
               max: IJ.rdiv(3 * c * 4 * 79 * coef, 365 * 100 * 100), capped: sal.some(function (s) { return s > c; }) };
    },
    // o: {type ('sick' | 'maternity' | 'paternity' | 'birth_supplement'), sal: [3 salaries in cents], start
    // ('YYYY-MM-DD'), days, wait (bool), sen (seniority in months), children, births, months}
    compute: function (o) {
      if (o.start < IJ.FIRST || o.start > IJ.LAST) return { error: "date" };
      if (o.type === "birth_supplement" && o.start < IJ.CSN_FROM) return { error: "csn" };
      var r = { type: o.type }, cur = o.sal[2];
      if (o.type === "sick") {
        var c = IJ.sickCeiling(o.start), taken = o.sal.map(function (s) { return Math.min(s, c); });
        var tot = taken.reduce(function (a, b) { return a + b; }, 0), g = IJ.rdiv(tot * 2, 365), k = IJ.contrib(g);
        var wait = o.wait ? 3 : 0, paid = Math.max(0, o.days - wait);
        r.ceiling = c; r.taken = taken; r.capped = o.sal.some(function (s) { return s > c; });
        r.base = IJ.rdiv(tot * 4, 365); r.gross = g; r.contrib = k; r.net = g - k; r.max = IJ.rdiv(3 * c * 2, 365);
        r.wait = wait; r.paid = paid; r.totGross = g * paid; r.totContrib = k * paid; r.totNet = (g - k) * paid;
        var d = IJ.empDays(o.sen), g90 = IJ.rdiv(cur * 108, 3650), g66 = IJ.rdiv(cur * 8, 365);
        var c90 = Math.max(0, g90 - g), c66 = Math.max(0, g66 - g);
        var d90 = Math.min(Math.max(0, o.days - 7), d), d66 = Math.min(Math.max(0, o.days - 7 - d), d);
        r.emp = { d: d, g90: g90, g66: g66, c90: c90, c66: c66, d90: d90, d66: d66, total: c90 * d90 + c66 * d66 };
        r.salaryDays = IJ.rdiv(cur * 12 * o.days, 365);
        r.received = r.totGross + r.emp.total;
        r.loss = Math.max(0, r.salaryDays - r.received);
        return r;
      }
      if (o.type === "birth_supplement") {
        var periods = [], from = o.start, tg = 0, tn = 0;
        for (var i = 0; i < o.months; i++) {
          var to = IJ.addMonths(o.start, i + 1), n = IJ.days(from, to), b = IJ.birth(o.sal, o.start, [70, 60][i], false);
          var kk = IJ.contrib(b.gross);
          periods.push({ from: from, days: n, gross: b.gross, contrib: kk, net: b.gross - kk, totGross: b.gross * n,
                         totNet: (b.gross - kk) * n, max: b.max });
          tg += b.gross * n; tn += (b.gross - kk) * n; from = to;
        }
        var b1 = IJ.birth(o.sal, o.start, 70, false);
        r.ceiling = b1.ceiling; r.taken = b1.taken; r.capped = b1.capped; r.base = b1.base; r.periods = periods;
        r.gross = periods[0].gross; r.totGross = tg; r.totNet = tn; r.totContrib = tg - tn;
        r.days = periods.reduce(function (a, p) { return a + p.days; }, 0);
        return r;
      }
      var a = IJ.birth(o.sal, o.start, 100, true), kc = IJ.contrib(a.gross), ndays, w = null;
      if (o.type === "maternity") { w = IJ.weeks(o.children, o.births); ndays = 7 * (w[0] + w[1]); }
      else ndays = o.births >= 2 ? 32 : 25;
      r.ceiling = a.ceiling; r.taken = a.taken; r.capped = a.capped; r.base = a.base; r.gross = a.gross; r.contrib = kc;
      r.net = a.gross - kc; r.max = a.max; r.floored = a.floored; r.days = ndays; r.weeks = w;
      r.totGross = a.gross * ndays; r.totContrib = kc * ndays; r.totNet = (a.gross - kc) * ndays;
      return r;
    },
    render: function () {
      var out = $("#result"), type = $("#ij-type").value;
      $all(".ij-f").forEach(function (el) { el.hidden = el.getAttribute("data-show").split(" ").indexOf(type) < 0; });
      var salary = num($("#ij-salary").value), days = num($("#ij-days").value);
      if (!isFinite(salary) || salary <= 0 || (type === "sick" && !isFinite(days))) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var cents = Math.round(salary * 100);
      if (cents > IJ.MAX_SALARY || (type === "sick" && (days < 1 || days > 360 || days !== Math.floor(days)))) {
        out.innerHTML = "<p class='hint'>" + esc(t("ij_max")) + "</p>"; return;
      }
      var start = $("#ij-start").value + "-01";
      var r = IJ.compute({ type: type, sal: [cents, cents, cents], start: start, days: days, wait: $("#ij-wait").value === "yes",
                           sen: 12 * +$("#ij-seniority").value, children: +$("#ij-children").value, births: +$("#ij-births").value,
                           months: +$("#ij-months").value });
      if (r.error === "csn") { out.innerHTML = "<p class='hint'>" + esc(t("ij_err_csn")) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("ij_big") + "</span><strong>" + e(r.gross) + "</strong></div>", notes = [];
      if (type === "maternity") h += kv(t("ij_duration"), esc(t("ij_weeks_val", { w: r.weeks[0] + r.weeks[1], d: r.days })));
      if (type === "paternity") h += kv(t("ij_duration"), esc(t("ij_days_val", { d: r.days })));
      h += kv(t("ij_taken"), r.capped ? esc(t("ij_capped", { s: e(r.ceiling) })) : e(r.taken[2]));
      h += kv(t("ij_base"), e(r.base));
      if (type === "birth_supplement") {
        r.periods.forEach(function (p, i) { h += kv(t(i ? "ij_month2" : "ij_month1", { d: p.days }), esc(t("ij_per_day", { a: e(p.gross) }))); });
        h += kv(t("ij_net") + " (1)", e(r.periods[0].net));
        if (r.periods.length > 1) h += kv(t("ij_net") + " (2)", e(r.periods[1].net));
      } else {
        h += kv(t("ij_gross"), e(r.gross)) + kv(t("ij_csg"), e(r.contrib)) + kv(t("ij_net"), e(r.net));
      }
      if (type === "sick") h += kv(t("ij_wait_days"), String(r.wait)) + kv(t("ij_paid_days"), String(r.paid));
      h += kv(t("ij_total_gross"), e(r.totGross)) + kv(t("ij_total_net"), e(r.totNet), "total");
      if (type === "sick") {
        if (r.emp.d) {
          h += kv(t("ij_emp_90", { d: r.emp.d90 }), e(r.emp.c90 * r.emp.d90));
          if (r.emp.d66) h += kv(t("ij_emp_66", { d: r.emp.d66 }), e(r.emp.c66 * r.emp.d66));
          h += kv(t("ij_emp_total"), e(r.emp.total)) + kv(t("ij_received"), e(r.received));
        }
        h += kv(t("ij_salary_days"), e(r.salaryDays)) + kv(t("ij_loss"), e(r.loss));
        h += chart([{ l: t("ij_ch_net"), v: r.totNet }, { l: t("ij_ch_csg"), v: r.totContrib }, { l: t("ij_ch_emp"), v: r.emp.total }, { l: t("ij_ch_loss"), v: r.loss }]);
        notes.push(t(r.wait ? "ij_note_wait" : "ij_note_nowait"));
        if (r.capped) notes.push(t("ij_note_cap_sick", { c: e(r.ceiling), m: e(r.max) }));
        if (start < "2027-01-01") { var nc = IJ.sickCeiling("2027-01-01"); notes.push(t("ij_note_next", { c: e(nc), m: e(IJ.rdiv(3 * nc * 2, 365)) })); }
        notes.push(r.emp.d ? t("ij_note_emp", { d: r.emp.d }) : t("ij_note_emp_none"));
        notes.push(t("ij_note_cond"));
      } else {
        h += chart([{ l: t("ij_ch_net"), v: r.totNet }, { l: t("ij_ch_csg"), v: r.totContrib }]);
        if (type === "maternity") notes.push(t("ij_note_mat", { pre: r.weeks[0], post: r.weeks[1] }));
        if (type === "paternity") notes.push(t("ij_note_pat", { d: r.days }));
        if (type === "birth_supplement") notes.push(t("ij_note_csn"));
        if (r.capped) notes.push(t("ij_note_cap_birth", { c: e(r.ceiling), m: e(type === "birth_supplement" ? r.periods[0].max : r.max) }));
        if (r.floored) notes.push(t("ij_note_min", { m: e(IJ.MIN) }));
      }
      notes.push(t("ij_note_round"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French home services and childcare tax credits
  // Same rules as the homeservicesfr engine of the CalcPronto AI tools (CGI art. 199 sexdecies and 200 quater B,
  // BOFiP BOI-IR-RICI-150-20 and BOI-IR-RICI-300, service-public.gouv.fr F12 and F8). Integer cents.
  // Home services: (other services + small DIY within 500 € + IT within 3 000 € + gardening within 5 000 € - aids)
  // within the ceiling (12 000 € + 1 500 € per child, member or ascendant over 65, 750 € per child in alternating
  // residence, at most 15 000 €; first year of a direct employment 15 000 € / 18 000 €; invalidity 20 000 €), x 50 %.
  // Childcare outside the home: (costs - aids) within 3 500 € per child (1 750 € alternating), x 50 %.
  var HomeServices = {
    RATE: 50, CEIL: 1200000, CAP: 1500000, FIRST: 1500000, FIRST_CAP: 1800000, DIS: 2000000, MAJ: 150000, MAJ_ALT: 75000,
    LIMITS: { garden: 500000, diy: 50000, it: 300000 }, CARE: 350000, CARE_ALT: 175000, ADV: 60, GLOBAL: 1000000, MAX: 1000000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    credit: function (c) { return HomeServices.rdiv(c * HomeServices.RATE, 100); },
    ceiling: function (o) {
      var H = HomeServices;
      if (o.dis) return { rule: "disability", base: H.DIS, maj: 0, cap: H.DIS, ceiling: H.DIS };
      var base = o.first ? H.FIRST : H.CEIL, cap = o.first ? H.FIRST_CAP : H.CAP;
      var maj = H.MAJ * (o.children + o.over65 + o.asc) + H.MAJ_ALT * o.alt;
      return { rule: o.first ? "first_year" : "general", base: base, maj: maj, cap: cap, ceiling: Math.min(base + maj, cap) };
    },
    // o: {year, home, garden, diy, it, aids (cents), children, alt, over65, asc (counts), first, dis (booleans),
    //     care: [{expenses, aids (cents), alternating}]}
    compute: function (o) {
      var H = HomeServices, ceil = H.ceiling(o);
      var declared = { home: o.home, garden: Math.min(o.garden, H.LIMITS.garden), diy: Math.min(o.diy, H.LIMITS.diy), it: Math.min(o.it, H.LIMITS.it) };
      var spent = o.home + o.garden + o.diy + o.it, dec = declared.home + declared.garden + declared.diy + declared.it;
      var net = Math.max(dec - o.aids, 0), retained = Math.min(net, ceil.ceiling), credit = H.credit(retained);
      var care = (o.care || []).map(function (k) {
        var c = k.alternating ? H.CARE_ALT : H.CARE, n = Math.max(k.expenses - k.aids, 0), r = Math.min(n, c), cr = H.credit(r);
        return { expenses: k.expenses, aids: k.aids, alternating: !!k.alternating, net: n, ceiling: c, retained: r, credit: cr, netCost: n - cr };
      });
      var careCredit = care.reduce(function (a, k) { return a + k.credit; }, 0), total = credit + careCredit, adv = H.rdiv(total * H.ADV, 100);
      return { year: o.year, ceil: ceil, declared: declared, spent: spent, dec: dec, aids: o.aids, net: net, retained: retained, credit: credit,
               maxCredit: H.credit(ceil.ceiling), room: ceil.ceiling - retained, netCost: Math.max(spent - o.aids, 0) - credit,
               care: care, careCredit: careCredit, total: total, advance: adv, balance: total - adv };
    },
    read: function () {
      var H = HomeServices, bad = false, big = false;
      var amt = function (id) {
        var el = document.getElementById(id), s = el ? String(el.value).trim() : "";
        if (s === "") return 0;
        var x = num(s);
        if (!isFinite(x) || x < 0) { bad = true; return 0; }
        var c = Math.round(x * 100);
        if (c > H.MAX) big = true;
        return c;
      };
      var cnt = function (id) { return +$("#" + id).value; }, chk = function (id) { return !!$("#" + id).checked; };
      var o = { year: +$("#hs-year").value, home: amt("hs-home"), garden: amt("hs-garden"), diy: amt("hs-diy"), it: amt("hs-it"), aids: amt("hs-aids"),
                children: cnt("hs-children"), alt: cnt("hs-alt"), over65: cnt("hs-over65"), asc: cnt("hs-asc"), first: chk("hs-first"), dis: chk("hs-dis"), care: [] };
      [1, 2, 3].forEach(function (i) {
        var e = amt("hs-cc" + i), a = amt("hs-ca" + i);
        if (e > 0 || a > 0) o.care.push({ n: i, expenses: e, aids: a, alternating: chk("hs-cl" + i) });
      });
      return { o: o, bad: bad, big: big };
    },
    render: function () {
      var H = HomeServices, out = $("#result"), rd = H.read(), o = rd.o;
      if (rd.bad) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (rd.big) { out.innerHTML = "<p class='hint'>" + esc(t("hs_max")) + "</p>"; return; }
      if (o.home + o.garden + o.diy + o.it === 0 && !o.care.some(function (k) { return k.expenses > 0; })) { out.innerHTML = "<p class='hint'>" + esc(t("hs_empty")) + "</p>"; return; }
      var r = H.compute(o);
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("hs_big") + "</span><strong>" + e(r.total) + "</strong></div>";
      if (r.spent > 0) h += kv(t("hs_home_credit"), e(r.credit));
      if (r.care.length) h += kv(t("hs_care_credit"), e(r.careCredit));
      h += kv(t("hs_adv", { y: r.year + 1 }), e(r.advance));
      h += kv(t("hs_bal", { y: r.year + 1 }), e(r.balance));
      var costAll = (r.spent > 0 ? r.netCost : 0) + r.care.reduce(function (a, k) { return a + k.netCost; }, 0);
      h += chart([{ l: t("hs_ch_credit"), v: r.total }, { l: t("hs_ch_cost"), v: costAll }]);
      if (r.spent > 0) {
        h += "<p class='small'><b>" + esc(t("hs_t_home")) + "</b></p><div class='table-wrap'><table class='data' id='hs-home-t'><tbody>";
        var row = function (k, v, strong) { h += "<tr><th>" + esc(t(k)) + "</th><td>" + (strong ? "<b>" + v + "</b>" : v) + "</td></tr>"; };
        row("hs_r_spent", e(r.spent));
        if (r.dec !== r.spent) row("hs_r_declared", e(r.dec));
        if (r.aids) row("hs_r_aids", "− " + e(r.aids));
        row("hs_r_ceiling", e(r.ceil.ceiling));
        row("hs_r_retained", e(r.retained));
        row("hs_r_credit", e(r.credit), true);
        row("hs_r_cost", e(r.netCost));
        row("hs_r_room", e(r.room));
        h += "</tbody></table></div>";
      }
      if (r.care.length) {
        h += "<p class='small'><b>" + esc(t("hs_t_care")) + "</b></p><div class='table-wrap'><table class='data' id='hs-care-t'><thead><tr><th>" + esc(t("hs_col_child")) +
             "</th><th>" + esc(t("hs_col_exp")) + "</th><th>" + esc(t("hs_col_aids")) + "</th><th>" + esc(t("hs_col_ret")) + "</th><th>" + esc(t("hs_col_credit")) + "</th></tr></thead><tbody>";
        r.care.forEach(function (k, i) {
          h += "<tr><th>" + esc(t(k.alternating ? "hs_child_alt" : "hs_child", { n: o.care[i].n })) + "</th><td>" + e(k.expenses) + "</td><td>" + e(k.aids) + "</td><td>" + e(k.retained) + "</td><td><b>" + e(k.credit) + "</b></td></tr>";
        });
        h += "</tbody></table></div>";
      }
      var notes = [], names = { garden: "hs_svc_garden", diy: "hs_svc_diy", it: "hs_svc_it" };
      if (r.spent > 0) {
        ["garden", "diy", "it"].forEach(function (k) { if (o[k] > H.LIMITS[k]) notes.push(t("hs_note_limit", { s: t(names[k]), p: e(o[k]), l: e(H.LIMITS[k]) })); });
        notes.push(t("hs_note_home", { d: e(r.dec), a: r.aids ? t("hs_note_aids", { a: e(r.aids), n: e(r.net) }) : "", c: e(r.ceil.ceiling), r: e(r.retained), k: e(r.credit) }));
        if (r.ceil.rule === "disability") notes.push(t("hs_note_dis"));
        else if (r.ceil.base + r.ceil.maj > r.ceil.cap) notes.push(t("hs_note_cap", { c: e(r.ceil.cap) }));
        if (o.first) notes.push(t("hs_note_first"));
        if (r.aids > r.dec) notes.push(t("hs_note_excess"));
      }
      if (r.care.length) notes.push(t("hs_note_care", { y: r.year, b: r.year - 6 }));
      if (r.total > H.GLOBAL) notes.push(t("hs_note_global"));
      notes.push(t("hs_note_pay", { d: r.year + 1 }));
      if (r.spent > 0) notes.push(t("hs_note_avance"));
      notes.push(t("hs_note_2027"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French rent revision (révision du loyer, IRL)
  // Same rules as the rentrevisionfr engine of the CalcPronto AI tools (loi du 6 juillet 1989 art. 17-1, 25-9, 25-16;
  // service-public.gouv.fr F1311): new rent = rent x IRL of the period / IRL of the same quarter a year earlier, rounded
  // half up to the cent. The indices (hundredths, Insee) come from the engine through CP.irl (build.py): no copy here.
  var Irl = {
    MAX: 10000000, REGIONS: ["metropole", "corse", "outre_mer"],
    rdiv: function (n, d) { return n < 0 ? -Irl.rdiv(-n, d) : Math.floor((2 * n + d) / (2 * d)); },
    T: function () { return (CP.irl && CP.irl.t) || { metropole: {}, corse: {}, outre_mer: {} }; },
    prev: function (p) { var y = +p.slice(0, 4), q = p.slice(5); return (y - 1) + "-" + q; },
    pair: function (region, p) {
      var t = Irl.T()[region], n = t[p], o = t[Irl.prev(p)];
      return (n && o) ? [n, o] : null;
    },
    rev: function (rent, n, o) { return Irl.rdiv(rent * n, o); },
    bp: function (n, o) { return Irl.rdiv((n - o) * 10000, o); },
    latest: function (q) {
      var best = null;
      Object.keys(Irl.T().metropole).forEach(function (p) { if (+p.slice(6) === q && (!best || p > best)) best = p; });
      return best;
    },
    // o: {rent (cents), period ('2026-Q3'), region, lease ('unfurnished' | 'furnished' | 'mobility'), dpe ('' or A-G), since (bool)}
    compute: function (o) {
      var I = Irl, pr = I.pair(o.region, o.period);
      if (!pr) return null;
      var y = +o.period.slice(0, 4), q = +o.period.slice(6), formula = I.rev(o.rent, pr[0], pr[1]);
      var blocked = [];
      if (o.lease === "mobility") blocked.push("mobility");
      if ((o.dpe === "F" || o.dpe === "G") && o.since) blocked.push("dpe");
      var allowed = !blocked.length, rent = allowed ? formula : o.rent;
      var byQuarter = [1, 2, 3, 4].map(function (k) {
        var p = I.latest(k), x = I.pair(o.region, p);
        return { q: k, y: +p.slice(0, 4), period: p, n: x[0], o: x[1], bp: I.bp(x[0], x[1]), rent: I.rev(o.rent, x[0], x[1]) };
      });
      var steps = [], cur = o.rent;
      for (var k = y - 4; k <= y; k++) {
        var x = I.pair(o.region, k + "-Q" + q);
        if (!x) { steps = []; break; }
        cur = I.rev(cur, x[0], x[1]);
        steps.push({ y: k, rent: cur });
      }
      var each = steps.length ? { start: y - 5, steps: steps, rent: cur, bp: I.rdiv((cur - o.rent) * 10000, o.rent) } : null;
      return { allowed: allowed, blocked: blocked, n: pr[0], o: pr[1], bp: I.bp(pr[0], pr[1]), formula: formula, rent: rent,
               inc: rent - o.rent, incYear: 12 * (rent - o.rent), byQuarter: byQuarter, each: each, y: y, q: q };
    },
    qlabel: function (q, y) { return q === 1 ? t("rv_q1", { y: y }) : t("rv_qn", { q: q, y: y }); },
    pct: function (bp) { return (bp > 0 ? "+" : "") + fmt(bp / 100, 2) + (CP.lang === "en" ? "%" : " %"); },
    render: function () {
      var I = Irl, out = $("#result");
      var rent = num($("#rv-rent").value);
      if (!isFinite(rent) || rent <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (Math.round(rent * 100) > I.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("rv_max")) + "</p>"; return; }
      var o = { rent: Math.round(rent * 100), period: $("#rv-period").value, region: $("#rv-region").value, lease: $("#rv-lease").value,
                dpe: $("#rv-dpe").value, since: $("#rv-since").checked };
      var r = I.compute(o);
      if (!r) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); }, ix = function (h) { return fmt(h / 100, 2); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var lab = I.qlabel(r.q, r.y), labPrev = I.qlabel(r.q, r.y - 1);
      var h = "<div class='big'><span>" + t("rv_big") + "</span><strong>" + e(r.rent) + "</strong></div>";
      h += kv(t("rv_inc_month"), e(r.inc));
      h += kv(t("rv_inc_year"), e(r.incYear), "total");
      h += kv(t("rv_var"), I.pct(r.bp));
      h += kv(t("rv_idx", { p: lab }), ix(r.n));
      h += kv(t("rv_idx", { p: labPrev }), ix(r.o));
      h += "<p class='small'><b>" + esc(t("rv_by_quarter")) + "</b></p><div class='table-wrap'><table class='data' id='rv-by'><thead><tr><th>" + esc(t("rv_col_quarter")) +
           "</th><th>" + esc(t("rv_col_index")) + "</th><th>" + esc(t("rv_col_var")) + "</th><th>" + esc(t("rv_col_rent")) + "</th></tr></thead><tbody>";
      r.byQuarter.forEach(function (b) {
        var cell = function (x) { return b.period === o.period ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(I.qlabel(b.q, b.y)) + "</th><td>" + cell(ix(b.n) + " / " + ix(b.o)) + "</td><td>" + cell(I.pct(b.bp)) + "</td><td>" + cell(e(b.rent)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      if (r.each) {
        h += "<p class='small'><b>" + esc(t("rv_each", { y: r.each.start })) + "</b></p><div class='table-wrap'><table class='data' id='rv-each'><thead><tr><th>" + esc(t("rv_col_year")) +
             "</th><th>" + esc(t("rv_col_after")) + "</th></tr></thead><tbody>";
        r.each.steps.forEach(function (s) { h += "<tr><th>" + s.y + "</th><td>" + e(s.rent) + "</td></tr>"; });
        h += "</tbody></table></div>";
      }
      var notes = [];
      if (r.allowed) notes.push(t("rv_note_calc", { r: e(o.rent), n: ix(r.n), o: ix(r.o), x: e(r.formula), p: lab, pp: labPrev }));
      if (r.blocked.indexOf("mobility") >= 0) notes.push(t("rv_note_mobility", { r: e(o.rent), x: e(r.formula) }));
      if (r.blocked.indexOf("dpe") >= 0) notes.push(t("rv_note_dpe", { c: o.dpe, d: t(o.region === "outre_mer" ? "rv_freeze_dom" : "rv_freeze_metro"), r: e(o.rent), x: e(r.formula) }));
      if (r.n < r.o) notes.push(t("rv_note_fall"));
      notes.push(t("rv_note_clause"));
      notes.push(t("rv_note_year"));
      if (o.region !== "metropole" && o.period >= "2022-Q3") notes.push(t("rv_note_split"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Paris rent control (encadrement des loyers à Paris)
  // Same rules as the rentcontrolfr engine of the CalcPronto AI tools (loi ELAN art. 140; orders of the prefect of the
  // Île-de-France region of 16 June 2025 and 12 June 2026): maximum base rent = upper reference rent (tenths of € per m²)
  // x living area (hundredths of m²), exact in tenths of a cent, truncated to the cent; lower reference rounded up,
  // reference rounded half up. The grids come from the engine through CP.elp (build.py): no copy here.
  var Encadrement = {
    ERAS: ["before_1946", "1946_1970", "1971_1990", "after_1990"], MAXS: 100000, MAXR: 10000000,
    rdiv: function (n, d) { return n < 0 ? -Encadrement.rdiv(-n, d) : Math.floor((2 * n + d) / (2 * d)); },
    T: function () { return CP.elp || { grids: {}, latest: "2026" }; },
    vals: function (grid, sector, rooms, era, furn) {
      var r = Encadrement.T().grids[grid].rows[String(sector)][String(rooms)][Encadrement.ERAS.indexOf(era)];
      return furn ? { min: r[4], ref: r[5], max: r[6], unit: r[3] } : { min: r[0], ref: r[1], max: r[2], unit: null };
    },
    amt: function (tenths, s) { var m = tenths * s; return { floor: Math.floor(m / 10), ceil: Math.ceil(m / 10), half: Math.floor((m + 5) / 10), milli: m }; },
    // o: {q (1-80), rooms (1-4), era, furn (bool), s (hundredths of m²), rent (cents or null), supp (cents or null),
    //     dpe ('' or A-G), defect (bool), grid ('2026' | '2025')}
    compute: function (o) {
      var E = Encadrement, g = E.T().grids[o.grid];
      if (!g || !g.q[String(o.q)]) return null;
      var qq = g.q[String(o.q)], sector = qq[2], v = E.vals(o.grid, sector, o.rooms, o.era, o.furn);
      var aMax = E.amt(v.max, o.s), aRef = E.amt(v.ref, o.s), aMin = E.amt(v.min, o.s);
      var r = { q: o.q, name: qq[0], arr: qq[1], sector: sector, v: v, max: aMax.floor, ref: aRef.half, min: aMin.ceil,
                year: 12 * aMax.floor, check: null, supp: null };
      if (o.rent !== null && o.rent !== undefined) {
        var above = o.rent * 10 > aMax.milli, below = o.rent * 10 < aMin.milli;
        r.check = { status: above ? "above" : (below ? "below" : "within"), perM2: E.rdiv(o.rent * 100, o.s),
                    excess: above ? o.rent - aMax.floor : 0, excessYear: above ? 12 * (o.rent - aMax.floor) : 0,
                    margin: above ? 0 : aMax.floor - o.rent };
      }
      if (o.supp && r.check) {
        var reasons = [];
        if (r.check.status === "above") reasons.push("base_above_max");
        else if (o.rent < aMax.floor) reasons.push("base_below_max");
        if (o.dpe === "F" || o.dpe === "G") reasons.push("energy_class_f_g");
        if (o.defect) reasons.push("listed_defect");
        r.supp = { allowed: !reasons.length, reasons: reasons, total: o.rent + o.supp, totalPerM2: E.rdiv((o.rent + o.supp) * 100, o.s) };
      }
      r.byEra = E.ERAS.map(function (e) {
        var vu = E.vals(o.grid, sector, o.rooms, e, false), vf = E.vals(o.grid, sector, o.rooms, e, true);
        return { era: e, vide: vu.max, meuble: vf.max, videRent: E.amt(vu.max, o.s).floor, meubleRent: E.amt(vf.max, o.s).floor };
      });
      r.byRooms = [1, 2, 3, 4].map(function (k) { var vk = E.vals(o.grid, sector, k, o.era, o.furn); return { rooms: k, ref: vk.ref, max: vk.max, min: vk.min }; });
      var prev = String(+o.grid - 1);
      if (E.T().grids[prev]) {
        var pv = E.vals(prev, E.T().grids[prev].q[String(o.q)][2], o.rooms, o.era, o.furn), pmax = E.amt(pv.max, o.s).floor;
        r.prev = { grid: prev, max: pv.max, rent: pmax, change: aMax.floor - pmax, pct: E.rdiv((v.max - pv.max) * 10000, pv.max) };
      } else r.prev = null;
      return r;
    },
    m2: function (tenths) { return CP.lang === "en" ? "€" + fmt(tenths / 10, 1) + "/m²" : fmt(tenths / 10, 1) + " €/m²"; },
    m2c: function (cents) { return CP.lang === "en" ? "€" + fmt(cents / 100, 2) + "/m²" : fmt(cents / 100, 2) + " €/m²"; },
    arrLabel: function (n) {
      var l = CP.lang;
      if (l === "fr") return n + (n === 1 ? "er" : "e") + " arr.";
      if (l === "en") return n + ((n % 100 >= 10 && n % 100 <= 20) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th")) + " arr.";
      if (l === "de") return n + ". Arr.";
      if (l === "es") return "distrito " + n;
      return n + "º arr.";
    },
    render: function () {
      var E = Encadrement, out = $("#result");
      var s = num($("#el-surface").value), rentIn = $("#el-rent").value.trim(), suppIn = $("#el-supp").value.trim();
      var rent = rentIn === "" ? null : num(rentIn), supp = suppIn === "" ? null : num(suppIn);
      if (!isFinite(s) || s <= 0 || (rent !== null && (!isFinite(rent) || rent <= 0)) || (supp !== null && (!isFinite(supp) || supp < 0))) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var o = { q: +$("#el-quartier").value, rooms: +$("#el-rooms").value, era: $("#el-era").value, furn: $("#el-type").value === "meuble",
                s: Math.round(s * 100), rent: rent === null ? null : Math.round(rent * 100), supp: supp === null || supp === 0 ? null : Math.round(supp * 100),
                dpe: $("#el-dpe").value, defect: $("#el-defect").checked, grid: $("#el-grid").value };
      if (o.s > E.MAXS || (o.rent !== null && o.rent > E.MAXR) || (o.supp !== null && o.supp > E.MAXR)) { out.innerHTML = "<p class='hint'>" + esc(t("el_max")) + "</p>"; return; }
      var r = E.compute(o);
      if (!r) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("el_big") + "</span><strong>" + e(r.max) + "</strong></div>";
      h += kv(t("el_ref_max"), E.m2(r.v.max));
      h += kv(t("el_ref"), E.m2(r.v.ref) + " · " + e(r.ref));
      h += kv(t("el_ref_min"), E.m2(r.v.min) + " · " + e(r.min));
      h += kv(t("el_year"), e(r.year));
      h += kv(t("el_sector"), esc(t("el_sector_val", { s: r.sector, q: r.name, a: E.arrLabel(r.arr) })));
      h += kv(t("el_order"), esc(t("el_order_" + o.grid)));
      if (r.check) {
        var st = r.check.status;
        h += "<p class='small'><b>" + esc(t(st === "above" ? "el_status_above" : st === "below" ? "el_status_below" : "el_status_within")) + "</b></p>";
        h += kv(t("el_your_rent"), e(o.rent) + " · " + E.m2c(r.check.perM2));
        if (st === "above") { h += kv(t("el_excess"), e(r.check.excess)); h += kv(t("el_excess_year"), e(r.check.excessYear), "total"); }
        else h += kv(t("el_margin"), e(r.check.margin));
      }
      if (r.supp) {
        h += kv(t("el_supp_total"), e(r.supp.total) + " · " + E.m2c(r.supp.totalPerM2));
        if (r.supp.allowed) h += "<p class='small'>" + esc(t("el_supp_ok")) + "</p>";
        else {
          var why = r.supp.reasons.map(function (x) {
            return x === "base_above_max" ? t("el_supp_base_above") : x === "base_below_max" ? t("el_supp_base_below")
                 : x === "energy_class_f_g" ? t("el_supp_dpe", { c: o.dpe }) : t("el_supp_defect");
          });
          h += "<p class='small'>" + esc(t("el_supp_no", { r: why.join(" ; ") })) + "</p>";
        }
      }
      h += "<p class='small'><b>" + esc(t("el_by_era")) + "</b></p><div class='table-wrap'><table class='data' id='el-by-era'><thead><tr><th>" + esc(t("el_col_era")) +
           "</th><th>" + esc(t("el_col_vide")) + "</th><th>" + esc(t("el_col_meuble")) + "</th></tr></thead><tbody>";
      r.byEra.forEach(function (b) {
        var cur = function (x, furn) { return (b.era === o.era && furn === o.furn) ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("el_era_" + b.era)) + "</th><td>" + cur(e(b.videRent) + " (" + E.m2(b.vide) + ")", false) + "</td><td>" + cur(e(b.meubleRent) + " (" + E.m2(b.meuble) + ")", true) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("el_by_rooms")) + "</b></p><div class='table-wrap'><table class='data' id='el-by-rooms'><thead><tr><th>" + esc(t("el_col_rooms")) +
           "</th><th>" + esc(t("el_col_min")) + "</th><th>" + esc(t("el_col_ref")) + "</th><th>" + esc(t("el_col_max")) + "</th></tr></thead><tbody>";
      r.byRooms.forEach(function (b) {
        var cur = function (x) { return b.rooms === o.rooms ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("el_rooms_" + b.rooms)) + "</th><td>" + cur(fmt(b.min / 10, 1)) + "</td><td>" + cur(fmt(b.ref / 10, 1)) + "</td><td>" + cur(fmt(b.max / 10, 1)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [t("el_note_calc", { v: E.m2(r.v.max), s: fmt(o.s / 100, 2), x: e(r.max), n: r.sector })];
      if (r.check && r.check.status === "above") notes.push(t("el_note_above"));
      if (r.check && r.check.status === "below") notes.push(t("el_note_below"));
      if (o.furn) notes.push(t("el_note_furn", { v: E.m2(r.v.unit) }));
      if (r.prev) notes.push(t("el_note_prev", { v: E.m2(r.prev.max), x: e(r.prev.rent) }));
      notes.push(t("el_note_lease"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Bordeaux rent control (encadrement des loyers à Bordeaux)
  // Same rules as the rentcontrolcitiesfr engine of the CalcPronto AI tools (loi ELAN art. 140; orders of the prefect of
  // the Gironde of 20 June 2025 and 6 July 2026, the latter extended on 24 November 2026): maximum base rent = upper
  // reference rent (tenths of € per m²) x living area (hundredths of m²), exact in tenths of a cent, truncated to the
  // cent; lower reference rounded up, reference rounded half up. Rows as printed in the annexes: flats [ref, upper,
  // lower, furnished increase, furnished ref, upper, lower], houses [house increase, flat ref, then the same 7]. The
  // grids come from the engine through CP.ebp (build.py): no copy here.
  var EncadrementBdx = {
    ERAS: ["before_1946", "1946_1970", "1971_1990", "after_1990"], ZONES: [1, 2, 3, 4], MAXS: 100000, MAXR: 10000000,
    T: function () { return CP.ebp || { grids: {}, latest: "2026" }; },
    vals: function (grid, housing, zone, rooms, era, furn) {
      var r = EncadrementBdx.T().grids[grid][housing][String(zone)][String(rooms)][EncadrementBdx.ERAS.indexOf(era)], hu = null;
      if (housing === "house") { hu = r[0]; r = r.slice(2); }
      return furn ? { min: r[6], ref: r[4], max: r[5], unit: r[3], house: hu } : { min: r[2], ref: r[0], max: r[1], unit: null, house: hu };
    },
    // o: {zone (1-4), housing ('apartment' | 'house'), rooms (1-4), era, furn (bool), s (hundredths of m²), rent (cents or
    //     null), supp (cents or null), dpe ('' or A-G), defect (bool), grid ('2026' | '2025')}
    compute: function (o) {
      var E = EncadrementBdx, g = E.T().grids[o.grid];
      if (!g || E.ZONES.indexOf(o.zone) < 0) return null;
      var amt = Encadrement.amt, v = E.vals(o.grid, o.housing, o.zone, o.rooms, o.era, o.furn);
      var aMax = amt(v.max, o.s), aRef = amt(v.ref, o.s), aMin = amt(v.min, o.s);
      var r = { v: v, max: aMax.floor, ref: aRef.half, min: aMin.ceil, year: 12 * aMax.floor, check: null, supp: null };
      if (o.rent !== null && o.rent !== undefined) {
        var above = o.rent * 10 > aMax.milli, below = o.rent * 10 < aMin.milli;
        r.check = { status: above ? "above" : (below ? "below" : "within"), perM2: Encadrement.rdiv(o.rent * 100, o.s),
                    excess: above ? o.rent - aMax.floor : 0, excessYear: above ? 12 * (o.rent - aMax.floor) : 0,
                    margin: above ? 0 : aMax.floor - o.rent };
      }
      if (o.supp && r.check) {
        var reasons = [];
        if (r.check.status === "above") reasons.push("base_above_max");
        else if (o.rent < aMax.floor) reasons.push("base_below_max");
        if (o.dpe === "F" || o.dpe === "G") reasons.push("energy_class_f_g");
        if (o.defect) reasons.push("listed_defect");
        r.supp = { allowed: !reasons.length, reasons: reasons, total: o.rent + o.supp, totalPerM2: Encadrement.rdiv((o.rent + o.supp) * 100, o.s) };
      }
      r.byEra = E.ERAS.map(function (e) {
        var vu = E.vals(o.grid, o.housing, o.zone, o.rooms, e, false), vf = E.vals(o.grid, o.housing, o.zone, o.rooms, e, true);
        return { era: e, vide: vu.max, meuble: vf.max, videRent: amt(vu.max, o.s).floor, meubleRent: amt(vf.max, o.s).floor };
      });
      r.byZone = E.ZONES.map(function (z) { var vz = E.vals(o.grid, o.housing, z, o.rooms, o.era, o.furn); return { zone: z, max: vz.max, rent: amt(vz.max, o.s).floor }; });
      r.byRooms = [1, 2, 3, 4].map(function (k) { var vk = E.vals(o.grid, o.housing, o.zone, k, o.era, o.furn); return { rooms: k, ref: vk.ref, max: vk.max, min: vk.min }; });
      var oh = o.housing === "apartment" ? "house" : "apartment", vo = E.vals(o.grid, oh, o.zone, o.rooms, o.era, o.furn);
      r.other = { housing: oh, max: vo.max, rent: amt(vo.max, o.s).floor };
      var prev = String(+o.grid - 1);
      if (E.T().grids[prev]) {
        var pv = E.vals(prev, o.housing, o.zone, o.rooms, o.era, o.furn), pmax = amt(pv.max, o.s).floor;
        r.prev = { grid: prev, max: pv.max, rent: pmax, change: aMax.floor - pmax, pct: Encadrement.rdiv((v.max - pv.max) * 10000, pv.max) };
      } else r.prev = null;
      return r;
    },
    render: function () {
      var E = EncadrementBdx, out = $("#result"), m2 = Encadrement.m2, m2c = Encadrement.m2c;
      var s = num($("#eb-surface").value), rentIn = $("#eb-rent").value.trim(), suppIn = $("#eb-supp").value.trim();
      var rent = rentIn === "" ? null : num(rentIn), supp = suppIn === "" ? null : num(suppIn);
      if (!isFinite(s) || s <= 0 || (rent !== null && (!isFinite(rent) || rent <= 0)) || (supp !== null && (!isFinite(supp) || supp < 0))) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var o = { zone: +$("#eb-zone").value, housing: $("#eb-housing").value, rooms: +$("#eb-rooms").value, era: $("#eb-era").value,
                furn: $("#eb-type").value === "meuble", s: Math.round(s * 100), rent: rent === null ? null : Math.round(rent * 100),
                supp: supp === null || supp === 0 ? null : Math.round(supp * 100), dpe: $("#eb-dpe").value, defect: $("#eb-defect").checked,
                grid: $("#eb-grid").value };
      if (o.s > E.MAXS || (o.rent !== null && o.rent > E.MAXR) || (o.supp !== null && o.supp > E.MAXR)) { out.innerHTML = "<p class='hint'>" + esc(t("eb_max")) + "</p>"; return; }
      var r = E.compute(o);
      if (!r) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("eb_big") + "</span><strong>" + e(r.max) + "</strong></div>";
      h += kv(t("eb_ref_max"), m2(r.v.max));
      h += kv(t("eb_ref"), m2(r.v.ref) + " · " + e(r.ref));
      h += kv(t("eb_ref_min"), m2(r.v.min) + " · " + e(r.min));
      h += kv(t("eb_year"), e(r.year));
      h += kv(t("eb_where"), esc(t("eb_where_val", { z: o.zone, h: t("eb_hw_" + o.housing) })));
      h += kv(t("eb_order"), esc(t("eb_order_" + o.grid)));
      if (r.check) {
        var st = r.check.status;
        h += "<p class='small'><b>" + esc(t(st === "above" ? "eb_status_above" : st === "below" ? "eb_status_below" : "eb_status_within")) + "</b></p>";
        h += kv(t("eb_your_rent"), e(o.rent) + " · " + m2c(r.check.perM2));
        if (st === "above") { h += kv(t("eb_excess"), e(r.check.excess)); h += kv(t("eb_excess_year"), e(r.check.excessYear), "total"); }
        else h += kv(t("eb_margin"), e(r.check.margin));
      }
      if (r.supp) {
        h += kv(t("eb_supp_total"), e(r.supp.total) + " · " + m2c(r.supp.totalPerM2));
        if (r.supp.allowed) h += "<p class='small'>" + esc(t("eb_supp_ok")) + "</p>";
        else {
          var why = r.supp.reasons.map(function (x) {
            return x === "base_above_max" ? t("eb_supp_base_above") : x === "base_below_max" ? t("eb_supp_base_below")
                 : x === "energy_class_f_g" ? t("eb_supp_dpe", { c: o.dpe }) : t("eb_supp_defect");
          });
          h += "<p class='small'>" + esc(t("eb_supp_no", { r: why.join(" ; ") })) + "</p>";
        }
      }
      h += kv(t("eb_other_" + r.other.housing), e(r.other.rent) + " · " + m2(r.other.max));
      h += "<p class='small'><b>" + esc(t("eb_by_era")) + "</b></p><div class='table-wrap'><table class='data' id='eb-by-era'><thead><tr><th>" + esc(t("eb_col_era")) +
           "</th><th>" + esc(t("eb_col_vide")) + "</th><th>" + esc(t("eb_col_meuble")) + "</th></tr></thead><tbody>";
      r.byEra.forEach(function (b) {
        var cur = function (x, furn) { return (b.era === o.era && furn === o.furn) ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("eb_era_" + b.era)) + "</th><td>" + cur(e(b.videRent) + " (" + m2(b.vide) + ")", false) + "</td><td>" + cur(e(b.meubleRent) + " (" + m2(b.meuble) + ")", true) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("eb_by_zone")) + "</b></p><div class='table-wrap'><table class='data' id='eb-by-zone'><thead><tr><th>" + esc(t("eb_col_zone")) +
           "</th><th>" + esc(t("eb_col_max_m2")) + "</th><th>" + esc(t("eb_col_max_rent")) + "</th></tr></thead><tbody>";
      r.byZone.forEach(function (b) {
        var cur = function (x) { return b.zone === o.zone ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("eb_zone_" + b.zone)) + "</th><td>" + cur(m2(b.max)) + "</td><td>" + cur(e(b.rent)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("eb_by_rooms")) + "</b></p><div class='table-wrap'><table class='data' id='eb-by-rooms'><thead><tr><th>" + esc(t("eb_col_rooms")) +
           "</th><th>" + esc(t("eb_col_min")) + "</th><th>" + esc(t("eb_col_ref")) + "</th><th>" + esc(t("eb_col_max")) + "</th></tr></thead><tbody>";
      r.byRooms.forEach(function (b) {
        var cur = function (x) { return b.rooms === o.rooms ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("eb_rooms_" + b.rooms)) + "</th><td>" + cur(fmt(b.min / 10, 1)) + "</td><td>" + cur(fmt(b.ref / 10, 1)) + "</td><td>" + cur(fmt(b.max / 10, 1)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [t("eb_note_calc", { v: m2(r.v.max), s: fmt(o.s / 100, 2), x: e(r.max), z: o.zone })];
      if (r.check && r.check.status === "above") notes.push(t("eb_note_above"));
      if (r.check && r.check.status === "below") notes.push(t("eb_note_below"));
      if (o.housing === "house") notes.push(t("eb_note_house", { v: m2(r.v.house) }));
      if (o.furn) notes.push(t("eb_note_furn", { v: m2(r.v.unit) }));
      if (r.prev) notes.push(t("eb_note_prev", { v: m2(r.prev.max), x: e(r.prev.rent) }));
      notes.push(t("eb_note_lease"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Lyon and Villeurbanne rent control (encadrement des loyers)
  // Same rules as the rentcontrolcitiesfr engine of the CalcPronto AI tools (loi ELAN art. 140; orders of the prefect of
  // the Rhône: 2025 order for leases from 1 November 2025, order of 23 October 2026 extended on 23 November 2026 for
  // leases from 1 November 2026 to 31 October 2027), with the grids of the official layers of the Métropole de Lyon:
  // maximum base rent = upper reference rent (tenths of € per m²) x living area (hundredths of m²), exact in tenths of a
  // cent, truncated to the cent; lower reference rounded up, reference rounded half up. Rows [ref, upper, lower,
  // furnished increase, furnished ref, upper, lower]; five construction periods; one grid for flats and houses. The
  // grids come from the engine through CP.eyp (build.py): no copy here.
  var EncadrementLyon = {
    ERAS: ["before_1946", "1946_1970", "1971_1990", "1991_2005", "after_2005"], ZONES: [1, 2, 3, 4, 5], MAXS: 100000, MAXR: 10000000,
    T: function () { return CP.eyp || { grids: {}, latest: "2026" }; },
    vals: function (grid, zone, rooms, era, furn) {
      var r = EncadrementLyon.T().grids[grid].all[String(zone)][String(rooms)][EncadrementLyon.ERAS.indexOf(era)];
      return furn ? { min: r[6], ref: r[4], max: r[5], unit: r[3] } : { min: r[2], ref: r[0], max: r[1], unit: null };
    },
    // o: {zone (1-5), rooms (1-4), era, furn (bool), s (hundredths of m²), rent (cents or null), supp (cents or null),
    //     dpe ('' or A-G), defect (bool), grid ('2026' | '2025')}
    compute: function (o) {
      var E = EncadrementLyon, g = E.T().grids[o.grid];
      if (!g || E.ZONES.indexOf(o.zone) < 0 || E.ERAS.indexOf(o.era) < 0) return null;
      var amt = Encadrement.amt, v = E.vals(o.grid, o.zone, o.rooms, o.era, o.furn);
      var aMax = amt(v.max, o.s), aRef = amt(v.ref, o.s), aMin = amt(v.min, o.s);
      var r = { v: v, max: aMax.floor, ref: aRef.half, min: aMin.ceil, year: 12 * aMax.floor, check: null, supp: null };
      if (o.rent !== null && o.rent !== undefined) {
        var above = o.rent * 10 > aMax.milli, below = o.rent * 10 < aMin.milli;
        r.check = { status: above ? "above" : (below ? "below" : "within"), perM2: Encadrement.rdiv(o.rent * 100, o.s),
                    excess: above ? o.rent - aMax.floor : 0, excessYear: above ? 12 * (o.rent - aMax.floor) : 0,
                    margin: above ? 0 : aMax.floor - o.rent };
      }
      if (o.supp && r.check) {
        var reasons = [];
        if (r.check.status === "above") reasons.push("base_above_max");
        else if (o.rent < aMax.floor) reasons.push("base_below_max");
        if (o.dpe === "F" || o.dpe === "G") reasons.push("energy_class_f_g");
        if (o.defect) reasons.push("listed_defect");
        r.supp = { allowed: !reasons.length, reasons: reasons, total: o.rent + o.supp, totalPerM2: Encadrement.rdiv((o.rent + o.supp) * 100, o.s) };
      }
      r.byEra = E.ERAS.map(function (e) {
        var vu = E.vals(o.grid, o.zone, o.rooms, e, false), vf = E.vals(o.grid, o.zone, o.rooms, e, true);
        return { era: e, vide: vu.max, meuble: vf.max, videRent: amt(vu.max, o.s).floor, meubleRent: amt(vf.max, o.s).floor };
      });
      r.byZone = E.ZONES.map(function (z) { var vz = E.vals(o.grid, z, o.rooms, o.era, o.furn); return { zone: z, max: vz.max, rent: amt(vz.max, o.s).floor }; });
      r.byRooms = [1, 2, 3, 4].map(function (k) { var vk = E.vals(o.grid, o.zone, k, o.era, o.furn); return { rooms: k, ref: vk.ref, max: vk.max, min: vk.min }; });
      var prev = String(+o.grid - 1);
      if (E.T().grids[prev]) {
        var pv = E.vals(prev, o.zone, o.rooms, o.era, o.furn), pmax = amt(pv.max, o.s).floor;
        r.prev = { grid: prev, max: pv.max, rent: pmax, change: aMax.floor - pmax, pct: Encadrement.rdiv((v.max - pv.max) * 10000, pv.max) };
      } else r.prev = null;
      return r;
    },
    render: function () {
      var E = EncadrementLyon, out = $("#result"), m2 = Encadrement.m2, m2c = Encadrement.m2c;
      var s = num($("#ey-surface").value), rentIn = $("#ey-rent").value.trim(), suppIn = $("#ey-supp").value.trim();
      var rent = rentIn === "" ? null : num(rentIn), supp = suppIn === "" ? null : num(suppIn);
      if (!isFinite(s) || s <= 0 || (rent !== null && (!isFinite(rent) || rent <= 0)) || (supp !== null && (!isFinite(supp) || supp < 0))) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var o = { zone: +$("#ey-zone").value, rooms: +$("#ey-rooms").value, era: $("#ey-era").value,
                furn: $("#ey-type").value === "meuble", s: Math.round(s * 100), rent: rent === null ? null : Math.round(rent * 100),
                supp: supp === null || supp === 0 ? null : Math.round(supp * 100), dpe: $("#ey-dpe").value, defect: $("#ey-defect").checked,
                grid: $("#ey-grid").value };
      if (o.s > E.MAXS || (o.rent !== null && o.rent > E.MAXR) || (o.supp !== null && o.supp > E.MAXR)) { out.innerHTML = "<p class='hint'>" + esc(t("ey_max")) + "</p>"; return; }
      var r = E.compute(o);
      if (!r) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("ey_big") + "</span><strong>" + e(r.max) + "</strong></div>";
      h += kv(t("ey_ref_max"), m2(r.v.max));
      h += kv(t("ey_ref"), m2(r.v.ref) + " · " + e(r.ref));
      h += kv(t("ey_ref_min"), m2(r.v.min) + " · " + e(r.min));
      h += kv(t("ey_year"), e(r.year));
      h += kv(t("ey_where"), esc(t("ey_where_val", { z: o.zone })));
      h += kv(t("ey_order"), esc(t("ey_order_" + o.grid)));
      if (r.check) {
        var st = r.check.status;
        h += "<p class='small'><b>" + esc(t(st === "above" ? "ey_status_above" : st === "below" ? "ey_status_below" : "ey_status_within")) + "</b></p>";
        h += kv(t("ey_your_rent"), e(o.rent) + " · " + m2c(r.check.perM2));
        if (st === "above") { h += kv(t("ey_excess"), e(r.check.excess)); h += kv(t("ey_excess_year"), e(r.check.excessYear), "total"); }
        else h += kv(t("ey_margin"), e(r.check.margin));
      }
      if (r.supp) {
        h += kv(t("ey_supp_total"), e(r.supp.total) + " · " + m2c(r.supp.totalPerM2));
        if (r.supp.allowed) h += "<p class='small'>" + esc(t("ey_supp_ok")) + "</p>";
        else {
          var why = r.supp.reasons.map(function (x) {
            return x === "base_above_max" ? t("ey_supp_base_above") : x === "base_below_max" ? t("ey_supp_base_below")
                 : x === "energy_class_f_g" ? t("ey_supp_dpe", { c: o.dpe }) : t("ey_supp_defect");
          });
          h += "<p class='small'>" + esc(t("ey_supp_no", { r: why.join(" ; ") })) + "</p>";
        }
      }
      h += "<p class='small'><b>" + esc(t("ey_by_era")) + "</b></p><div class='table-wrap'><table class='data' id='ey-by-era'><thead><tr><th>" + esc(t("ey_col_era")) +
           "</th><th>" + esc(t("ey_col_vide")) + "</th><th>" + esc(t("ey_col_meuble")) + "</th></tr></thead><tbody>";
      r.byEra.forEach(function (b) {
        var cur = function (x, furn) { return (b.era === o.era && furn === o.furn) ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("ey_era_" + b.era)) + "</th><td>" + cur(e(b.videRent) + " (" + m2(b.vide) + ")", false) + "</td><td>" + cur(e(b.meubleRent) + " (" + m2(b.meuble) + ")", true) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("ey_by_zone")) + "</b></p><div class='table-wrap'><table class='data' id='ey-by-zone'><thead><tr><th>" + esc(t("ey_col_zone")) +
           "</th><th>" + esc(t("ey_col_max_m2")) + "</th><th>" + esc(t("ey_col_max_rent")) + "</th></tr></thead><tbody>";
      r.byZone.forEach(function (b) {
        var cur = function (x) { return b.zone === o.zone ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("ey_zone_" + b.zone)) + "</th><td>" + cur(m2(b.max)) + "</td><td>" + cur(e(b.rent)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("ey_by_rooms")) + "</b></p><div class='table-wrap'><table class='data' id='ey-by-rooms'><thead><tr><th>" + esc(t("ey_col_rooms")) +
           "</th><th>" + esc(t("ey_col_min")) + "</th><th>" + esc(t("ey_col_ref")) + "</th><th>" + esc(t("ey_col_max")) + "</th></tr></thead><tbody>";
      r.byRooms.forEach(function (b) {
        var cur = function (x) { return b.rooms === o.rooms ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("ey_rooms_" + b.rooms)) + "</th><td>" + cur(fmt(b.min / 10, 1)) + "</td><td>" + cur(fmt(b.ref / 10, 1)) + "</td><td>" + cur(fmt(b.max / 10, 1)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [t("ey_note_calc", { v: m2(r.v.max), s: fmt(o.s / 100, 2), x: e(r.max), z: o.zone })];
      if (r.check && r.check.status === "above") notes.push(t("ey_note_above"));
      if (r.check && r.check.status === "below") notes.push(t("ey_note_below"));
      if (o.furn) notes.push(t("ey_note_furn", { v: m2(r.v.unit) }));
      if (r.prev) notes.push(t("ey_note_prev", { v: m2(r.prev.max), x: e(r.prev.rent) }));
      notes.push(t("ey_note_all"));
      notes.push(t("ey_note_lease"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Montpellier rent control (encadrement des loyers)
  // Same rules as the rentcontrolcitiesfr engine of the CalcPronto AI tools (loi ELAN art. 140; orders of the prefect of
  // the Hérault: n° DDTM34-2025-06-15975 of 12 June 2025 for leases from 1 July 2025 to 30 June 2026, n°
  // DDTM34-2026-06-17135 of June 2026 for leases from 1 July 2026, in force until 30 June 2027), with the grids of annex 1
  // of the orders: maximum base rent = upper reference rent (tenths of € per m²) x living area (hundredths of m²), exact in
  // tenths of a cent, truncated to the cent; lower reference rounded up, reference rounded half up. Rows [ref, upper,
  // lower, furnished increase, furnished ref, upper, lower]; five construction periods; one grid for flats and houses. The
  // grids come from the engine through CP.emp (build.py): no copy here.
  var EncadrementMtp = {
    ERAS: ["before_1946", "1946_1970", "1971_1990", "1991_2005", "after_2005"], ZONES: [1, 2, 3, 4, 5], MAXS: 100000, MAXR: 10000000,
    T: function () { return CP.emp || { grids: {}, latest: "2026" }; },
    vals: function (grid, zone, rooms, era, furn) {
      var r = EncadrementMtp.T().grids[grid].all[String(zone)][String(rooms)][EncadrementMtp.ERAS.indexOf(era)];
      return furn ? { min: r[6], ref: r[4], max: r[5], unit: r[3] } : { min: r[2], ref: r[0], max: r[1], unit: null };
    },
    // o: {zone (1-5), rooms (1-4), era, furn (bool), s (hundredths of m²), rent (cents or null), supp (cents or null),
    //     dpe ('' or A-G), defect (bool), grid ('2026' | '2025')}
    compute: function (o) {
      var E = EncadrementMtp, g = E.T().grids[o.grid];
      if (!g || E.ZONES.indexOf(o.zone) < 0 || E.ERAS.indexOf(o.era) < 0) return null;
      var amt = Encadrement.amt, v = E.vals(o.grid, o.zone, o.rooms, o.era, o.furn);
      var aMax = amt(v.max, o.s), aRef = amt(v.ref, o.s), aMin = amt(v.min, o.s);
      var r = { v: v, max: aMax.floor, ref: aRef.half, min: aMin.ceil, year: 12 * aMax.floor, check: null, supp: null };
      if (o.rent !== null && o.rent !== undefined) {
        var above = o.rent * 10 > aMax.milli, below = o.rent * 10 < aMin.milli;
        r.check = { status: above ? "above" : (below ? "below" : "within"), perM2: Encadrement.rdiv(o.rent * 100, o.s),
                    excess: above ? o.rent - aMax.floor : 0, excessYear: above ? 12 * (o.rent - aMax.floor) : 0,
                    margin: above ? 0 : aMax.floor - o.rent };
      }
      if (o.supp && r.check) {
        var reasons = [];
        if (r.check.status === "above") reasons.push("base_above_max");
        else if (o.rent < aMax.floor) reasons.push("base_below_max");
        if (o.dpe === "F" || o.dpe === "G") reasons.push("energy_class_f_g");
        if (o.defect) reasons.push("listed_defect");
        r.supp = { allowed: !reasons.length, reasons: reasons, total: o.rent + o.supp, totalPerM2: Encadrement.rdiv((o.rent + o.supp) * 100, o.s) };
      }
      r.byEra = E.ERAS.map(function (e) {
        var vu = E.vals(o.grid, o.zone, o.rooms, e, false), vf = E.vals(o.grid, o.zone, o.rooms, e, true);
        return { era: e, vide: vu.max, meuble: vf.max, videRent: amt(vu.max, o.s).floor, meubleRent: amt(vf.max, o.s).floor };
      });
      r.byZone = E.ZONES.map(function (z) { var vz = E.vals(o.grid, z, o.rooms, o.era, o.furn); return { zone: z, max: vz.max, rent: amt(vz.max, o.s).floor }; });
      r.byRooms = [1, 2, 3, 4].map(function (k) { var vk = E.vals(o.grid, o.zone, k, o.era, o.furn); return { rooms: k, ref: vk.ref, max: vk.max, min: vk.min }; });
      var prev = String(+o.grid - 1);
      if (E.T().grids[prev]) {
        var pv = E.vals(prev, o.zone, o.rooms, o.era, o.furn), pmax = amt(pv.max, o.s).floor;
        r.prev = { grid: prev, max: pv.max, rent: pmax, change: aMax.floor - pmax, pct: Encadrement.rdiv((v.max - pv.max) * 10000, pv.max) };
      } else r.prev = null;
      return r;
    },
    render: function () {
      var E = EncadrementMtp, out = $("#result"), m2 = Encadrement.m2, m2c = Encadrement.m2c;
      var s = num($("#em-surface").value), rentIn = $("#em-rent").value.trim(), suppIn = $("#em-supp").value.trim();
      var rent = rentIn === "" ? null : num(rentIn), supp = suppIn === "" ? null : num(suppIn);
      if (!isFinite(s) || s <= 0 || (rent !== null && (!isFinite(rent) || rent <= 0)) || (supp !== null && (!isFinite(supp) || supp < 0))) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var o = { zone: +$("#em-zone").value, rooms: +$("#em-rooms").value, era: $("#em-era").value,
                furn: $("#em-type").value === "meuble", s: Math.round(s * 100), rent: rent === null ? null : Math.round(rent * 100),
                supp: supp === null || supp === 0 ? null : Math.round(supp * 100), dpe: $("#em-dpe").value, defect: $("#em-defect").checked,
                grid: $("#em-grid").value };
      if (o.s > E.MAXS || (o.rent !== null && o.rent > E.MAXR) || (o.supp !== null && o.supp > E.MAXR)) { out.innerHTML = "<p class='hint'>" + esc(t("em_max")) + "</p>"; return; }
      var r = E.compute(o);
      if (!r) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("em_big") + "</span><strong>" + e(r.max) + "</strong></div>";
      h += kv(t("em_ref_max"), m2(r.v.max));
      h += kv(t("em_ref"), m2(r.v.ref) + " · " + e(r.ref));
      h += kv(t("em_ref_min"), m2(r.v.min) + " · " + e(r.min));
      h += kv(t("em_year"), e(r.year));
      h += kv(t("em_where"), esc(t("em_where_val", { z: o.zone })));
      h += kv(t("em_order"), esc(t("em_order_" + o.grid)));
      if (r.check) {
        var st = r.check.status;
        h += "<p class='small'><b>" + esc(t(st === "above" ? "em_status_above" : st === "below" ? "em_status_below" : "em_status_within")) + "</b></p>";
        h += kv(t("em_your_rent"), e(o.rent) + " · " + m2c(r.check.perM2));
        if (st === "above") { h += kv(t("em_excess"), e(r.check.excess)); h += kv(t("em_excess_year"), e(r.check.excessYear), "total"); }
        else h += kv(t("em_margin"), e(r.check.margin));
      }
      if (r.supp) {
        h += kv(t("em_supp_total"), e(r.supp.total) + " · " + m2c(r.supp.totalPerM2));
        if (r.supp.allowed) h += "<p class='small'>" + esc(t("em_supp_ok")) + "</p>";
        else {
          var why = r.supp.reasons.map(function (x) {
            return x === "base_above_max" ? t("em_supp_base_above") : x === "base_below_max" ? t("em_supp_base_below")
                 : x === "energy_class_f_g" ? t("em_supp_dpe", { c: o.dpe }) : t("em_supp_defect");
          });
          h += "<p class='small'>" + esc(t("em_supp_no", { r: why.join(" ; ") })) + "</p>";
        }
      }
      h += "<p class='small'><b>" + esc(t("em_by_era")) + "</b></p><div class='table-wrap'><table class='data' id='em-by-era'><thead><tr><th>" + esc(t("em_col_era")) +
           "</th><th>" + esc(t("em_col_vide")) + "</th><th>" + esc(t("em_col_meuble")) + "</th></tr></thead><tbody>";
      r.byEra.forEach(function (b) {
        var cur = function (x, furn) { return (b.era === o.era && furn === o.furn) ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("em_era_" + b.era)) + "</th><td>" + cur(e(b.videRent) + " (" + m2(b.vide) + ")", false) + "</td><td>" + cur(e(b.meubleRent) + " (" + m2(b.meuble) + ")", true) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("em_by_zone")) + "</b></p><div class='table-wrap'><table class='data' id='em-by-zone'><thead><tr><th>" + esc(t("em_col_zone")) +
           "</th><th>" + esc(t("em_col_max_m2")) + "</th><th>" + esc(t("em_col_max_rent")) + "</th></tr></thead><tbody>";
      r.byZone.forEach(function (b) {
        var cur = function (x) { return b.zone === o.zone ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("em_zone_" + b.zone)) + "</th><td>" + cur(m2(b.max)) + "</td><td>" + cur(e(b.rent)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("em_by_rooms")) + "</b></p><div class='table-wrap'><table class='data' id='em-by-rooms'><thead><tr><th>" + esc(t("em_col_rooms")) +
           "</th><th>" + esc(t("em_col_min")) + "</th><th>" + esc(t("em_col_ref")) + "</th><th>" + esc(t("em_col_max")) + "</th></tr></thead><tbody>";
      r.byRooms.forEach(function (b) {
        var cur = function (x) { return b.rooms === o.rooms ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("em_rooms_" + b.rooms)) + "</th><td>" + cur(fmt(b.min / 10, 1)) + "</td><td>" + cur(fmt(b.ref / 10, 1)) + "</td><td>" + cur(fmt(b.max / 10, 1)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [t("em_note_calc", { v: m2(r.v.max), s: fmt(o.s / 100, 2), x: e(r.max), z: o.zone })];
      if (r.check && r.check.status === "above") notes.push(t("em_note_above"));
      if (r.check && r.check.status === "below") notes.push(t("em_note_below"));
      if (o.furn) notes.push(t("em_note_furn", { v: m2(r.v.unit) }));
      if (r.prev) notes.push(t("em_note_prev", { v: m2(r.prev.max), x: e(r.prev.rent) }));
      notes.push(t("em_note_all"));
      notes.push(t("em_note_lease"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Lille, Hellemmes and Lomme rent control (encadrement des loyers)
  // Same rules as the rentcontrolcitiesfr engine of the CalcPronto AI tools (loi ELAN art. 140; orders of the prefect of
  // the Nord: 29 January 2025 for leases from 1 April 2025 to 31 March 2026, 10 February 2026 for leases from 1 April
  // 2026, in force until 31 March 2027), with the grids of the official maps of the DDTM du Nord: maximum base rent =
  // upper reference rent (tenths of € per m²) x living area (hundredths of m²), exact in tenths of a cent, truncated to
  // the cent; lower reference rounded up, reference rounded half up. Rows [ref, upper, lower, null, furnished ref, upper,
  // lower]: the Lille order fixes the furnished values separately (no unit increase); four construction periods; one
  // grid for flats and houses. The grids come from the engine through CP.eip (build.py): no copy here.
  var EncadrementLille = {
    ERAS: ["before_1946", "1946_1970", "1971_1990", "after_1990"], ZONES: [1, 2, 3, 4, 5], MAXS: 100000, MAXR: 10000000,
    T: function () { return CP.eip || { grids: {}, latest: "2026" }; },
    vals: function (grid, zone, rooms, era, furn) {
      var r = EncadrementLille.T().grids[grid].all[String(zone)][String(rooms)][EncadrementLille.ERAS.indexOf(era)];
      return furn ? { min: r[6], ref: r[4], max: r[5], unit: r[3] } : { min: r[2], ref: r[0], max: r[1], unit: null };
    },
    // o: {zone (1-5), rooms (1-4), era, furn (bool), s (hundredths of m²), rent (cents or null), supp (cents or null),
    //     dpe ('' or A-G), defect (bool), grid ('2026' | '2025')}
    compute: function (o) {
      var E = EncadrementLille, g = E.T().grids[o.grid];
      if (!g || E.ZONES.indexOf(o.zone) < 0 || E.ERAS.indexOf(o.era) < 0) return null;
      var amt = Encadrement.amt, v = E.vals(o.grid, o.zone, o.rooms, o.era, o.furn);
      var aMax = amt(v.max, o.s), aRef = amt(v.ref, o.s), aMin = amt(v.min, o.s);
      var r = { v: v, max: aMax.floor, ref: aRef.half, min: aMin.ceil, year: 12 * aMax.floor, check: null, supp: null };
      if (o.rent !== null && o.rent !== undefined) {
        var above = o.rent * 10 > aMax.milli, below = o.rent * 10 < aMin.milli;
        r.check = { status: above ? "above" : (below ? "below" : "within"), perM2: Encadrement.rdiv(o.rent * 100, o.s),
                    excess: above ? o.rent - aMax.floor : 0, excessYear: above ? 12 * (o.rent - aMax.floor) : 0,
                    margin: above ? 0 : aMax.floor - o.rent };
      }
      if (o.supp && r.check) {
        var reasons = [];
        if (r.check.status === "above") reasons.push("base_above_max");
        else if (o.rent < aMax.floor) reasons.push("base_below_max");
        if (o.dpe === "F" || o.dpe === "G") reasons.push("energy_class_f_g");
        if (o.defect) reasons.push("listed_defect");
        r.supp = { allowed: !reasons.length, reasons: reasons, total: o.rent + o.supp, totalPerM2: Encadrement.rdiv((o.rent + o.supp) * 100, o.s) };
      }
      r.byEra = E.ERAS.map(function (e) {
        var vu = E.vals(o.grid, o.zone, o.rooms, e, false), vf = E.vals(o.grid, o.zone, o.rooms, e, true);
        return { era: e, vide: vu.max, meuble: vf.max, videRent: amt(vu.max, o.s).floor, meubleRent: amt(vf.max, o.s).floor };
      });
      r.byZone = E.ZONES.map(function (z) { var vz = E.vals(o.grid, z, o.rooms, o.era, o.furn); return { zone: z, max: vz.max, rent: amt(vz.max, o.s).floor }; });
      r.byRooms = [1, 2, 3, 4].map(function (k) { var vk = E.vals(o.grid, o.zone, k, o.era, o.furn); return { rooms: k, ref: vk.ref, max: vk.max, min: vk.min }; });
      var prev = String(+o.grid - 1);
      if (E.T().grids[prev]) {
        var pv = E.vals(prev, o.zone, o.rooms, o.era, o.furn), pmax = amt(pv.max, o.s).floor;
        r.prev = { grid: prev, max: pv.max, rent: pmax, change: aMax.floor - pmax, pct: Encadrement.rdiv((v.max - pv.max) * 10000, pv.max) };
      } else r.prev = null;
      return r;
    },
    render: function () {
      var E = EncadrementLille, out = $("#result"), m2 = Encadrement.m2, m2c = Encadrement.m2c;
      var s = num($("#ei-surface").value), rentIn = $("#ei-rent").value.trim(), suppIn = $("#ei-supp").value.trim();
      var rent = rentIn === "" ? null : num(rentIn), supp = suppIn === "" ? null : num(suppIn);
      if (!isFinite(s) || s <= 0 || (rent !== null && (!isFinite(rent) || rent <= 0)) || (supp !== null && (!isFinite(supp) || supp < 0))) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var o = { zone: +$("#ei-zone").value, rooms: +$("#ei-rooms").value, era: $("#ei-era").value,
                furn: $("#ei-type").value === "meuble", s: Math.round(s * 100), rent: rent === null ? null : Math.round(rent * 100),
                supp: supp === null || supp === 0 ? null : Math.round(supp * 100), dpe: $("#ei-dpe").value, defect: $("#ei-defect").checked,
                grid: $("#ei-grid").value };
      if (o.s > E.MAXS || (o.rent !== null && o.rent > E.MAXR) || (o.supp !== null && o.supp > E.MAXR)) { out.innerHTML = "<p class='hint'>" + esc(t("ei_max")) + "</p>"; return; }
      var r = E.compute(o);
      if (!r) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("ei_big") + "</span><strong>" + e(r.max) + "</strong></div>";
      h += kv(t("ei_ref_max"), m2(r.v.max));
      h += kv(t("ei_ref"), m2(r.v.ref) + " · " + e(r.ref));
      h += kv(t("ei_ref_min"), m2(r.v.min) + " · " + e(r.min));
      h += kv(t("ei_year"), e(r.year));
      h += kv(t("ei_where"), esc(t("ei_where_val", { z: o.zone })));
      h += kv(t("ei_order"), esc(t("ei_order_" + o.grid)));
      if (r.check) {
        var st = r.check.status;
        h += "<p class='small'><b>" + esc(t(st === "above" ? "ei_status_above" : st === "below" ? "ei_status_below" : "ei_status_within")) + "</b></p>";
        h += kv(t("ei_your_rent"), e(o.rent) + " · " + m2c(r.check.perM2));
        if (st === "above") { h += kv(t("ei_excess"), e(r.check.excess)); h += kv(t("ei_excess_year"), e(r.check.excessYear), "total"); }
        else h += kv(t("ei_margin"), e(r.check.margin));
      }
      if (r.supp) {
        h += kv(t("ei_supp_total"), e(r.supp.total) + " · " + m2c(r.supp.totalPerM2));
        if (r.supp.allowed) h += "<p class='small'>" + esc(t("ei_supp_ok")) + "</p>";
        else {
          var why = r.supp.reasons.map(function (x) {
            return x === "base_above_max" ? t("ei_supp_base_above") : x === "base_below_max" ? t("ei_supp_base_below")
                 : x === "energy_class_f_g" ? t("ei_supp_dpe", { c: o.dpe }) : t("ei_supp_defect");
          });
          h += "<p class='small'>" + esc(t("ei_supp_no", { r: why.join(" ; ") })) + "</p>";
        }
      }
      h += "<p class='small'><b>" + esc(t("ei_by_era")) + "</b></p><div class='table-wrap'><table class='data' id='ei-by-era'><thead><tr><th>" + esc(t("ei_col_era")) +
           "</th><th>" + esc(t("ei_col_vide")) + "</th><th>" + esc(t("ei_col_meuble")) + "</th></tr></thead><tbody>";
      r.byEra.forEach(function (b) {
        var cur = function (x, furn) { return (b.era === o.era && furn === o.furn) ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("ei_era_" + b.era)) + "</th><td>" + cur(e(b.videRent) + " (" + m2(b.vide) + ")", false) + "</td><td>" + cur(e(b.meubleRent) + " (" + m2(b.meuble) + ")", true) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("ei_by_zone")) + "</b></p><div class='table-wrap'><table class='data' id='ei-by-zone'><thead><tr><th>" + esc(t("ei_col_zone")) +
           "</th><th>" + esc(t("ei_col_max_m2")) + "</th><th>" + esc(t("ei_col_max_rent")) + "</th></tr></thead><tbody>";
      r.byZone.forEach(function (b) {
        var cur = function (x) { return b.zone === o.zone ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("ei_zone_" + b.zone)) + "</th><td>" + cur(m2(b.max)) + "</td><td>" + cur(e(b.rent)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("ei_by_rooms")) + "</b></p><div class='table-wrap'><table class='data' id='ei-by-rooms'><thead><tr><th>" + esc(t("ei_col_rooms")) +
           "</th><th>" + esc(t("ei_col_min")) + "</th><th>" + esc(t("ei_col_ref")) + "</th><th>" + esc(t("ei_col_max")) + "</th></tr></thead><tbody>";
      r.byRooms.forEach(function (b) {
        var cur = function (x) { return b.rooms === o.rooms ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("ei_rooms_" + b.rooms)) + "</th><td>" + cur(fmt(b.min / 10, 1)) + "</td><td>" + cur(fmt(b.ref / 10, 1)) + "</td><td>" + cur(fmt(b.max / 10, 1)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [t("ei_note_calc", { v: m2(r.v.max), s: fmt(o.s / 100, 2), x: e(r.max), z: o.zone })];
      if (r.check && r.check.status === "above") notes.push(t("ei_note_above"));
      if (r.check && r.check.status === "below") notes.push(t("ei_note_below"));
      if (o.furn) notes.push(t("ei_note_furn"));
      if (r.prev) notes.push(t("ei_note_prev", { v: m2(r.prev.max), x: e(r.prev.rent) }));
      notes.push(t("ei_note_all"));
      notes.push(t("ei_note_lease"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French late payment penalties (pénalités de retard)
  // Same rules as the latepayfr engine of the CalcPronto AI tools (code de commerce L441-10 and D441-5, code de la
  // commande publique R2192-31 to D2192-35): penalties = amount (cents, including VAT) x rate (hundredths of a percent)
  // x days / 365, rounded half up to the cent; between professionals at the legal rate each day at the rate of its
  // half-year (ECB rate of 1 January or 1 July + 10 points), a contractual rate for the whole delay, a public buyer at
  // the ECB rate of the half-year in which the delay starts + 8 points. The ECB and legal interest rates come from the
  // engine through CP.latepay (build.py): no copy here. Integers stay below 2^53 (amount <= 10 000 000 €, rate <= 50 %).
  var LatePay = {
    MAX: 1000000000, IND: 4000,
    T: function () { return (CP.latepay && CP.latepay.h) || {}; },
    first: function () { return dayNum((CP.latepay && CP.latepay.first) || "2023-01-01"); },
    last: function () { return dayNum((CP.latepay && CP.latepay.last) || "2026-12-31"); },
    hy: function (n) { var iso = isoOf(n); return iso.slice(0, 4) + "-H" + (+iso.slice(5, 7) <= 6 ? 1 : 2); },
    hEnd: function (h) { return dayNum(h.slice(0, 4) + (h.slice(-1) === "1" ? "-06-30" : "-12-31")); },
    company: function (h) { return LatePay.T()[h][0] + 1000; },
    pub: function (h) { return LatePay.T()[h][0] + 800; },
    floor: function (h) { return 3 * LatePay.T()[h][1]; },
    // a x r x d / 3 650 000 rounded half up, exact for a x r x d < 2^53
    pen: function (a, r, d) {
      var n = a * r * d, den = 3650000, q = Math.floor(n / den), rem = n - q * den;
      if (rem < 0) { q -= 1; rem += den; }
      if (rem >= den) { q += 1; rem -= den; }
      return 2 * rem >= den ? q + 1 : q;
    },
    split: function (due, paid) {
      var out = [], d = due + 1;
      while (d <= paid) { var h = LatePay.hy(d), e = Math.min(paid, LatePay.hEnd(h)); out.push({ h: h, a: d, b: e, n: e - d + 1 }); d = e + 1; }
      return out;
    },
    // o: {amount (cents), due, paid (day numbers), debtor ('company' | 'public_buyer'), rate (hundredths of a percent or null)}
    compute: function (o) {
      var L = LatePay, parts = o.paid > o.due ? L.split(o.due, o.paid) : [], days = Math.max(0, o.paid - o.due), late = days > 0;
      var periods = [];
      if (late && o.debtor === "company" && o.rate === null) {
        periods = parts.map(function (p) { var r = L.company(p.h); return { h: p.h, a: p.a, b: p.b, n: p.n, r: r, p: L.pen(o.amount, r, p.n) }; });
      } else if (late) {
        var r1 = o.debtor === "company" ? o.rate : L.pub(parts[0].h);
        periods = [{ h: o.debtor === "public_buyer" ? parts[0].h : null, a: parts[0].a, b: parts[parts.length - 1].b, n: days, r: r1, p: L.pen(o.amount, r1, days) }];
      }
      var pen = periods.reduce(function (s, p) { return s + p.p; }, 0), ind = late ? L.IND : 0;
      var alt = null, floor = null, cmp = null;
      if (late && o.debtor === "company" && o.rate === null && parts.length > 1) {
        var r0 = L.company(parts[0].h);
        alt = { r: r0, p: L.pen(o.amount, r0, days) };
      }
      if (late && o.rate !== null) floor = parts.map(function (p) { return { h: p.h, f: L.floor(p.h), ok: o.rate >= L.floor(p.h) }; });
      if (late) {
        cmp = { legal: parts.reduce(function (s, p) { return s + L.pen(o.amount, L.company(p.h), p.n); }, 0),
                pub: L.pen(o.amount, L.pub(parts[0].h), days),
                floor: parts.reduce(function (s, p) { return s + L.pen(o.amount, L.floor(p.h), p.n); }, 0) };
      }
      var hp = L.hy(o.paid), lastRate = periods.length ? periods[periods.length - 1].r
        : (o.debtor === "company" && o.rate === null && L.T()[hp] ? L.company(hp) : null);
      return { days: days, late: late, periods: periods, pen: pen, ind: ind, total: pen + ind, totalInv: o.amount + pen + ind,
               perDay: lastRate ? L.pen(o.amount, lastRate, 1) : null, alt: alt, floor: floor, cmp: cmp, halves: parts.length };
    },
    hlabel: function (h) { return t(h.slice(-1) === "1" ? "lp_h1" : "lp_h2", { y: h.slice(0, 4) }); },
    rate: function (r) { return fmt(r / 100, 2) + (CP.lang === "en" ? "%" : "\u00a0%"); },
    day: function (n) {
      var s = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(n * 86400000));
      return CP.lang === "fr" && isoOf(n).slice(8) === "01" ? s.replace(/^1(?=\s)/, "1er") : s;
    },
    render: function () {
      var L = LatePay, out = $("#result");
      var box = $("#lp-rate-box"), debtor = $("#lp-debtor").value;
      if (box) box.hidden = debtor !== "company";
      var amount = num($("#lp-amount").value), due = dayNum($("#lp-due").value), paid = dayNum($("#lp-paid").value);
      if (!isFinite(amount) || amount <= 0 || !isFinite(due) || !isFinite(paid)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (Math.round(amount * 100) > L.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("lp_max")) + "</p>"; return; }
      if (due < L.first() - 1 || paid > L.last()) { out.innerHTML = "<p class='hint'>" + esc(t("lp_err_range")) + "</p>"; return; }
      var rate = null, rv = debtor === "company" ? String($("#lp-rate").value || "").trim() : "";
      if (rv !== "") {
        var x = num(rv.replace("%", ""));
        if (!isFinite(x) || x <= 0 || x > 50 || Math.abs(x * 100 - Math.round(x * 100)) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("lp_rate_bad")) + "</p>"; return; }
        rate = Math.round(x * 100);
      }
      var o = { amount: Math.round(amount * 100), due: due, paid: paid, debtor: debtor, rate: rate };
      var r = L.compute(o);
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("lp_big") + "</span><strong>" + e(r.total) + "</strong></div>";
      h += kv(t("lp_days"), String(r.days));
      h += kv(t(debtor === "public_buyer" ? "lp_pen_public" : "lp_pen"), e(r.pen));
      h += kv(t("lp_ind"), e(r.ind));
      h += kv(t("lp_total_inv"), e(r.totalInv), "total");
      if (r.late && r.perDay !== null) h += kv(t("lp_per_day", { r: L.rate(r.periods[r.periods.length - 1].r) }), e(r.perDay));
      if (r.total > 0) h += offerLine("main", { x: e(r.total) });     // under the figures, before the detail tables
      if (r.late) {
        h += "<p class='small'><b>" + esc(t("lp_periods")) + "</b></p><div class='table-wrap'><table class='data' id='lp-periods'><thead><tr><th>" + esc(t("lp_col_period")) +
             "</th><th>" + esc(t("lp_col_days")) + "</th><th>" + esc(t("lp_col_rate")) + "</th><th>" + esc(t("lp_col_pen")) + "</th></tr></thead><tbody>";
        r.periods.forEach(function (p) {
          var lab = (p.h ? L.hlabel(p.h) : t("lp_contract")) + " — " + t("lp_range", { a: L.day(p.a), b: L.day(p.b) });
          h += "<tr><th>" + esc(lab) + "</th><td>" + p.n + "</td><td>" + L.rate(p.r) + "</td><td>" + e(p.p) + "</td></tr>";
        });
        h += "</tbody></table></div>";
        h += "<p class='small'><b>" + esc(t("lp_compare")) + "</b></p><div class='table-wrap'><table class='data' id='lp-cmp'><thead><tr><th>" + esc(t("lp_col_case")) +
             "</th><th>" + esc(t("lp_col_pen")) + "</th><th>" + esc(t("lp_total_inv")) + "</th></tr></thead><tbody>";
        [["lp_cmp_legal", r.cmp.legal], ["lp_cmp_public", r.cmp.pub], ["lp_cmp_floor", r.cmp.floor]].forEach(function (c) {
          h += "<tr><th>" + esc(t(c[0])) + "</th><td>" + e(c[1]) + "</td><td>" + e(o.amount + c[1] + L.IND) + "</td></tr>";
        });
        h += "</tbody></table></div>";
      }
      var notes = [];
      if (!r.late) notes.push(t("lp_not_late"));
      else if (debtor === "company") {
        if (rate === null) {
          notes.push(t("lp_note_calc"));
          if (r.alt) notes.push(t("lp_note_split", { n: r.halves, r: L.rate(r.alt.r), p: e(r.alt.p) }));
        } else {
          notes.push(t("lp_note_contract", { r: L.rate(rate) }));
          r.floor.forEach(function (f) { if (!f.ok) notes.push(t("lp_note_floor", { f: L.rate(f.f), h: L.hlabel(f.h), p: e(r.cmp.legal) })); });
        }
        notes.push(t("lp_note_ind"));
        notes.push(t("lp_note_start"));
      } else {
        notes.push(t("lp_note_public", { h: L.hlabel(r.periods[0].h) }));
      }
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Margin, markup and selling price (calcul de marge)
  // Same rules as the marginfr engine of the CalcPronto AI tools: margin = selling price HT - cost of purchase HT
  // (Insee), markup (taux de marge) = margin / cost, margin rate (taux de marque) = margin / selling price HT
  // (Bpifrance Création), coefficient = selling price HT or TTC / cost. Amounts in integer cents, rates in hundredths of
  // a percent, coefficients in ten-thousandths; a selling price computed from the cost is rounded half up to the cent
  // and the rates are recomputed from it; the largest cost from a selling price is rounded down to the cent; VAT = HT x
  // rate rounded to the cent, or HT = TTC / (1 + rate) rounded when the TTC price is known. Integers stay below 2^53
  // (amounts <= 10 000 000 €, markup <= 10 000 %, coefficient <= 100, quantity <= 1 000 000).
  var Marge = {
    MAX: 1000000000, QMAX: 1000000, MMAX: 1000000, KMAX: 1000000,
    // n / d rounded half up (away from zero for n < 0), d > 0, exact for |n| < 2^53
    rdiv: function (n, d) {
      if (n < 0) return -Marge.rdiv(-n, d);
      var q = Math.floor(n / d), r = n - q * d;
      if (r < 0) { q -= 1; r += d; }
      if (r >= d) { q += 1; r -= d; }
      return 2 * r >= d ? q + 1 : q;
    },
    // floor(n / d), n >= 0, d > 0
    fdiv: function (n, d) {
      var q = Math.floor(n / d), r = n - q * d;
      if (r < 0) q -= 1; else if (r >= d) q += 1;
      return q;
    },
    vatOf: function (ht, v) { return Marge.rdiv(ht * v, 10000); },
    htOf: function (ttc, v) { return Marge.rdiv(ttc * 10000, 10000 + v); },
    // o: {cost (cents, purchase costs included) or null, price (cents) or null, basis ('ht' | 'ttc'), mode ('markup',
    // 'margin_rate', 'coefficient_ht', 'coefficient_ttc', 'margin_amount' or null), value, vat (hundredths of a percent),
    // extra (cents), qty, food}
    compute: function (o) {
      var M = Marge, ht, ttc, cost = o.cost, dir, p, b;
      var fromPrice = function () {
        if (o.basis === "ttc") { ttc = o.price; ht = M.htOf(ttc, o.vat); } else { ht = o.price; ttc = ht + M.vatOf(ht, o.vat); }
      };
      if (o.cost !== null && o.price !== null) {
        dir = "cost_and_price"; fromPrice();
      } else if (o.cost !== null) {
        dir = "price_from_cost"; b = "ht";
        if (o.mode === "markup") p = M.rdiv(cost * (10000 + o.value), 10000);
        else if (o.mode === "margin_rate") p = M.rdiv(cost * 10000, 10000 - o.value);
        else if (o.mode === "coefficient_ht") p = M.rdiv(cost * o.value, 10000);
        else if (o.mode === "coefficient_ttc") { p = M.rdiv(cost * o.value, 10000); b = "ttc"; }
        else p = cost + o.value;
        if (b === "ttc") { ttc = p; ht = M.htOf(p, o.vat); } else { ht = p; ttc = ht + M.vatOf(ht, o.vat); }
      } else {
        dir = "cost_from_price"; fromPrice();
        if (o.mode === "markup") cost = M.fdiv(ht * 10000, 10000 + o.value);
        else if (o.mode === "margin_rate") cost = M.fdiv(ht * (10000 - o.value), 10000);
        else if (o.mode === "coefficient_ht") cost = M.fdiv(ht * 10000, o.value);
        else if (o.mode === "coefficient_ttc") cost = M.fdiv(ttc * 10000, o.value);
        else cost = ht - o.value;
      }
      var m = ht - cost;
      var r = { dir: dir, cost: cost, extra: o.extra, purchase: cost - o.extra, ht: ht, vat: ttc - ht, ttc: ttc, margin: m,
                markup: cost > 0 ? M.rdiv(m * 10000, cost) : null, mrate: ht > 0 ? M.rdiv(m * 10000, ht) : null,
                kht: cost > 0 ? M.rdiv(ht * 10000, cost) : null, kttc: cost > 0 ? M.rdiv(ttc * 10000, cost) : null,
                qty: o.qty, belowCost: ht < cost, foodThreshold: null, belowFood: null };
      if (o.food) { r.foodThreshold = M.rdiv(cost * 11, 10); r.belowFood = ht * 10 < cost * 11; }
      return r;
    },
    coefText: function (k) {
      if (k === null) return "—";
      var d = 4;
      while (d > 2 && k % Math.pow(10, 4 - d + 1) === 0) d--;
      return fmt(k / 10000, d);
    },
    pctText: function (h) { return h === null ? "—" : fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); },
    vatText: function (v) { return fmt(v / 100, v % 100 === 0 ? 0 : (v % 10 === 0 ? 1 : 2)) + (CP.lang === "en" ? "%" : " %"); },
    cents: function (s) { var x = num(s); return isFinite(x) ? Math.round(x * 100) : NaN; },
    // a rate typed by the user, as an integer number of 1/scale, or null if it has more decimals than allowed
    scaled: function (s, scale) {
      var x = num(String(s || "").replace("%", ""));
      if (!isFinite(x)) return NaN;
      var n = Math.round(x * scale);
      return Math.abs(x * scale - n) > 1e-6 ? null : n;
    },
    render: function () {
      var M = Marge, out = $("#result"), mode = $("#mg-mode").value;
      var fromCost = mode.indexOf("cost_") === 0, kind = mode.split("_")[1];
      var show = function (id, on) { var el = document.getElementById(id); if (el) el.hidden = !on; };
      show("mg-cost-box", fromCost); show("mg-price-box", !fromCost || kind === "price");
      show("mg-markup-box", kind === "markup"); show("mg-mrate-box", kind === "rate"); show("mg-coef-box", kind === "coef");
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var extraS = String($("#mg-costs").value || "").trim(), extra = extraS === "" ? 0 : M.cents(extraS);
      var qtyS = String($("#mg-qty").value || "").trim(), qty = qtyS === "" ? 1 : num(qtyS);
      var vat = parseInt($("#mg-vat").value, 10), food = $("#mg-food").checked;
      if (!isFinite(extra) || extra < 0 || !isFinite(qty)) return fill();
      if (extra > M.MAX || qty < 1 || qty > M.QMAX || qty !== Math.floor(qty)) return bad("mg_err_max");
      var cost = null, price = null, md = null, value = null, x;
      if (fromCost) {
        x = M.cents($("#mg-cost").value);
        if (!isFinite(x) || x < 0) return fill();
        if (x > M.MAX) return bad("mg_err_max");
        cost = x + extra;
        if (cost <= 0) return fill();
        if (cost > M.MAX) return bad("mg_err_max");
      }
      if (!fromCost || kind === "price") {
        x = M.cents($("#mg-price").value);
        if (!isFinite(x) || x <= 0) return fill();
        if (x > M.MAX) return bad("mg_err_max");
        price = x;
      }
      if (kind === "markup") {
        x = M.scaled($("#mg-markup").value, 100);
        if (x !== null && !isFinite(x)) return fill();
        if (x === null || x < 0 || x > M.MMAX) return bad("mg_err_markup");
        md = "markup"; value = x;
      } else if (kind === "rate") {
        x = M.scaled($("#mg-mrate").value, 100);
        if (x !== null && !isFinite(x)) return fill();
        if (x === null || x < 0 || x >= 10000) return bad("mg_err_mrate");
        md = "margin_rate"; value = x;
      } else if (kind === "coef") {
        x = M.scaled($("#mg-coef").value, 10000);
        if (x !== null && !isFinite(x)) return fill();
        if (x === null || x <= 0 || x > M.KMAX) return bad("mg_err_coef");
        md = $("#mg-coefbasis").value === "ht" ? "coefficient_ht" : "coefficient_ttc"; value = x;
      }
      var r = M.compute({ cost: cost, price: price, basis: $("#mg-basis").value, mode: md, value: value, vat: vat, extra: extra, qty: qty, food: food });
      if (r.dir === "cost_from_price" && (r.cost <= 0 || r.purchase < 0)) return bad("mg_err_zero");
      if (Math.max(r.ht, r.ttc) > M.MAX) return bad("mg_err_max");
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h;
      if (r.dir === "cost_from_price") h = "<div class='big'><span>" + t("mg_big_cost") + "</span><strong>" + e(r.cost) + "</strong></div>";
      else if (r.dir === "price_from_cost") h = "<div class='big'><span>" + t("mg_big_ttc") + "</span><strong>" + e(r.ttc) + "</strong></div>";
      else h = "<div class='big'><span>" + t("mg_r_margin") + "</span><strong>" + e(r.margin) + "</strong></div>";
      if (r.extra > 0) h += kv(t("mg_r_purchase"), e(r.purchase)) + kv(t("mg_r_costs"), e(r.extra));
      h += kv(t("mg_r_cost"), e(r.cost));
      h += kv(t("mg_r_ht"), e(r.ht));
      h += kv(t("mg_r_vat", { r: M.vatText(vat) }), e(r.vat));
      h += kv(t("mg_r_ttc"), e(r.ttc), "total");
      h += kv(t("mg_r_margin"), e(r.margin));
      h += kv(t("mg_r_markup"), M.pctText(r.markup));
      h += kv(t("mg_r_mrate"), M.pctText(r.mrate));
      h += kv(t("mg_r_kht"), M.coefText(r.kht));
      h += kv(t("mg_r_kttc"), M.coefText(r.kttc));
      if (r.margin >= 0) h += chart([{ l: t("mg_ch_cost"), v: r.cost }, { l: t("mg_ch_margin"), v: r.margin }, { l: t("mg_ch_vat"), v: r.vat }]);
      if (r.margin > 0) h += offerLine("main", { x: e(r.margin) });   // under the figures (the margin per unit is one of them)
      if (r.qty > 1) {
        h += "<p class='small'><b>" + esc(t("mg_totals", { q: fmt(r.qty, 0) })) + "</b></p><div class='table-wrap'><table class='data' id='mg-totals'><thead><tr><th>" +
             esc(t("mg_col_item")) + "</th><th>" + esc(t("mg_col_total")) + "</th></tr></thead><tbody>";
        [["mg_t_cost", r.cost], ["mg_t_ht", r.ht], ["mg_t_vat", r.vat], ["mg_t_ttc", r.ttc], ["mg_t_margin", r.margin]].forEach(function (c) {
          h += "<tr><th>" + esc(t(c[0])) + "</th><td>" + e(c[1] * r.qty) + "</td></tr>";
        });
        h += "</tbody></table></div>";
      }
      var notes = [r.dir === "cost_from_price" ? t("mg_note_max") : t("mg_note_round")];
      if (r.extra > 0) notes.push(t("mg_note_costs"));
      if (vat === 0) notes.push(t("mg_note_vat0"));
      if (r.belowCost) notes.push(t("mg_note_loss"));
      else if (food && r.belowFood) notes.push(t("mg_note_food", { s: e(r.foodThreshold) }));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Break-even point (seuil de rentabilité, point mort)
  // Same rules as the breakevenfr engine of the CalcPronto AI tools: seuil de rentabilité = fixed costs / taux de marge
  // sur coûts variables (Bpifrance Création), units = fixed costs / unit contribution margin (economie.gouv.fr), point
  // mort = break-even / expected turnover x 365 or 360 days, day of the year = next whole day, date = start + day - 1
  // (365 days only). Amounts in integer cents, exact arithmetic with BigInt: break-even turnover rounded up to the cent,
  // units up to a whole unit, days and months in tenths rounded up; result and safety margin rounded half up (away from
  // zero). A contribution margin rate below 0,01 % has no realistic break-even point; the point mort and the share of
  // the safety margin are given while the break-even is at most 100 times the expected turnover.
  var Seuil = {
    MAX: 100000000000, UMAX: 1000000000, QMAX: 1000000000, VATS: [2000, 1300, 1000, 850, 550, 210, 175, 105, 90, 0],
    rdiv: function (n, d) { return n < 0n ? -Seuil.rdiv(-n, d) : (2n * n + d) / (2n * d); },     // BigInt, d > 0
    cdiv: function (n, d) { return n >= 0n ? (n + d - 1n) / d : -((-n) / d); },                    // BigInt, d > 0
    htOf: function (ttc, v) { return Number(Seuil.rdiv(BigInt(ttc) * 10000n, BigInt(10000 + v))); },
    // o: {fixed, mode ('turnover' | 'unit' | 'rate'), turnover, variable, price (HT), unitVar, qty, rate (hundredths),
    // target, basis (365 | 360), period ('year' | 'month')}: integers (cents) or null. Returns integers or null.
    compute: function (o) {
      var S = Seuil, B = BigInt, num, den, ca = o.turnover;
      if (o.mode === "turnover") { num = B(o.turnover - o.variable); den = B(o.turnover); }
      else if (o.mode === "unit") { num = B(o.price - o.unitVar); den = B(o.price); if (o.qty !== null) ca = o.qty * o.price; }
      else { num = B(o.rate); den = 10000n; }
      var N = function (x) { return x === null ? null : Number(x); };
      var r = { mode: o.mode, period: o.period, basis: o.basis, fixed: o.fixed, price: o.price, unitVar: o.unitVar,
                unitMargin: o.mode === "unit" ? o.price - o.unitVar : null, qty: o.qty, turnover: ca, variable: null, margin: null,
                rate: N(S.rdiv(num * 10000n, den)), reachable: num > 0n, low: false, profit: null, sr: null, srMonth: null, srYear: null,
                units: null, safety: null, safetyPct: null, pmDays: null, pmDay: null, pmMonths: null, pmReached: null,
                target: o.target, targetTurnover: null, targetUnits: null };
      var fixed = B(o.fixed);
      if (ca !== null) {
        var cab = B(ca);
        r.margin = o.mode === "turnover" ? o.turnover - o.variable : N(S.rdiv(cab * num, den));
        r.variable = ca - r.margin;
        r.profit = N(S.rdiv(cab * num - fixed * den, den));
      }
      if (num <= 0n) return r;
      if (num * 10000n < den) { r.low = true; return r; }
      var need = fixed * den, basis = B(o.basis);
      r.sr = N(S.cdiv(need, num));
      if (o.period === "year") { r.srYear = r.sr; r.srMonth = N(S.cdiv(need, num * 12n)); }
      else { r.srMonth = r.sr; r.srYear = N(S.cdiv(need * 12n, num)); }
      if (o.price !== null) r.units = N(S.cdiv(need, num * B(o.price)));
      if (ca !== null && ca > 0) {
        var c = B(ca), gap = c * num - need;
        r.safety = N(S.rdiv(gap, num));
        if (need <= 100n * num * c) {
          r.safetyPct = N(S.rdiv(gap * 10000n, num * c));
          r.pmDays = N(S.cdiv(need * basis * 10n, num * c));
          r.pmDay = N(S.cdiv(need * basis, num * c));
          r.pmMonths = N(S.cdiv(need * 120n, num * c));
          r.pmReached = need <= num * c;
        }
      }
      if (o.target !== null) {
        var ft = (fixed + B(o.target)) * den;
        r.targetTurnover = N(S.cdiv(ft, num));
        if (o.price !== null) r.targetUnits = N(S.cdiv(ft, num * B(o.price)));
      }
      return r;
    },
    cents: function (s) { var x = num(s); return isFinite(x) ? Math.round(x * 100) : NaN; },
    pctText: function (h) { return fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); },
    render: function () {
      var S = Seuil, out = $("#result"), mode = $("#sr-mode").value, basisP = $("#sr-basis").value;
      var show = function (id, on) { var el = document.getElementById(id); if (el) el.hidden = !on; };
      show("sr-ca-box", mode !== "unit"); show("sr-cv-box", mode === "turnover"); show("sr-rate-box", mode === "rate");
      show("sr-cvu-box", mode === "unit"); show("sr-qty-box", mode === "unit"); show("sr-vat-box", basisP === "ttc");
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var opt = function (id) { var s = String($(id).value || "").trim(); return s === "" ? null : S.cents(s); };
      var period = $("#sr-period").value, basis = parseInt($("#sr-days").value, 10), vat = parseInt($("#sr-vat").value, 10);
      var fixed = S.cents($("#sr-fixed").value);
      if (!isFinite(fixed) || fixed <= 0) return fill();
      if (fixed > S.MAX) return bad("sr_err_max");
      var target = opt("#sr-target"), priceIn = opt("#sr-price"), price = null, ca = null, cv = null, cvu = null, qty = null, rate = null;
      if (target !== null && (!isFinite(target) || target < 0)) return fill();
      if (target !== null && target > S.MAX) return bad("sr_err_max");
      if (priceIn !== null) {
        if (!isFinite(priceIn) || priceIn <= 0) return fill();
        if (priceIn > S.UMAX) return bad("sr_err_max");
        price = basisP === "ttc" ? S.htOf(priceIn, vat) : priceIn;
        if (price <= 0) return fill();
      }
      if (mode === "unit") {
        if (price === null) return fill();
        cvu = S.cents($("#sr-cvu").value);
        if (!isFinite(cvu) || cvu < 0) return fill();
        if (cvu > S.UMAX) return bad("sr_err_max");
        var qs = String($("#sr-qty").value || "").trim();
        if (qs !== "") {
          qty = num(qs);
          if (!isFinite(qty)) return fill();
          if (qty < 1 || qty > S.QMAX || qty !== Math.floor(qty)) return bad("sr_err_qty");
          if (qty * price > S.MAX) return bad("sr_err_max");
        }
      } else {
        ca = opt("#sr-ca");
        if (ca !== null && (!isFinite(ca) || ca <= 0)) return fill();
        if (ca !== null && ca > S.MAX) return bad("sr_err_max");
        if (mode === "turnover") {
          if (ca === null) return fill();
          cv = S.cents($("#sr-cv").value);
          if (!isFinite(cv) || cv < 0) return fill();
          if (cv > S.MAX) return bad("sr_err_max");
        } else {
          var x = num(String($("#sr-rate").value || "").replace("%", ""));
          if (!isFinite(x)) return fill();
          rate = Math.round(x * 100);
          if (Math.abs(x * 100 - rate) > 1e-6 || rate <= 0 || rate > 10000) return bad("sr_err_rate");
        }
      }
      var r = S.compute({ fixed: fixed, mode: mode, turnover: ca, variable: cv, price: price, unitVar: cvu, qty: qty, rate: rate,
                          target: target, basis: basis, period: period });
      if (r.low) return bad("sr_err_low");
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var per = period === "year" ? "year" : "month", other = period === "year" ? "month" : "year", h;
      if (r.reachable) h = "<div class='big'><span>" + esc(t("sr_big_" + per)) + "</span><strong>" + e(r.sr) + "</strong></div>";
      else h = "<div class='big'><span>" + esc(t("sr_big_" + per)) + "</span><strong>" + esc(t("sr_big_none")) + "</strong></div>";
      h += kv(t("sr_r_rate"), r.rate > 0 ? S.pctText(r.rate) : "—");
      if (r.unitMargin !== null) h += kv(t("sr_r_unit_margin"), e(r.unitMargin));
      if (basisP === "ttc" && price !== null) h += kv(t("sr_r_price_ht"), e(price));
      if (r.reachable) {
        h += kv(t("sr_r_" + other), e(other === "month" ? r.srMonth : r.srYear));
        if (r.units !== null) h += kv(t("sr_r_units"), fmt(r.units, 0));
      }
      if (r.turnover !== null) {
        h += kv(r.qty !== null ? t("sr_r_ca_qty", { q: fmt(r.qty, 0) }) : t("sr_r_ca"), e(r.turnover));
        h += kv(t("sr_r_cv"), e(r.variable)) + kv(t("sr_r_margin"), e(r.margin)) + kv(t("sr_r_fixed"), e(r.fixed));
        h += kv(t(r.profit < 0 ? "sr_r_loss" : "sr_r_profit"), e(r.profit), "total");
        if (r.safety !== null) h += kv(t("sr_r_safety"), e(r.safety) + (r.safetyPct !== null ? " (" + S.pctText(r.safetyPct) + ")" : ""));
        if (r.pmDays !== null) {
          var days = t("sr_days", { d: fmt(r.pmDays / 10, 1) });
          h += kv(t("sr_r_pm", { b: String(basis) }), r.pmReached ? days + " · " + esc(t("sr_day", { n: String(r.pmDay) })) : esc(t("sr_pm_not")) + " (" + days + ")");
          if (r.pmReached) h += kv(t("sr_r_months"), t("sr_months", { m: fmt(r.pmMonths / 10, 1) }));
          var st = dayNum($("#sr-start").value);
          if (r.pmReached && basis === 365 && isFinite(st)) h += kv(t("sr_r_date"), showDate(st + r.pmDay - 1));
        }
      }
      if (r.targetTurnover !== null) {
        h += kv(t("sr_r_target", { x: e(r.target) }), e(r.targetTurnover));
        if (r.targetUnits !== null) h += kv(t("sr_r_target_units"), fmt(r.targetUnits, 0));
      }
      if (r.turnover !== null && r.profit >= 0) h += chart([{ l: t("sr_ch_var"), v: r.variable }, { l: t("sr_ch_fixed"), v: r.fixed }, { l: t("sr_ch_profit"), v: r.profit }]);
      if (r.reachable && r.sr > 0) h += offerLine(per, { x: e(r.sr) });   // under the figures, before the notes
      var notes = [];
      if (!r.reachable) notes.push(t("sr_note_none"));
      else {
        notes.push(t("sr_note_round"));
        if (r.pmReached === false) notes.push(t("sr_note_loss"));
        if (r.pmDays !== null) notes.push(t("sr_note_season", { b: String(basis) }));
        else if (r.safety !== null) notes.push(t("sr_note_far"));
      }
      if (basisP === "ttc" && price !== null) notes.push(t("sr_note_ttc"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Car trip cost (coût d'un trajet, covoiturage)
  // Same rules as the tripcostfr engine of the CalcPronto AI tools: energy used = km x consumption / 100 (hundredths of
  // a litre or kWh, half up); energy cost from the exact product km x consumption / 100 x price, rounded half up to the
  // cent; tolls entered for one way (doubled for a round trip, like the distance), parking for the whole trip; cost per
  // km in thousandths of a euro and per occupant to the cent, half up. Carpooling cap per passenger (BOFiP
  // BOI-IR-BASE-10-10-10-10 § 80 to 130, code des transports R3132-1): the higher of the real costs and the barème
  // kilométrique (km x rate per km of the first band of the 2026 car scale, ikfr engine; x 1,2 for an electric car; no
  // toll added), divided by the occupants (driver included) and rounded DOWN to the cent. Integers, BigInt products.
  // Reference prices: DGEC monthly average of November 2026 (c€/l x 100) and the regulated electricity tariff Base 6 kVA
  // since 1 August 2026 (0,2001 €/kWh), in ten-thousandths of a euro.
  var Trajet = {
    REF: { diesel: 21046, e10: 19707, e5: 20244, sp98: 20619, lpg: 10537, electric: 2001 },
    SCALE: { 3: 529, 4: 606, 5: 636, 6: 665, 7: 697 },
    MAXKM: 200000, MAXCONS: 10000, MAXPRICE: 100000, MAXAMT: 1000000, MAXASK: 10000000,
    DEFCONS: { fuel: 600, electric: 1700 },   // default consumptions of the form (hundredths per 100 km)
    lastEnergy: null,
    rdiv: function (n, d) { return (2n * n + d) / (2n * d); },                 // BigInt, n >= 0, d > 0
    // non-negative decimal text -> round_half_up(value x 10^k) as an integer; NaN if not a number, -1 if negative
    dec: function (v, k) {
      var s = String(v === null || v === undefined ? "" : v).trim().replace(/[\s  '€]/g, "");
      if (s.indexOf(",") >= 0 && s.indexOf(".") >= 0) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
      else s = s.replace(",", ".");
      if (/^-\d*\.?\d+$/.test(s)) return -1;
      var m = /^(\d*)(?:\.(\d*))?$/.exec(s);
      if (!m || (m[1] === "" && !m[2])) return NaN;
      var frac = (m[2] || "") + "0".repeat(k + 1), whole = m[1] === "" ? "0" : m[1];
      if (whole.length > 12) return Infinity;
      var n = Number(whole) * Math.pow(10, k) + (k ? Number(frac.slice(0, k)) : 0);
      return frac.charAt(k) >= "5" ? n + 1 : n;
    },
    cls: function (cv) { return cv <= 3 ? 3 : (cv >= 7 ? 7 : cv); },
    // o: {dist (tenths of km, one way), cons (hundredths per 100 km), price (1/10 000 €), tolls (cents, one way),
    // parking (cents), rt (bool), occ (1-9), mils (rate per km in thousandths of € or null), electric, asked (cents or null)}
    compute: function (o) {
      var X = Trajet, B = BigInt, trips = o.rt ? 2 : 1, d = B(o.dist * trips), N = Number;
      var energyCost = N(X.rdiv(d * B(o.cons) * B(o.price), 10000000n));
      var tolls = o.tolls * trips, total = energyCost + tolls + o.parking;
      var r = { trips: trips, distance: o.dist * trips, energyUsed: N(X.rdiv(d * B(o.cons), 1000n)), energyCost: energyCost,
                energyPer100: N(X.rdiv(B(o.cons) * B(o.price), 10000n)), tolls: tolls, parking: o.parking, total: total,
                perKm: N(X.rdiv(B(total) * 100n, d)), per100: N(X.rdiv(B(total) * 1000n, d)), occ: o.occ,
                perPerson: N(X.rdiv(B(total), B(o.occ))), passengers: o.occ - 1, realMax: null, scaleValue: null, scaleMax: null,
                maxPP: null, method: null, paxMax: null, askedOk: null, askedTotal: null, driverKeeps: null };
      if (o.occ < 2) return r;
      r.realMax = Math.floor(total / o.occ);
      if (o.mils !== null) {
        var x = d * B(o.mils) * (o.electric ? 120n : 100n);
        r.scaleValue = N(X.rdiv(x, 10000n));
        r.scaleMax = N(x / (10000n * B(o.occ)));
      }
      r.maxPP = r.realMax; r.method = "real_costs";
      if (r.scaleMax !== null && r.scaleMax > r.maxPP) { r.maxPP = r.scaleMax; r.method = "scale"; }
      r.paxMax = r.maxPP * (o.occ - 1);
      if (o.asked !== null) {
        r.askedOk = o.asked <= r.maxPP; r.askedTotal = o.asked * (o.occ - 1); r.driverKeeps = Math.max(total - r.askedTotal, 0);
      }
      return r;
    },
    cur: function (x, d) {
      return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
    },
    pdig: function (p) { return p % 100 === 0 ? 2 : (p % 10 === 0 ? 3 : 4); },
    fmtPrice: function (p) { return Trajet.cur(p / 10000, Trajet.pdig(p)); },
    inputPrice: function (p) { return fmt(p / 10000, Trajet.pdig(p)).replace(/[\s  ]/g, ""); },
    render: function () {
      var X = Trajet, out = $("#result"), en = $("#tc-energy").value, el = en === "electric", ref = X.REF[en];
      var show = function (id, on) { var n = document.getElementById(id); if (n) n.hidden = !on; };
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      $("#tc-cons-label").textContent = t(el ? "tc_cons_kwh" : "tc_cons_l");
      $("#tc-price-label").textContent = t(el ? "tc_price_kwh" : "tc_price_l");
      var pf = $("#tc-price");
      if (X.lastEnergy !== en) {
        var prev = X.lastEnergy ? X.REF[X.lastEnergy] : undefined, cur = String(pf.value || "").trim();
        if (cur === "" || (prev !== undefined && X.dec(cur, 4) === prev)) pf.value = ref !== undefined ? X.inputPrice(ref) : "";
        if (X.lastEnergy && (X.lastEnergy === "electric") !== el) {       // fuel <-> electric: swap the default consumption
          var cf = $("#tc-cons");
          if (X.dec(cf.value, 2) === (el ? X.DEFCONS.fuel : X.DEFCONS.electric)) cf.value = String((el ? X.DEFCONS.electric : X.DEFCONS.fuel) / 100);
        }
        X.lastEnergy = en;
      }
      $("#tc-price-help").textContent = ref === undefined ? t("tc_price_e85")
        : (el ? t("tc_price_ref_el", { p: X.fmtPrice(ref) }) : t("tc_price_ref", { m: t("tc_month"), p: X.fmtPrice(ref) }));
      var occ = parseInt($("#tc-occ").value, 10), rt = $("#tc-rt").value === "two";
      show("tc-cp-box", occ >= 2);
      var dist = X.dec($("#tc-dist").value, 1);
      if (isNaN(dist)) return fill();
      if (dist <= 0 || dist > X.MAXKM) return bad("tc_err_dist");
      var cons = X.dec($("#tc-cons").value, 2);
      if (isNaN(cons)) return fill();
      if (cons <= 0 || cons > X.MAXCONS) return bad("tc_err_cons");
      var ps = String(pf.value || "").trim(), price;
      if (ps === "") { if (ref === undefined) return fill(); price = ref; }
      else {
        price = X.dec(ps, 4);
        if (isNaN(price)) return fill();
        if (price <= 0 || price > X.MAXPRICE) return bad("tc_err_price");
      }
      var amt = function (id) { var s = String($(id).value || "").trim(); return s === "" ? 0 : X.dec(s, 2); };
      var tolls = amt("#tc-tolls"), parking = amt("#tc-parking");
      if (isNaN(tolls) || isNaN(parking)) return fill();
      if (tolls < 0 || parking < 0 || tolls > X.MAXAMT || parking > X.MAXAMT) return bad("tc_err_amount");
      var mils = null, cvc = null, asked = null;
      if (occ >= 2) {
        var cs = String($("#tc-cv").value || "").trim();
        if (cs !== "") {
          var cv = num(cs);
          if (!isFinite(cv) || cv < 1 || cv > 100 || cv !== Math.floor(cv)) return bad("tc_err_cv");
          cvc = X.cls(cv); mils = X.SCALE[cvc];
        }
        var as = String($("#tc-asked").value || "").trim();
        if (as !== "") {
          asked = X.dec(as, 2);
          if (isNaN(asked)) return fill();
          if (asked < 0 || asked > X.MAXASK) return bad("tc_err_asked");
        }
      }
      var r = X.compute({ dist: dist, cons: cons, price: price, tolls: tolls, parking: parking, rt: rt, occ: occ, mils: mils,
                          electric: el, asked: asked });
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var km = function (tenths) { return t("tc_km", { x: fmt(tenths / 10, tenths % 10 ? 1 : 0) }); };
      var h = "<div class='big'><span>" + esc(t("tc_big")) + "</span><strong>" + e(r.total) + "</strong></div>";
      h += kv(t("tc_r_dist"), rt ? esc(t("tc_r_dist_rt", { d: km(r.distance) })) : km(r.distance));
      h += kv(t(el ? "tc_r_used_kwh" : "tc_r_used_l"), fmt(r.energyUsed / 100, 2) + (el ? " kWh" : " L"));
      h += kv(t(el ? "tc_r_cost_kwh" : "tc_r_cost_l"), e(r.energyCost));
      h += kv(t("tc_r_price"), esc(t(el ? "tc_per_kwh" : "tc_per_l", { p: X.fmtPrice(price) })) + (price === ref ? " (" + esc(t(el ? "tc_ref_el" : "tc_ref")) + ")" : ""));
      if (r.tolls > 0) h += kv(t("tc_r_tolls"), e(r.tolls));
      if (r.parking > 0) h += kv(t("tc_r_parking"), e(r.parking));
      h += kv(t("tc_r_km"), X.cur(r.perKm / 1000, 3)) + kv(t("tc_r_100"), e(r.per100));
      if (occ >= 2) h += kv(t("tc_r_pp", { n: String(occ) }), e(r.perPerson));
      h += chart([{ l: t("tc_ch_energy"), v: r.energyCost }, { l: t("tc_ch_tolls"), v: r.tolls }, { l: t("tc_ch_parking"), v: r.parking }]);
      if (occ >= 2) {
        h += kv(t("tc_r_cap"), e(r.maxPP), "total");
        h += kv(t("tc_r_real", { n: String(occ) }), e(r.realMax));
        if (mils !== null) {
          var lab = cvc === 3 ? t("tc_cv_3") : (cvc === 7 ? t("tc_cv_7") : t("tc_cv_n", { n: String(cvc) }));
          if (el) lab = t("tc_cv_el", { c: lab });
          h += kv(t("tc_r_scale", { cv: lab, v: e(r.scaleValue), n: String(occ) }), e(r.scaleMax));
        }
        h += kv(t("tc_r_pax", { p: String(occ - 1) }), e(r.paxMax));
        if (asked !== null) {
          h += kv(t("tc_r_asked"), e(asked) + " · " + esc(t(r.askedOk ? "tc_asked_ok" : "tc_asked_over")));
          h += kv(t("tc_r_driver"), e(r.driverKeeps));
        }
      }
      var notes = [];
      if (rt) notes.push(t("tc_note_rt"));
      if (el) notes.push(t("tc_note_el"));
      if (occ >= 2) { notes.push(t("tc_note_cp")); if (mils === null) notes.push(t("tc_note_cv")); if (asked !== null && !r.askedOk) notes.push(t("tc_note_over")); }
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French electric car aid (coup de pouce VPE, ex-bonus écologique)
  // Same rules as the evbonusfr engine of the CalcPronto AI tools (operations engaged from 1 September 2026): income decile
  // = RFR / parts <= ceiling (arrêté du 16 juillet 2026: 1 970 ... 35 880 € per part, compared exactly in integers: RFR
  // in cents <= ceiling x parts in hundredths), précarité = deciles 1-3, modestes = 4-5, gros rouleur = 6-8 with more than
  // 12 000 km a year for work and an order before 1 January 2027; coefficient applied to the 49 100 kWh cumac of the fiche
  // TRA-EQ-117: 9 / 15 / 15 / 9, or 12 / 20 / 20 / 12 for a car and battery made in the EEA, 1 if the car does not meet
  // the conditions (environmental score, 47 000 € TTC, < 2 400 kg). Value of the certificates = kWh cumac x € per MWh cumac
  // (reference 8,00 € classique, 12,90 € précarité), to the euro; indicative aid to the nearest 100 €. Integers only.
  var BonusVE = {
    FORFAIT: 49100,
    CEIL: [1970, 7640, 11250, 14130, 16880, 19600, 22770, 27310, 35880],
    COEF: { false: { precarite: 9, modeste: 15, gros_rouleur: 15, autre: 9 }, true: { precarite: 12, modeste: 20, gros_rouleur: 20, autre: 12 } },
    REF: { classique: 800, precarite: 1290 },              // cents per MWh cumac
    TABLE: [600, 700, 800, 900, 1000, 1100, 1200, 1300],
    MAXPRICE: 4700000, MASSBELOW: 240000,                  // cents; hundredths of a kg
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    decile: function (rfr, parts) {
      for (var i = 0; i < 9; i++) if (rfr <= BonusVE.CEIL[i] * parts) return i + 1;
      return 10;
    },
    category: function (d, hm, before) {
      if (d <= 3) return "precarite";
      if (d <= 5) return "modeste";
      if (d <= 8 && hm && before) return "gros_rouleur";
      return "autre";
    },
    // rfr: cents; parts: hundredths; value: cents per MWh cumac or null
    core: function (rfr, parts, eea, hm, before, ecoOk, priceOk, massOk, period, value) {
      var X = BonusVE, d = X.decile(rfr, parts), cat = X.category(d, hm, before), kind = d <= 3 ? "precarite" : "classique";
      var bon = ecoOk && priceOk && massOk && period, coef = bon ? X.COEF[eea][cat] : 1, vol = X.FORFAIT * coef;
      var v = value === null ? X.REF[kind] : value, coefO = bon ? X.COEF[!eea][cat] : 1, volO = X.FORFAIT * coefO;
      return { decile: d, category: cat, kind: kind, bonified: bon, coefficient: coef, volume: vol, valueCents: v,
               valueEur: X.rdiv(vol * v, 100000), indicative: X.rdiv(vol * v, 10000000) * 100,
               coefOther: coefO, volumeOther: volO, valueEurOther: X.rdiv(volO * v, 100000),
               table: X.TABLE.map(function (x) { return X.rdiv(vol * x, 100000); }),
               perPart: X.rdiv(rfr, parts), rfrMax: X.CEIL.map(function (c) { return Math.floor(c * parts / 100); }) };
    },
    eur0: function (x) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(x); },
    eur2: function (c) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(c / 100); },
    parts: function (h) { return fmt(h / 100, h % 100 === 0 ? 0 : (h % 10 === 0 ? 1 : 2)); },
    render: function () {
      var X = BonusVE, out = $("#result"), dec = Trajet.dec;
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var rfr = dec($("#bv-rfr").value, 2);
      if (isNaN(rfr)) return fill();
      if (rfr < 0 || rfr > 1000000000) return bad("bv_err_rfr");
      var parts = dec($("#bv-parts").value, 2);
      if (isNaN(parts)) return fill();
      if (parts < 100 || parts > 3000 || parts % 25 !== 0) return bad("bv_err_parts");
      var ps = String($("#bv-price").value || "").trim(), price = null;
      if (ps !== "") { price = dec(ps, 2); if (isNaN(price)) return fill(); if (price <= 0 || price > 100000000) return bad("bv_err_price"); }
      var ms = String($("#bv-mass").value || "").trim(), mass = null;
      if (ms !== "") { mass = dec(ms, 2); if (isNaN(mass)) return fill(); if (mass < 30000 || mass > 1000000) return bad("bv_err_mass"); }
      var vs = String($("#bv-value").value || "").trim(), value = null;
      if (vs !== "") { value = dec(vs, 2); if (isNaN(value)) return fill(); if (value <= 0 || value > 10000) return bad("bv_err_value"); }
      var eco = $("#bv-eco").value === "yes", eea = $("#bv-eea").value === "yes", hm = $("#bv-km").value === "yes";
      var before = $("#bv-date").value === "2026";
      var priceOk = price === null || price <= X.MAXPRICE, massOk = mass === null || mass < X.MASSBELOW;
      var r = X.core(rfr, parts, eea, hm, before, eco, priceOk, massOk, true, value);
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("bv_big")) + "</span><strong>" + X.eur0(r.indicative) + "</strong></div>";
      h += kv(t("bv_r_pp"), X.eur0(r.perPart));
      h += kv(t("bv_r_dec"), r.decile + " (" + esc(t("bv_cat_" + r.category)) + ")");
      if (r.decile <= 9) h += kv(t("bv_r_ceil", { d: String(r.decile), p: X.parts(parts) }), X.eur0(r.rfrMax[r.decile - 1]));
      if (r.bonified) h += kv(t("bv_r_coef"), "×" + r.coefficient + " (" + esc(t(eea ? "bv_coef_eea" : "bv_coef_out")) + ")");
      else {
        var why = [];
        if (!eco) why.push(t("bv_reason_eco"));
        if (!priceOk) why.push(t("bv_reason_price"));
        if (!massOk) why.push(t("bv_reason_mass"));
        h += kv(t("bv_r_coef"), "×1") + "<p class='small'>" + esc(t("bv_r_nobonif", { r: why.join(", ") })) + "</p>";
      }
      h += kv(t("bv_r_vol"), esc(t("bv_kwhc", { v: fmt(r.volume, 0) })) + " (" + esc(t(r.kind === "precarite" ? "bv_type_prec" : "bv_type_cl")) + ")");
      h += kv(t("bv_r_value"), esc(t(value === null ? "bv_val_ref" : "bv_val_ent", { v: X.eur2(r.valueCents) })));
      h += kv(t("bv_r_worth"), X.eur0(r.valueEur), "total");
      if (r.bonified) h += kv(t(eea ? "bv_r_other_out" : "bv_r_other_eea", { c: String(r.coefOther) }), X.eur0(r.valueEurOther));
      h += "<h3>" + esc(t("bv_tab")) + "</h3><div class='table-wrap'><table class='data' id='bv-table'><tbody>";
      X.TABLE.forEach(function (x, i) { h += "<tr><th>" + esc(t("bv_tab_v", { v: X.eur2(x) })) + "</th><td>" + X.eur0(r.table[i]) + "</td></tr>"; });
      h += "</tbody></table></div>";
      var notes = [t("bv_note_round")];
      if (r.category === "gros_rouleur") notes.push(t("bv_note_gr"));
      else if (hm && !before && r.decile >= 6 && r.decile <= 8) notes.push(t("bv_note_gr_end"));
      else if (hm && (r.decile < 6 || r.decile > 8)) notes.push(t("bv_note_gr_dec"));
      if (!r.bonified) notes.push(t("bv_note_nobonif"));
      notes.push(t("bv_note_cond"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French child support (pension alimentaire)
  // Same rules as the childsupportfr engine of the CalcPronto AI tools: reference table of the Ministry of Justice
  // (justice.fr), per child = (monthly net income - 652 €) x rate (tenths of a percent, by number of children 1 to 6
  // and visiting rights), rounded half up to the cent; total = per child x children. Integer cents.
  var ChildSupport = {
    MIN: 65200, MAX: 100000000, CUSTODY: ["reduced", "classic", "alternating"],
    RATES: { reduced: [180, 155, 133, 117, 106, 95], classic: [135, 115, 100, 88, 80, 72], alternating: [90, 78, 67, 59, 53, 48] },
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    per: function (income, custody, n) {
      var base = income - ChildSupport.MIN;
      return base <= 0 ? 0 : ChildSupport.rdiv(base * ChildSupport.RATES[custody][n - 1], 1000);
    },
    // o: {income (cents), children (1 to 6), custody ('reduced' | 'classic' | 'alternating')}
    compute: function (o) {
      var C = ChildSupport, per = C.per(o.income, o.custody, o.children), total = per * o.children, by = {};
      C.CUSTODY.forEach(function (k) { var p = C.per(o.income, k, o.children); by[k] = { rate: C.RATES[k][o.children - 1], per: p, total: p * o.children }; });
      return { base: Math.max(o.income - C.MIN, 0), rate: C.RATES[o.custody][o.children - 1], per: per, total: total, year: total * 12,
               left: o.income - total, share: C.rdiv(total * 10000, o.income), by: by, children: o.children, custody: o.custody, income: o.income };
    },
    pct: function (tenths) { return fmt(tenths / 10, 1) + (CP.lang === "en" ? "%" : "\u00a0%"); },
    render: function () {
      var C = ChildSupport, out = $("#result");
      var income = num($("#pa-income").value), n = +$("#pa-children").value, custody = $("#pa-custody").value;
      if (!isFinite(income) || income <= 0) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (Math.round(income * 100) > C.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("pa_max")) + "</p>"; return; }
      var r = C.compute({ income: Math.round(income * 100), children: n, custody: custody });
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("pa_big") + "</span><strong>" + e(r.total) + "</strong></div>";
      h += kv(t("pa_per_child"), e(r.per));
      h += kv(t("pa_rate"), C.pct(r.rate));
      h += kv(t("pa_base", { m: e(C.MIN) }), e(r.base));
      h += kv(t("pa_year"), e(r.year), "total");
      h += kv(t("pa_share"), fmt(r.share / 100, 2) + (CP.lang === "en" ? "%" : "\u00a0%"));
      h += kv(t("pa_left"), e(r.left));
      h += chart([{ l: t("pa_ch_pension"), v: r.total }, { l: t("pa_ch_left"), v: r.left }]);
      h += "<p class='small'><b>" + esc(t("pa_by_custody")) + "</b></p><div class='table-wrap'><table class='data' id='pa-by'><thead><tr><th>" + esc(t("pa_col_custody")) +
           "</th><th>" + esc(t("pa_col_per")) + "</th><th>" + esc(t("pa_col_total")) + "</th></tr></thead><tbody>";
      C.CUSTODY.forEach(function (k) {
        var b = r.by[k], cell = function (x) { return k === custody ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("pa_custody_" + k)) + " (" + C.pct(b.rate) + ")</th><td>" + cell(e(b.per)) + "</td><td>" + cell(e(b.total)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (r.base <= 0) notes.push(t("pa_note_none", { m: e(C.MIN) }));
      else notes.push(t("pa_note_calc", { i: e(r.income), m: e(C.MIN), r: C.pct(r.rate), p: e(r.per), n: r.children, t: e(r.total) }));
      notes.push(t("pa_note_min", { m: e(C.MIN) }));
      notes.push(t("pa_note_paid"));
      notes.push(t("pa_note_judge"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French family allowances (allocations familiales)
  // Same rules as the allocfamfr engine of the CalcPronto AI tools: % of the BMAF (478,16 € from 1 April 2026) by number
  // of children and income bracket (ceilings of 2026, 2024 income), age supplements, flat-rate allowance at 20,
  // decreasing supplement (D521-1 II), CRDS of 0,5 % rounded down to the cent. Integer cents.
  var AllocFam = {
    BMAF: 47816, RN: 100000, R2: [32000, 16000, 8000], R3: [41000, 20500, 10250], RM: [16000, 8000, 4000], RF: [20234, 10117, 5059],
    CB: [66652, 93276], CC: 6664, MAX: 10000000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },                     // n >= 0, half up
    amount: function (rate) { return AllocFam.rdiv(AllocFam.BMAF * rate, AllocFam.RN); },
    rate: function (n, t) { var A = AllocFam; return n < 2 ? 0 : A.R2[t - 1] + (n - 2) * A.R3[t - 1]; },
    ceilings: function (n) { var A = AllocFam; return [A.CB[0] + A.CC * n, A.CB[1] + A.CC * n]; },
    tranche: function (inc, n) { var p = AllocFam.ceilings(n); return inc <= p[0] * 100 ? 1 : (inc <= p[1] * 100 ? 2 : 3); },
    sups: function (n, k) { return n < 2 ? 0 : (n < 3 ? Math.max(0, k - 1) : k); },
    crds: function (c) { return Math.floor(c * 5 / 1000); },
    comp: function (inc, ceil, monthly) {
      var over = inc - ceil * 100;
      if (monthly <= 0 || over <= 0 || over >= 12 * monthly) return 0;
      return AllocFam.rdiv(ceil * 100 + 12 * monthly - inc, 12);
    },
    table: function (n, sup) {
      var A = AllocFam, out = [];
      for (var t = 1; t <= 3; t++) {
        var af = A.amount(A.rate(n, t)), each = A.amount(A.RM[t - 1]), maj = n >= 2 ? sup * each : 0, tot = af + maj;
        out.push({ tranche: t, af: af, each: each, maj: maj, total: tot, crds: A.crds(tot), net: tot - A.crds(tot) });
      }
      return out;
    },
    // o: {income (cents), children, older (born before 1 March 2012), aged20}. Same integers as compute_core.
    compute: function (o) {
      var A = AllocFam, n = o.children, sup = A.sups(n, o.older), p = A.ceilings(n), t = A.tranche(o.income, n);
      var tab = A.table(n, sup), row = tab[t - 1], comp = 0, compCeil = null;
      if (t > 1 && n >= 2) { compCeil = t === 2 ? p[0] : p[1]; comp = A.comp(o.income, compCeil, row.total); if (!comp) compCeil = null; }
      var nf = n + o.aged20, fok = o.aged20 > 0 && nf >= 3, fp = A.ceilings(nf), ft = A.tranche(o.income, nf);
      var fEach = fok ? A.amount(A.RF[ft - 1]) : 0, fComp = 0;
      if (fok && ft > 1) fComp = A.comp(o.income, ft === 2 ? fp[0] : fp[1], fEach);
      var forfait = fok ? (fEach + fComp) * o.aged20 : 0, allowances = row.total + comp, gross = allowances + forfait, c = A.crds(gross);
      return { children: n, sup: sup, c1: p[0], c2: p[1], tranche: t, rate: A.rate(n, t), af: row.af, each: row.each, maj: row.maj,
               comp: comp, compCeil: compCeil, allowances: allowances, fok: fok, fc1: fp[0], fc2: fp[1], ft: ft, fEach: fEach, fComp: fComp,
               forfait: forfait, gross: gross, crds: c, net: gross - c, yearNet: 12 * (gross - c), table: tab };
    },
    render: function () {
      var A = AllocFam, out = $("#result");
      var income = num($("#af-income").value), n = +$("#af-children").value, k = +$("#af-older").value, m = +$("#af-aged20").value;
      if (!isFinite(income) || income < 0 || String($("#af-income").value || "").trim() === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var inc = Math.round(income * 100);
      if (inc > A.MAX) { out.innerHTML = "<p class='hint'>" + esc(t("af_max")) + "</p>"; return; }
      if (k > n) { out.innerHTML = "<p class='hint'>" + esc(t("af_err_older")) + "</p>"; return; }
      var r = A.compute({ income: inc, children: n, older: k, aged20: m });
      var e = function (c) { return money(c / 100, "EUR"); }, e0 = function (x) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(x); };
      var pc = CP.lang === "en" ? "%" : " %", pct = function (r1000) { return fmt(r1000 / 1000, r1000 % 1000 ? (r1000 % 100 ? 2 : 1) : 0) + pc; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("af_big")) + "</span><strong>" + e(r.net) + "</strong></div>";
      var notes = [];
      if (n >= 2) {
        var trl = r.tranche === 1 ? t("af_tranche_1", { p: e0(r.c1) }) : (r.tranche === 2 ? t("af_tranche_2", { a: e0(r.c1 + 1), p: e0(r.c2) }) : t("af_tranche_3", { p: e0(r.c2) }));
        h += kv(t("af_r_tranche"), esc(trl));
        h += kv(t("af_r_af", { r: pct(r.rate) }), e(r.af));
        if (r.maj) h += kv(t("af_r_maj", { n: r.sup, x: e(r.each) }), e(r.maj));
        if (r.comp) h += kv(t("af_r_comp"), e(r.comp));
      }
      if (r.forfait) h += kv(t("af_r_forfait", { n: m, x: e(r.fEach + r.fComp) }), e(r.forfait));
      h += kv(t("af_r_gross"), e(r.gross), "total") + kv(t("af_r_crds"), "− " + e(r.crds)) + kv(t("af_r_year"), e(r.yearNet));
      h += chart([{ l: t("af_ch_af"), v: r.af }, { l: t("af_ch_maj"), v: r.maj }, { l: t("af_ch_comp"), v: r.comp }, { l: t("af_ch_forfait"), v: r.forfait }]);
      if (n >= 2) {
        h += "<p class='small'><b>" + esc(t("af_h_tranches")) + "</b></p><div class='table-wrap'><table class='data' id='af-by'><thead><tr><th>" + esc(t("af_col_tranche")) +
             "</th><th>" + esc(t("af_col_gross")) + "</th><th>" + esc(t("af_col_paid")) + "</th></tr></thead><tbody>";
        r.table.forEach(function (row) {
          var lbl = row.tranche === 1 ? t("af_row_1", { p: e0(r.c1) }) : (row.tranche === 2 ? t("af_row_2", { a: e0(r.c1 + 1), p: e0(r.c2) }) : t("af_row_3", { p: e0(r.c2) }));
          var cell = function (x) { return row.tranche === r.tranche ? "<b>" + x + "</b>" : x; };
          h += "<tr><th>" + esc(lbl) + "</th><td>" + cell(e(row.total)) + "</td><td>" + cell(e(row.net)) + "</td></tr>";
        });
        h += "</tbody></table></div>";
        if (r.comp) {
          var low = r.table[r.tranche - 1].total;
          notes.push(t("af_note_comp", { p: e0(r.compCeil), m: e(low), r: e(inc), c: e(r.comp), t: t("af_tw_" + r.tranche) }));
          notes.push(t("af_note_end", { p: e(r.compCeil * 100 + 12 * low), m: e(low) }));
        }
        if (r.tranche < 3) notes.push(t("af_note_limit", { p: e0(r.tranche === 1 ? r.c1 : r.c2) }));
        if (k && r.sup < k) notes.push(t("af_note_eldest"));
        notes.push(t("af_note_maj", { x: e(r.table[0].each) }));
      } else {
        h += "<p><b>" + esc(t("af_none")) + "</b></p>";
      }
      if (m && !r.fok) notes.push(t("af_note_forfait_no"));
      else if (m) notes.push(t("af_note_forfait", { p: e0(r.fc1) }));
      notes.push(t("af_note_crds"));
      notes.push(t("af_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Spanish severance pay (indemnización por despido)
  // Same rules as the despidoes engine of the CalcPronto AI tools (Estatuto de los Trabajadores art. 49.1.c, 53.1.b,
  // 56.1, DT 8ª and 11ª; method of the CGPJ tool): daily salary = annual / 365, every started month counts
  // (months = 12 x years + months + 1 if the last day's day >= the first day's day), caps at 30 days a month.
  // Integer arithmetic: days of salary in twelfths (months x days per year), amounts in cents rounded half up.
  var Despido = {
    UNF: 33, UNF_OLD: 45, OBJ: 20, CAP_UNF: 8640, CAP_OLD_MAX: 15120, CAP_OBJ: 4320,     // caps in twelfths of a day
    TEMP: [["2011-12-31", 8], ["2012-12-31", 9], ["2013-12-31", 10], ["2014-12-31", 11], [null, 12]], TEMP_FROM: "2001-03-04",
    REFORM: "2012-02-12", BEFORE_END: "2012-02-11", EXEMPT: 18000000, EXEMPT_FROM: "2014-08-01",
    MIN: "1950-01-01", MAX: "2035-12-31", MAXA: 10000000000,
    KINDS: ["unfair", "objective", "temporary", "disciplinary"],
    date: function (s) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
      if (!m) return null;
      var y = +m[1], mo = +m[2], d = +m[3], dt = new Date(Date.UTC(y, mo - 1, d));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
      return { y: y, m: mo, d: d, t: dt.getTime(), s: m[0] };
    },
    months: function (a, b) { return 12 * (b.y - a.y) + (b.m - a.m) + (b.d >= a.d ? 1 : 0); },
    days: function (a, b) { return Math.round((b.t - a.t) / 86400000) + 1; },
    rd: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    perYearTemp: function (a) {
      if (a.s < Despido.TEMP_FROM) return 0;
      for (var i = 0; i < Despido.TEMP.length; i++) if (Despido.TEMP[i][0] === null || a.s <= Despido.TEMP[i][0]) return Despido.TEMP[i][1];
      return 12;
    },
    // a, b: parsed dates (first and last day worked); annual: gross annual salary in cents; kind: unfair | objective | temporary | disciplinary
    compute: function (a, b, annual, kind) {
      var D = Despido, r = { kind: kind, periods: [], capped: false, rule: null, cap12: null };
      if (kind === "unfair" || kind === "objective") {
        var raw;
        if (kind === "unfair" && a.s < D.REFORM) {
          var be = b.s < D.REFORM ? b : D.date(D.BEFORE_END), m1 = D.months(a, be), d1 = m1 * D.UNF_OLD, d2 = 0;
          r.periods.push({ key: "before", months: m1, perYear: D.UNF_OLD, d12: d1 });
          if (b.s >= D.REFORM) { var m2 = D.months(D.date(D.REFORM), b); d2 = m2 * D.UNF; r.periods.push({ key: "after", months: m2, perYear: D.UNF, d12: d2 }); }
          if (d1 > D.CAP_UNF) { r.cap12 = Math.min(d1, D.CAP_OLD_MAX); r.rule = d1 <= D.CAP_OLD_MAX ? "before" : "42"; }
          else { r.cap12 = D.CAP_UNF; r.rule = "24"; }
          raw = d1 + d2;
        } else {
          var m = D.months(a, b), per = kind === "unfair" ? D.UNF : D.OBJ;
          raw = m * per;
          r.periods.push({ key: "single", months: m, perYear: per, d12: raw });
          r.cap12 = kind === "unfair" ? D.CAP_UNF : D.CAP_OBJ; r.rule = kind === "unfair" ? "24" : "12";
        }
        r.raw12 = raw; r.d12 = Math.min(raw, r.cap12); r.capped = raw > r.cap12;
        r.amount = D.rd(annual * r.d12, 12 * 365);
        r.days = r.d12 / 12;
        r.periods.forEach(function (p) { p.amount = D.rd(annual * p.d12, 12 * 365); });
        r.monthsTotal = r.periods.reduce(function (s, p) { return s + p.months; }, 0);
      } else if (kind === "temporary") {
        r.service = D.days(a, b); r.perYear = D.perYearTemp(a);
        r.amount = D.rd(annual * r.service * r.perYear, 365 * 365);
        r.days = r.service * r.perYear / 365;
      } else { r.amount = 0; r.days = 0; }
      r.daily = D.rd(annual, 365);
      return r;
    },
    exempt: function (a, b, annual, kind) {
      if (kind === "disciplinary") return 0;
      if (kind === "temporary") return null;
      var u = Despido.compute(a, b, annual, "unfair").amount;
      return b.s >= Despido.EXEMPT_FROM ? Math.min(u, Despido.EXEMPT) : u;
    },
    eur: function (c) { return money(c / 100, "EUR"); },
    dstr: function (x) { var w = Math.round(x * 100) / 100; return fmt(w, w === Math.round(w) ? 0 : 2); },
    salary: function (raw) {
      var s = String(raw || "").trim().replace(/€/g, "").replace(/[\s  ]/g, "");
      if (/^\d{1,3}(,\d{3})+$/.test(s) && CP.lang === "en") s = s.replace(/,/g, "");
      else if (/^\d{1,3}(\.\d{3})+$/.test(s) && CP.lang !== "en") s = s.replace(/\./g, "");
      return num(s);
    },
    render: function () {
      var D = Despido, out = $("#result");
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var a = D.date($("#dp-start").value), b = D.date($("#dp-end").value), s = D.salary($("#dp-salary").value);
      if (!a || !b) { hint("dp_err_dates"); return; }
      if (b.t < a.t) { hint("dp_err_order"); return; }
      if (b.s < D.REFORM || a.s < D.MIN || a.s > D.MAX || b.s > D.MAX) { hint("dp_err_end"); return; }
      if (!isFinite(s) || s <= 0) { hint("dp_err_salary"); return; }
      var period = $("#dp-period").value, kind = $("#dp-type").value;
      var mult = { year: 1, month14: 14, month12: 12, day: 365 }[period] || 1, annual = Math.round(s * 100) * mult;
      if (annual > D.MAXA || annual < 100) { hint("dp_err_salary"); return; }
      var r = D.compute(a, b, annual, kind), g = D.eur;
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("dp_big")) + "</span><strong>" + g(r.amount) + "</strong></div>";
      h += "<p class='small'>" + esc(t("dp_sub", { d: D.dstr(r.days) })) + "</p>";
      h += kv(t("dp_r_daily"), g(r.daily));
      if (kind === "unfair" || kind === "objective") {
        h += kv(t("dp_r_months"), String(r.monthsTotal));
        if (r.capped) h += kv(t("dp_r_raw"), D.dstr(r.raw12 / 12)) + kv(t("dp_r_cap"), D.dstr(r.cap12 / 12));
      } else if (kind === "temporary") h += kv(t("dp_r_service"), fmt(r.service, 0));
      h += kv(t("dp_r_days"), D.dstr(r.days), "total");
      if (r.periods.length === 2) {
        h += "<p class='small'><b>" + esc(t("dp_h_periods")) + "</b></p><div class='table-wrap'><table class='data' id='dp-periods'><thead><tr><th>" + esc(t("dp_col_period")) +
             "</th><th>" + esc(t("dp_col_months")) + "</th><th>" + esc(t("dp_col_days")) + "</th><th>" + esc(t("dp_col_amount")) + "</th></tr></thead><tbody>";
        r.periods.forEach(function (p) { h += "<tr><th>" + esc(t("dp_p_" + p.key)) + "</th><td>" + p.months + "</td><td>" + D.dstr(p.d12 / 12) + "</td><td>" + g(p.amount) + "</td></tr>"; });
        h += "</tbody></table></div>";
      }
      h += "<p class='small'><b>" + esc(t("dp_h_compare")) + "</b></p><div class='table-wrap'><table class='data' id='dp-compare'><thead><tr><th>" + esc(t("dp_col_type")) +
           "</th><th>" + esc(t("dp_col_days")) + "</th><th>" + esc(t("dp_col_amount")) + "</th></tr></thead><tbody>";
      var all = {};
      D.KINDS.forEach(function (k) {
        var c = k === kind ? r : D.compute(a, b, annual, k), bold = function (v) { return k === kind ? "<b>" + v + "</b>" : v; };
        all[k] = c;
        h += "<tr><th>" + esc(t("dp_type_" + k)) + "</th><td>" + bold(D.dstr(c.days)) + "</td><td>" + bold(g(c.amount)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (r.periods.length === 2) notes.push(t("dp_note_two"));
      if (r.capped) notes.push(t("dp_cap_" + r.rule));
      if (kind === "unfair") notes.push(t("dp_note_unfair"));
      else if (kind === "objective") notes.push(t("dp_note_objective", { x: g(all.unfair.amount) }));
      else if (kind === "temporary") {
        if (r.perYear === 0) notes.push(t("dp_note_temp_none"));
        else if (r.perYear < 12) notes.push(t("dp_note_temp_old", { n: r.perYear }));
        notes.push(t("dp_note_temporary"));
      } else notes.push(t("dp_note_disc", { x: g(all.unfair.amount) }));
      var ex = D.exempt(a, b, annual, kind);
      if (kind === "unfair") notes.push(t("dp_note_tax_unfair", { x: g(ex) }));
      if (kind === "objective") notes.push(t("dp_note_tax_obj", { x: g(ex), y: g(b.s >= D.EXEMPT_FROM ? Math.min(r.amount, D.EXEMPT) : r.amount) }));
      if ((kind === "unfair" || kind === "objective") && b.s >= D.EXEMPT_FROM && all.unfair.amount > D.EXEMPT) notes.push(t("dp_note_tax_180"));
      notes.push(t("dp_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Italian TFR (trattamento di fine rapporto)
  // Same rules as the tfrit engine of the CalcPronto AI tools: yearly quota = pay / 13.5 minus the 0.50 % contribution
  // (c.c. art. 2120, L. 297/1982 art. 3; none for apprentices), separate taxation (TUIR art. 19): reference income =
  // taxable / (months / 12) x 12, average rate of the 2026 IRPEF scale, or of the 31/12/2006 scale if lower (L. 296/2006
  // art. 1 c. 9). Integer arithmetic: 14 400 x the tax on the TFR = 100 x months x tax(reference income), an exact
  // integer number of cents, rounded half up at the end.
  var Tfr = {
    S26: [[2800000, 23], [5000000, 33], [0, 43]],                    // [upper bound in cents (0: no limit), rate %]
    S06: [[2600000, 23], [3350000, 33], [10000000, 39], [0, 43]],    // 39 % + 4 % solidarity above 100 000 €
    MAXM: 312, MAXA: 1000000000,
    rd: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    // annual: yearly pay in cents; months of accrual; appr: apprentice (no contribution)
    quota: function (annual, months, appr) {
      var gross = Tfr.rd(annual * months * 2, 324), contrib = appr ? 0 : Tfr.rd(annual * months, 2400);
      return { gross: gross, contribution: contrib, net: gross - contrib };
    },
    // 14 400 x tax on a taxable TFR of T cents for M months, by the scale S (exact integer)
    taxN: function (T, M, S) {
      var c = 0, low = 0, x = 144 * T;
      for (var i = 0; i < S.length; i++) {
        var up = S[i][0], r = S[i][1];
        if (!up || x <= up * M) return 100 * M * c + r * (x - low * M);
        c += (up - low) * r / 100; low = up;
      }
      return NaN;
    },
    // o: { months, annual: cents or null, gross: cents or null, reval: cents, appr }
    compute: function (o) {
      var est = o.gross === null, gross = est ? Tfr.quota(o.annual, o.months, o.appr).net : o.gross, reval = est ? 0 : o.reval;
      var T = gross - reval, n26 = Tfr.taxN(T, o.months, Tfr.S26), n06 = Tfr.taxN(T, o.months, Tfr.S06), use06 = n06 < n26;
      var n = use06 ? n06 : n26, tax = Tfr.rd(n, 14400);
      var r = { months: o.months, est: est, gross: gross, reval: reval, taxable: T, ref: Tfr.rd(144 * T, o.months), applied: use06 ? "2006" : "2026",
                n: n, tax: tax, net: gross - tax, scales: {} };
      [["2026", n26], ["2006", n06]].forEach(function (p) {
        r.scales[p[0]] = { taxRef: Tfr.rd(p[1], 100 * o.months), bp: Tfr.rd(100 * p[1], 144 * T), tax: Tfr.rd(p[1], 14400) };
      });
      r.bp = r.scales[r.applied].bp;                                  // average rate in hundredths of a percent
      if (o.annual !== null) { var q = Tfr.quota(o.annual, 12, o.appr); q.month = Tfr.rd(q.net, 12); r.yq = q; }
      return r;
    },
    render: function () {
      var out = $("#result"), hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var val = function (id) { return String($("#" + id).value || "").trim(); };
      var ys = val("tf-years"), ms = val("tf-months"), yi = ys === "" ? 0 : Number(ys), mi = ms === "" ? 0 : Number(ms);
      if (!Number.isInteger(yi) || !Number.isInteger(mi) || yi < 0 || mi < 0 || mi > 11 || 12 * yi + mi < 1) { hint("tf_err_service"); return; }
      var months = 12 * yi + mi;
      if (months > Tfr.MAXM) { hint("tf_err_long"); return; }
      var cents = function (raw) { var x = Despido.salary(raw); return isFinite(x) && x > 0 ? Math.round(x * 100) : NaN; };
      var annual = null, gross = null, reval = 0;
      if (val("tf-salary") !== "") { annual = cents(val("tf-salary")); if (!(annual > 0) || annual > Tfr.MAXA) { hint("tf_err_amount"); return; } }
      if (val("tf-gross") !== "") {
        gross = cents(val("tf-gross"));
        if (!(gross > 0) || gross > Tfr.MAXA) { hint("tf_err_amount"); return; }
        if (val("tf-reval") !== "" && Despido.salary(val("tf-reval")) !== 0) {
          reval = cents(val("tf-reval"));
          if (!(reval >= 0)) { hint("tf_err_amount"); return; }
          if (reval >= gross) { hint("tf_err_reval"); return; }
        }
      }
      if (annual === null && gross === null) { hint("tf_err_amount"); return; }
      var r = Tfr.compute({ months: months, annual: annual, gross: gross, reval: reval, appr: $("#tf-appr").checked }), g = Despido.eur;
      var pc = function (bp) { return fmt(bp / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("tf_big")) + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t(r.est ? "tf_sub_est" : "tf_sub_given", { x: g(r.gross), r: pc(r.bp) })) + "</p>";
      h += chart([{ l: t("sb_r_net"), v: r.net }, { l: t("ch_tax"), v: r.tax }]);
      h += kv(t("tf_r_gross"), g(r.gross));
      if (r.reval) h += kv(t("tf_r_reval"), g(r.reval));
      h += kv(t("tf_r_taxable"), g(r.taxable)) + kv(t("tf_r_service"), fmt(r.months / 12, 2)) + kv(t("tf_r_ref"), g(r.ref));
      h += kv(t("tf_r_rate"), pc(r.bp) + " (" + r.applied + ")") + kv(t("tf_r_tax"), g(r.tax)) + kv(t("tf_r_net"), g(r.net), "total");
      h += "<p class='small'><b>" + esc(t("tf_h_scales")) + "</b></p><div class='table-wrap'><table class='data' id='tf-scales'><thead><tr><th>" + esc(t("tf_col_scale")) +
           "</th><th>" + esc(t("tf_col_taxref")) + "</th><th>" + esc(t("tf_col_rate")) + "</th><th>" + esc(t("tf_col_tax")) + "</th></tr></thead><tbody>";
      ["2026", "2006"].forEach(function (k) {
        var sc = r.scales[k], b = function (x) { return k === r.applied ? "<b>" + x + "</b>" : x; };
        h += "<tr><th>" + esc(t("tf_scale_" + k)) + "</th><td>" + b(g(sc.taxRef)) + "</td><td>" + b(pc(sc.bp)) + "</td><td>" + b(g(sc.tax)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      if (r.yq) {
        h += "<p class='small'><b>" + esc(t("tf_h_quota")) + "</b></p>";
        h += kv(t("tf_q_gross"), g(r.yq.gross));
        if (r.yq.contribution) h += kv(t("tf_q_contrib"), "− " + g(r.yq.contribution));
        h += kv(t("tf_q_quota"), g(r.yq.net)) + kv(t("tf_q_month"), g(r.yq.month));
      }
      var notes = [];
      if (r.est) notes.push(t("tf_note_est"));
      if (r.reval) notes.push(t("tf_note_reval", { x: g(r.reval) }));
      if (r.applied === "2006") notes.push(t("tf_note_2006", { a: pc(r.scales["2006"].bp), b: pc(r.scales["2026"].bp) }));
      else notes.push(t("tf_note_2026", { a: pc(r.scales["2026"].bp), b: pc(r.scales["2006"].bp) }));
      notes.push(t("tf_note_recalc"));
      notes.push(t("tf_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Canada: income tax on a salary and take-home pay (2026)
  // Same rules as the salaryca engine of the CalcPronto AI tools (read on 5 December 2026): CRA T4127 payroll formulas,
  // 122nd edition (January 2026) and 123rd edition (July 2026: BC 5.60 % and reduction 690 $, NL basic amount 13 094 $,
  // PE 20 % above 200 000 $, annual values), Revenu Québec TP-1015.F 2026-01 for the Quebec tax, computed with one pay
  // period a year (P = 1). Exact arithmetic with BigInt: amounts in units of 1/(10^8 × 7 497) cent (7 497 = 119 × 63, the
  // denominators of 0.0495/0.0595 and 0.0530/0.0630); amounts in cents are BigInt too. Rounding half up to the cent
  // where the guides round (contributions, F5, BPAF, BPAMB, H, CSA, taxes).
  var SalaryCA = (function () {
    var B = typeof BigInt === "function" ? BigInt : null;
    if (!B) return { ok: false };
    var Z = B(0), ONE = B(1), TWO = B(2), UNIT = B(100000000) * B(7497);
    var M = { ok: true, ORDER: ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"], MAX: 10000000 };
    M.FED = { A: [0, 58523, 117045, 181440, 258482], R: ["0.14", "0.205", "0.26", "0.29", "0.33"], K: [0, 3804, 10241, 15685, 26024] };
    M.QCT = { A: [0, 54345, 108680, 132245], R: ["0.14", "0.19", "0.24", "0.2575"], K: [0, 2717, 8151, 10465], incl: true, bpa: 18952 };
    M.PROV = {
      AB: { A: [0, 61200, 154259, 185111, 246813, 370220], R: ["0.08", "0.10", "0.12", "0.13", "0.14", "0.15"], K: [0, 1224, 4309, 6160, 8628, 12331], bpa: 22769, k5p: 4896 },
      BC: { A: [0, 50363, 100728, 115648, 140430, 190405, 265545], R: ["0.056", "0.077", "0.105", "0.1229", "0.147", "0.168", "0.205"], K: [0, 1058, 3878, 5948, 9332, 13331, 23156], bpa: 13216, red: [690, 25570, 44952, "0.0356"] },
      MB: { A: [0, 47000, 100000], R: ["0.108", "0.1275", "0.174"], K: [0, 917, 5567], bpa: 15780, phase: [200000, 400000] },
      NB: { A: [0, 52333, 104666, 193861], R: ["0.094", "0.14", "0.16", "0.195"], K: [0, 2407, 4501, 11286], bpa: 13664 },
      NL: { A: [0, 44678, 89354, 159528, 223340, 285319, 570638, 1141275], R: ["0.087", "0.145", "0.158", "0.178", "0.198", "0.208", "0.213", "0.218"], K: [0, 2591, 3753, 6943, 11410, 14263, 17117, 22823], bpa: 13094 },
      NS: { A: [0, 30995, 61991, 97417, 157124], R: ["0.0879", "0.1495", "0.1667", "0.175", "0.21"], K: [0, 1909, 2976, 3784, 9283], bpa: 11932 },
      NT: { A: [0, 53003, 106009, 172346], R: ["0.059", "0.086", "0.122", "0.1405"], K: [0, 1431, 5247, 8436], bpa: 18198 },
      NU: { A: [0, 55801, 111602, 181439], R: ["0.04", "0.07", "0.09", "0.115"], K: [0, 1674, 3906, 8442], bpa: 19659 },
      ON: { A: [0, 53891, 107785, 150000, 220000], R: ["0.0505", "0.0915", "0.1116", "0.1216", "0.1316"], K: [0, 2210, 4376, 5876, 8076], bpa: 12989,
            surtax: [[5818, "0.20"], [7446, "0.36"]], s2: 300,
            ohp: [[20000, 36000, "0.06", 0, 300], [36000, 48000, "0.06", 300, 450], [48000, 72000, "0.25", 450, 600], [72000, 200000, "0.25", 600, 750], [200000, null, "0.25", 750, 900]] },
      PE: { A: [0, 33928, 65820, 106890, 142520, 200000], R: ["0.095", "0.1347", "0.166", "0.1762", "0.19", "0.20"], K: [0, 1347, 3407, 4497, 6464, 8464], bpa: 15000 },
      SK: { A: [0, 54532, 155805], R: ["0.105", "0.125", "0.145"], K: [0, 1091, 4207], bpa: 20381 },
      YT: { A: [0, 58523, 117045, 181440, 500000], R: ["0.064", "0.09", "0.109", "0.128", "0.15"], K: [0, 1522, 3745, 7193, 18193], bpa: "fed", cea: true }
    };
    var RC = {};
    function rate(s) {   // "0.1229" -> [1229, 10000]
      if (RC[s]) return RC[s];
      var p = s.split("."), dec = p[1] || "";
      return (RC[s] = [B(p[0] + dec), B("1" + "0".repeat(dec.length))]);
    }
    function mul(x, s) { var r = rate(s), n = x * r[0]; if (n % r[1] !== Z) throw new Error("SalaryCA inexact"); return n / r[1]; }
    function rdiv(n, d) { if (n <= Z) return Z; var q = n / d, r = n - q * d; return q + (TWO * r >= d ? ONE : Z); }   // >= 0, half up
    function u(c) { return B(c) * UNIT; }            // cents -> units
    function cent(x) { return rdiv(x, UNIT); }      // units -> cents, half up
    function mn(a, b) { return a < b ? a : b; }
    function mx(a, b) { return a > b ? a : b; }
    function idx(tab, a) {                          // a: cents
      var i = 0;
      for (var k = 1; k < tab.A.length; k++) { var th = B(tab.A[k] * 100); if (a > th || (!tab.incl && a === th)) i = k; }
      return i;
    }
    function btax(tab, a) { var i = idx(tab, a); return mul(u(a), tab.R[i]) - u(tab.K[i] * 100); }
    M.bpaf = function (a) {
      if (a <= B(18144000)) return B(1645200);
      if (a >= B(25848200)) return B(1482900);
      return rdiv(B(1645200) * B(77042) - (a - B(18144000)) * B(1623), B(77042));
    };
    M.bpamb = function (a) {
      if (a <= B(20000000)) return B(1578000);
      if (a >= B(40000000)) return Z;
      return rdiv(B(1578000) * B(200000) - (a - B(20000000)) * B(15780), B(200000));
    };
    function rmc(n, d) { return n <= Z ? Z : mx(ONE, rdiv(n, d)); }   // Quebec QPP and QPIP: at least one cent
    M.contributions = function (prov, s) {          // s: salary in cents (BigInt)
      var qc = prov === "QC", base = s - B(350000), c, c2, ei, qpip = Z, e2 = s - B(7460000);
      if (qc) {
        c = mn(B(447930), rmc(base * B(630), B(10000)));
        c2 = mn(B(41600), rmc(e2 * B(4), B(100)));
        ei = mn(B(89570), rdiv(s * B(13), B(1000)));
        qpip = mn(B(44290), rmc(s * B(43), B(10000)));
      } else {
        c = base > Z ? mn(B(423045), rdiv(base * B(595), B(10000))) : Z;
        c2 = e2 > Z ? mn(B(41600), rdiv(e2 * B(4), B(100))) : Z;
        ei = mn(B(112307), rdiv(s * B(163), B(10000)));
      }
      return { pension: c, pension2: c2, ei: ei, qpip: qpip };
    };
    // prov, s: salary in cents (BigInt), f: RRSP deduction in cents (BigInt, factor F of T4127 and TP-1015.F; 0 if
    // absent) -> every amount in cents (BigInt)
    M.core = function (prov, s, f) {
      f = f || Z;
      var qc = prov === "QC", con = M.contributions(prov, s);
      var f5 = rdiv(con.pension * B(100), B(qc ? 630 : 595)) + con.pension2;
      var A = mx(Z, s - f - f5), bpaf = M.bpaf(A);
      var base = qc ? mn(u(con.pension) * B(53) / B(63), u(376830)) : mn(u(con.pension) * B(99) / B(119), u(351945));
      var credits = base + u(con.ei);
      if (qc) credits += mn(mul(u(s), "0.0043"), u(44290));
      var k1 = mul(u(bpaf), "0.14"), k2 = mul(credits, "0.14"), k4 = mn(mul(u(s), "0.14"), mul(u(150100), "0.14"));
      var t3 = mx(Z, btax(M.FED, A) - k1 - k2 - k4), ab = qc ? mul(t3, "0.165") : Z, t1 = t3 - ab;
      var r = { con: con, f5: f5, A: A, bpaf: bpaf, t3: cent(t3), abatement: cent(ab), fed: cent(t1) };
      if (qc) {
        var h = mn(rdiv(s * B(6), B(100)), B(145000)), I = mx(Z, s - f - h - f5);
        var y = mx(Z, btax(M.QCT, I) - mul(u(M.QCT.bpa * 100), "0.14"));
        r.H = h; r.I = I; r.prov = cent(y); r.tcp = B(M.QCT.bpa * 100);
      } else {
        var p = M.PROV[prov], low = p.R[0];
        var tcp = p.bpa === "fed" ? bpaf : (p.phase ? M.bpamb(A) : B(p.bpa * 100));
        var k1p = mul(u(tcp), low), k2p = mul(base + u(con.ei), low);
        var k4p = p.cea ? mn(mul(u(s), low), mul(u(150100), low)) : Z;
        var k5p = p.k5p ? mx(Z, mul(k1p + k2p - u(p.k5p * 100), "0.25")) : Z;
        var t4 = mx(Z, btax(p, A) - k1p - k2p - k4p - k5p), v1 = Z, v2 = Z, red = Z;
        (p.surtax || []).forEach(function (st) { var th = u(st[0] * 100); if (t4 > th) v1 += mul(t4 - th, st[1]); });
        (p.ohp || []).forEach(function (b) {
          if (A > B(b[0] * 100) && (b[1] === null || A <= B(b[1] * 100))) v2 = mn(u(b[4] * 100), u(b[3] * 100) + mul(u(A - B(b[0] * 100)), b[2]));
        });
        if (p.s2) red = mx(Z, mn(t4 + v1, u(2 * p.s2 * 100) - (t4 + v1)));
        if (p.red) {
          if (A <= B(p.red[1] * 100)) red = mn(t4, u(p.red[0] * 100));
          else if (A <= B(p.red[2] * 100)) red = mn(t4, u(p.red[0] * 100) - mul(u(A - B(p.red[1] * 100)), p.red[3]));
          red = mx(Z, red);
        }
        r.tcp = tcp; r.t4 = cent(t4); r.surtax = cent(v1); r.ohp = cent(v2); r.red = cent(red);
        r.prov = cent(mx(Z, t4 + v1 + v2 - red));
      }
      r.contrib = con.pension + con.pension2 + con.ei + con.qpip;
      r.tax = r.fed + r.prov;
      r.net = s - r.contrib - r.tax;
      return r;
    };
    function pct(part, whole) { return part <= Z || whole <= Z ? 0 : Number(rdiv(part * B(10000), whole)); }   // hundredths of a %
    // Plain numbers (cents as Number) for the page and the tests
    M.compute = function (prov, cents) {
      var s = B(cents), r = M.core(prov, s), up = M.core(prov, s + B(100000)), N = Number, o = {};
      ["f5", "A", "bpaf", "t3", "abatement", "fed", "prov", "tcp", "contrib", "tax", "net", "H", "I", "t4", "surtax", "ohp", "red"].forEach(function (k) { if (r[k] !== undefined) o[k] = N(r[k]); });
      o.con = { pension: N(r.con.pension), pension2: N(r.con.pension2), ei: N(r.con.ei), qpip: N(r.con.qpip) };
      o.avg = pct(r.tax, s); o.ded = pct(r.tax + r.contrib, s); o.marg = pct(up.tax + up.contrib - r.tax - r.contrib, B(100000));
      o.month = N(rdiv(r.net, B(12))); o.biweek = N(rdiv(r.net, B(26)));
      return o;
    };
    M.parse = function (raw) {
      var s = String(raw || "").trim().replace(/^(CA)?\$\s*/i, "").replace(/\s*(\$\s*CA|CA\$|\$|CAD)$/i, "");
      if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");       // 50.000 / 50,000: thousands separators
      return { s: s, v: num(s) };
    };
    M.render = function () {
      var out = $("#result"), prov = $("#ca-prov").value, pi = M.parse($("#ca-salary").value);
      if (pi.s === "" || !isFinite(pi.v)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var cents = Math.round(pi.v * 100);
      if (pi.v < 0 || pi.v > M.MAX || Math.abs(pi.v * 100 - cents) > 1e-6) { out.innerHTML = "<p class='hint'>" + esc(t("ca_err_salary")) + "</p>"; return; }
      if (M.ORDER.indexOf(prov) < 0) prov = "ON";
      var r = M.compute(prov, cents), qc = prov === "QC";
      var CAD = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "CAD" });
      var g = function (c) { return CAD.format(c / 100); }, neg = function (c) { return "− " + g(c); };
      var pc = function (h) { return fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var name = t("ca_p_" + prov);
      var h = "<div class='big'><span>" + esc(t("ca_big", { p: name })) + "</span><strong>" + g(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ca_per", { m: g(r.month), b: g(r.biweek) })) + "</p>";
      h += kv(t("ca_r_gross"), g(cents));
      h += kv(t(qc ? "ca_r_qpp" : "ca_r_cpp"), neg(r.con.pension));
      if (r.con.pension2) h += kv(t(qc ? "ca_r_qpp2" : "ca_r_cpp2"), neg(r.con.pension2));
      h += kv(t("ca_r_ei"), neg(r.con.ei));
      if (qc) h += kv(t("ca_r_qpip"), neg(r.con.qpip));
      h += kv(t(qc ? "ca_r_fed_qc" : "ca_r_fed"), neg(r.fed));
      h += kv(t(qc ? "ca_r_prov_qc" : "ca_r_prov", { p: name }), neg(r.prov));
      h += kv(t("ca_r_net"), g(r.net), "total");
      h += kv(t("ca_r_month"), g(r.month)) + kv(t("ca_r_biweek"), g(r.biweek));
      h += kv(t("ca_r_avg"), pc(r.avg)) + kv(t("ca_r_ded"), pc(r.ded)) + kv(t("ca_r_marg"), pc(r.marg));
      h += chart([{ l: t("ch_net"), v: r.net }, { l: t("ch_contrib"), v: r.contrib }, { l: t("ch_tax"), v: r.tax }]);
      var row = function (cells, th) { var tag = th ? "th" : "td"; return "<tr>" + cells.map(function (c) { return "<" + tag + ">" + c + "</" + tag + ">"; }).join("") + "</tr>"; };
      h += "<h3>" + esc(t("ca_tab_h")) + "</h3><div class='table-wrap'><table class='data' id='ca-tab'><tbody>";
      h += row([esc(t("ca_l_taxable")), g(r.A)]) + row([esc(t("ca_l_f5")), g(r.f5)]) + row([esc(t("ca_l_bpaf")), g(r.bpaf)]) + row([esc(t("ca_l_t3")), g(r.t3)]);
      if (qc) h += row([esc(t("ca_l_abat")), neg(r.abatement)]) + row([esc(t("ca_l_qc_h")), g(r.H)]) + row([esc(t("ca_l_qc_i")), g(r.I)]) + row([esc(t("ca_l_qc_e")), g(r.tcp)]);
      else {
        h += row([esc(t("ca_l_tcp")), g(r.tcp)]) + row([esc(t("ca_l_t4")), g(r.t4)]);
        if (prov === "ON") h += row([esc(t("ca_l_surtax")), g(r.surtax)]) + row([esc(t("ca_l_ohp")), g(r.ohp)]) + row([esc(t("ca_l_onred")), neg(r.red)]);
        if (prov === "BC") h += row([esc(t("ca_l_bcred")), neg(r.red)]);
      }
      h += "</tbody></table></div>";
      var notes = [t("ca_note_scope"), t(qc ? "ca_note_qc" : "ca_note_fed")];
      if (t("ca_note_" + prov) !== "ca_note_" + prov) notes.push(t("ca_note_" + prov));
      notes.push(t("ca_note_marg"));
      notes.push(t("ca_note_return"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    };
    return M;
  })();

  // ------------------------------------------------------------ Canadian RRSP: 2026 deduction limit and tax saved
  // Same rules as the rrspca engine of the CalcPronto AI tools (CRA pages read on 15 December 2026): limit = unused room
  // + the lesser of 18 % of the 2025 earned income (to the cent, half up) and 33,810 $, minus the 2025 pension adjustment
  // (new room never below 0), or the limit of the notice of assessment; amount deducted = lesser of the contribution and
  // the limit; excess above the limit + 2,000 $ (18 or older) taxed 1 % a month; income tax without and with the
  // deduction by SalaryCA.core (the deduction is the factor F of T4127 and TP-1015.F). Amounts in cents.
  var Rrsp = {
    LIMIT: 33810, CUSHION: 2000, MAX: 10000000, TABLE: [1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 25000, 30000],
    rdiv: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return q + (2 * r >= d ? 1 : 0); },
    newRoom: function (ei, pa) { return Math.max(0, Math.min(Rrsp.rdiv(ei * 18, 100), Rrsp.LIMIT * 100) - pa); },
    tax: function (prov, s, d) {
      var r = SalaryCA.core(prov, BigInt(s), BigInt(d));
      return { fed: Number(r.fed), prov: Number(r.prov), total: Number(r.tax), A: Number(r.A), I: r.I !== undefined ? Number(r.I) : null };
    },
    saving: function (prov, s, d) { return Rrsp.tax(prov, s, 0).total - Rrsp.tax(prov, s, d).total; },
    useful: function (prov, s, d) {          // smallest whole-dollar deduction that saves as much as d (bisection)
      var target = Rrsp.tax(prov, s, d).total, lo = 0, hi = Math.ceil(d / 100);
      while (lo < hi) { var mid = Math.floor((lo + hi) / 2); if (Rrsp.tax(prov, s, Math.min(mid * 100, d)).total === target) hi = mid; else lo = mid + 1; }
      return Math.min(lo * 100, d);
    },
    pct: function (part, whole) { return whole <= 0 || part <= 0 ? 0 : Rrsp.rdiv(part * 10000, whole); },   // hundredths of a %
    // o: {prov, salary, contrib, limit (cents or null), earned (cents or null), pa, unused, adult}
    compute: function (o) {
      var R = Rrsp, s = o.salary, c = o.contrib, limit, det = null;
      if (o.limit !== null) limit = o.limit;
      else {
        var ei = o.earned !== null ? o.earned : s, room = R.newRoom(ei, o.pa);
        det = { ei: ei, eighteen: R.rdiv(ei * 18, 100), pa: o.pa, room: room, unused: o.unused, assumed: o.earned === null };
        limit = o.unused + room;
      }
      var ded = Math.min(c, limit), excess = Math.max(0, c - limit - (o.adult ? R.CUSHION * 100 : 0));
      var t0 = R.tax(o.prov, s, 0), t1 = R.tax(o.prov, s, ded), saved = t0.total - t1.total, rows = [];
      R.TABLE.forEach(function (a) { if (a * 100 < limit) { var v = R.saving(o.prov, s, a * 100); rows.push({ d: a * 100, v: v, rate: R.pct(v, a * 100) }); } });
      if (limit > 0) { var lv = R.saving(o.prov, s, limit); rows.push({ d: limit, v: lv, rate: R.pct(lv, limit), lim: true }); }
      return { limit: limit, det: det, ded: ded, carried: c - ded, excess: excess, monthly: R.rdiv(excess, 100), t0: t0, t1: t1,
               saved: saved, fedSaved: t0.fed - t1.fed, provSaved: t0.prov - t1.prov, rate: R.pct(saved, ded), cost: ded - saved,
               next: R.saving(o.prov, s, ded + 100000) - saved, useful: ded ? R.useful(o.prov, s, ded) : 0, rows: rows };
    },
    amount: function (id, optional) {         // cents, null if empty and optional, NaN if invalid
      var p = SalaryCA.parse($(id).value);
      if (p.s === "") return optional ? null : NaN;
      var c = Math.round(p.v * 100);
      if (!isFinite(p.v) || p.v < 0 || p.v > Rrsp.MAX || Math.abs(p.v * 100 - c) > 1e-6) return NaN;
      return c;
    },
    render: function () {
      var R = Rrsp, out = $("#result"), prov = $("#rs-prov").value;
      if (SalaryCA.ORDER.indexOf(prov) < 0) prov = "ON";
      if ($("#rs-salary").value.trim() === "" || $("#rs-contrib").value.trim() === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var o = { prov: prov, salary: R.amount("#rs-salary"), contrib: R.amount("#rs-contrib"), limit: R.amount("#rs-limit", true),
                earned: R.amount("#rs-earned", true), pa: R.amount("#rs-pa", true), unused: R.amount("#rs-unused", true), adult: $("#rs-age").value !== "no" };
      if (o.pa === null) o.pa = 0;
      if (o.unused === null) o.unused = 0;
      var bad = [o.salary, o.contrib, o.pa, o.unused, o.limit === null ? 0 : o.limit, o.earned === null ? 0 : o.earned].some(function (v) { return !isFinite(v); });
      if (bad) { out.innerHTML = "<p class='hint'>" + esc(t("rs_err_amount")) + "</p>"; return; }
      var r = R.compute(o), qc = prov === "QC", name = t("ca_p_" + prov);
      var CAD = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "CAD" });
      var g = function (c) { return CAD.format(c / 100); }, neg = function (c) { return "− " + g(c); };
      var pc = function (h) { return fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "' data-k='" + k + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("rs_big")) + "</span><strong>" + g(r.saved) + "</strong></div>";
      if (r.ded > 0) h += "<p class='small' id='rs-share'>" + esc(t("rs_share", { p: pc(r.rate), c: g(r.cost) })) + "</p>";
      h += kv("limit", t("rs_r_limit"), g(r.limit)) + kv("ded", t("rs_r_deducted"), g(r.ded));
      if (r.carried) h += kv("carried", t("rs_r_carried"), g(r.carried));
      h += kv("fed", t(qc ? "rs_r_fed_qc" : "rs_r_fed"), g(r.fedSaved));
      h += kv("prov", t(qc ? "rs_r_prov_qc" : "rs_r_prov", { p: name }), g(r.provSaved));
      h += kv("saved", t("rs_r_total"), g(r.saved), "total");
      h += kv("before", t("rs_r_before"), g(r.t0.total)) + kv("after", t("rs_r_after"), g(r.t1.total));
      h += kv("cost", t("rs_r_cost"), g(r.cost)) + kv("next", t("rs_r_next"), g(r.next));
      h += chart([{ l: t("rs_ch_cost"), v: r.cost }, { l: t("rs_ch_saved"), v: r.saved }]);
      if (r.useful < r.ded) h += "<p class='small' id='rs-useful'>" + esc(t("rs_useful", { u: g(r.useful), r: g(r.ded - r.useful) })) + "</p>";
      if (r.excess) h += "<p class='small' id='rs-excess'>" + esc(t(o.adult ? "rs_excess" : "rs_excess_minor", { x: g(r.excess), m: g(r.monthly) })) + "</p>";
      var row = function (cells, th) { var tag = th ? "th" : "td"; return "<tr>" + cells.map(function (c) { return "<" + tag + ">" + c + "</" + tag + ">"; }).join("") + "</tr>"; };
      if (r.det) {
        var d = r.det;
        h += "<h3>" + esc(t("rs_h_limit")) + "</h3><div class='table-wrap'><table class='data' id='rs-limit-tab'><tbody>";
        h += row([esc(t("rs_l_eighteen", { x: g(d.ei) })), g(d.eighteen)]) + row([esc(t("rs_l_cap")), g(R.LIMIT * 100)]);
        h += row([esc(t("rs_l_pa")), neg(d.pa)]) + row([esc(t("rs_l_new")), g(d.room)]) + row([esc(t("rs_l_unused")), g(d.unused)]);
        h += row(["<b>" + esc(t("rs_l_total")) + "</b>", "<b>" + g(r.limit) + "</b>"]) + "</tbody></table></div>";
      }
      if (r.rows.length) {
        h += "<h3>" + esc(t("rs_h_table")) + "</h3><div class='table-wrap'><table class='data' id='rs-tab'><thead>";
        h += row([esc(t("rs_col_amount")), esc(t("rs_col_saved")), esc(t("rs_col_rate"))], true) + "</thead><tbody>";
        r.rows.forEach(function (x) { h += row([g(x.d) + (x.lim ? " (" + esc(t("rs_col_limit")) + ")" : ""), g(x.v), pc(x.rate)]); });
        h += "</tbody></table></div>";
      }
      var notes = [t("rs_note_deadline"), t("rs_note_method"), t("rs_note_refund")];
      if (r.det) notes.push(t("rs_note_noa"));
      notes.push(t("rs_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ UK self-employed (sole trader) tax 2026/27
  // Same rules as the selfemployeduk engine of the CalcPronto AI tools (texts read on 17 December 2026): profit =
  // turnover minus the expenses, or minus the £1,000 trading allowance (never more than the turnover; « best »: the
  // larger, the expenses when equal; a loss gives a profit of 0); Income Tax by SalaryUK.tax (profit = only income);
  // Class 4 at 6 % from £12,570 to £50,270 and 2 % above, each part rounded down to the penny, none after State
  // Pension age; Class 2 treated as paid from £7,105, voluntary £3.65 a week below; payments on account: half of the
  // bill each (rounded down to the penny), none below £1,000. Integers: pence.
  var SelfUK = {
    TA: 100000, LPL: 1257000, UPL: 5027000, SPT: 710500, C2W: 365, POA: 100000, MTD: 2000000, VAT: 9000000, MAX: 1000000000,
    deduction: function (t, e, m) {
      var a = Math.min(SelfUK.TA, t), used = m === "best" ? (a > e ? "trading_allowance" : "actual") : m;
      if (used === "trading_allowance") return { used: used, amount: a, profit: t - a, loss: 0, full: t <= SelfUK.TA };
      return { used: "actual", amount: e, profit: Math.max(0, t - e), loss: Math.max(0, e - t), full: false };
    },
    c4: function (p, spa) {
      if (spa) return { mainBand: 0, upBand: 0, main: 0, up: 0, total: 0 };
      var S = SelfUK, mb = Math.max(0, Math.min(p, S.UPL) - S.LPL), ub = Math.max(0, p - S.UPL);
      var main = Math.floor(mb * 6 / 100), up = Math.floor(ub * 2 / 100);
      return { mainBand: mb, upBand: ub, main: main, up: up, total: main + up };
    },
    bill: function (p, region, spa) { var it = SalaryUK.tax(p, region), c4 = SelfUK.c4(p, spa); return { it: it, c4: c4, total: it.total + c4.total }; },
    poa: function (bill, made) {
      var req = bill >= SelfUK.POA, poa = req ? Math.floor(bill / 2) : 0, bal = bill - made;
      return { req: req, poa: poa, bal: bal, jan: Math.max(0, bal) + poa, jul: poa, over: Math.max(0, -bal) };
    },
    // o: {turnover, expenses, made (pence), method, region, spa}
    compute: function (o) {
      var S = SelfUK, d = S.deduction(o.turnover, o.expenses, o.method), p = d.profit, b = S.bill(p, o.region, o.spa);
      var more = S.bill(p + 100000, o.region, o.spa), pay = S.poa(b.total, o.made);
      return { d: d, profit: p, it: b.it, c4: b.c4, total: b.total, keep: p - b.total, pay: pay,
               c2: o.spa ? "not_applicable" : (p >= S.SPT ? "treated_as_paid" : "voluntary"),
               eff: p ? SalaryUK.rhu(b.total * 10000, p) : 0, month: SalaryUK.rhu(b.total, 12),
               nextTax: more.it.total - b.it.total, nextNi: more.c4.total - b.c4.total, next: more.total - b.total,
               mtd: o.turnover > S.MTD, vat: o.turnover > S.VAT };
    },
    parse: function (raw, optional) {        // pence; null if empty and optional; NaN if invalid
      var s = String(raw || "").trim().replace(/^£\s*/, "").replace(/\s*£$/, "");
      if (s === "") return optional ? null : NaN;
      if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, "");
      var v = num(s), c = Math.round(v * 100);
      if (!isFinite(v) || v < 0 || c > SelfUK.MAX || Math.abs(v * 100 - c) > 1e-6) return NaN;
      return c;
    },
    render: function () {
      var S = SelfUK, out = $("#result");
      if ($("#se-turnover").value.trim() === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var o = { turnover: S.parse($("#se-turnover").value), expenses: S.parse($("#se-expenses").value, true), made: S.parse($("#se-made").value, true),
                method: $("#se-method").value, region: $("#se-region").value, spa: $("#se-spa").checked };
      if (o.expenses === null) o.expenses = 0;
      if (o.made === null) o.made = 0;
      if (["best", "actual", "trading_allowance"].indexOf(o.method) < 0) o.method = "best";
      if (!SalaryUK.REGIONS[o.region]) o.region = "england";
      if (!isFinite(o.turnover) || !isFinite(o.expenses) || !isFinite(o.made)) { out.innerHTML = "<p class='hint'>" + esc(t("se_err_amount")) + "</p>"; return; }
      var r = S.compute(o);
      var GBP = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "GBP", currencyDisplay: "narrowSymbol" });
      var g = function (p) { return GBP.format(p / 100); }, neg = function (p) { return "− " + g(p); };
      var pc = function (h) { return fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "' data-k='" + k + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var row = function (cells, th) { var tag = th ? "th" : "td"; return "<tr>" + cells.map(function (c) { return "<" + tag + ">" + c + "</" + tag + ">"; }).join("") + "</tr>"; };
      var h = "<div class='big'><span>" + esc(t("se_big")) + "</span><strong>" + g(r.total) + "</strong></div>";
      if (r.profit > 0) h += "<p class='small' id='se-share'>" + esc(t("se_share", { p: pc(r.eff), k: g(r.keep) })) + "</p>";
      h += kv("turnover", t("se_r_turnover"), g(o.turnover));
      h += kv("deduction", t(r.d.used === "trading_allowance" ? "se_r_allowance" : "se_r_expenses"), neg(r.d.amount));
      h += r.d.loss ? kv("loss", t("se_r_loss"), g(r.d.loss)) : kv("profit", t("se_r_profit"), g(r.profit));
      h += kv("tax", t("se_r_tax"), g(r.it.total)) + kv("c4", t("se_r_c4"), g(r.c4.total));
      h += kv("total", t("se_r_total"), g(r.total), "total") + kv("keep", t("se_r_keep"), g(r.keep));
      h += kv("month", t("se_r_month"), g(r.month)) + kv("next", t("se_r_next"), g(r.next));
      h += chart([{ l: t("se_ch_keep"), v: r.keep }, { l: t("se_ch_tax"), v: r.it.total }, { l: t("se_ch_ni"), v: r.c4.total }]);
      if (r.profit > 0) {
        var names = { starter: "uk_b_starter", basic: "uk_b_basic", intermediate: "uk_b_intermediate", higher: "uk_b_higher",
                      advanced: "uk_b_advanced", additional: "uk_b_additional", top: "uk_b_top" };
        h += "<h3>" + esc(t("uk_bands_h")) + "</h3><div class='table-wrap'><table class='data' id='se-bands'><thead>";
        h += row([esc(t("uk_col_band")), esc(t("uk_col_amount")), esc(t("uk_col_rate")), esc(t("uk_col_tax"))], true) + "</thead><tbody>";
        h += row([esc(t("uk_pa")), GBP.format(Math.min(r.it.allowU, 2 * r.profit) / 200), "0" + (CP.lang === "en" ? "%" : " %"), g(0)]);
        r.it.bands.forEach(function (b) { if (b.u > 0) h += row([esc(t(names[b.band])), GBP.format(b.u / 200), b.rate + (CP.lang === "en" ? "%" : " %"), g(b.tax)]); });
        h += "</tbody></table></div>";
        if (!o.spa) {
          h += "<h3>" + esc(t("se_h_c4")) + "</h3><div class='table-wrap'><table class='data' id='se-c4'><thead>";
          h += row([esc(t("se_h_c4")), esc(t("se_col_profits")), esc(t("se_col_ni"))], true) + "</thead><tbody>";
          h += row([esc(t("se_c4_main")), g(r.c4.mainBand), g(r.c4.main)]) + row([esc(t("se_c4_up")), g(r.c4.upBand), g(r.c4.up)]);
          h += "</tbody></table></div>";
        }
      }
      var pay = r.pay;
      h += "<h3>" + esc(t("se_h_pay")) + "</h3><div class='table-wrap'><table class='data' id='se-pay'><tbody>";
      if (o.made) h += row([esc(t("se_p_made")), g(o.made)]);
      h += row([esc(t("se_p_bal")), g(Math.max(0, pay.bal))]);
      if (pay.over) h += row([esc(t("se_p_over")), g(pay.over)]);
      if (pay.req) h += row([esc(t("se_p_poa1")), g(pay.poa)]);
      h += row(["<b>" + esc(t("se_p_jan")) + "</b>", "<b>" + g(pay.jan) + "</b>"]);
      if (pay.req) h += row([esc(t("se_p_poa2")) + " · " + esc(t("se_p_jul")), g(pay.jul)]);
      h += "</tbody></table></div>";
      var notes = [];
      if (r.d.used === "trading_allowance") notes.push(r.d.full ? t("se_note_full") : t("se_note_allow"));
      else if (o.method === "best" && o.expenses > 0) notes.push(t("se_note_actual"));
      if (r.d.loss) notes.push(t("se_note_loss", { l: g(r.d.loss) }));
      if (r.it.allowU < 2 * SalaryUK.PA) notes.push(t("uk_note_taper", { a: GBP.format(r.it.allowU / 200) }));
      if (o.region === "scotland") notes.push(t("uk_note_scot"));
      if (o.region === "wales") notes.push(t("uk_note_wales"));
      notes.push(r.c2 === "not_applicable" ? t("se_note_spa") : r.c2 === "treated_as_paid" ? t("se_note_c2_paid") : t("se_note_c2_vol", { y: g(S.C2W * 52) }));
      if (pay.req) notes.push(t("se_note_poa"));
      else if (r.total > 0) notes.push(t("se_note_nopoa"));
      if (r.mtd) notes.push(t("se_note_mtd"));
      if (r.vat) notes.push(t("se_note_vat"));
      notes.push(t("se_note_dates"));
      notes.push(t("se_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Portugal: Social Security of self-employed workers 2026
  // Same rules as the selfemployedpt engine of the CalcPronto AI tools (Segurança Social guide and FAQ of January 2026,
  // read on 18 December 2026): relevant income of the quarter = 70 % of services + 20 % of goods; monthly base = 1/3
  // (option of -25 % to +25 %), rounded to the cent; 20 € minimum contribution; base at most 12 x IAS; also employed:
  // exempt below 4 x IAS a month, else the part above (ignored when it gives less than 5 €, 20 € minimum on a quarterly
  // declaration); pensioners exempt; organised accounting: profit / 12, at least 1.5 x IAS. Contribution = base x
  // 21.4 % (25.2 % for sole traders and EIRL) rounded to the cent. Integers: cents.
  var SelfPT = {
    IAS: 53713, RATES: { independent: 214, entrepreneur: 252 }, MINC: 2000, REMMIN: 500, MAX: 1000000000,
    OPTIONS: [-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25],
    rhu: function (n, d) { return SalaryPT.rhu(n, d); },
    th: function () { var I = SelfPT.IAS; return { cumulation: 4 * I, cap: 12 * I, orgMin: SelfPT.rhu(3 * I, 2) }; },
    contribution: function (base, rate) { return SelfPT.rhu(base * rate, 1000); },
    minBase: function (rate) { return SelfPT.rhu(SelfPT.MINC * 1000, rate); },
    // o: {regime, services, goods, profit (cents), worker, employed, pensioner, option}
    core: function (o) {
      var P = SelfPT, th = P.th(), rate = P.RATES[o.worker], q = o.regime === "quarterly";
      var num = q ? o.services * 70 + o.goods * 20 : o.profit, den = q ? 300 : 12;   // monthly relevant income = num / den
      var applied = q && !o.employed && !o.pensioner ? o.option : 0;
      var r = { regime: o.regime, rate: rate, option: applied, relevantQuarter: q ? P.rhu(num, 100) : null, monthlyRelevant: P.rhu(num, den),
                adjustedMonthly: null, computedBase: 0, base: 0, contribution: 0, capped: false, status: "normal" };
      if (o.pensioner) { r.status = "exempt_pension"; return r; }
      var base, c;
      if (o.employed) {
        if (num < th.cumulation * den) { r.status = "exempt_cumulation"; return r; }
        base = P.rhu(num - th.cumulation * den, den);
        r.computedBase = base;
        if (base > th.cap) { base = th.cap; r.capped = true; }
        c = P.contribution(base, rate);
        if (c < P.REMMIN) { r.status = "remainder_below_5"; return r; }
        r.base = base; r.contribution = c; r.status = "remainder";
        if (q && c < P.MINC) { r.base = P.minBase(rate); r.contribution = P.MINC; r.status = "remainder_minimum"; }
        return r;
      }
      if (q) {
        base = P.rhu(num * (100 + applied), 30000);
        r.adjustedMonthly = base; r.computedBase = base;
        if (base > th.cap) { base = th.cap; r.capped = true; r.status = "cap"; }
        c = P.contribution(base, rate);
        if (c < P.MINC) { r.base = P.minBase(rate); r.contribution = P.MINC; r.status = "minimum"; return r; }
        r.base = base; r.contribution = c;
        return r;
      }
      base = P.rhu(num, 12);
      r.computedBase = base;
      if (base < th.orgMin) { base = th.orgMin; r.status = "organised_minimum"; }
      if (base > th.cap) { base = th.cap; r.capped = true; r.status = "cap"; }
      r.base = base; r.contribution = P.contribution(base, rate);
      return r;
    },
    summary: function (o) {
      var P = SelfPT, r = P.core(o), c = r.contribution, q = o.regime === "quarterly", more = {};
      for (var k in o) more[k] = o[k];
      if (q) more.services = o.services + 100000; else more.profit = o.profit + 100000;
      var income = q ? o.services + o.goods : o.profit, months = q ? 3 : 12, period = c * months;
      r.months = months; r.periodTotal = period; r.yearTotal = c * 12;
      r.shareBp = income ? P.rhu(period * 10000, income) : 0;
      r.extra1000 = (P.core(more).contribution - c) * months;
      return r;
    },
    render: function () {
      var P = SelfPT, out = $("#result"), parse = function (id) { return Itp.parse($(id).value); };
      var org = $("#ri-regime").value === "organised_accounting", employed = $("#ri-employed").checked, pensioner = $("#ri-pensioner").checked;
      $("#ri-q-box").hidden = org; $("#ri-o-box").hidden = !org; $("#ri-opt-box").hidden = org || employed || pensioner;
      var s = parse("#ri-services"), g = parse("#ri-goods"), p = parse("#ri-profit");
      if (org ? p.s === "" : (s.s === "" && g.s === "")) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var ok = function (x) { return x.s === "" || (isFinite(x.c) && x.c >= 0 && x.c <= P.MAX); };
      if (org ? !ok(p) : !(ok(s) && ok(g))) { out.innerHTML = "<p class='hint'>" + esc(t("ri_err_amount")) + "</p>"; return; }
      var opt = parseInt($("#ri-option").value, 10);
      var o = { regime: org ? "organised_accounting" : "quarterly", services: org || s.s === "" ? 0 : s.c, goods: org || g.s === "" ? 0 : g.c,
                profit: org ? p.c : 0, worker: $("#ri-worker").value === "entrepreneur" ? "entrepreneur" : "independent",
                employed: employed, pensioner: pensioner, option: P.OPTIONS.indexOf(opt) >= 0 ? opt : 0 };
      var r = P.summary(o), th = P.th(), st = r.status;
      var EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
      var e = function (c) { return EUR.format(c / 100); }, sfx = CP.lang === "en" ? "%" : " %";
      var pc = function (bp) { return fmt(bp / 100, 2) + sfx; };
      var kv = function (k, key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "' data-k='" + k + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("ri_big")) + "</span><strong>" + e(r.contribution) + "</strong></div>";
      var income = org ? o.profit : o.services + o.goods;
      if (r.contribution > 0) h += "<p class='small' id='ri-share'>" + esc(org ? t("ri_share_org", { t: e(r.periodTotal) }) : (income ? t("ri_share", { p: pc(r.shareBp), t: e(r.periodTotal) }) : t("ri_share_zero", { t: e(r.periodTotal) }))) + "</p>";
      if (org) {
        h += kv("profit", t("ri_r_profit"), e(o.profit)) + kv("monthly", t("ri_r_monthly_org"), e(r.monthlyRelevant));
      } else {
        if (o.services || !o.goods) h += kv("services", t("ri_r_services"), e(o.services));
        if (o.goods) h += kv("goods", t("ri_r_goods"), e(o.goods));
        h += kv("relevant", t("ri_r_relevant"), e(r.relevantQuarter)) + kv("monthly", t("ri_r_monthly"), e(r.monthlyRelevant));
      }
      if (employed && !pensioner) h += kv("threshold", t("ri_r_threshold"), e(th.cumulation));
      if (r.option) h += kv("option", t("ri_r_option", { o: (r.option > 0 ? "+" : "−") + Math.abs(r.option) + sfx }), e(r.adjustedMonthly));
      h += kv("base", t("ri_r_base"), e(r.base)) + kv("rate", t("ri_r_rate"), fmt(r.rate / 10, 1) + sfx);
      h += kv("contribution", t("ri_r_contrib"), e(r.contribution), "total");
      h += kv("period", t(org ? "ri_r_period_org" : "ri_r_period"), e(r.periodTotal));
      if (!org) h += kv("year", t("ri_r_year"), e(r.yearTotal));
      if (st.indexOf("exempt") < 0) h += kv("next", t(org ? "ri_r_next_org" : "ri_r_next"), e(r.extra1000));
      if (!org && income > 0) h += chart([{ l: t("ri_ch_left"), v: income - r.periodTotal }, { l: t("ri_ch_ss"), v: r.periodTotal }]);
      var notes = [];
      if (st === "exempt_pension") notes.push(t("ri_note_pension"));
      else if (st === "exempt_cumulation") notes.push(t("ri_note_exempt", { t: e(th.cumulation) }));
      else if (st.indexOf("remainder") === 0) {
        notes.push(t("ri_note_remainder", { t: e(th.cumulation), b: e(r.computedBase) }));
        if (st === "remainder_below_5") notes.push(t("ri_note_below5"));
        if (st === "remainder_minimum") notes.push(t("ri_note_rem_min"));
      } else if (st === "minimum") notes.push(t("ri_note_minimum", { b: e(r.base) }));
      else if (st === "organised_minimum") notes.push(t("ri_note_orgmin", { m: e(th.orgMin) }));
      if (r.capped) notes.push(t("ri_note_cap", { c: e(th.cap), b: e(r.computedBase) }));
      if (o.worker === "entrepreneur") notes.push(t("ri_note_entre"));
      notes.push(t(org ? "ri_note_org" : "ri_note_declare"));
      notes.push(t("ri_note_pay"));
      notes.push(t("ri_note_first"));
      notes.push(t("ri_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Austria: net salary 2026 (Brutto-Netto Österreich)
  // Same rules as the salaryat engine of the CalcPronto AI tools (BMF, RIS, ÖGK Arbeitsbehelf 2026 and Arbeiterkammer
  // Wien, read on 18 December 2026): employee social insurance 18.07 % (18.32 % in Vienna) of at most 6 930 € a month,
  // rounded, minus the reduction of the 2.95 % unemployment share (0 % up to 2 225 €, 1 % up to 2 427 €, 2 % up to
  // 2 630 € of gross pay), rounded; nothing up to 551.10 €. Wage tax of EStG § 66: tariff 2026 on 12 x taxable pay
  // - 132 €, minus the Familienbonus Plus (at most the tax), the sole-earner credit and 496 €, / 12, rounded, not below
  // 0. 13th and 14th salaries: 17.07 % on at most 13 860 € a year (unemployment share judged on each payment); 0 % on
  // 620 € then 6 %, 27 %, 35.75 %; no tax up to an annual sixth of 2 615 €; at most 30 % above 2 490 € up to a sixth of
  // 25 000 €. Integers: cents, rates in hundredths of a percent.
  var SalaryAT = {
    TARIFF: [[1353900, 0], [2199200, 20], [3645800, 30], [7036500, 40], [10485900, 48], [100000000, 50], [null, 55]],
    WK: 13200, VAB: 49600, AVAB: [61200, 21600, 27300], FABO: { full: [16668, 5834], half: [8334, 2917], none: [0, 0] },
    GROUP: 1707, AK: 50, WF: { other: 50, vienna: 75 }, UNEMP: 295, AV: [[222500, 295], [242700, 195], [263000, 95]],
    HBGL: 693000, HBGLSP: 1386000, GFG: 55110, SPFREE: 62000, SPSTEPS: [[2438000, 600], [2500000, 2700], [3333300, 3575]],
    SPEXEMPT: 261500, SPCAPFROM: 249000, SPCAPRATE: 3000, SPCAPSIXTH: 2500000, MAX: 3000000,
    rhu: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return 2 * r >= d ? q + 1 : q; },
    pct: function (a, rate) { return SalaryAT.rhu(a * rate, 10000); },
    red: function (g) { var A = SalaryAT.AV; for (var i = 0; i < A.length; i++) if (g <= A[i][0]) return A[i][1]; return 0; },
    si: function (g, state) {
      var P = SalaryAT;
      if (g <= P.GFG) return { marginal: true, base: 0, rate: 0, full: 0, reduction: 0, total: 0, unemploymentRate: 0, capped: false };
      var base = Math.min(g, P.HBGL), red = P.red(g), rate = P.GROUP + P.AK + P.WF[state];
      var full = P.pct(base, rate), reduction = P.pct(base, red);
      return { marginal: false, base: base, rate: rate, full: full, reduction: reduction, total: full - reduction, unemploymentRate: P.UNEMP - red, capped: g > P.HBGL };
    },
    special: function (amounts, marginal) {
      var P = SalaryAT, used = 0;
      return amounts.map(function (a) {
        if (marginal) return { base: 0, total: 0, unemploymentRate: 0 };
        var base = Math.min(a, P.HBGLSP - used), red = P.red(a);
        used += base;
        return { base: base, total: P.pct(base, P.GROUP) - P.pct(base, red), unemploymentRate: P.UNEMP - red };
      });
    },
    tariff100: function (income) {     // tax of EStG § 33 x 100, in cents (exact integer)
      var T = SalaryAT.TARIFF, tax = 0, lower = 0;
      for (var i = 0; i < T.length; i++) {
        var up = T[i][0], rate = T[i][1];
        if (up === null || income <= up) return tax + (income - lower) * rate;
        tax += (up - lower) * rate; lower = up;
      }
    },
    bracket: function (income) { var T = SalaryAT.TARIFF; for (var i = 0; i < T.length; i++) if (T[i][0] === null || income < T[i][0]) return T[i][1]; },
    avab: function (n) { var A = SalaryAT.AVAB; return n <= 0 ? 0 : A[0] + (n >= 2 ? A[1] : 0) + A[2] * Math.max(0, n - 2); },
    fabo: function (u, o, share) { var f = SalaryAT.FABO[share]; return u * f[0] + o * f[1]; },
    wageTax: function (taxable, faboMonth, avab) {
      var P = SalaryAT, income = Math.max(0, 12 * taxable - P.WK), t100 = P.tariff100(income);
      var rest = t100 - Math.min(1200 * faboMonth, t100) - 100 * (P.VAB + avab);
      return { annualIncome: income, tax: rest > 0 ? P.rhu(rest, 1200) : 0, marginalRate: P.bracket(income) };
    },
    specialTax: function (total, ins, sixth) {
      var P = SalaryAT, base = total - ins;
      if (sixth <= P.SPEXEMPT) return { base: base, tax: 0, status: "exempt_sixth" };
      var rest = base - P.SPFREE, tax = 0, status = "normal";   // tax x 10 000
      for (var i = 0; i < P.SPSTEPS.length && rest > 0; i++) { var part = Math.min(rest, P.SPSTEPS[i][0]); tax += part * P.SPSTEPS[i][1]; rest -= part; }
      if (sixth <= P.SPCAPSIXTH) { var cap = Math.max(0, base - P.SPCAPFROM) * P.SPCAPRATE; if (cap < tax) { tax = cap; status = "capped_30"; } }
      return { base: base, tax: P.rhu(tax, 10000), status: status };
    },
    // o: {gross (cents), payments (12 or 14), state ("other" or "vienna"), u18, o18, share ("full", "half", "none"), sole}
    core: function (o) {
      var P = SalaryAT, g = o.gross, si = P.si(g, o.state), taxable = g - si.total;
      var faboMonth = P.fabo(o.u18, o.o18, o.share), avab = o.sole ? P.avab(o.u18 + o.o18) : 0;
      var wt = P.wageTax(taxable, faboMonth, avab), noFabo = faboMonth ? P.wageTax(taxable, 0, avab).tax : wt.tax;
      var r = { siTotal: si.total, siRate: si.rate, siFull: si.full, siReduction: si.reduction, unemploymentRate: si.unemploymentRate,
                marginal: si.marginal, capped: si.capped, taxable: taxable, faboMonth: faboMonth, faboUsed: noFabo - wt.tax, avabYear: avab,
                annualIncome: wt.annualIncome, tax: wt.tax, marginalRate: wt.marginalRate, net: g - si.total - wt.tax };
      if (o.payments === 14) {
        var sp = P.special([g, g], si.marginal), spSi = sp[0].total + sp[1].total, st = P.specialTax(2 * g, spSi, 2 * g);
        r.spGross = 2 * g; r.spSi = spSi; r.spSiEach = [sp[0].total, sp[1].total]; r.spUnemploymentRate = sp[0].unemploymentRate;
        r.spBase = st.base; r.spTax = st.tax; r.spStatus = st.status; r.spNet = 2 * g - spSi - st.tax;
      } else {
        r.spGross = 0; r.spSi = 0; r.spSiEach = []; r.spUnemploymentRate = 0; r.spBase = 0; r.spTax = 0; r.spStatus = "none"; r.spNet = 0;
      }
      r.yearGross = 12 * g + r.spGross; r.yearSi = 12 * si.total + r.spSi; r.yearTax = 12 * wt.tax + r.spTax;
      r.yearNet = r.yearGross - r.yearSi - r.yearTax;
      r.shareBp = P.rhu((r.yearSi + r.yearTax) * 10000, r.yearGross);
      return r;
    },
    render: function () {
      var P = SalaryAT, out = $("#result"), g = Itp.parse($("#oe-gross").value);
      var u = parseInt($("#oe-u18").value, 10) || 0, ov = parseInt($("#oe-o18").value, 10) || 0, kids = u + ov;
      $("#oe-kids-box").hidden = kids === 0;
      if (g.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!(isFinite(g.c) && g.c > 0 && g.c <= P.MAX)) { out.innerHTML = "<p class='hint'>" + esc(t("oe_err_amount")) + "</p>"; return; }
      var share = $("#oe-fb").value, o = { gross: g.c, payments: $("#oe-payments").value === "12" ? 12 : 14, state: $("#oe-state").value === "vienna" ? "vienna" : "other",
                u18: u, o18: ov, share: P.FABO[share] ? share : "full", sole: kids > 0 && $("#oe-sole").checked };
      var r = P.core(o), y14 = o.payments === 14;
      var EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
      var e = function (c) { return EUR.format(c / 100); }, sfx = CP.lang === "en" ? "%" : " %";
      var pc = function (hundredths) { return fmt(hundredths / 100, 2) + sfx; };
      var kv = function (k, key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "' data-k='" + k + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("oe_big")) + "</span><strong>" + e(r.net) + "</strong></div>";
      h += "<p class='small' id='oe-share'>" + esc(t(y14 ? "oe_share" : "oe_share12", { y: e(r.yearNet), p: pc(r.shareBp) })) + "</p>";
      h += kv("gross", t("oe_r_gross"), e(o.gross));
      h += kv("si", r.marginal ? t("oe_r_si0") : t("oe_r_si", { r: pc(r.siRate - P.UNEMP + r.unemploymentRate) }), e(r.siTotal));
      h += kv("taxable", t("oe_r_taxable"), e(r.taxable)) + kv("tax", t("oe_r_tax"), e(r.tax));
      if (r.faboMonth) h += kv("fabo", t("oe_r_fabo"), e(r.faboUsed));
      h += kv("net", t("oe_r_net"), e(r.net), "total");
      if (y14) h += kv("spgross", t("oe_r_sp_gross"), e(r.spGross)) + kv("spsi", t("oe_r_sp_si"), e(r.spSi)) + kv("sptax", t("oe_r_sp_tax"), e(r.spTax)) + kv("spnet", t("oe_r_sp_net"), e(r.spNet));
      h += kv("ygross", t("oe_r_year_gross"), e(r.yearGross)) + kv("ynet", t("oe_r_year_net"), e(r.yearNet)) + kv("marginal", t("oe_r_marginal"), r.marginalRate + sfx);
      h += chart([{ l: t("ch_net"), v: r.yearNet }, { l: t("ch_contrib"), v: r.yearSi }, { l: t("ch_tax"), v: r.yearTax }]);
      var notes = [];
      if (r.marginal) notes.push(t("oe_note_marginal"));
      else {
        notes.push(t(o.state === "vienna" ? "oe_note_si_vienna" : "oe_note_si"));
        if (r.unemploymentRate < P.UNEMP) notes.push(t("oe_note_av", { r: pc(r.unemploymentRate) }));
        if (r.capped) notes.push(t("oe_note_cap"));
      }
      if (r.faboMonth) notes.push(t("oe_note_fabo", { m: e(r.faboMonth), u: e(r.faboUsed) }));
      if (o.sole) notes.push(t("oe_note_sole", { a: e(r.avabYear) }));
      if (y14) {
        if (r.spStatus === "exempt_sixth") notes.push(t("oe_note_sp_exempt"));
        else notes.push(t(r.spBase > 2500000 ? "oe_note_sp_high" : "oe_note_sp"));
        if (r.spStatus === "capped_30") notes.push(t("oe_note_sp_cap"));
      }
      notes.push(t("oe_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Swiss AHV/IV/EO contributions of self-employed persons
  // Same rules as the ahvselfch engine of the CalcPronto AI tools (texts read on 5 December 2026): 10 % (AHV 8.1, IV
  // 1.4, EO 0.5); sliding scale of RAVS art. 21, RAI art. 1bis and OAPG art. 36 between 10 100 and 60 500 francs in
  // 2026 (10 300 and 61 500 in 2027); minimum contribution 530 francs (435 / 70 / 25) up to 10 000 francs of income in
  // 2026, 541 francs (444 / 71 / 26) up to 10 200 francs in 2027; lowest rate when the minimum was paid on a salary;
  // side activity of at most 2 500 francs: on request; retiree allowance 16 800 francs (below the scale: 4.35 / 0.752 /
  // 0.269 %, each part at most its minimum); equity capital rounded up to 1 000 francs; income rounded down to 100
  // francs. Integers: income in centimes, rates in thousandths of a percent, contributions in millifrancs.
  var Ahv = {
    BOUNDS: { 2026: [10100, 17600, 23000, 25500, 28000, 30500, 33000, 35500, 38000, 40500, 43000, 45500, 48000, 50500, 53000, 55500, 58000, 60500],
              2027: [10300, 17700, 24000, 26500, 29000, 31500, 34000, 36500, 39000, 41500, 44000, 46500, 49000, 51500, 54000, 56500, 59000, 61500] },
    RATES: [[4350, 752, 269], [4450, 769, 275], [4550, 786, 281], [4650, 804, 287], [4750, 821, 293], [4850, 838, 299], [5050, 873, 312], [5250, 907, 324],
            [5450, 942, 336], [5650, 977, 349], [5850, 1011, 361], [6050, 1046, 373], [6350, 1098, 392], [6650, 1149, 410], [6950, 1201, 429], [7250, 1253, 448], [7550, 1305, 466]],
    FULL: [8100, 1400, 500], MINLIM: { 2026: 10000, 2027: 10200 }, MIN: { 2026: [435, 70, 25], 2027: [444, 71, 26] },
    SIDE: 2500, ALLOW: 16800, FEE_MAX: 5, P3A: { 2026: 36288, 2027: 36864 }, MAXI: 100000000,
    EQ: { 2016: 0, 2017: 50, 2018: 50, 2019: 0, 2020: 0, 2021: 0, 2022: 150, 2023: 200, 2024: 150 },
    rdiv: function (n, d) { var q = Math.floor(n / d), r = n - q * d; return q + (2 * r >= d ? 1 : 0); },
    lower: function (y) { return Ahv.BOUNDS[y][0]; },
    upper: function (y) { return Ahv.BOUNDS[y][Ahv.BOUNDS[y].length - 1]; },
    bracket: function (y, inc) { var b = Ahv.BOUNDS[y]; for (var i = 0; i + 1 < b.length; i++) if (b[i] <= inc && inc < b[i + 1]) return i; return -1; },
    ratesFor: function (y, inc) { return inc >= Ahv.upper(y) ? Ahv.FULL : Ahv.RATES[Ahv.bracket(y, inc)]; },
    at: function (inc, r) { return inc * r / 100; },
    p3a: function (y, cents) { return Math.min(Math.floor(Math.max(0, cents) / 5), Ahv.P3A[y] * 100); },
    // o: {year, income (centimes), back (centimes), cap (francs), rateBp, retired, allowance, side, salary, feeBp}
    compute: function (o) {
      var A = Ahv, y = o.year, capR = o.cap > 0 ? Math.ceil(o.cap / 1000) * 1000 : 0, interest = capR * (o.rateBp || 0) / 100;
      var det = o.income + (o.back || 0) - interest, allow = o.retired && o.allowance ? A.ALLOW : 0, base = det - allow * 100;
      var rounded = Math.floor(Math.max(0, base) / 10000) * 100, mins = A.MIN[y], lowest = A.RATES[0];
      var onReq = !!o.side && det <= A.SIDE * 100, capped = [false, false, false], regime, rates, parts;
      if (o.retired && o.allowance && rounded < A.lower(y)) {
        if (rounded === 0) { regime = "none"; rates = [0, 0, 0]; parts = [0, 0, 0]; }
        else {
          regime = "retiree_low"; rates = lowest;
          parts = rates.map(function (r, i) { var v = A.at(rounded, r); if (v > mins[i] * 1000) { capped[i] = true; return mins[i] * 1000; } return v; });
        }
      } else if (rounded <= A.MINLIM[y]) {
        if (o.salary) { regime = "lowest_rate"; rates = lowest; parts = rates.map(function (r) { return A.at(rounded, r); }); }
        else { regime = "minimum"; rates = null; parts = mins.map(function (m) { return m * 1000; }); }
      } else {
        rates = A.ratesFor(y, rounded); regime = rounded >= A.upper(y) ? "full" : "sliding";
        parts = rates.map(function (r) { return A.at(rounded, r); });
      }
      var total = parts[0] + parts[1] + parts[2], due = onReq ? 0 : total, fees = A.rdiv(due * (o.feeBp || 0), 10000);
      var bi = regime === "sliding" ? A.bracket(y, rounded) : -1;
      return { year: y, regime: regime, onRequest: onReq, ifRequested: total, capRounded: capR, interest: interest, determinant: det,
               allowance: allow, rounded: rounded, rates: rates, parts: onReq ? [0, 0, 0] : parts, partsIfRequested: parts, total: due,
               fees: fees, feesMax: A.rdiv(due * 500, 10000), grand: due + fees, fullRate: A.at(rounded, 10000), capped: capped,
               bracket: bi >= 0 ? [A.BOUNDS[y][bi], A.BOUNDS[y][bi + 1]] : null, quarter: A.rdiv(due + fees, 4), month: A.rdiv(due + fees, 12),
               p3a: A.p3a(y, o.income) };
    },
    parse: function (raw) {
      var s = String(raw || "").trim().replace(/^CHF\s*/i, "").replace(/\s*(CHF|Fr\.?)$/i, "");
      if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");      // 50.000 / 50,000: thousands separators
      return { s: s, v: num(s) };
    },
    cents: function (v) { var c = Math.round(v * 100); return Math.abs(v * 100 - c) < 1e-6 ? c : NaN; },
    render: function () {
      var A = Ahv, out = $("#result"), y = parseInt($("#ah-year").value, 10) || 2026;
      var hint = function (k, vars) { out.innerHTML = "<p class='hint'>" + esc(t(k, vars)) + "</p>"; };
      var pi = A.parse($("#ah-income").value);
      if (pi.s === "" || !isFinite(pi.v)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var inc = A.cents(pi.v);
      if (!isFinite(inc) || Math.abs(pi.v) > A.MAXI) { hint("ah_err_income"); return; }
      var opt = function (id) { var p = A.parse($(id).value); return p.s === "" ? 0 : p.v; };
      var bv = opt("#ah-back"), back = A.cents(bv);
      if (!isFinite(back) || back < 0 || bv > A.MAXI) { hint("ah_err_back"); return; }
      var cap = opt("#ah-cap");
      if (!isFinite(cap) || cap < 0 || cap > A.MAXI || Math.floor(cap) !== cap) { hint("ah_err_cap"); return; }
      var rs = $("#ah-rate").value.trim(), rateBp = 0;
      if (rs === "") { if (cap > 0 && !(y in A.EQ)) { hint("ah_err_rate", { y: y }); return; } rateBp = A.EQ[y] || 0; }
      else { var rv = num(rs); rateBp = Math.round(rv * 100); if (!isFinite(rv) || rv < 0 || rv > 20 || Math.abs(rv * 100 - rateBp) > 1e-6) { hint("ah_err_rate", { y: y }); return; } }
      var fs = $("#ah-fee").value.trim(), feeBp = 0;
      if (fs !== "") { var fv = num(fs); feeBp = Math.round(fv * 100); if (!isFinite(fv) || fv < 0 || fv > A.FEE_MAX || Math.abs(fv * 100 - feeBp) > 1e-6) { hint("ah_err_fee"); return; } }
      var age = $("#ah-age").value, side = $("#ah-activity").value === "side", salary = $("#ah-salary").value === "yes";
      var o = { year: y, income: inc, back: back, cap: cap, rateBp: rateBp, retired: age !== "active", allowance: age === "retired", side: side, salary: salary, feeBp: feeBp };
      var r = A.compute(o), oy = y === 2026 ? 2027 : 2026, o2 = {};
      Object.keys(o).forEach(function (k) { o2[k] = o[k]; }); o2.year = oy;
      var other = A.compute(o2);
      var CHFf = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "CHF" });
      var CHF0 = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "CHF", minimumFractionDigits: 0, maximumFractionDigits: 0 });
      var m = function (milli) { return CHFf.format(A.rdiv(milli, 10) / 100); }, f0 = function (n) { return CHF0.format(n); };
      var sp = CP.lang === "en" ? "" : " ";
      var pm = function (x) { return fmt(x / 1000, x % 1000 === 0 ? 0 : (x % 100 === 0 ? 1 : (x % 10 === 0 ? 2 : 3))) + sp + "%"; };
      var sum = function (rr) { return rr ? rr[0] + rr[1] + rr[2] : 0; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("ah_big", { y: y })) + "</span><strong>" + m(r.total) + "</strong></div>";
      if (inc > 0 && r.total > 0) h += "<p class='small'>" + esc(t("ah_share", { p: fmt(A.rdiv(r.total * 1000, inc) / 100, 2) + sp + "%" })) + "</p>";
      h += kv(t("ah_r_income"), m(inc * 10));
      if (back) h += kv(t("ah_r_back"), "+ " + m(back * 10));
      if (r.interest) h += kv(t("ah_r_interest"), "− " + m(r.interest * 10));
      if (r.allowance) h += kv(t("ah_r_allow"), "− " + f0(r.allowance));
      h += kv(t("ah_r_rounded"), f0(r.rounded));
      h += kv(t("ah_r_rate"), r.rates && r.regime !== "none" ? pm(sum(r.rates)) : t(r.regime === "none" ? "ah_regime_none" : "ah_regime_minimum"));
      if (r.onRequest) h += kv(t("ah_r_request"), m(r.ifRequested));
      else h += kv(t("ah_r_avs"), m(r.parts[0])) + kv(t("ah_r_ai"), m(r.parts[1])) + kv(t("ah_r_apg"), m(r.parts[2]));
      h += kv(t("ah_r_total"), m(r.total), "total");
      if (feeBp) h += kv(t("ah_r_fees", { r: fmt(feeBp / 100, feeBp % 100 ? 2 : 0) + sp + "%" }), m(r.fees)) + kv(t("ah_r_grand"), m(r.grand));
      if (r.grand > 0) h += kv(t("ah_r_quarter"), m(r.quarter)) + kv(t("ah_r_month"), m(r.month));
      if (r.regime === "sliding") h += kv(t("ah_r_full"), m(r.fullRate)) + kv(t("ah_r_saving"), m(r.fullRate - r.ifRequested));
      h += kv(t("ah_r_other", { y: oy }), m(other.total)) + kv(t("ah_r_p3a"), m(r.p3a * 10));
      h += chart([{ l: t("ah_r_avs"), v: r.parts[0] }, { l: t("ah_r_ai"), v: r.parts[1] }, { l: t("ah_r_apg"), v: r.parts[2] }]);
      var notes = [], mins = A.MIN[y];
      if (r.onRequest) notes.push(t("ah_note_side", { l: f0(A.SIDE), x: m(r.ifRequested) }));
      if (r.regime === "full") notes.push(t("ah_note_full", { l: f0(A.upper(y)) }));
      else if (r.regime === "sliding") {
        notes.push(t("ah_note_sliding", { lo: f0(r.bracket[0]), hi: f0(r.bracket[1]), r: pm(sum(r.rates)), a: pm(r.rates[0]), i: pm(r.rates[1]), g: pm(r.rates[2]), x: m(r.fullRate - r.ifRequested) }));
        if (r.bracket[1] < A.upper(y)) { var nx = A.ratesFor(y, r.bracket[1]); notes.push(t("ah_note_next", { hi: f0(r.bracket[1]), r: pm(sum(nx)), x: m(A.at(r.bracket[1], sum(nx))) })); }
      } else if (r.regime === "minimum") notes.push(t("ah_note_minimum", { l: f0(A.MINLIM[y]), m: f0(mins[0] + mins[1] + mins[2]), a: mins[0], i: mins[1], g: mins[2], r: pm(sum(A.RATES[0])) }));
      else if (r.regime === "lowest_rate") notes.push(t("ah_note_lowest", { r: pm(sum(r.rates)) }));
      else if (r.regime === "retiree_low") {
        notes.push(t("ah_note_retiree_low", { a: f0(r.allowance), l: f0(A.lower(y)), r: pm(sum(r.rates)) }));
        if (r.capped[1] || r.capped[2]) notes.push(t("ah_note_capped"));
      } else if (r.regime === "none") notes.push(t("ah_note_none", { a: f0(r.allowance) }));
      if (o.retired) notes.push(r.allowance ? t("ah_note_allow", { a: f0(r.allowance) }) : t("ah_note_nofr"));
      if (r.interest) notes.push(t("ah_note_interest", { c: f0(r.capRounded), r: fmt(rateBp / 100, rateBp % 100 ? 2 : 1) + sp + "%", x: m(r.interest * 10) }));
      if (back) notes.push(t("ah_note_back"));
      notes.push(t("ah_note_round", { x: f0(r.rounded) }));
      notes.push(t("ah_note_fees", { x: m(r.feesMax) }));
      notes.push(t("ah_note_scope", { p: f0(A.P3A[y]), y: y, x: m(r.p3a * 10) }));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Belgian registration duties (Flanders, Wallonia, Brussels)
  // Same rules as the regdutiesbe engine of the CalcPronto AI tools (rules in force on 4 December 2026): Flanders 12 %,
  // 2 % for the only own home (not building land), 1 % protected monument, modest home reduction of 1 867 € up to
  // 220 000 € (240 000 € in a core city or the Vlaamse Rand); Wallonia 12.5 %, 3 % for the own and only home (building
  // land included); Brussels 12.5 % after an abatement of 200 000 € up to 600 000 € (building land: 100 000 € up to
  // 300 000 €), plus 25 000 € per PEB class gained (2 to 6). Whole euros in, integer cents out: P euros at r per mille
  // is P x r tenths of a cent, half a cent rounded up.
  var RegBE = {
    GEN: { flanders: 120, wallonia: 125, brussels: 125 },
    FL_OWN: 20, FL_MON: 10, FL_RED: 186700, FL_MAX: 220000, FL_MAX_CORE: 240000, WA_OWN: 30,
    BR_AB: 200000, BR_MAX: 600000, BR_AB_LAND: 100000, BR_MAX_LAND: 300000, BR_CLASS: 25000, BR_MIN: 2, MAXP: 100000000,
    REGIONS: ["flanders", "wallonia", "brussels"],
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    at: function (base, pm) { return RegBE.rdiv(base * pm, 10); },
    // o: {price (whole euros), region, type: home | land, own (bool), core (bool), mon (bool), classes (0, 2..6)}
    compute: function (o) {
      var R = RegBE, rate = R.GEN[o.region], ab = 0, en = 0, red = 0, overCap = false;
      var regime = { flanders: "fl_general", wallonia: "wa_general", brussels: "br_general" }[o.region];
      if (o.region === "flanders") {
        if (o.own && o.type === "home") { if (o.mon) { rate = R.FL_MON; regime = "fl_monument"; } else { rate = R.FL_OWN; regime = "fl_own_home"; } }
      } else if (o.region === "wallonia") {
        if (o.own) { rate = R.WA_OWN; regime = "wa_own_home"; }
      } else if (o.own && o.type === "home") {
        if (o.price <= R.BR_MAX) { ab = R.BR_AB; if (o.classes >= R.BR_MIN) en = R.BR_CLASS * o.classes; regime = en ? "br_abatement_energy" : "br_abatement"; }
        else overCap = true;
      } else if (o.own && o.type === "land") {
        if (o.price <= R.BR_MAX_LAND) { ab = R.BR_AB_LAND; regime = "br_abatement_land"; } else overCap = true;
      }
      var base = Math.max(0, o.price - ab - en), gross = R.at(base, rate);
      var limit = o.core ? R.FL_MAX_CORE : R.FL_MAX, modest = regime === "fl_own_home" && o.price <= limit;
      if (modest) { red = Math.min(R.FL_RED, gross); regime = "fl_modest"; }
      var duties = gross - red, general = R.at(o.price, R.GEN[o.region]);
      return { regime: regime, rate: rate, abatement: ab, energy: en, base: base, gross: gross, reduction: red, duties: duties,
               general: general, saving: general - duties, overCap: overCap, modest: modest, limit: o.region === "flanders" ? limit : null,
               effective: RegBE.rdiv(duties * 100, o.price), grand: o.price * 100 + duties };
    },
    compare: function (p, type, own) {
      return RegBE.REGIONS.map(function (rg) { var r = RegBE.compute({ price: p, region: rg, type: type, own: own, core: false, mon: false, classes: 0 }); return { region: rg, duties: r.duties, rate: r.rate, regime: r.regime }; });
    },
    parse: function (raw) {
      var s = String(raw || "").trim().replace(/^€\s*/, "").replace(/\s*€$/, "").replace(/^EUR\s*/i, "");
      if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");      // 300.000 / 300,000: thousands separators
      return { s: s, v: num(s) };
    },
    render: function () {
      var R = RegBE, out = $("#result");
      var region = $("#rb-region").value, type = $("#rb-type").value, own = $("#rb-own").value === "yes";
      var fl = $("#rb-fl-opts"), br = $("#rb-br-opts");
      if (fl) fl.hidden = region !== "flanders";
      if (br) br.hidden = region !== "brussels";
      var pr = R.parse($("#rb-price").value), price = pr.v;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      if (pr.s === "" || !isFinite(price)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (price < 1 || price > R.MAXP || Math.floor(price) !== price) { hint("rb_err_price"); return; }
      var core = region === "flanders" && $("#rb-core").value === "yes", mon = region === "flanders" && $("#rb-mon").value === "yes";
      var classes = region === "brussels" ? parseInt($("#rb-energy").value, 10) || 0 : 0;
      var r = R.compute({ price: price, region: region, type: type, own: own, core: core, mon: mon, classes: classes });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n); };
      var pm = function (x) { return fmt(x / 10, x % 10 ? 1 : 0) + sp + "%"; }, pct = function (h) { return fmt(h / 100, 2) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("rb_big")) + "</span><strong>" + e(r.duties) + "</strong></div>";
      h += "<p class='small'>" + esc(t("rb_share", { p: pct(r.effective) })) + "</p>";
      h += kv(t("rb_r_rate"), pm(r.rate));
      if (r.abatement) h += kv(t("rb_r_abatement"), e(r.abatement * 100));
      if (r.energy) h += kv(t("rb_r_energy", { n: classes }), e(r.energy * 100));
      if (r.abatement) h += kv(t("rb_r_base"), e(r.base * 100));
      if (r.reduction) h += kv(t("rb_r_gross"), e(r.gross)) + kv(t("rb_r_reduction"), "− " + e(r.reduction));
      h += kv(t("rb_r_total"), e(r.duties), "total") + kv(t("rb_r_general", { r: pm(R.GEN[region]) }), e(r.general));
      if (r.saving > 0) h += kv(t("rb_r_saving"), e(r.saving));
      h += kv(t("rb_r_all"), e(r.grand));
      var cmp = R.compare(price, type, own);
      h += "<p class='small'><b>" + esc(t("rb_h_regions")) + "</b></p><div class='table-wrap'><table class='data' id='rb-regions'><thead><tr><th>" + esc(t("rb_col_region")) +
           "</th><th>" + esc(t("rb_col_rate")) + "</th><th>" + esc(t("rb_col_duties")) + "</th></tr></thead><tbody>";
      cmp.forEach(function (x) {
        var cur = x.region === region, y = cur ? r : x, b = function (v) { return cur ? "<b>" + v + "</b>" : v; };
        h += "<tr><th>" + b(esc(t("rb_region_" + x.region))) + "</th><td>" + b(esc(t("rb_rg_" + y.regime))) + "</td><td>" + b(e(y.duties)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (region === "flanders") {
        if (type === "land") notes.push(t("rb_note_fl_land"));
        else if (!own) notes.push(t("rb_note_fl_general"));
        else if (mon) notes.push(t("rb_note_fl_monument"));
        else {
          notes.push(t("rb_note_fl_own", { x: e(r.saving) }));
          notes.push(r.modest ? t("rb_note_fl_modest", { x: e(r.reduction), l: e0(r.limit) }) : t("rb_note_fl_nomodest", { l: e0(r.limit) }));
          notes.push(t("rb_note_fl_2027"));
        }
      } else if (region === "wallonia") {
        notes.push(own ? t("rb_note_wa_own", { x: e(r.saving) }) : t("rb_note_wa_general"));
      } else {
        if (r.regime === "br_abatement" || r.regime === "br_abatement_energy") {
          notes.push(t("rb_note_br_abat", { x: e(r.saving) }));
          if (r.energy) notes.push(t("rb_note_br_energy", { a: e(r.energy * 100), n: classes }));
        } else if (r.regime === "br_abatement_land") notes.push(t("rb_note_br_land", { x: e(r.saving) }));
        else if (r.overCap) notes.push(t("rb_note_br_cap", { l: e0(type === "home" ? R.BR_MAX : R.BR_MAX_LAND) }));
        else notes.push(t("rb_note_br_general"));
        if (classes && !r.energy) notes.push(t("rb_note_br_noenergy"));
      }
      notes.push(t("rb_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Belgian inheritance and gift tax (Wallonia, Brussels, Flanders)
  // Same rules as the succbe engine of the CalcPronto AI tools (rules in force on 7 December 2026, deaths and gifts of
  // 2026). Wallonia: per heir, direct line, spouses and legal cohabitants 3 % to 30 % after 12 500 € (25 000 € if the
  // share is at most 125 000 €) + 2 500 € per whole year until 21 for a child; brothers and sisters 20 % to 65 %; uncles,
  // nephews 25 % to 70 %; others (de facto cohabitants included) 30 % to 80 %. Brussels: tables I and II per heir (direct
  // line and partners after 15 000 € + 2 500 € per year until 21; brothers and sisters), III and IV on the sum of the
  // shares of the table, then in proportion. Flanders: direct line and partners 3 / 9 / 27 % separately on movable and
  // immovable goods, partner abatement of 75 000 € on movable goods; brothers and sisters 25 / 30 / 55 % per heir;
  // others 25 / 45 / 55 % on the sum of their shares; tax credit for small shares; 75 € per year until 21 for a child.
  // The partner's share in the family home is exempt (Flanders: de facto cohabitant too). Wallonia and Brussels: heir
  // with 3 children under 21, 2 % less per child (62 € at most; spouse 4 %, 124 €). Gifts: movable goods 3 % / 7 %
  // (Wallonia 3.3 % / 5.5 %), real estate 3-9-18-27 % / 10-20-30-40 % with the gifts of the last 3 years.
  // Cents in, cents out; a bracket of P cents at r per mille is P x r thousandths of a cent; each amount rounded to the
  // cent, halves up.
  var SuccBE = {
    REGIONS: ["wallonia", "brussels", "flanders"],
    SUCC: {
      wallonia: { direct: [[12500, 30], [25000, 40], [50000, 50], [100000, 70], [150000, 100], [200000, 140], [250000, 180], [500000, 240], [null, 300]],
                  sibling: [[12500, 200], [25000, 250], [75000, 350], [175000, 500], [null, 650]],
                  uncle: [[12500, 250], [25000, 300], [75000, 400], [175000, 550], [null, 700]],
                  other: [[12500, 300], [25000, 350], [75000, 600], [175000, 800], [null, 800]] },
      brussels: { direct: [[50000, 30], [100000, 80], [175000, 90], [250000, 180], [500000, 240], [null, 300]],
                  sibling: [[12500, 200], [25000, 250], [50000, 300], [100000, 400], [175000, 550], [250000, 600], [null, 650]],
                  uncle: [[50000, 350], [100000, 500], [175000, 600], [null, 700]],
                  other: [[50000, 400], [75000, 550], [175000, 650], [null, 800]] },
      flanders: { direct: [[50000, 30], [250000, 90], [null, 270]],
                  sibling: [[35000, 250], [75000, 300], [null, 550]],
                  other: [[35000, 250], [75000, 450], [null, 550]] }
    },
    GIFT_IMM: { direct: [[150000, 30], [250000, 90], [450000, 180], [null, 270]], other: [[150000, 100], [250000, 200], [450000, 300], [null, 400]] },
    GIFT_MOV: { wallonia: { direct: 33, other: 55 }, brussels: { direct: 30, other: 70 }, flanders: { direct: 30, other: 70 } },
    MAXC: 10000000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    mulDiv: function (a, b, d) {   // a x b / d, halves up, exact (integers >= 0)
      if (a * b < 4e15) return SuccBE.rdiv(a * b, d);
      var n = BigInt(a) * BigInt(b), D = BigInt(d);
      return Number((2n * n + D) / (2n * D));
    },
    milli: function (base, table) {
      var t = 0, low = 0;
      for (var i = 0; i < table.length; i++) {
        var up = table[i][0], hi = up === null ? base : Math.min(base, up * 100);
        if (hi > low) t += (hi - low) * table[i][1];
        if (up === null || base <= up * 100) break;
        low = up * 100;
      }
      return t;
    },
    cents: function (base, table) { return SuccBE.rdiv(SuccBE.milli(base, table), 1000); },
    category: function (region, rel) {
      if (rel === "spouse" || rel === "child" || rel === "direct") return "direct";
      if (rel === "cohabitant") return region === "wallonia" ? "other" : "direct";
      if (rel === "sibling") return "sibling";
      if (rel === "uncle_nephew") return region === "flanders" ? "other" : "uncle";
      return "other";
    },
    isGlobal: function (region, cat) { return (region === "brussels" && (cat === "uncle" || cat === "other")) || (region === "flanders" && cat === "other"); },
    homeExempt: function (region, rel) { return rel === "spouse" || (rel === "cohabitant" && region === "flanders"); },
    years: function (age) { return age === null || age === undefined || age >= 21 ? 0 : 20 - age; },
    kidsRed: function (tax, n, spouse) {
      if (n < 3 || tax <= 0) return 0;
      return Math.min(tax, n * Math.min(SuccBE.rdiv(tax * (spouse ? 40 : 20), 1000), spouse ? 12400 : 6200));
    },
    flCredit: function (net, cat) {
      if (cat === "direct") return net <= 5000000 ? Math.max(0, SuccBE.rdiv(5000000 - net, 100)) : 0;
      if (net <= 1875000) return SuccBE.rdiv(net, 10);
      if (net <= 7500000) return SuccBE.rdiv(7500000 - net, 30);
      return 0;
    },
    // o: {region, rel, amount (cents), imm, home (cents, parts of the amount), age (null or completed years), kids, group (cents or null)}
    inherit: function (o) {
      var S = SuccBE, cat = S.category(o.region, o.rel), table = S.SUCC[o.region][cat];
      var home = o.home || 0, imm = o.imm || 0, exempt = S.homeExempt(o.region, o.rel) ? home : 0, taxable = o.amount - exempt;
      var movable = o.amount - home - imm, immTax = imm + home - exempt;
      var years = o.rel === "child" ? S.years(o.age) : 0, glob = S.isGlobal(o.region, cat);
      var g = glob ? Math.max(o.group || 0, taxable) : taxable;
      var ab = 0, pab = 0, gross = 0, gtax = null, credit = 0, u21 = 0, split = false;
      if (o.region === "wallonia") {
        if (cat === "direct") {
          ab = 1250000 + (taxable <= 12500000 ? 1250000 : 0) + years * 250000;
          gross = S.rdiv(S.milli(taxable, table) - S.milli(Math.min(ab, taxable), table), 1000);
        } else gross = S.cents(taxable, table);
      } else if (o.region === "brussels") {
        if (cat === "direct") {
          ab = 1500000 + years * 250000;
          gross = S.rdiv(S.milli(taxable, table) - S.milli(Math.min(ab, taxable), table), 1000);
        } else if (glob) { gtax = S.cents(g, table); gross = g ? S.mulDiv(gtax, taxable, g) : 0; }
        else gross = S.cents(taxable, table);
      } else if (cat === "direct") {
        split = true;
        pab = Math.min(o.rel === "spouse" || o.rel === "cohabitant" ? 7500000 : 0, movable);
        gross = S.rdiv(S.milli(movable, table) - S.milli(pab, table) + S.milli(immTax, table), 1000);
        credit = Math.min(gross, S.flCredit(taxable, cat));
        u21 = Math.min(gross - credit, years * 7500);
      } else if (glob) {
        var gg = S.cents(g, table);
        gtax = gg - Math.min(gg, S.flCredit(g, cat));
        gross = g ? S.mulDiv(gg, taxable, g) : 0;
        credit = gross - (g ? S.mulDiv(gtax, taxable, g) : 0);
      } else { gross = S.cents(taxable, table); credit = Math.min(gross, S.flCredit(taxable, cat)); }
      var after = gross - credit - u21, kr = o.region === "flanders" ? 0 : S.kidsRed(after, o.kids || 0, o.rel === "spouse"), tax = after - kr;
      return { category: cat, global: glob, exemptHome: exempt, taxable: taxable, movable: split ? movable : null, immovable: split ? immTax : null,
               years: years, abatement: Math.min(ab, taxable), partnerAbatement: pab, groupTotal: glob ? g : null, groupTax: gtax, gross: gross,
               credit: credit, u21: u21, kidsRed: kr, tax: tax, net: o.amount - tax, effective: o.amount ? S.rdiv(tax * 10000, o.amount) : 0 };
    },
    // o: {region, rel, amount (cents), kind: movable | immovable, prior (cents)}
    gift: function (o) {
      var S = SuccBE, cat = S.category(o.region, o.rel) === "direct" ? "direct" : "other", rate = null, tax, prior = 0;
      if (o.kind === "movable") { rate = S.GIFT_MOV[o.region][cat]; tax = S.rdiv(o.amount * rate, 1000); }
      else { prior = o.prior || 0; var tb = S.GIFT_IMM[cat]; tax = S.rdiv(S.milli(prior + o.amount, tb) - S.milli(prior, tb), 1000); }
      return { category: cat, rate: rate, prior: prior, tax: tax, net: o.amount - tax, effective: o.amount ? S.rdiv(tax * 10000, o.amount) : 0 };
    },
    // "200000", "200.000", "200 000 €", "1.250.000,50", "150000.5" -> cents (NaN if invalid or more than 2 decimals)
    parse: function (raw) {
      var s = String(raw === undefined || raw === null ? "" : raw).trim().replace(/€|EUR/gi, "").replace(/[\s  _]/g, "");
      if (s === "") return { s: "", c: NaN };
      var dot = s.indexOf(".") >= 0, comma = s.indexOf(",") >= 0, groups = dot ? s.split(".") : s.split(",");
      if (dot !== comma && groups.length > 1 && /^\d{1,3}$/.test(groups[0]) && groups.slice(1).every(function (g) { return /^\d{3}$/.test(g); })) s = groups.join("");
      else if (dot && comma) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
      else if (comma) s = s.replace(",", ".");
      if (!/^\d+(\.\d+)?$/.test(s)) return { s: s, c: NaN };
      var parts = s.split("."), dec = (parts[1] || "").replace(/0+$/, "");
      if (dec.length > 2) return { s: s, c: NaN };
      return { s: s, c: Number(parts[0]) * 100 + Number((dec + "00").slice(0, 2)) };
    },
    toggle: function () {
      var S = SuccBE, reg = $("#sb-region").value, rel = $("#sb-rel").value, inh = $("#sb-transfer").value === "inheritance", cat = S.category(reg, rel);
      var show = function (id, on) { var el = document.getElementById(id); if (el) el.hidden = !on; };
      show("sb-inh-opts", inh); show("sb-gift-opts", !inh);
      show("sb-age-row", rel === "child"); show("sb-home-row", rel === "spouse" || rel === "cohabitant");
      show("sb-imm-row", reg === "flanders" && cat === "direct"); show("sb-group-row", S.isGlobal(reg, cat));
      show("sb-kids-row", reg !== "flanders"); show("sb-prior-row", $("#sb-kind").value === "immovable");
    },
    render: function () {
      var S = SuccBE, out = $("#result");
      S.toggle();
      var reg = $("#sb-region").value, rel = $("#sb-rel").value, inh = $("#sb-transfer").value === "inheritance";
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var a = S.parse($("#sb-amount").value);
      if (a.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(a.c) || a.c < 1 || a.c > S.MAXC) { hint("sb_err_amount"); return; }
      var bad = false, opt = function (id) {
        var row = document.getElementById(id + "-row");
        if (row && row.hidden) return 0;
        var p = S.parse($("#" + id).value);
        if (p.s === "") return 0;
        if (!isFinite(p.c) || p.c > S.MAXC) { bad = true; return 0; }
        return p.c;
      };
      var amount = a.c, e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pct = function (h) { return fmt(h / 100, 2) + sp + "%"; }, pm = function (x) { return fmt(x / 10, x % 10 ? 1 : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var table = function (rows) {
        var h = "<p class='small'><b>" + esc(t("sb_h_regions")) + "</b></p><div class='table-wrap'><table class='data' id='sb-cmp'><thead><tr><th>" + esc(t("sb_col_region")) +
                "</th><th>" + esc(t("sb_col_tax")) + "</th><th>" + esc(t("sb_col_net")) + "</th></tr></thead><tbody>";
        rows.forEach(function (x) {
          var b = function (v) { return x.region === reg ? "<b>" + v + "</b>" : v; };
          h += "<tr><th>" + b(esc(t("sb_region_" + x.region))) + "</th><td>" + b(e(x.tax)) + "</td><td>" + b(e(x.net)) + "</td></tr>";
        });
        return h + "</tbody></table></div>";
      };
      var h, notes = [];
      if (!inh) {
        var kind = $("#sb-kind").value, prior = kind === "immovable" ? opt("sb-prior") : 0;
        if (bad) { hint("sb_err_amount"); return; }
        var gi = { region: reg, rel: rel, amount: amount, kind: kind, prior: prior }, g = S.gift(gi);
        h = "<div class='big'><span>" + esc(t("sb_big_gift")) + "</span><strong>" + e(g.tax) + "</strong></div>";
        h += "<p class='small'>" + esc(t("sb_share", { p: pct(g.effective) })) + "</p>";
        h += kv(t("sb_r_value"), e(amount)) + kv(t("sb_r_table"), esc(t("sb_cat_gift_" + g.category)));
        if (g.rate !== null) h += kv(t("sb_r_rate"), pm(g.rate));
        if (g.prior) h += kv(t("sb_r_prior"), e(g.prior));
        h += kv(t("sb_r_total_gift"), e(g.tax), "total") + kv(t("sb_r_net"), e(g.net));
        h += chart([{ l: t("sb_r_net"), v: g.net }, { l: t("ch_tax"), v: g.tax }]);
        h += table(S.REGIONS.map(function (x) { var y = S.gift({ region: x, rel: rel, amount: amount, kind: kind, prior: prior }); return { region: x, tax: y.tax, net: y.net }; }));
        if (kind === "movable") { notes.push(t("sb_note_gift_mov", { r: pm(g.rate) })); notes.push(t("sb_note_gift_unreg")); }
        else {
          notes.push(t("sb_note_gift_imm"));
          if (g.prior) notes.push(t("sb_note_gift_prior", { x: e(g.prior) }));
          if (reg === "wallonia") notes.push(t("sb_note_gift_wa2028"));
        }
        if (rel === "cohabitant") notes.push(t("sb_note_gift_coh"));
        notes.push(t("sb_note_gift_scope"));
      } else {
        var home = opt("sb-home"), imm = opt("sb-imm"), group = opt("sb-group");
        if (bad) { hint("sb_err_amount"); return; }
        if (home + imm > amount) { hint("sb_err_parts"); return; }
        var ageRow = document.getElementById("sb-age-row"), ageV = $("#sb-age").value;
        var age = ageRow && !ageRow.hidden && ageV !== "" ? parseInt(ageV, 10) : null;
        var kidsRow = document.getElementById("sb-kids-row"), kids = kidsRow && !kidsRow.hidden ? parseInt($("#sb-kids").value, 10) || 0 : 0;
        var o = { region: reg, rel: rel, amount: amount, imm: imm, home: home, age: age, kids: kids, group: group || null }, r = S.inherit(o);
        h = "<div class='big'><span>" + esc(t("sb_big_inheritance")) + "</span><strong>" + e(r.tax) + "</strong></div>";
        h += "<p class='small'>" + esc(t("sb_share", { p: pct(r.effective) })) + "</p>";
        h += kv(t("sb_r_amount"), e(amount));
        if (r.exemptHome) h += kv(t("sb_r_home"), "− " + e(r.exemptHome)) + kv(t("sb_r_taxable"), e(r.taxable));
        h += kv(t("sb_r_table"), esc(t("sb_cat_" + (reg === "flanders" && r.category === "other" ? "other_fl" : r.category))));
        if (r.immovable) h += kv(t("sb_r_mov"), e(r.movable)) + kv(t("sb_r_imm"), e(r.immovable));
        if (r.abatement && reg !== "flanders") h += kv(t("sb_r_abatement"), e(r.abatement));
        if (r.partnerAbatement) h += kv(t("sb_r_partner"), e(r.partnerAbatement));
        if (r.global) h += kv(t("sb_r_group"), e(r.groupTotal)) + kv(t("sb_r_gtax"), e(r.groupTax));
        if (r.credit || r.u21 || r.kidsRed) {
          h += kv(t("sb_r_gross"), e(r.gross));
          if (r.credit) h += kv(t("sb_r_credit"), "− " + e(r.credit));
          if (r.u21) h += kv(t("sb_r_u21"), "− " + e(r.u21));
          if (r.kidsRed) h += kv(t("sb_r_kids"), "− " + e(r.kidsRed));
        }
        h += kv(t("sb_r_total_inheritance"), e(r.tax), "total") + kv(t("sb_r_net"), e(r.net));
        h += chart([{ l: t("sb_r_net"), v: r.net }, { l: t("ch_tax"), v: r.tax }]);
        h += table(S.REGIONS.map(function (x) { var y = S.inherit({ region: x, rel: rel, amount: amount, imm: imm, home: home, age: age, kids: kids, group: group || null }); return { region: x, tax: y.tax, net: y.net }; }));
        if (r.exemptHome) notes.push(t("sb_note_home_ex_" + reg, { x: e(r.exemptHome) }));
        else if (home && (rel === "spouse" || rel === "cohabitant")) notes.push(t("sb_note_home_no"));
        if (reg === "wallonia") {
          if (r.category === "direct") {
            var dw = [t("sb_ab_base_wallonia")];
            if (r.taxable <= 12500000) dw.push(t("sb_ab_extra"));
            if (r.years) dw.push(t("sb_ab_u21", { n: r.years }));
            notes.push(t("sb_note_ab_wallonia", { x: e(r.abatement), d: dw.length > 1 ? " (" + dw.join(" + ") + ")" : "" }));
          }
          if (rel === "cohabitant") notes.push(t("sb_note_wa_coh"));
        } else if (reg === "brussels") {
          if (r.category === "direct") {
            var db = [t("sb_ab_base_brussels")];
            if (r.years) db.push(t("sb_ab_u21", { n: r.years }));
            notes.push(t("sb_note_ab_brussels", { x: e(r.abatement), d: db.length > 1 ? " (" + db.join(" + ") + ")" : "" }));
          }
          if (r.global) notes.push(t("sb_note_br_glob", { g: e(r.groupTotal), t: e(r.groupTax) }));
        } else {
          if (r.immovable) notes.push(t("sb_note_fl_split", { m: e(r.movable), i: e(r.immovable) }));
          if (r.partnerAbatement) notes.push(t("sb_note_fl_partner", { x: e(r.partnerAbatement) }));
          if (r.global) notes.push(t("sb_note_fl_glob", { g: e(r.groupTotal), t: e(r.groupTax) }));
          if (r.credit) notes.push(t("sb_note_fl_credit", { x: e(r.credit) }));
          if (r.u21) notes.push(t("sb_note_fl_u21", { n: r.years, x: e(r.u21) }));
          if (r.category !== "direct") notes.push(t("sb_note_fl_single"));
        }
        if (r.kidsRed) notes.push(t("sb_note_kids", { n: kids, x: e(r.kidsRed) }));
        if (reg !== "flanders" && (rel === "child" || rel === "direct")) notes.push(t("sb_note_direct_home"));
        if (rel === "spouse") notes.push(t("sb_note_spouse_half"));
        if (reg === "wallonia") notes.push(t("sb_note_wa_2028"));
        notes.push(t("sb_note_scope"));
      }
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Spanish property transfer tax (ITP)
  // Same rules as the itpes engine of the CalcPronto AI tools (general rates in force on 5 December 2026): flat rates
  // (Andalucía 7 %, Canarias 6,5 %, Cantabria and Castilla-La Mancha 9 %, Galicia 8 %, La Rioja 7 %, Madrid 6 %, Murcia
  // 7,75 %, Navarra 6 %), Comunitat Valenciana 9 % (11 % on the whole value above 1 000 000 €), Asturias one rate by
  // value (8 / 9 / 10 %), scales by portions (Castilla y León, Extremadura, Aragón, Cataluña), Balearic average rate
  // with two decimals (second decimal up only when the third is above 5), Ceuta and Melilla 6 % less 50 %, Basque
  // territories 4 % (2,5 % reduced, 6 % above 5 homes). Base: the higher of the price and the valor de referencia.
  // Cents in, cents out; a portion of P cents at r basis points is P x r ten-thousandths of a cent, half a cent up.
  var Itp = {
    TERR: ["AN", "AR", "AS", "IB", "CN", "CB", "CM", "CL", "CT", "CE", "VC", "EX", "GA", "RI", "MD", "ML", "MC", "NC", "VI", "BI", "SS"],
    BASQUE: { VI: 1, BI: 1, SS: 1 },
    FLAT: { AN: 700, CN: 650, CB: 900, CM: 900, GA: 800, RI: 700, MD: 600, MC: 775, NC: 600 },
    VC: 900, VC_CLIFF: 1000000, VC_HIGH: 1100,
    AS: [[300000, 800], [500000, 900], [0, 1000]],
    SCALES: { CL: [[0, 800], [250000, 1000]], EX: [[0, 800], [360000, 1000], [600000, 1100]],
              AR: [[0, 800], [400000, 850], [450000, 900], [500000, 950], [750000, 1000]],
              CT: [[0, 1000], [600000, 1100], [900000, 1200], [1500000, 1300]],
              IB: [[0, 800], [400000, 900], [600000, 1000], [1000000, 1200], [2000000, 1300]] },
    STATE: 600, BONUS: 50, BQ: { standard: 400, reduced: 250, over_5_homes: 600 }, MAXP: 100000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    at: function (c, bp) { return Itp.rdiv(c * bp, 10000); },
    scheme: function (code) {
      if (Itp.FLAT[code]) return "flat";
      if (code === "VC") return "flat_cliff";
      if (code === "AS") return "value_band";
      if (code === "CL" || code === "EX") return "marginal";
      if (code === "AR" || code === "CT") return "tariff";
      if (code === "IB") return "average_rate";
      if (code === "CE" || code === "ML") return "state_bonus";
      return "basque";
    },
    bands: function (base, rows) {
      var out = [];
      for (var i = 0; i < rows.length; i++) {
        var low = rows[i][0] * 100, last = i + 1 >= rows.length, high = last ? null : rows[i + 1][0] * 100;
        if (base <= low) break;
        var top = last ? base : Math.min(base, high), portion = top - low, bp = rows[i][1];
        out.push({ from: rows[i][0], to: last ? null : rows[i + 1][0], rate: bp, portion: portion, exact: portion * bp, tax: Itp.rdiv(portion * bp, 10000) });
      }
      return out;
    },
    ibAverage: function (base) {
      var total = Itp.bands(base, Itp.SCALES.IB).reduce(function (a, b) { return a + b.exact; }, 0);
      var th = Math.floor(total * 10 / base);            // thousandths of a percent, truncated
      return Math.floor(th / 10) + (th % 10 > 5 ? 1 : 0);
    },
    // o: {price (cents), region (code), ref (cents, 0 if unknown), basqueCase: standard | reduced | over_5_homes}
    compute: function (o) {
      var I = Itp, code = o.region, ref = o.ref || 0, base = Math.max(o.price, ref), s = I.scheme(code);
      var rate = null, avg = null, parts = [], bonus = 0, gross;
      if (s === "flat") { rate = I.FLAT[code]; gross = I.at(base, rate); }
      else if (s === "flat_cliff") { rate = base > I.VC_CLIFF * 100 ? I.VC_HIGH : I.VC; gross = I.at(base, rate); }
      else if (s === "value_band") { rate = base <= I.AS[0][0] * 100 ? I.AS[0][1] : (base <= I.AS[1][0] * 100 ? I.AS[1][1] : I.AS[2][1]); gross = I.at(base, rate); }
      else if (s === "marginal" || s === "tariff") { parts = I.bands(base, I.SCALES[code]); gross = I.rdiv(parts.reduce(function (a, b) { return a + b.exact; }, 0), 10000); }
      else if (s === "average_rate") { parts = I.bands(base, I.SCALES.IB); avg = I.ibAverage(base); gross = I.at(base, avg); }
      else if (s === "state_bonus") { rate = I.STATE; gross = I.at(base, rate); bonus = I.rdiv(gross * I.BONUS, 100); }
      else { rate = I.BQ[o.basqueCase || "standard"]; gross = I.at(base, rate); }
      var tax = gross - bonus;
      return { scheme: s, base: base, baseFrom: ref > o.price ? "reference" : "price", rate: rate, average: avg,
               bands: parts.map(function (b) { return { from: b.from, to: b.to, rate: b.rate, portion: b.portion, tax: b.tax }; }),
               gross: gross, bonus: bonus, tax: tax, effective: base ? I.rdiv(tax * 10000, base) : 0, grand: o.price + tax,
               basqueCase: I.BASQUE[code] ? (o.basqueCase || "standard") : null };
    },
    compare: function (price, ref) {
      return Itp.TERR.map(function (c) { var r = Itp.compute({ price: price, region: c, ref: ref }); return { territory: c, tax: r.tax, effective: r.effective }; });
    },
    // euros typed by the user (« 250.000 », « 250 000 € », « 250000,50 ») to cents; NaN if invalid or more than 2 decimals
    parse: function (raw) {
      var s = String(raw || "").trim().replace(/€/g, "").replace(/EUR/i, "").replace(/[\s  ']/g, "");
      if (s === "") return { s: "", c: NaN };
      if (/^\d{1,3}([.,]\d{3})+$/.test(s) && !(s.indexOf(".") >= 0 && s.indexOf(",") >= 0)) s = s.replace(/[.,]/g, "");
      var v = num(s);
      if (!isFinite(v)) return { s: s, c: NaN };
      var c = Math.round(v * 100);
      return { s: s, c: Math.abs(v * 100 - c) > 1e-6 ? NaN : c };
    },
    render: function () {
      var I = Itp, out = $("#result"), code = $("#ip-region").value, bq = !!I.BASQUE[code];
      var opts = $("#ip-basque-opts");
      if (opts) opts.hidden = !bq;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = I.parse($("#ip-price").value), rf = I.parse($("#ip-ref").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100 || pr.c > I.MAXP * 100) { hint("ip_err_price"); return; }
      var ref = 0;
      if (rf.s !== "") {
        if (!isFinite(rf.c) || (rf.c !== 0 && (rf.c < 100 || rf.c > I.MAXP * 100))) { hint("ip_err_ref"); return; }
        ref = rf.c;
      }
      var cs = bq ? $("#ip-case").value : "standard";
      var r = I.compute({ price: pr.c, region: code, ref: ref, basqueCase: cs });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pct = function (bp) { return fmt(bp / 100, 2) + sp + "%"; };
      var rt = function (bp) { return fmt(bp / 100, bp % 100 ? (bp % 10 ? 2 : 1) : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("ip_big")) + "</span><strong>" + e(r.tax) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ip_share", { p: pct(r.effective) })) + "</p>";
      h += kv(t(r.baseFrom === "reference" ? "ip_r_base_ref" : "ip_r_base_price"), e(r.base));
      if (r.rate !== null && r.scheme !== "state_bonus") h += kv(t("ip_r_rate"), rt(r.rate));
      if (r.scheme === "marginal" || r.scheme === "tariff") r.bands.forEach(function (b) { h += kv(t("ip_r_band", { r: rt(b.rate), x: e(b.portion) }), e(b.tax)); });
      if (r.average !== null) h += kv(t("ip_r_avg"), rt(r.average));
      if (r.bonus) h += kv(t("ip_r_gross"), e(r.gross)) + kv(t("ip_r_bonus"), "− " + e(r.bonus));
      h += kv(t("ip_r_total"), e(r.tax), "total") + kv(t("ip_r_all"), e(r.grand));
      var cmp = I.compare(pr.c, ref);
      h += "<p class='small'><b>" + esc(t("ip_h_regions")) + "</b></p><div class='table-wrap'><table class='data' id='ip-regions'><thead><tr><th>" + esc(t("ip_col_region")) +
           "</th><th>" + esc(t("ip_col_rule")) + "</th><th>" + esc(t("ip_col_tax")) + "</th></tr></thead><tbody>";
      cmp.forEach(function (x) {
        var cur = x.territory === code, b = function (v) { return cur ? "<b>" + v + "</b>" : v; };
        var rk = I.BASQUE[x.territory] ? "basque_" + (cur ? cs : "standard") : x.territory;
        h += "<tr><th>" + b(esc(t("ip_reg_" + x.territory))) + "</th><td>" + b(esc(t("ip_rule_" + rk))) + "</td><td>" + b(e(cur ? r.tax : x.tax)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (r.baseFrom === "reference") notes.push(t("ip_note_ref_used", { r: e(ref), p: e(pr.c) }));
      else if (!ref) notes.push(t("ip_note_ref_hint"));
      if (bq) notes.push(t("ip_note_basque", { u: code === "SS" ? t("ip_note_basque_ss") : "" }));
      else if (T["ip_note_" + code]) notes.push(t("ip_note_" + code, { a: r.average !== null ? rt(r.average) : "", b: e(r.bonus) }));
      if (!bq) notes.push(t("ip_note_reduced"));
      notes.push(t("ip_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Spanish new home: VAT (IGIC) and AJD stamp duty
  // Same rules as the ivaajdes engine of the CalcPronto AI tools (rules in force on 6 December 2026): VAT 10 % on the
  // price (Canarias: IGIC 7 %, 5 % for a habitual residence up to 200 000 € when the buyer owns no other home); AJD on
  // the higher of the price and the valor de referencia: flat rates (Andalucía 1,2 %, Asturias 1,2 %, Canarias 1 %,
  // La Rioja 1 %, Comunitat Valenciana 1,4 %, Navarra 0,5 %, others 1,5 %), Illes Balears 2 % from 1 000 000 €, Madrid
  // 0,4 / 0,5 / 0,75 % by value with the cap of art. 37, Basque territories exempt. Habitual residence: AJD 1 % in
  // Andalucía up to 150 000 €, 1 % in Cantabria, 0,1 % in the Comunitat Valenciana, 10 % bonus in Madrid up to
  // 250 000 €. Cents in, cents out; P cents at r basis points is P x r ten-thousandths of a cent, half a cent up.
  var NewHome = {
    TERR: ["AN", "AR", "AS", "IB", "CN", "CB", "CM", "CL", "CT", "VC", "EX", "GA", "RI", "MD", "MC", "NC", "VI", "BI", "SS"],
    BASQUE: { VI: 1, BI: 1, SS: 1 },
    FLAT: { AN: 120, AR: 150, AS: 120, IB: 150, CN: 100, CB: 150, CM: 150, CL: 150, CT: 150, VC: 140, EX: 150, GA: 150, RI: 100, MC: 150, NC: 50 },
    VAT: 1000, IGIC: 700, IGIC_HAB: 500, IGIC_HAB_MAX: 200000, IB_HIGH: 200, IB_FROM: 1000000,
    MD: [[120000, 40], [180000, 50], [0, 75]],
    HAB: { AN: [100, 150000], CB: [100, 0], VC: [10, 0] }, BONUS: { MD: [10, 250000] }, MAXP: 100000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    at: function (c, bp) { return NewHome.rdiv(c * bp, 10000); },
    mdBand: function (base) { var B = NewHome.MD; return base <= B[0][0] * 100 ? 0 : (base <= B[1][0] * 100 ? 1 : 2); },
    // Madrid AJD in ten-thousandths of a cent: the rate of the band on the whole base, capped (art. 37) at the tax of
    // the threshold below plus the excess of the base over it
    mdExact: function (base) {
      var N = NewHome, i = N.mdBand(base), plain = base * N.MD[i][1];
      if (i === 0) return plain;
      var th = N.MD[i - 1][0] * 100;
      return Math.min(plain, N.mdExact(th) + (base - th) * 10000);
    },
    // o: {price (cents, VAT excluded), region (code), ref (cents, 0 if unknown), hab (bool), noh (bool)}
    compute: function (o) {
      var N = NewHome, code = o.region, ref = o.ref || 0, hab = !!o.hab, noh = !!o.noh;
      var cn = code === "CN", vatRate = cn ? ((hab && noh && o.price <= N.IGIC_HAB_MAX * 100) ? N.IGIC_HAB : N.IGIC) : N.VAT;
      var vat = N.at(o.price, vatRate), base = Math.max(o.price, ref);
      var rate, gross, relief = 0, bonus = 0, habApplied = false, scheme;
      if (N.BASQUE[code]) { scheme = "exempt"; rate = 0; gross = 0; }
      else if (code === "MD") { scheme = "madrid"; rate = N.MD[N.mdBand(base)][1]; gross = N.rdiv(N.mdExact(base), 10000); relief = N.at(base, rate) - gross; }
      else {
        scheme = code === "IB" ? "flat_high" : "flat";
        rate = N.FLAT[code];
        if (code === "IB" && base >= N.IB_FROM * 100) rate = N.IB_HIGH;
        if (hab && N.HAB[code] && (!N.HAB[code][1] || base <= N.HAB[code][1] * 100)) { rate = N.HAB[code][0]; habApplied = true; }
        gross = N.at(base, rate);
      }
      if (hab && N.BONUS[code] && base <= N.BONUS[code][1] * 100) { bonus = N.rdiv(gross * N.BONUS[code][0], 100); habApplied = true; }
      var ajd = gross - bonus, total = vat + ajd;
      return { scheme: scheme, vatKind: cn ? "IGIC" : "IVA", vatRate: vatRate, vat: vat, base: base, baseFrom: ref > o.price ? "reference" : "price",
               ajdRate: rate, ajdRelief: relief, ajdGross: gross, ajdBonus: bonus, ajd: ajd,
               habApplied: habApplied || (cn && vatRate === N.IGIC_HAB), total: total, grand: o.price + total,
               effective: o.price ? N.rdiv(total * 10000, o.price) : 0 };
    },
    compare: function (o) {
      return NewHome.TERR.map(function (c) { var r = NewHome.compute({ price: o.price, region: c, ref: o.ref, hab: o.hab, noh: o.noh }); return { territory: c, vat: r.vat, ajd: r.ajd, total: r.total }; });
    },
    render: function () {
      var N = NewHome, out = $("#result"), code = $("#nv-region").value, cn = code === "CN", bq = !!N.BASQUE[code];
      var box = $("#nv-noh-box");
      if (box) box.hidden = !cn;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = Itp.parse($("#nv-price").value), rf = Itp.parse($("#nv-ref").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100 || pr.c > N.MAXP * 100) { hint("nv_err_price"); return; }
      var ref = 0;
      if (rf.s !== "") {
        if (!isFinite(rf.c) || (rf.c !== 0 && (rf.c < 100 || rf.c > N.MAXP * 100))) { hint("nv_err_ref"); return; }
        ref = rf.c;
      }
      var hab = $("#nv-hab").checked, noh = cn && $("#nv-noh").checked;
      var o = { price: pr.c, region: code, ref: ref, hab: hab, noh: noh }, r = N.compute(o);
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pct = function (bp) { return fmt(bp / 100, 2) + sp + "%"; };
      var rt = function (bp) { return fmt(bp / 100, bp % 100 ? (bp % 10 ? 2 : 1) : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t(cn ? "nv_big_cn" : "nv_big")) + "</span><strong>" + e(r.total) + "</strong></div>";
      h += "<p class='small'>" + esc(t("nv_share", { p: pct(r.effective) })) + "</p>";
      h += kv(t(cn ? "nv_r_igic" : "nv_r_vat", { r: rt(r.vatRate) }), e(r.vat));
      h += kv(t(cn ? "nv_r_price_igic" : "nv_r_price_vat"), e(pr.c + r.vat));
      h += kv(t(r.baseFrom === "reference" ? "nv_r_base_ref" : "nv_r_base_price"), e(r.base));
      if (r.scheme === "exempt") h += kv(t("nv_r_ajd_exempt"), e(0));
      else {
        if (r.ajdRelief || r.ajdBonus) {
          h += kv(t("nv_r_ajd_gross", { r: rt(r.ajdRate) }), e(r.ajd + r.ajdBonus + r.ajdRelief));
          if (r.ajdRelief) h += kv(t("nv_r_relief"), "− " + e(r.ajdRelief));
          if (r.ajdBonus) h += kv(t("nv_r_bonus"), "− " + e(r.ajdBonus));
        }
        h += kv(t("nv_r_ajd", { r: rt(r.ajdRate) }), e(r.ajd));
      }
      h += kv(t("nv_r_total"), e(r.total), "total") + kv(t("nv_r_all"), e(r.grand));
      h += "<p class='small'><b>" + esc(t("nv_h_regions")) + "</b></p><div class='table-wrap'><table class='data' id='nv-regions'><thead><tr><th>" + esc(t("nv_col_region")) +
           "</th><th>" + esc(t("nv_col_ajd")) + "</th><th>" + esc(t("nv_col_total")) + "</th></tr></thead><tbody>";
      N.compare(o).forEach(function (x) {
        var cur = x.territory === code, b = function (v) { return cur ? "<b>" + v + "</b>" : v; };
        h += "<tr><th>" + b(esc(t("nv_reg_" + x.territory))) + "</th><td>" + b(e(x.ajd)) + "</td><td>" + b(e(x.total)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (r.baseFrom === "reference") notes.push(t("nv_note_ref_used", { r: e(ref), p: e(pr.c) }));
      else if (!ref) notes.push(t("nv_note_ref_hint"));
      notes.push(cn ? t(r.vatRate === N.IGIC_HAB ? "nv_note_CN5" : "nv_note_CN") : t("nv_note_vat"));
      if (bq) notes.push(t("nv_note_basque"));
      else if (T["nv_note_" + code]) notes.push(t("nv_note_" + code));
      if (hab && !r.habApplied && !bq && !cn) notes.push(t("nv_note_hab_none"));
      if (!bq) notes.push(t("nv_note_reduced"));
      notes.push(t("nv_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Italian home purchase taxes (imposte acquisto casa)
  // Same rules as the casait engine of the CalcPronto AI tools (Agenzia delle Entrate, rules in force on 5 December
  // 2026, deeds of 2026). Sale without VAT (private seller, or company exempt): registro 9 % (2 % prima casa), at least
  // 1 000 €, rounded to the euro (half up, DPR 131/1986 art. 41), ipotecaria and catastale 50 € each; base = cadastral
  // value (prezzo-valore: rendita x 1.05 x 110 prima casa, x 120 otherwise) when the rendita is given, else the price.
  // Sale with VAT: VAT 4 % (prima casa), 10 %, 22 % (A/1, A/8, A/9) on the price, registro, ipotecaria and catastale
  // 200 € each. Substitute tax on the mortgage 0.25 % (prima casa) or 2 %, to the cent. Cents in, cents out.
  var CasaIt = {
    REG: { prima: 2, ordinary: 9 }, MIN: 1000, FIX: 50, FIXV: 200, VAT: { prima: 4, ordinary: 10, luxury: 22 },
    REV: 105, COEF: { prima: 110, ordinary: 120 }, LOAN: { prima: 25, ordinary: 200 },
    MAXP: 100000000, MAXR: 1000000, MAXL: 100000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    regOnValue: function (cents, pct) { return Math.max(CasaIt.rdiv(cents * pct, 10000), CasaIt.MIN) * 100; },
    // o: {price (cents), seller: private | vat, prima (bool), luxury (bool), rendita (cents, 0 if none), loan (cents)}
    compute: function (o) {
      var C = CasaIt, prima = !!o.prima && !o.luxury, regime = prima ? "prima" : "ordinary", rend = o.rendita || 0, loan = o.loan || 0;
      var r = { seller: o.seller, prima: prima, primaRefused: !!o.prima && !!o.luxury, luxury: !!o.luxury, price: o.price, rendita: rend, loan: loan };
      if (o.seller === "private") {
        var pct = C.REG[regime], onPrice = C.regOnValue(o.price, pct), raw;
        if (rend) {
          r.coef = C.COEF[regime];
          r.base = C.rdiv(rend * C.REV * r.coef, 100);
          raw = C.rdiv(rend * C.REV * r.coef * pct, 1000000);
          r.registro = Math.max(raw, C.MIN) * 100;
          r.baseFrom = "cadastral_value";
        } else {
          r.coef = null; r.base = o.price; raw = C.rdiv(o.price * pct, 10000); r.registro = onPrice; r.baseFrom = "price";
        }
        r.regPct = pct; r.minimum = raw < C.MIN; r.ipotecaria = C.FIX * 100; r.catastale = C.FIX * 100; r.vatPct = null; r.vat = 0;
        r.onPrice = rend ? onPrice : null; r.savingPv = rend ? onPrice - r.registro : 0;
      } else {
        r.vatPct = C.VAT[prima ? "prima" : (o.luxury ? "luxury" : "ordinary")];
        r.base = o.price; r.baseFrom = "price"; r.coef = null; r.regPct = null; r.registro = C.FIXV * 100; r.minimum = false;
        r.ipotecaria = C.FIXV * 100; r.catastale = C.FIXV * 100; r.vat = C.rdiv(o.price * r.vatPct, 100); r.onPrice = null; r.savingPv = 0;
      }
      r.taxes = r.registro + r.ipotecaria + r.catastale + r.vat;
      r.grand = o.price + r.taxes;
      r.share = C.rdiv(r.taxes * 10000, o.price);
      r.loanBp = C.LOAN[regime];
      r.loanTax = loan ? C.rdiv(loan * r.loanBp, 10000) : 0;
      r.total = r.taxes + r.loanTax;
      r.savingPrima = prima ? C.compute({ price: o.price, seller: o.seller, prima: false, luxury: o.luxury, rendita: rend, loan: loan }).total - r.total : 0;
      return r;
    },
    scenarios: function (price, rendita, luxury, loan) {
      var rows = [];
      ["private", "vat"].forEach(function (s) {
        (luxury ? [false] : [true, false]).forEach(function (p) {
          var r = CasaIt.compute({ price: price, seller: s, prima: p, luxury: luxury, rendita: rendita, loan: loan });
          rows.push({ seller: s, prima: p, taxes: r.taxes, loanTax: r.loanTax, total: r.total });
        });
      });
      return rows;
    },
    render: function () {
      var C = CasaIt, out = $("#result");
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = Itp.parse($("#ci-price").value), rd = Itp.parse($("#ci-rendita").value), ln = Itp.parse($("#ci-loan").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100 || pr.c > C.MAXP * 100) { hint("ci_err_price"); return; }
      var rend = 0, loan = 0;
      if (rd.s !== "") {
        if (!isFinite(rd.c) || (rd.c !== 0 && (rd.c < 100 || rd.c > C.MAXR * 100))) { hint("ci_err_rendita"); return; }
        rend = rd.c;
      }
      if (ln.s !== "") {
        if (!isFinite(ln.c) || (ln.c !== 0 && (ln.c < 100 || ln.c > C.MAXL * 100))) { hint("ci_err_loan"); return; }
        loan = ln.c;
      }
      var seller = $("#ci-seller").value, lux = $("#ci-cat").value === "lux";
      var r = C.compute({ price: pr.c, seller: seller, prima: $("#ci-prima").value === "1", luxury: lux, rendita: rend, loan: loan });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pc = function (n) { return fmt(n, 0) + sp + "%"; };
      var bps = function (bp) { return fmt(bp / 100, bp % 100 ? 2 : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("ci_big")) + "</span><strong>" + e(r.taxes) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ci_share", { p: fmt(r.share / 100, 2) + sp + "%" })) + "</p>";
      h += r.baseFrom === "cadastral_value" ? kv(t("ci_r_base_cad", { r: e(rend), k: r.coef }), e(r.base)) : kv(t("ci_r_base_price"), e(r.base));
      h += r.regPct !== null ? kv(t("ci_r_registro", { p: pc(r.regPct) }), e(r.registro)) : kv(t("ci_r_registro_fixed"), e(r.registro));
      if (r.vatPct !== null) h += kv(t("ci_r_vat", { p: pc(r.vatPct) }), e(r.vat));
      h += kv(t("ci_r_ipo"), e(r.ipotecaria)) + kv(t("ci_r_cat"), e(r.catastale));
      h += kv(t("ci_r_total"), e(r.taxes), "total") + kv(t("ci_r_all"), e(r.grand));
      if (loan) h += kv(t("ci_r_loan", { p: bps(r.loanBp) }), e(r.loanTax)) + kv(t("ci_r_total_loan"), e(r.total), "total");
      h += "<p class='small'><b>" + esc(t("ci_h_scen")) + "</b></p><div class='table-wrap'><table class='data' id='ci-scen'><thead><tr><th>" + esc(t("ci_col_case")) +
           "</th><th>" + esc(t("ci_col_tax")) + "</th></tr></thead><tbody>";
      C.scenarios(pr.c, rend, lux, loan).forEach(function (x) {
        var cur = x.seller === seller && x.prima === r.prima, b = function (v) { return cur ? "<b>" + v + "</b>" : v; };
        h += "<tr><th>" + b(esc(t("ci_sc_" + x.seller + "_" + (x.prima ? 1 : 0)))) + "</th><td>" + b(e(x.total)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (r.primaRefused) notes.push(t("ci_note_lux"));
      if (seller === "private") {
        if (r.baseFrom === "cadastral_value") notes.push(r.savingPv > 0 ? t("ci_note_pv", { v: e(r.base), p: e(pr.c), s: e(r.savingPv) }) : t("ci_note_pv0", { v: e(r.base), p: e(pr.c) }));
        else notes.push(t("ci_note_pv_hint"));
        if (r.minimum) notes.push(t("ci_note_min", { p: pc(r.regPct) }));
        notes.push(t("ci_note_private"));
      } else {
        if (rend) notes.push(t("ci_note_vat_rendita"));
        notes.push(t("ci_note_vat"));
      }
      if (r.prima) notes.push(t("ci_note_prima", { s: e(r.savingPrima) }));
      if (loan) notes.push(t("ci_note_loan", { p: bps(r.loanBp) }));
      notes.push(t("ci_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Luxembourg home purchase duties (Bëllegen Akt)
  // Same rules as the regdutieslu engine of the CalcPronto AI tools (rules in force on 6 December 2026): registration
  // duty 6 % (5 % + 2/10) and transcription duty 1 % of the price, each rounded to the cent half up; Bëllegen Akt tax
  // credit of 40,000 euros per buyer (amended law of 30 July 2002, art. 6 and 9) for a main residence, applied in
  // proportion to each buyer's share (art. 8: each share of the duties rounded to the cent half up), at least 100 euros
  // collected when a credit applies (art. 8); bill no. 8806 (45,000 euros, not voted) shown apart. Cents in, cents out.
  var AchatLu = {
    REG: 600, TRANS: 100, CAP: 4000000, BILL: 4500000, MIN: 10000, MINP: 10000, MAXP: 100000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    // o: {price (cents), buyers: [[share in hundredths of a percent, main residence, credit already used (cents)], ...], cap}
    compute: function (o) {
      var C = AchatLu, cap = o.cap || C.CAP, reg = C.rdiv(o.price * C.REG, 10000), trans = C.rdiv(o.price * C.TRANS, 10000);
      var duties = reg + trans, credit = 0, rows = [];
      o.buyers.forEach(function (b, i) {
        var ds = C.rdiv(duties * b[0], 10000), av = b[1] ? Math.max(cap - b[2], 0) : 0, c = Math.min(av, ds);
        credit += c;
        rows.push({ buyer: i + 1, shareBp: b[0], main: !!b[1], used: b[2], dutiesShare: ds, available: av, credit: c, remaining: b[1] ? av - c : null });
      });
      var payable = credit > 0 ? Math.max(C.MIN, duties - credit) : duties;
      return { price: o.price, reg: reg, trans: trans, duties: duties, buyers: rows, cap: cap, credit: credit, floor: credit > 0 && duties - credit < C.MIN,
               payable: payable, saving: duties - payable, share: C.rdiv(payable * 10000, o.price), grand: o.price + payable };
    },
    scenarios: function (price, buyers) {
      var law = AchatLu.compute({ price: price, buyers: buyers }), bill = AchatLu.compute({ price: price, buyers: buyers, cap: AchatLu.BILL });
      return [["no_credit", law.duties], ["law", law.payable], ["bill_8806", bill.payable]];
    },
    render: function () {
      var C = AchatLu, out = $("#result"), n = $("#bk-buyers").value === "2" ? 2 : 1;
      var two = $("#bk-two");
      if (two) two.hidden = n === 1;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = Itp.parse($("#bk-price").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < C.MINP * 100 || pr.c > C.MAXP * 100) { hint("bk_err_price"); return; }
      var shares = [10000];
      if (n === 2) {
        var sh = Itp.parse($("#bk-share").value);
        if (!isFinite(sh.c) || sh.c < 1 || sh.c > 9999) { hint("bk_err_share"); return; }
        shares = [sh.c, 10000 - sh.c];
      }
      var used = [];
      for (var i = 1; i <= n; i++) {
        var u = Itp.parse($("#bk-used" + i).value);
        if (u.s === "") { used.push(0); continue; }
        if (!isFinite(u.c) || u.c < 0 || u.c > C.CAP) { hint("bk_err_used"); return; }
        used.push(u.c);
      }
      var main = $("#bk-use").value === "main";
      var buyers = shares.map(function (s, j) { return [s, main, used[j]]; });
      var r = C.compute({ price: pr.c, buyers: buyers }), bill = C.compute({ price: pr.c, buyers: buyers, cap: C.BILL });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var e0 = function (c) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(c / 100); };
      var pct = function (bp) { return fmt(bp / 100, bp % 100 ? 2 : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("bk_big")) + "</span><strong>" + e(r.payable) + "</strong></div>";
      h += "<p class='small'>" + esc(t("bk_share_of", { p: fmt(r.share / 100, 2) + sp + "%" })) + "</p>";
      h += kv(t("bk_r_reg"), e(r.reg)) + kv(t("bk_r_trans"), e(r.trans)) + kv(t("bk_r_duties"), e(r.duties));
      r.buyers.forEach(function (b) {
        if (!b.main) return;
        h += kv(n === 1 ? t("bk_r_credit") : t("bk_r_credit_n", { n: b.buyer, s: pct(b.shareBp) }), "−" + e(b.credit));
      });
      if (r.floor) h += kv(t("bk_r_min"), e(C.MIN));
      h += kv(t("bk_r_pay"), e(r.payable), "total") + kv(t("bk_r_all"), e(r.grand));
      var cur = main ? "law" : "no_credit";
      h += "<p class='small'><b>" + esc(t("bk_h_scen")) + "</b></p><div class='table-wrap'><table class='data' id='bk-scen'><thead><tr><th>" + esc(t("bk_col_case")) +
           "</th><th>" + esc(t("bk_col_pay")) + "</th></tr></thead><tbody>";
      C.scenarios(pr.c, buyers.map(function (b) { return [b[0], true, b[2]]; })).forEach(function (x) {
        var lab = t(x[0] === "bill_8806" ? "bk_sc_bill" : "bk_sc_" + x[0], { c: e0(x[0] === "bill_8806" ? C.BILL : C.CAP) });
        var v = x[0] === "no_credit" ? r.duties : x[1];
        var b = function (s) { return x[0] === cur ? "<b>" + s + "</b>" : s; };
        h += "<tr><th>" + b(esc(lab)) + "</th><td>" + b(e(v)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (!main) notes.push(t("bk_note_other"));
      else {
        r.buyers.forEach(function (b) {
          if (b.available === 0) notes.push(t("bk_note_used_up", { n: b.buyer }));
          else if (n === 1) notes.push(t("bk_note_left_one", { c: e(b.credit), d: e(b.dutiesShare), l: e(b.remaining) }));
          else notes.push(t("bk_note_left", { n: b.buyer, s: pct(b.shareBp), c: e(b.credit), d: e(b.dutiesShare), l: e(b.remaining) }));
        });
        if (r.floor) notes.push(t("bk_note_min"));
        if (n === 2) notes.push(t("bk_note_shares"));
        if (bill.payable !== r.payable) notes.push(t("bk_note_bill", { b: e(bill.payable), d: e(r.payable - bill.payable) }));
        notes.push(t("bk_note_cond"));
      }
      notes.push(t("bk_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Portuguese home purchase taxes (IMT, Imposto do Selo)
  // Same rules as the imtpt engine of the CalcPronto AI tools (2026 tables of art. 17 CIMT, Ofício Circulado
  // n.º 40129/2026, rules in force on 6 December 2026). Progressive tables: value x marginal rate - parcela a abater
  // (exact difference with the bracket computation); above the last bracket a single rate on the whole value. Non-resident
  // never resident: 7.5 % on any home (art. 17 n.º 10), with the IMT at the ordinary rates (refundable difference). Rustic
  // 5 %, other urban 6.5 %. Base: the higher of price and VPT. Imposto do Selo 0.8 %, young buyers' deduction up to 0.8 % of
  // 330 539 € (none above 660 982 €), 0.6 % on the mortgage. Cents in, cents out; to the cent, half up.
  var ImtPt = {
    T: {
      "mainland|hpp": { n: "I", b: [[106346, 0], [145470, 200], [198347, 500], [330539, 700], [660982, 800]], s: [[1150853, 600], [0, 750]] },
      "mainland|young": { n: "II", b: [[330539, 0], [660982, 800]], s: [[1150853, 600], [0, 750]] },
      "mainland|secondary": { n: "III", b: [[106346, 100], [145470, 200], [198347, 500], [330539, 700], [633931, 800]], s: [[1150853, 600], [0, 750]] },
      "islands|hpp": { n: "IV", b: [[132933, 0], [181838, 200], [247934, 500], [413174, 700], [826228, 800]], s: [[1438566, 600], [0, 750]] },
      "islands|young": { n: "V", b: [[413174, 0], [826228, 800]], s: [[1438566, 600], [0, 750]] },
      "islands|secondary": { n: "VI", b: [[132933, 100], [181838, 200], [247934, 500], [413174, 700], [792414, 800]], s: [[1438566, 600], [0, 750]] }
    },
    RUSTIC: 500, OTHER: 650, NR: 750, STAMP: 80, YCAP: 330539, LOAN: 60, MAXP: 100000000, MAXL: 100000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    parcelas: function (tb) {
      var out = [], tax = 0, low = 0;
      tb.b.forEach(function (x, i) { out.push(i ? low * x[1] / 100 - tax : 0); tax += (x[0] - low) * x[1] / 100; low = x[0]; });
      return out;
    },
    table: function (base, tb) {
      var C = ImtPt, p = C.parcelas(tb), i, j;
      for (i = 0; i < tb.b.length; i++) {
        if (base <= tb.b[i][0] * 100) return { imt: Math.max(C.rdiv(base * tb.b[i][1], 10000) - p[i], 0), bp: tb.b[i][1], parcela: p[i], bracket: i + 1, single: false };
      }
      for (j = 0; j < tb.s.length; j++) {
        if (!tb.s[j][0] || base <= tb.s[j][0] * 100) return { imt: C.rdiv(base * tb.s[j][1], 10000), bp: tb.s[j][1], parcela: 0, bracket: tb.b.length + j + 1, single: true };
      }
      return null;
    },
    // o: {price, vpt (cents, 0 if none), use: hpp | secondary | rustic | other, region: mainland | islands, resident, young,
    // loan (cents)}; null for the IMT Jovem in the islands (not covered)
    compute: function (o) {
      var C = ImtPt, vpt = o.vpt || 0, loan = o.loan || 0, base = Math.max(o.price, vpt), housing = o.use === "hpp" || o.use === "secondary";
      var youngOk = !!o.young && o.use === "hpp" && !!o.resident;
      if (youngOk && o.region === "islands") return null;
      var r = { price: o.price, vpt: vpt, base: base, baseFrom: vpt > o.price ? "vpt" : "price", use: o.use, region: o.region, resident: !!o.resident,
                young: youngOk, youngIgnored: !!o.young && !youngOk, loan: loan, ordinaryTable: null };
      if (housing) {
        var tb = C.T[o.region + "|" + (youngOk ? "young" : o.use)], x = C.table(base, tb);
        if (o.resident) {
          r.regime = "table"; r.table = tb.n; r.imt = x.imt; r.bp = x.bp; r.parcela = x.parcela; r.bracket = x.bracket; r.single = x.single; r.imtOrdinary = null; r.refund = 0;
        } else {
          r.regime = "non_resident"; r.table = null; r.imt = C.rdiv(base * C.NR, 10000); r.bp = C.NR; r.parcela = 0; r.bracket = null; r.single = true;
          r.imtOrdinary = x.imt; r.ordinaryTable = tb.n; r.refund = r.imt - x.imt;
        }
      } else {
        r.regime = o.use; r.table = null; r.bp = o.use === "rustic" ? C.RUSTIC : C.OTHER; r.imt = C.rdiv(base * r.bp, 10000); r.parcela = 0; r.bracket = null;
        r.single = true; r.imtOrdinary = null; r.refund = 0;
      }
      var yt = C.T[o.region + "|young"];
      r.stampGross = C.rdiv(base * C.STAMP, 10000);
      r.stampDeduction = youngOk && base <= yt.b[yt.b.length - 1][0] * 100 ? Math.min(r.stampGross, C.rdiv(C.YCAP * 100 * C.STAMP, 10000)) : 0;
      r.stamp = r.stampGross - r.stampDeduction;
      r.taxes = r.imt + r.stamp;
      r.grand = o.price + r.taxes;
      r.share = C.rdiv(r.taxes * 10000, o.price);
      r.effective = C.rdiv(r.imt * 10000, base);
      r.loanBp = C.LOAN;
      r.loanStamp = loan ? C.rdiv(loan * C.LOAN, 10000) : 0;
      r.total = r.taxes + r.loanStamp;
      r.youngSaving = youngOk ? C.compute({ price: o.price, vpt: vpt, use: o.use, region: o.region, resident: true, young: false, loan: loan }).total - r.total : 0;
      return r;
    },
    scenarios: function (price, vpt, region, loan) {
      var cases = [["hpp", true, false], ["secondary", true, false], ["secondary", false, false]];
      if (region === "mainland") cases.push(["hpp", true, true]);
      return cases.map(function (c) {
        var r = ImtPt.compute({ price: price, vpt: vpt, use: c[0], region: region, resident: c[1], young: c[2], loan: loan });
        return { kase: c[2] ? "young" : (c[1] ? c[0] : "non_resident"), imt: r.imt, stamp: r.stamp, taxes: r.taxes, total: r.total };
      });
    },
    render: function () {
      var C = ImtPt, out = $("#result");
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = Itp.parse($("#im-price").value), vp = Itp.parse($("#im-vpt").value), ln = Itp.parse($("#im-loan").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100 || pr.c > C.MAXP * 100) { hint("im_err_price"); return; }
      var vpt = 0, loan = 0;
      if (vp.s !== "") {
        if (!isFinite(vp.c) || (vp.c !== 0 && (vp.c < 100 || vp.c > C.MAXP * 100))) { hint("im_err_vpt"); return; }
        vpt = vp.c;
      }
      if (ln.s !== "") {
        if (!isFinite(ln.c) || (ln.c !== 0 && (ln.c < 100 || ln.c > C.MAXL * 100))) { hint("im_err_loan"); return; }
        loan = ln.c;
      }
      var use = $("#im-use").value, region = $("#im-region").value, res = $("#im-res").value === "1";
      var r = C.compute({ price: pr.c, vpt: vpt, use: use, region: region, resident: res, young: $("#im-young").value === "1", loan: loan });
      if (!r) { hint("im_err_young_islands"); return; }
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var bps = function (bp) { return fmt(bp / 100, bp % 100 ? 1 : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("im_big")) + "</span><strong>" + e(r.taxes) + "</strong></div>";
      h += "<p class='small'>" + esc(t("im_share", { p: fmt(r.share / 100, 2) + sp + "%" })) + "</p>";
      h += kv(t(r.baseFrom === "vpt" ? "im_r_base_vpt" : "im_r_base_price"), e(r.base));
      var lab;
      if (r.regime === "table") lab = r.single ? t("im_r_imt_single", { r: bps(r.bp) }) : (r.bp === 0 ? t("im_r_imt_exempt", { t: r.table }) : t("im_r_imt_table", { t: r.table, r: bps(r.bp), d: e(r.parcela) }));
      else if (r.regime === "non_resident") lab = t("im_r_imt_nr");
      else lab = t("im_r_imt_flat", { r: bps(r.bp) });
      h += kv(lab, e(r.imt));
      h += kv(t(r.stampDeduction ? "im_r_stamp_young" : "im_r_stamp"), e(r.stamp));
      h += kv(t("im_r_total"), e(r.taxes), "total") + kv(t("im_r_all"), e(r.grand));
      if (loan) h += kv(t("im_r_loan"), e(r.loanStamp)) + kv(t("im_r_total_loan"), e(r.total), "total");
      if (use === "hpp" || use === "secondary") {
        var cur = r.young ? "young" : (r.resident ? use : "non_resident");
        h += "<p class='small'><b>" + esc(t("im_h_scen")) + "</b></p><div class='table-wrap'><table class='data' id='im-scen'><thead><tr><th>" + esc(t("im_col_case")) +
             "</th><th>" + esc(t("im_col_tax")) + "</th></tr></thead><tbody>";
        C.scenarios(pr.c, vpt, region, loan).forEach(function (x) {
          var b = function (v) { return x.kase === cur ? "<b>" + v + "</b>" : v; };
          h += "<tr><th>" + b(esc(t("im_sc_" + x.kase))) + "</th><td>" + b(e(x.taxes)) + "</td></tr>";
        });
        h += "</tbody></table></div>";
      }
      var notes = [];
      if (r.baseFrom === "vpt") notes.push(t("im_note_vpt", { v: e(vpt) }));
      else if (!vpt) notes.push(t("im_note_vpt_hint"));
      if (r.regime === "non_resident") notes.push(t("im_note_nr", { t: r.ordinaryTable, o: e(r.imtOrdinary), d: e(r.refund) }));
      else if (r.regime === "table") {
        if (r.single) notes.push(t("im_note_single", { r: bps(r.bp), t: r.table }));
        else if (r.bp === 0) notes.push(t("im_note_exempt", { t: r.table }));
        else notes.push(t("im_note_table", { t: r.table, r: bps(r.bp), d: e(r.parcela) }));
        notes.push(t("im_note_res"));
      } else notes.push(t(r.regime === "rustic" ? "im_note_rustic" : "im_note_other"));
      if (r.young) {
        notes.push(r.stampDeduction ? t("im_note_young", { d: e(r.stampDeduction), s: e(r.youngSaving) }) : t("im_note_young_over"));
        notes.push(t("im_note_young_two"));
      } else if (r.youngIgnored) notes.push(t(use !== "hpp" ? "im_note_young_use" : "im_note_young_nr"));
      notes.push(t("im_note_stamp"));
      if (loan) notes.push(t("im_note_loan"));
      notes.push(t("im_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French corporate tax (impôt sur les sociétés) and net dividend
  // Same rules as the corptaxfr engine of the CalcPronto AI tools: 15 % on the first 42 500 € of profit per twelve months
  // (turnover brought back to twelve months at most 10 M€, capital fully paid up and held 75 % by individuals), 25 %
  // above (CGI art. 219, BOFiP BOI-IS-LIQ-20-20); contribution sociale of 3.3 % of the tax above 763 000 € per twelve
  // months, not due under 7 630 000 € of turnover (art. 235 ter ZC, BOI-IS-AUT-10-20); instalments: a quarter of the tax
  // on the profit brought back to twelve months, none up to 3 000 € (BOI-IS-DECLA-20-10); dividend: 18.6 % social levies
  // and 12.8 % flat income tax, or the progressive scale (IncomeTax) after the 40 % abatement and 6.8 % deductible CSG.
  // Integers: euros for the company's taxes, cents for the profit and the dividend, hundredths of a percent.
  var Isoc = {
    CEIL: 42500, TMAX: 10000000, CSA: 763000, CSX: 7630000, IMIN: 3000, MAXP: 100000000, MAXO: 10000000, MAXT: 1000000000,
    PS: 18600, PFU: 12800, ABAT: 40000, CSGD: 6800,
    PROFITS: [10000, 20000, 30000, 42500, 50000, 75000, 100000, 150000, 200000, 300000, 500000, 1000000],
    div: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    pct: function (b, r) { return Isoc.div(b * r, 100000); },
    ceiling: function (d30) { return Isoc.div(Isoc.CEIL * d30, 360); },
    allowance: function (d30) { return Isoc.div(Isoc.CSA * d30, 360); },
    parts: function (base, reduced, d30) { var low = reduced ? Math.min(base, Isoc.ceiling(d30)) : 0; return [low, base - low]; },
    tax: function (base, reduced, d30) { var p = Isoc.parts(base, reduced, d30); return Isoc.div(p[0] * 15 + p[1] * 25, 100); },
    cs: function (tax, d30, exempt) { if (exempt) return 0; var b = tax - Isoc.allowance(d30); return b > 0 ? Isoc.div(b * 33, 1000) : 0; },
    inst: function (base, reduced, d30) {
      var ref = Isoc.div(base * 360, d30), p = Isoc.parts(ref, reduced, 360), ex = p[0] * 15 + p[1] * 25;
      return { ref: ref, tax: Isoc.div(ex, 100), each: ex > Isoc.IMIN * 100 ? Isoc.div(ex, 400) : 0 };
    },
    hhTax: function (c, hh) { return IncomeTax.compute(Isoc.div(c, 100), hh).due * 100; },
    // num / den as hundredths of a percent, half up, exact (BigInt): 20.75 % -> 2075
    ratio: function (num, den) { var N = BigInt(num) * 10000n, D = BigInt(den); return Number((2n * N + D) / (2n * D)); },
    // o: {profit (cents), turnover (cents or null), d30 (thirtieths of a month), cap, dist, own (hundredths of a percent),
    //     mode: flat | scale | best, couple, children, other (cents)}
    compute: function (o) {
      var I = Isoc, d30 = o.d30, base = I.div(o.profit, 100);
      var tOk = o.turnover === null || o.turnover * 360 <= I.TMAX * 100 * d30;
      var reduced = !!o.cap && tOk, exempt = !!o.cap && (o.turnover === null || o.turnover * 360 < I.CSX * 100 * d30);
      var p = I.parts(base, reduced, d30), tax = I.tax(base, reduced, d30), cs = I.cs(tax, d30, exempt), ins = I.inst(base, reduced, d30);
      var net = o.profit - (tax + cs) * 100, dist = I.div(net * o.dist, 10000), share = I.div(dist * o.own, 10000);
      var ps = I.pct(share, I.PS), pfnl = I.pct(share, I.PFU), flat = I.div(share * I.PFU, 10000000) * 100;
      var csgd = I.pct(share, I.CSGD), taxable = Math.max(0, share - I.pct(share, I.ABAT) - csgd);
      var hh = { couple: !!o.couple, children: o.children || 0, shared: 0, alone: false, disabled: 0, veteran: false, caseL: false, dchildren: 0, dshared: 0 };
      var tax0 = I.hhTax(o.other, hh), scale = I.hhTax(o.other + taxable, hh) - tax0, mode;
      if (share <= 0) mode = "flat"; else if (o.mode === "best") mode = scale < flat ? "scale" : "flat"; else mode = o.mode;
      var it = mode === "flat" ? flat : scale, nd = share - ps - it, kept = null;
      if (o.profit > 0 && o.dist > 0 && o.own > 0) {
        var D = BigInt(o.profit) * BigInt(o.dist) * BigInt(o.own), N = BigInt(nd) * 1000000000000n;
        kept = Number((2n * N + D) / (2n * D));
      }
      return { base: base, reduced: reduced, tOk: tOk, exempt: exempt, ceiling: I.ceiling(d30), allowance: I.allowance(d30),
               low: p[0], high: p[1], taxLow: p[0] * 15, taxHigh: p[1] * 25, tax: tax, cs: cs, inst: ins, net: net,
               distributed: dist, share: share, ps: ps, pfnl: pfnl, flat: flat, scale: scale, csgd: csgd, taxable: taxable,
               mode: mode, it: it, netDiv: nd, effH: base ? I.ratio(tax, base) : 0, keptH: kept,
               t12: o.turnover === null ? null : I.div(o.turnover * 360, d30 * 100) };
    },
    // euros typed in a field -> cents; null when blank (if allowed), NaN when invalid
    cents: function (id, max, blank) {
      var s = String($(id).value || "").trim().replace(/\s*€$/, "");
      if (s === "") return blank ? null : NaN;
      var n = num(s);
      if (!isFinite(n) || n < 0) return NaN;
      var c = Math.round(n * 100);
      return Math.abs(c - n * 100) > 1e-3 || c > max * 100 ? NaN : c;   // two decimals at most (1e-3: float error on large amounts)
    },
    bp: function (id) {
      var n = num(String($(id).value || "").trim().replace(/\s*%$/, ""));
      if (!isFinite(n) || n < 0 || n > 100) return NaN;
      var c = Math.round(n * 100);
      return Math.abs(c - n * 100) > 1e-3 ? NaN : c;
    },
    render: function () {
      var I = Isoc, out = $("#result"), hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      if (String($("#is-profit").value || "").trim() === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var profit = I.cents("#is-profit", I.MAXP, false), turnover = I.cents("#is-turnover", I.MAXT, true);
      if (!isFinite(profit)) { hint("is_err_profit"); return; }
      if (turnover !== null && (!isFinite(turnover) || turnover >= I.MAXT * 100)) { hint("is_err_turnover"); return; }
      var d30 = 30 * (+$("#is-months").value) + (+$("#is-days").value);
      if (!(d30 >= 30 && d30 <= 720)) { hint("is_err_duration"); return; }
      var dist = I.bp("#is-dist"), own = I.bp("#is-own");
      if (!isFinite(dist) || !isFinite(own)) { hint("is_err_pct"); return; }
      var other = I.cents("#is-other", I.MAXO, true);
      if (other === null) other = 0;
      if (!isFinite(other)) { hint("is_err_other"); return; }
      var ch = val("is-children"); ch = isFinite(ch) && ch > 0 ? Math.min(20, Math.floor(ch)) : 0;
      var o = { profit: profit, turnover: turnover, d30: d30, cap: $("#is-cap").checked, dist: dist, own: own, mode: $("#is-dt").value,
                couple: $("#is-sit").value === "couple", children: ch, other: other };
      var r = I.compute(o), sp = CP.lang === "en" ? "" : "\u00a0";   // no line break before the percent sign
      var e = function (c) { return money(c / 100, "EUR"); };
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n); };
      var ph = function (hp) { return fmt(hp / 100, 2) + sp + "%"; }, pin = function (hp) { return fmt(hp / 100, hp % 100 ? 2 : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("is_big")) + "</span><strong>" + e(r.tax * 100) + "</strong></div>";
      if (r.tax > 0) h += offerLine("main", { x: e(r.tax * 100) });
      h += "<p class='small'>" + esc(r.reduced ? t("is_reduced_yes", { c: e0(r.ceiling) }) : (!o.cap ? t("is_reduced_cap") : t("is_reduced_turnover", { t: e0(r.t12) }))) + "</p>";
      h += "<div class='table-wrap'><table class='data' id='is-bands'><thead><tr><th>" + esc(t("is_col_band")) + "</th><th>" + esc(t("is_col_profit")) + "</th><th>" +
           esc(t("is_col_rate")) + "</th><th>" + esc(t("is_col_tax")) + "</th></tr></thead><tbody>";
      if (r.reduced) {
        h += "<tr><th>" + esc(t("is_band_low", { c: e0(r.ceiling) })) + "</th><td>" + e0(r.low) + "</td><td>15" + sp + "%</td><td>" + e(r.taxLow) + "</td></tr>";
        h += "<tr><th>" + esc(t("is_band_high", { c: e0(r.ceiling) })) + "</th><td>" + e0(r.high) + "</td><td>25" + sp + "%</td><td>" + e(r.taxHigh) + "</td></tr>";
      } else {
        h += "<tr><th>" + esc(t("is_band_all")) + "</th><td>" + e0(r.base) + "</td><td>25" + sp + "%</td><td>" + e(r.taxHigh) + "</td></tr>";
      }
      h += "<tr><th><b>" + esc(t("is_band_total")) + "</b></th><td>" + e0(r.base) + "</td><td>" + ph(r.effH) + "</td><td><b>" + e(r.tax * 100) + "</b></td></tr></tbody></table></div>";
      if (r.cs) h += kv(t("is_r_cs"), e(r.cs * 100)) + kv(t("is_r_total"), e((r.tax + r.cs) * 100), "total");
      h += kv(t("is_r_eff"), ph(r.effH)) + kv(t("is_r_net"), e(r.net), "total");
      h += kv(t("is_r_inst"), r.inst.each ? esc(t("is_r_inst_val", { a: e(r.inst.each * 100) })) : esc(t("is_r_inst_none")));
      h += "<p class='small'><b>" + esc(t("is_h_div")) + "</b></p>";
      h += kv(t("is_r_distributed", { p: pin(o.dist) }), e(r.distributed)) + kv(t("is_r_gross", { p: pin(o.own) }), e(r.share));
      h += kv(t("is_r_ps"), e(r.ps)) + kv(t(r.mode === "flat" ? "is_r_ir_flat" : "is_r_ir_scale"), e(r.it)) + kv(t("is_r_net_div"), e(r.netDiv), "total");
      if (r.share > 0) h += kv(t("is_r_withheld"), e(r.ps + r.pfnl)) + kv(t("is_r_alt_flat"), e(r.flat)) + kv(t("is_r_alt_scale"), e(r.scale));
      if (r.keptH !== null) h += kv(t("is_r_kept"), e(r.keptH)) + kv(t("is_r_overall"), ph(10000 - r.keptH));
      h += chart([{ l: t("is_ch_is"), v: r.tax * 100 }, { l: t("is_ch_cs"), v: r.cs * 100 }, { l: t("is_ch_ps"), v: r.ps }, { l: t("is_ch_ir"), v: r.it },
                  { l: t("is_ch_net"), v: r.netDiv }, { l: t("is_ch_kept"), v: r.net - r.share }]);
      h += "<p class='small'><b>" + esc(t("is_h_profits")) + "</b></p><div class='table-wrap'><table class='data' id='is-profits'><thead><tr><th>" + esc(t("is_col_p")) +
           "</th><th>" + esc(t("is_col_is")) + "</th><th>" + esc(t("is_col_eff")) + "</th><th>" + esc(t("is_col_div")) + "</th></tr></thead><tbody>";
      I.PROFITS.forEach(function (pr) {
        var x = I.compute({ profit: pr * 100, turnover: o.turnover, d30: o.d30, cap: o.cap, dist: o.dist, own: o.own, mode: o.mode, couple: o.couple, children: o.children, other: o.other });
        var b = function (z) { return pr * 100 === o.profit ? "<b>" + z + "</b>" : z; };
        h += "<tr><th>" + b(e0(pr)) + "</th><td>" + b(e(x.tax * 100)) + "</td><td>" + b(ph(x.effH)) + "</td><td>" + b(e(x.netDiv)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      notes.push(turnover === null ? t("is_note_no_turnover") : t("is_note_turnover12", { t: e0(r.t12) }));
      notes.push(t("is_note_group"));
      if (d30 !== 360) notes.push(t("is_note_duration", { m: t("is_m_fmt", { n: new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 }).format(d30 / 30) }), c: e0(r.ceiling), a: e0(r.allowance) }));
      if (r.cs) notes.push(t("is_note_cs", { is: e0(r.tax), a: e0(r.allowance), cs: e0(r.cs) }));
      else if (r.tax > r.allowance && r.exempt) notes.push(t("is_note_cs_exempt"));
      notes.push(r.inst.each ? t("is_note_inst", { a: e0(r.inst.each), p: e0(r.inst.ref) }) : t("is_note_inst_none"));
      notes.push(t("is_note_balance"));
      if (r.share > 0) { notes.push(t("is_note_pfnl")); notes.push(t("is_note_scale")); }
      notes.push(t("is_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French development tax (taxe d'aménagement)
  // Same rules as the devtaxfr engine of the CalcPronto AI tools: flat values of the year of the authorisation (2024 to
  // 2026, CGI art. 1635 quater H to K), 50 % allowance (halved value rounded down) on the first 100 m² of a main home
  // and its annexes, existing surface counted (BOI-IF-TU-10-30-20 § 190), or on all of an industrial or craft building;
  // constructions of 5 m² or less and basins of 10 m² or less not taxed; outdoor parking spaces. Bases rounded to the
  // nearest euro, each part rounded down to the euro. Integers: 1/100 m², thousandths of a percent, euros.
  var Tam = {
    V: { 2024: [914, 1036, 258, 3000, 6000], 2025: [930, 1054, 262, 3052, 6105], 2026: [892, 1011, 251, 2928, 5857] },
    ALLOW: 100, SMALL: 5, POOLFREE: 10, SINGLE: 1500, LARGE: 3000, CMIN: 1000, CNORM: 5000, CMAX: 20000, DMAX: 2500, RMAX: 1000,
    MAXM2: 1000000, MAXPOOL: 10000, MAXSP: 100000,
    values: function (year, idf) {
      var v = Tam.V[year], value = idf ? v[1] : v[0];
      return { value: value, half: Math.floor(value / 2), pool: v[2], parking: v[3], parkingMax: v[4] };
    },
    rbase: function (c) { return Math.floor((c + 50) / 100); },
    part: function (base, m) { return Math.floor(base * m / 100000); },
    split: function (s, use, existing) {
      if (use === "business") return [s, 0];
      if (use === "main_residence") { var room = Math.max(0, Tam.ALLOW * 100 - existing), a = Math.min(s, room); return [a, s - a]; }
      return [0, s];
    },
    // o: {surface, existing, pool (1/100 m²), spaces, spaceValue (euros or null), use, rc, rd, rr (thousandths of %), idf, year}
    compute: function (o) {
      var T0 = Tam, v = T0.values(o.year, o.idf), sv = o.spaceValue === null || o.spaceValue === undefined ? v.parking : o.spaceValue;
      var small = o.surface > 0 && o.surface <= T0.SMALL * 100, taxable = small ? 0 : o.surface;
      var sp = T0.split(taxable, o.use, o.existing || 0);
      var construction = T0.rbase(sp[0] * v.half + sp[1] * v.value);
      var poolFree = o.pool > 0 && o.pool <= T0.POOLFREE * 100, pool = poolFree ? 0 : T0.rbase(o.pool * v.pool);
      var parking = o.spaces * sv, base = construction + pool + parking;
      var rr = o.idf ? o.rr : 0;
      var commune = T0.part(base, o.rc), department = T0.part(base, o.rd), region = T0.part(base, rr), total = commune + department + region;
      var titles = total <= T0.SINGLE ? (total ? [total * 100] : []) : [total * 50, total * 50];
      var noAllow = null;
      if (sp[0]) { var b2 = T0.rbase(taxable * v.value) + pool + parking; noAllow = T0.part(b2, o.rc) + T0.part(b2, o.rd) + T0.part(b2, rr); }
      return { values: v, spaceValue: sv, small: small, taxable: taxable, allowed: sp[0], full: sp[1], poolFree: poolFree,
               construction: construction, pool: pool, parking: parking, base: base, commune: commune, department: department,
               region: region, total: total, perPoint: base, titles: titles, large: o.surface >= T0.LARGE * 100,
               noAllow: noAllow, saving: noAllow === null ? 0 : noAllow - total };
    },
    // a string to an integer number of 1/unit (scale 100 for m², 1000 for rates), or NaN; "" -> 0 when empty is allowed
    scaled: function (s, scale) {
      s = String(s || "").trim().replace(/\s*(m²|m2|%|€)$/i, "");
      if (s === "") return 0;
      var n = num(s);
      if (!isFinite(n)) return NaN;
      var c = Math.round(n * scale);
      return Math.abs(c - n * scale) > 1e-6 ? NaN : c;
    },
    render: function () {
      var T0 = Tam, out = $("#result");
      var hint = function (k, vars) { out.innerHTML = "<p class='hint'>" + esc(t(k, vars)) + "</p>"; };
      var year = +$("#ta-year").value, idf = $("#ta-region").value === "idf", use = $("#ta-use").value;
      var s = T0.scaled($("#ta-surface").value, 100), ex = T0.scaled($("#ta-existing").value, 100), pc = T0.scaled($("#ta-pool").value, 100);
      var nsp = T0.scaled($("#ta-spaces").value, 1), pvRaw = String($("#ta-pvalue").value || "").trim();
      var rcRaw = String($("#ta-rc").value || "").trim(), rdRaw = String($("#ta-rd").value || "").trim();
      if (rcRaw === "" || rdRaw === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(s) || s < 0 || s > T0.MAXM2 * 100) { hint("ta_err_surface"); return; }
      if (!isFinite(ex) || ex < 0 || ex > T0.MAXM2 * 100) { hint("ta_err_existing"); return; }
      if (!isFinite(pc) || pc < 0 || pc > T0.MAXPOOL * 100) { hint("ta_err_pool"); return; }
      if (!isFinite(nsp) || nsp < 0 || nsp > T0.MAXSP) { hint("ta_err_spaces"); return; }
      var v = T0.values(year, idf), e = function (n) { return money(n, "EUR"); }, e0 = function (n) {
        return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
      };
      var sv = null;
      if (pvRaw !== "" && pvRaw !== "0") {
        sv = T0.scaled(pvRaw, 1);
        if (!isFinite(sv) || sv < v.parking || sv > v.parkingMax) { hint("ta_err_pvalue", { a: e0(v.parking), b: e0(v.parkingMax) }); return; }
      }
      var rc = T0.scaled(rcRaw, 1000), rd = T0.scaled(rdRaw, 1000), rr = idf ? T0.scaled($("#ta-rr").value, 1000) : 0;
      if (!isFinite(rc) || rc < 0 || rc > T0.CMAX || (rc > 0 && rc < T0.CMIN)) { hint("ta_err_rc"); return; }
      if (!isFinite(rd) || rd < 0 || rd > T0.DMAX) { hint("ta_err_rd"); return; }
      if (!isFinite(rr) || rr < 0 || rr > T0.RMAX) { hint("ta_err_rr"); return; }
      if (s === 0 && pc === 0 && nsp === 0) { hint("ta_err_empty"); return; }
      var r = T0.compute({ surface: s, existing: ex, pool: pc, spaces: nsp, spaceValue: sv, use: use, rc: rc, rd: rd, rr: rr, idf: idf, year: year });
      var sp = CP.lang === "en" ? "" : " ", pct = function (m) { return fmt(m / 1000, m % 1000 === 0 ? 0 : (m % 100 === 0 ? 1 : (m % 10 === 0 ? 2 : 3))) + sp + "%"; };
      var m2 = function (c) { return t("ta_m2", { q: fmt(c / 100, c % 100 ? 2 : 0) }); };
      var kv = function (key, val, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + val + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("ta_big")) + "</span><strong>" + e(r.total) + "</strong></div>";
      if (r.titles.length === 1) h += "<p class='small'>" + esc(t("ta_one")) + "</p>";
      else if (r.titles.length === 2) h += "<p class='small'>" + esc(t("ta_two", { a: e(r.titles[0] / 100) })) + "</p>";
      h += kv(t("ta_r_commune", { r: pct(rc) }), e(r.commune)) + kv(t("ta_r_department", { r: pct(rd) }), e(r.department));
      if (idf) h += kv(t("ta_r_region", { r: pct(rr) }), e(r.region));
      h += kv(t("ta_r_total"), e(r.total), "total") + kv(t("ta_r_base"), e(r.base)) + kv(t("ta_r_point"), e(r.perPoint / 100));
      if (r.noAllow !== null) h += kv(t("ta_r_without"), e(r.noAllow));
      h += chart([{ l: t("ta_ch_commune"), v: r.commune }, { l: t("ta_ch_department"), v: r.department }, { l: t("ta_ch_region"), v: r.region }]);
      h += "<p class='small'><b>" + esc(t("ta_h_bases")) + "</b></p><div class='table-wrap'><table class='data' id='ta-bases'><thead><tr><th>" + esc(t("ta_col_item")) +
           "</th><th>" + esc(t("ta_col_qty")) + "</th><th>" + esc(t("ta_col_value")) + "</th><th>" + esc(t("ta_col_base")) + "</th></tr></thead><tbody>";
      var row = function (k, q, val, b) { h += "<tr><th>" + esc(t(k)) + "</th><td>" + q + "</td><td>" + e0(val) + "</td><td>" + e(b) + "</td></tr>"; };
      if (r.allowed) row("ta_b_allow", m2(r.allowed), v.half, r.allowed * v.half / 100);
      if (r.full) row("ta_b_full", m2(r.full), v.value, r.full * v.value / 100);
      if (r.pool) row("ta_b_pool", m2(pc), v.pool, pc * v.pool / 100);
      if (r.parking) row("ta_b_parking", esc(t("ta_sp", { q: nsp })), r.spaceValue, r.parking);
      h += "<tr><th><b>" + esc(t("ta_b_total")) + "</b></th><td></td><td></td><td><b>" + e(r.base) + "</b></td></tr></tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("ta_h_rates")) + "</b></p><div class='table-wrap'><table class='data' id='ta-rates'><thead><tr><th>" + esc(t("ta_col_rate")) +
           "</th><th>" + esc(t("ta_col_tax")) + "</th></tr></thead><tbody>";
      [1000, 2000, 3000, 4000, 5000].forEach(function (m) {
        var x = T0.compute({ surface: s, existing: ex, pool: pc, spaces: nsp, spaceValue: sv, use: use, rc: m, rd: rd, rr: rr, idf: idf, year: year });
        var b = function (z) { return m === rc ? "<b>" + z + "</b>" : z; };
        h += "<tr><th>" + b(pct(m)) + "</th><td>" + b(e(x.total)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (r.small) notes.push(t("ta_note_small", { s: m2(s) }));
      if (use === "main_residence" && r.taxable) {
        notes.push(r.allowed ? t("ta_note_allow", { a: m2(r.allowed), h: e0(v.half), v: e0(v.value), n: e(r.noAllow) }) : t("ta_note_no_allow", { e: m2(ex) }));
        notes.push(t("ta_note_rp"));
      } else if (use === "business" && r.taxable) notes.push(t("ta_note_business"));
      if (r.poolFree) notes.push(t("ta_note_pool_free"));
      else if (pc) notes.push(t("ta_note_pool", { s: m2(pc), v: e0(v.pool) }));
      if (nsp) notes.push(t(sv === null ? "ta_note_parking" : "ta_note_parking_voted", { n: nsp, v: e0(r.spaceValue) }));
      if (rc > T0.CNORM) notes.push(t("ta_note_rate_high"));
      if (rc === 0) notes.push(t("ta_note_rate_zero"));
      if (r.large) notes.push(t("ta_note_large"));
      notes.push(t("ta_note_declare"));
      notes.push(t("ta_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ UK Stamp Duty Land Tax (England and Northern Ireland)
  // Same rules as the sdltuk engine of the CalcPronto AI tools: thresholds and rates in force from 1 April 2025
  // (FA 2003 s. 55 Tables A and B), first-time buyers' relief to £500,000 (Sch. 6ZA), higher rates for additional
  // dwellings (+5 points) and non-UK resident surcharge (+2 points) from £40,000. Whole pounds in, integer pence out:
  // a portion of P pounds at r % is P x r pence.
  var Sdlt = {
    RES: [[125000, 0], [250000, 2], [925000, 5], [1500000, 10], [0, 12]],   // [upper limit (0: remainder), rate %]
    FTB: [[300000, 0], [500000, 5]],
    NONRES: [[150000, 0], [250000, 2], [0, 5]],
    FTB_MAX: 500000, HIGHER: 5, NONUK: 2, FROM: 40000, MAXP: 100000000,
    bands: function (p, table, add) {
      var out = [], low = 0;
      for (var i = 0; i < table.length; i++) {
        var up = table[i][0], rate = table[i][1] + add;
        if (p <= low) break;
        var top = up ? Math.min(p, up) : p, portion = top - low;
        out.push({ from: low, to: up || null, rate: rate, portion: portion, tax: portion * rate });
        if (!up) break;
        low = up;
      }
      return out;
    },
    sum: function (b) { return b.reduce(function (a, x) { return a + x.tax; }, 0); },
    // o: {price (whole pounds), buyer: standard | first_time | additional, nonres (bool), type: residential | non_residential}
    compute: function (o) {
      var S = Sdlt, table, kind, addH = 0, addN = 0, ftb = false, nonResType = o.type === "non_residential";
      if (nonResType) { table = S.NONRES; kind = "non_residential"; }
      else {
        ftb = o.buyer === "first_time" && o.price <= S.FTB_MAX;
        table = ftb ? S.FTB : S.RES;
        addH = o.buyer === "additional" && o.price >= S.FROM ? S.HIGHER : 0;
        addN = o.nonres && o.price >= S.FROM ? S.NONUK : 0;
        kind = ftb ? "first_time" : (addH ? "higher" : "standard");
      }
      var b = S.bands(o.price, table, addH + addN), tax = S.sum(b), base = S.sum(S.bands(o.price, table, 0));
      var standard = S.sum(S.bands(o.price, nonResType ? S.NONRES : S.RES, 0));
      return { kind: kind, ftb: ftb, lost: o.buyer === "first_time" && !nonResType && !ftb, addH: addH, addN: addN, bands: b, tax: tax,
               base: base, higher: o.price * addH, nonresTax: o.price * addN, standard: standard, saving: ftb ? standard - base : 0,
               effective: Math.floor((2 * tax * 100 + o.price) / (2 * o.price)), marginal: b.length ? b[b.length - 1].rate : 0,
               grand: o.price * 100 + tax };
    },
    compare: function (p) {
      var out = [];
      [false, true].forEach(function (nr) {
        ["standard", "first_time", "additional"].forEach(function (bu) {
          out.push({ buyer: bu, nonres: nr, tax: Sdlt.compute({ price: p, buyer: bu, nonres: nr, type: "residential" }).tax });
        });
      });
      return out;
    },
    // narrow symbol: « 5 000,00 £ » in French (the default display is « £GB »), as the UK take-home pay calculator
    gbp: function (pence) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "GBP", currencyDisplay: "narrowSymbol" }).format(pence / 100); },
    pounds: function (n) {
      return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "GBP", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
    },
    render: function () {
      var S = Sdlt, out = $("#result");
      var raw = String($("#sd-price").value || "").trim().replace(/^£\s*/, "").replace(/\s*£$/, "");
      if (/^\d{1,3}(,\d{3})+$/.test(raw)) raw = raw.replace(/,/g, "");     // 300,000: thousands separators
      var price = num(raw);
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      if (raw === "" || !isFinite(price)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (price < 1 || price > S.MAXP || Math.floor(price) !== price) { hint("sd_err_price"); return; }
      var buyer = $("#sd-buyer").value, nonres = $("#sd-res").value === "non", type = $("#sd-type").value;
      var r = S.compute({ price: price, buyer: buyer, nonres: nonres, type: type });
      var g = S.gbp, p0 = S.pounds, sp = CP.lang === "en" ? "" : " ";
      var pct = function (h) { return fmt(h / 100, 2) + sp + "%"; }, rate = function (x) { return x + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var baseKey = r.kind === "first_time" ? "sd_r_base_ftb" : (r.kind === "non_residential" ? "sd_r_base_nonres" : "sd_r_base");
      var h = "<div class='big'><span>" + esc(t("sd_big")) + "</span><strong>" + g(r.tax) + "</strong></div>";
      h += "<p class='small'>" + esc(t("sd_share", { p: pct(r.effective) })) + "</p>";
      h += kv(t(baseKey), g(r.base));
      if (r.addH) h += kv(t("sd_r_higher"), g(r.higher));
      if (r.addN) h += kv(t("sd_r_nonres"), g(r.nonresTax));
      h += kv(t("sd_r_total"), g(r.tax), "total") + kv(t("sd_r_all"), g(r.grand));
      h += chart([{ l: t("sd_ch_base"), v: r.base }, { l: t("sd_ch_higher"), v: r.higher }, { l: t("sd_ch_nonres"), v: r.nonresTax }]);
      h += "<p class='small'><b>" + esc(t("sd_h_bands")) + "</b></p><div class='table-wrap'><table class='data' id='sd-bands'><thead><tr><th>" + esc(t("sd_col_portion")) +
           "</th><th>" + esc(t("sd_col_rate")) + "</th><th>" + esc(t("sd_col_tax")) + "</th></tr></thead><tbody>";
      r.bands.forEach(function (b) {
        var label = b.from === 0 ? t("sd_first", { a: p0(b.portion) }) : t("sd_range", { a: p0(b.from + 1), b: p0(b.from + b.portion) });
        h += "<tr><th>" + esc(label) + "</th><td>" + rate(b.rate) + "</td><td>" + g(b.tax) + "</td></tr>";
      });
      h += "<tr><th><b>" + esc(t("sd_r_total")) + "</b></th><td></td><td><b>" + g(r.tax) + "</b></td></tr></tbody></table></div>";
      if (type !== "non_residential") {
        var all = S.compare(price), cell = function (x) { var v = g(x.tax); return x.buyer === buyer && x.nonres === nonres ? "<b>" + v + "</b>" : v; };
        h += "<p class='small'><b>" + esc(t("sd_h_all")) + "</b></p><div class='table-wrap'><table class='data' id='sd-all'><thead><tr><th>" + esc(t("sd_col_buyer")) +
             "</th><th>" + esc(t("sd_col_uk")) + "</th><th>" + esc(t("sd_col_nonuk")) + "</th></tr></thead><tbody>";
        for (var i = 0; i < 3; i++) h += "<tr><th>" + esc(t("sd_all_" + all[i].buyer)) + "</th><td>" + cell(all[i]) + "</td><td>" + cell(all[i + 3]) + "</td></tr>";
        h += "</tbody></table></div>";
      }
      var notes = [];
      if (type === "non_residential") {
        notes.push(t("sd_note_nonres_type"));
        if (buyer !== "standard" || nonres) notes.push(t("sd_note_ignored"));
      } else {
        if (r.ftb) notes.push(t("sd_note_ftb", { s: g(r.saving), n: g(r.standard) }));
        else if (r.lost) notes.push(t("sd_note_ftb_lost", { x: g(S.sum(S.bands(S.FTB_MAX, S.FTB, 0))) }));
        if (buyer === "additional" && r.addH) { notes.push(t("sd_note_higher", { x: g(r.higher) })); notes.push(t("sd_note_higher_refund", { x: g(r.higher) })); }
        else if (buyer === "additional") notes.push(t("sd_note_higher_under"));
        if (r.addN) { notes.push(t("sd_note_nonres", { x: g(r.nonresTax) })); notes.push(t("sd_note_nonres_refund", { x: g(r.nonresTax) })); }
        else if (nonres) notes.push(t("sd_note_nonres_under"));
      }
      notes.push(t("sd_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Buying a home in Ireland (Stamp Duty, Central Bank limits, Help to Buy)
  // Same rules as the stampdutyie engine of the CalcPronto AI tools (rules in force on 12 December 2026): residential
  // Stamp Duty 1 % up to 1 million euros, 2 % to 1.5 million, 6 % above, non-residential 7.5 %, on the VAT-exclusive
  // price (cents kept, the rest dropped: 400,000 / 1.135 = 352,422.90), rounded down to the euro; Central Bank limits
  // (4 or 3.5 times gross income, 90 % or 70 % of the value); Help to Buy (lesser of 35,000 euros, 10 % of the price and
  // the tax paid: first-time buyers of a new home of 500,000 euros or less, mortgage of 70 % or more). Integer cents.
  var AchatIE = {
    RES: [[1000000, 100], [1500000, 200], [0, 600]],   // [upper limit in euros (0: remainder), rate in basis points]
    NONRES: [[0, 750]],
    VAT: { none: 0, reduced: 135, second_reduced: 90 },     // tenths of a percent
    LIMITS: { first_time: [40, 10], second_subsequent: [35, 10], buy_to_let: [0, 30] },   // [LTI in tenths (0: none), minimum deposit %]
    ALLOW: { first_time: 15, second_subsequent: 15, buy_to_let: 10 },
    HTB_CAP: 3500000, HTB_RATE: 10, HTB_MAX: 50000000, HTB_LTV: 70, MAXP: 100000000,
    idiv: function (n, d) { var q = Math.floor(n / d); while (q * d > n) q--; while ((q + 1) * d <= n) q++; return q; },
    excl: function (p, vt) { return AchatIE.idiv(p * 1000, 1000 + vt); },
    bands: function (cons, table) {
      var out = [], low = 0;
      for (var i = 0; i < table.length; i++) {
        var up = table[i][0], bp = table[i][1], lowc = low * 100;
        if (cons <= lowc) break;
        var top = up ? Math.min(cons, up * 100) : cons, portion = top - lowc;
        out.push({ from: low, to: up || null, bp: bp, portion: portion, tx: portion * bp });
        if (!up) break;
        low = up;
      }
      return out;
    },
    // o: {price (cents), type: residential | non_residential, vat: none | reduced | second_reduced,
    //     buyer: first_time | second_subsequent | buy_to_let, income, mortgage, tax (cents or null)}
    compute: function (o) {
      var A = AchatIE, res = o.type !== "non_residential", vt = A.VAT[o.vat], cons = A.excl(o.price, vt);
      var table = res ? A.RES : A.NONRES, b = A.bands(cons, table), tx = b.reduce(function (s, x) { return s + x.tx; }, 0);
      var duty = A.idiv(tx, 1000000) * 100;
      var r = { price: o.price, res: res, vt: vt, cons: cons, vatAmt: o.price - cons, bands: b, tx: tx, duty: duty,
                effective: A.idiv(duty * 10000 + Math.floor(o.price / 2), o.price), marginal: b.length ? b[b.length - 1].bp : table[0][1] };
      if (!res) return r;
      var lim = A.LIMITS[o.buyer], lti = lim[0], dep = lim[1];
      var ltv = A.idiv(o.price * (100 - dep), 100);
      var lt = (o.income !== null && lti) ? A.idiv(o.income * lti, 10) : null;
      var max = lt === null ? ltv : Math.min(ltv, lt);
      r.limits = { lti: lti, dep: dep, ltv: ltv, lt: lt, max: max, binding: lt === null || ltv <= lt ? "ltv" : "lti",
                   minDep: o.price - ltv, depNeeded: o.price - max, full: lti ? A.idiv(ltv * 10 + lti - 1, lti) : null, allow: A.ALLOW[o.buyer] };
      var used = o.mortgage === null ? max : o.mortgage, reasons = [];
      if (o.buyer !== "first_time") reasons.push("not_first_time");
      if (o.vat === "none") reasons.push("not_new");
      if (o.price > A.HTB_MAX) reasons.push("value_above_500000");
      if (used * 100 < A.HTB_LTV * o.price) reasons.push("mortgage_below_70");
      var tenth = A.idiv(o.price * A.HTB_RATE, 100), base = Math.min(A.HTB_CAP, tenth);
      var amount = o.tax === null ? base : Math.min(base, o.tax), ok = reasons.length === 0;
      r.htb = { eligible: ok, reasons: reasons, amount: ok ? amount : 0, ten: tenth, max: base,
                by: o.tax !== null && o.tax < base ? "tax_paid" : (A.HTB_CAP <= tenth ? "cap" : "ten_pct"),
                pct: A.idiv(used * 10000 + Math.floor(o.price / 2), o.price) };
      var deposit = o.price - used, own = Math.max(0, deposit - r.htb.amount);
      r.mortgage = used; r.given = o.mortgage !== null; r.above = used > max;
      r.cash = { deposit: deposit, htb: r.htb.amount, ownDep: own, duty: duty, own: own + duty };
      return r;
    },
    compare: function (price) {
      return ["none", "reduced", "second_reduced"].map(function (v) {
        var r = AchatIE.compute({ price: price, type: "residential", vat: v, buyer: "second_subsequent", income: null, mortgage: null, tax: null });
        return { vat: v, cons: r.cons, duty: r.duty };
      });
    },
    render: function () {
      var A = AchatIE, out = $("#result"), P = Itp.parse;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = P($("#sx-price").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100 || pr.c > A.MAXP * 100) { hint("sx_err_price"); return; }
      var opt = function (id, max) { var x = P($(id).value); if (x.s === "") return null; return isFinite(x.c) && x.c >= 0 && x.c <= max ? x.c : NaN; };
      var inc = opt("#sx-income", A.MAXP * 100), mort = opt("#sx-mortgage", pr.c), tax = opt("#sx-tax", A.MAXP * 100);
      if (inc !== null && isNaN(inc)) { hint("sx_err_income"); return; }
      if (mort !== null && isNaN(mort)) { hint("sx_err_mortgage"); return; }
      if (tax !== null && isNaN(tax)) { hint("sx_err_tax"); return; }
      var vat = $("#sx-vat").value, buyer = $("#sx-buyer").value, type = $("#sx-type").value;
      if (vat === "second_reduced" && type === "non_residential") { hint("sx_err_apt"); return; }
      var r = A.compute({ price: pr.c, type: type, vat: vat, buyer: buyer, income: inc, mortgage: mort, tax: tax });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var e0 = function (c) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100); };
      var pct = function (h) { return fmt(h / 100, 2) + sp + "%"; }, rate = function (bp) { return fmt(bp / 100, bp % 100 ? 1 : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var head = function (k) { return "<p class='small'><b>" + esc(t(k)) + "</b></p>"; };
      var h = "<div class='big'><span>" + esc(t("sx_big")) + "</span><strong>" + e(r.duty) + "</strong></div>";
      h += "<p class='small'>" + esc(t("sx_share", { p: pct(r.effective) })) + "</p>";
      if (r.vt) h += kv(t("sx_r_excl"), e(r.cons)) + kv(t("sx_r_vat"), e(r.vatAmt));
      h += head("sx_h_bands") + "<div class='table-wrap'><table class='data' id='sx-bands'><thead><tr><th>" + esc(t("sx_col_portion")) +
           "</th><th>" + esc(t("sx_col_rate")) + "</th><th>" + esc(t("sx_col_duty")) + "</th></tr></thead><tbody>";
      r.bands.forEach(function (b) {
        var label = b.from === 0 ? (b.to ? t("sx_first", { a: e0(b.portion) }) : t("sx_all", { a: e0(b.portion) })) : t("sx_range", { a: e0(b.from * 100), b: e0(b.from * 100 + b.portion) });
        h += "<tr><th>" + esc(label) + "</th><td>" + rate(b.bp) + "</td><td>" + money(b.tx / 1000000, "EUR") + "</td></tr>";
      });
      h += "<tr><th>" + esc(t("sx_r_exact")) + "</th><td></td><td>" + money(r.tx / 1000000, "EUR") + "</td></tr>";
      h += "<tr><th><b>" + esc(t("sx_r_total")) + "</b></th><td></td><td><b>" + e(r.duty) + "</b></td></tr></tbody></table></div>";
      h += kv(t("sx_r_all"), e(r.price + r.duty));
      var notes = [];
      if (r.vt) notes.push(t("sx_note_vat", { p: e(r.price), d: fmt(1 + r.vt / 1000, r.vt % 10 ? 3 : 2), x: e(r.cons), v: e(r.vatAmt) }));
      if (r.res) {
        var L = r.limits, ltvp = (100 - L.dep) + sp + "%", m = fmt(L.lti / 10, L.lti % 10 ? 1 : 0);
        h += head("sx_h_loan");
        if (L.lti) h += kv(t("sx_r_lti", { m: m }), L.lt === null ? "—" : e(L.lt));
        h += kv(t("sx_r_ltv", { p: ltvp }), e(L.ltv)) + kv(t("sx_r_max"), e(L.max), "total") + kv(t("sx_r_mindep", { p: L.dep + sp + "%" }), e(L.minDep));
        if (L.lti) h += kv(t("sx_r_income_full", { p: ltvp }), e(L.full));
        h += head("sx_h_htb");
        if (r.htb.eligible) h += kv(t("sx_r_htb"), e(r.htb.amount), "total");
        else h += "<p class='small' id='sx-htb-no'>" + esc(t("sx_htb_no") + " " + r.htb.reasons.map(function (x) { return t("sx_reason_" + x); }).join(CP.lang === "fr" ? " ; " : "; ")) + "</p>";
        h += head("sx_h_cash") + kv(t("sx_r_mortgage"), e(r.mortgage)) + kv(t("sx_r_deposit"), e(r.cash.deposit));
        if (r.cash.htb) h += kv(t("sx_r_htb_dep"), "−" + e(r.cash.htb)) + kv(t("sx_r_own_dep"), e(r.cash.ownDep));
        h += kv(t("sx_r_duty"), e(r.cash.duty)) + kv(t("sx_r_own"), e(r.cash.own), "total");
        h += head("sx_h_vat") + "<div class='table-wrap'><table class='data' id='sx-vat-cases'><thead><tr><th>" + esc(t("sx_col_case")) +
             "</th><th>" + esc(t("sx_col_excl")) + "</th><th>" + esc(t("sx_col_sd")) + "</th></tr></thead><tbody>";
        A.compare(r.price).forEach(function (x) {
          var cell = function (v) { return x.vat === vat ? "<b>" + v + "</b>" : v; };
          h += "<tr><th>" + esc(t("sx_case_" + x.vat)) + "</th><td>" + cell(e(x.cons)) + "</td><td>" + cell(e(x.duty)) + "</td></tr>";
        });
        h += "</tbody></table></div>";
        notes.push(t("sx_note_rates"));
        if (L.lti && L.lt === null) notes.push(t("sx_note_noincome", { p: ltvp, m: m }));
        if (!L.lti) notes.push(t("sx_note_btl"));
        if (r.above) notes.push(t("sx_note_above", { m: e(r.mortgage), x: e(L.max) }));
        if (r.htb.eligible) {
          notes.push(t(tax === null ? "sx_note_htb_up" : "sx_note_htb_tax", { h: e(r.htb.amount) }));
          notes.push(t("sx_note_htb_cond"));
        }
      } else notes.push(t("sx_note_nonres"));
      notes.push(t("sx_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Dutch property transfer tax (overdrachtsbelasting)
  // Same rules as the ovbnl engine of the CalcPronto AI tools (rules of 2026): 2 % for a home the buyer lives in, 0 %
  // starter exemption (18 to 34 on the day of the deed, first use, whole home worth at most 555 000 €), 8 % for other
  // homes, 10.4 % for other property, exempt when the sale is subject to VAT; each buyer on his share, rounded to the
  // nearest cent (halves up). Integer cents.
  // Austrian purchase costs (achatat): same rules as the grestat engine (agent-factory/property-purchase-austria), in
  // integer cents. Grunderwerbsteuer 3.5 % half up (BAO § 204), none up to 1,100 euros; land register 1.1 % and 1.2 %,
  // base and fee rounded up to the euro (GGG § 6 Abs. 2); filing fee 61 euros (85 on paper); agent fee and its maximum
  // (ImmMV § 15 and § 12 Abs. 4) plus 20 % VAT. Checked against the Python engine by cp-tests/achatat_test.js.
  var AchatAT = {
    GREST_BP: 350, EXEMPT: 110000, OWN: 11, MORT: 12, ERV: 61, PAPER: 24, LOW: 3633642, VAT: 20,
    MAXP: 100000000, MAXM: 100000000, MAXH: 400,
    rhu: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    cdiv: function (n, d) { return Math.floor((n + d - 1) / d); },
    grest: function (p) { return p <= AchatAT.EXEMPT ? 0 : AchatAT.rhu(p * AchatAT.GREST_BP, 10000); },
    ggg: function (v, pm) { var b = AchatAT.cdiv(v, 100); return [b, AchatAT.cdiv(b * pm, 1000)]; },
    agentMax: function (p) {
      var A = AchatAT;
      return p <= A.LOW ? A.rhu(p * 4, 100) : A.rhu(Math.max(p * 3, A.LOW * 4), 100);
    },
    // o: {price (cents), mort (cents), agentH (hundredths of a percent), paper (bool)}
    compute: function (o) {
      var A = AchatAT, p = o.price, tax = A.grest(p), own = A.ggg(p, A.OWN), mort = o.mort ? A.ggg(o.mort, A.MORT) : [0, 0];
      var filing = A.ERV + (o.paper ? A.PAPER : 0), land = (own[1] + mort[1] + filing) * 100;
      var net = A.rhu(p * o.agentH, 10000), vat = A.rhu(net * A.VAT, 100), mx = A.agentMax(p), mxv = A.rhu(mx * A.VAT, 100);
      var total = tax + land + net + vat;
      return { price: p, mort: o.mort, agentH: o.agentH, paper: !!o.paper, grest: tax, exempt: p <= A.EXEMPT,
               ownBase: own[0], ownFee: own[1] * 100, mortBase: mort[0], mortFee: mort[1] * 100, filing: filing * 100, land: land,
               agentNet: net, agentVat: vat, agentGross: net + vat, agentMax: mx, agentMaxGross: mx + mxv, above: net > mx,
               total: total, eff: A.rhu(total * 1000000, p), grand: p + total, cLow: A.rhu(p, 100), cHigh: A.rhu(p * 3, 100) };
    },
    render: function () {
      var A = AchatAT, out = $("#result"), P = Itp.parse;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = P($("#ka-price").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100000 || pr.c > A.MAXP * 100) { hint("ka_err_price"); return; }
      var mr = P($("#ka-mort").value), mort = 0;
      if (mr.s !== "") {
        if (!isFinite(mr.c) || mr.c < 0 || mr.c > A.MAXM * 100) { hint("ka_err_mort"); return; }
        mort = mr.c;
      }
      var ag = P($("#ka-agent").value), agentH = 300;
      if (ag.s !== "") {
        if (!isFinite(ag.c) || ag.c < 0 || ag.c > A.MAXH) { hint("ka_err_agent"); return; }
        agentH = ag.c;
      }
      var r = A.compute({ price: pr.c, mort: mort, agentH: agentH, paper: $("#ka-filing").value === "paper" });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pct = function (h) { return fmt(h / 10000, 2) + sp + "%"; };
      var rate = function (h) { return fmt(h / 100, h % 100 ? (h % 10 ? 2 : 1) : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var row = function (k, base, rt, amt) { return "<tr><th>" + esc(t(k)) + "</th><td>" + base + "</td><td>" + rt + "</td><td>" + e(amt) + "</td></tr>"; };
      var h = "<div class='big'><span>" + esc(t("ka_big")) + "</span><strong>" + e(r.total) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ka_share", { p: pct(r.eff) })) + "</p>";
      h += "<p class='small'><b>" + esc(t("ka_h_detail")) + "</b></p><div class='table-wrap'><table class='data' id='ka-detail'><thead><tr><th>" + esc(t("ka_col_item")) +
           "</th><th>" + esc(t("ka_col_base")) + "</th><th>" + esc(t("ka_col_rate")) + "</th><th>" + esc(t("ka_col_amount")) + "</th></tr></thead><tbody>";
      h += row("ka_r_grest", e(r.price), rate(r.exempt ? 0 : A.GREST_BP), r.grest);
      h += row("ka_r_own", e(r.ownBase * 100), rate(A.OWN * 10), r.ownFee);
      if (r.mort) h += row("ka_r_mort", e(r.mortBase * 100), rate(A.MORT * 10), r.mortFee);
      h += row("ka_r_filing", "", esc(t("ka_fixed")), r.filing);
      if (r.agentH) { h += row("ka_r_agent", e(r.price), rate(r.agentH), r.agentNet); h += row("ka_r_vat", e(r.agentNet), rate(A.VAT * 100), r.agentVat); }
      h += "</tbody></table></div>";
      h += kv(t("ka_r_total"), e(r.total), "total");
      h += kv(t("ka_r_grand"), e(r.grand));
      h += kv(t("ka_r_max"), e(r.agentMaxGross));
      h += kv(t("ka_r_contract"), e(r.cLow) + " – " + e(r.cHigh));
      var notes = [];
      if (r.exempt) notes.push(t("ka_note_exempt"));
      notes.push(t("ka_note_round", { o: e(r.ownFee), b: e(r.ownBase * 100) }));
      if (r.mort) notes.push(t("ka_note_mort"));
      if (r.agentH && r.above) notes.push(t("ka_note_above", { f: e(r.agentNet), m: e(r.agentMax) }));
      if (!r.agentH) notes.push(t("ka_note_noagent", { m: e(r.agentMax) }));
      notes.push(t("ka_note_25a"), t("ka_note_red"), t("ka_note_family"), t("ka_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };
  // Austrian severance pay (abfertigung): same rules as the abfertigungat engine (agent-factory/severance-austria), in
  // integer cents. Employment begun before 1 January 2003: Abfertigung Alt (AngG § 23): 2, 3, 4, 6, 9, 12 monthly pays
  // after 3, 5, 10, 15, 20, 25 completed years, monthly pay = gross x payments / 12 rounded to the cent; death: half;
  // parent's exit: half, at most 3 monthly pays, after 5 years; resignation at pension age: full after 10 years;
  // resignation, exit without good reason, dismissal for fault: nothing. 3 monthly pays due at the end, the rest from
  // the 4th first-of-the-month (instalments of at least one monthly pay), at pension age equal instalments of at least
  // half a monthly pay from the next first-of-the-month. Wage tax (EStG § 67 Abs. 3): the lower of 6 % and of the
  // monthly wage tax x Abfertigung / monthly gross pay; monthly wage tax entered, or that of SalaryAT for an end in 2026.
  // From 2003: Abfertigung Neu (BMSVG): 1.53 % of the pay and special payments for each month after the first one
  // (estimate), payout after 36 months of contributions and an end that keeps the right, always at pension and death,
  // 6 % tax, written choice within 6 months. Checked against the Python engine by cp-tests/abfertigung_test.js.
  var Abfertigung = {
    TABLE: [[25, 12], [20, 9], [15, 6], [10, 4], [5, 3], [3, 2]], ALT_BEFORE: "2003-01-01", TAX_YEAR: 2026,
    FULL: ["employer_notice", "mutual", "fixed_term", "justified_exit", "unfair_dismissal"],
    NONE: ["resignation", "fault_dismissal", "unjustified_exit"],
    MIN_START: "1950-01-01", MIN_END: "2026-01-01", MAX_END: "2027-12-31", MAXG: 3000000, MAXB: 1000000000, MAXPRIOR: 600,
    rhu: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    ymd: function (iso) { return [+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10)]; },
    dim: function (y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); },
    addMonths: function (iso, n) {
      var A = Abfertigung, p = A.ymd(iso), m = p[1] - 1 + n, y = p[0] + Math.floor(m / 12);
      m = ((m % 12) + 12) % 12 + 1;
      return y + "-" + String(m).padStart(2, "0") + "-" + String(Math.min(p[2], A.dim(y, m))).padStart(2, "0");
    },
    firstNext: function (iso) { return Abfertigung.addMonths(iso.slice(0, 8) + "01", 1); },
    years: function (start, end) {
      var s = Abfertigung.ymd(start), n = Abfertigung.ymd(isoOf(dayNum(end) + 1)), y = n[0] - s[0];
      if (n[1] < s[1] || (n[1] === s[1] && n[2] < s[2])) y -= 1;
      return Math.max(0, y);
    },
    months: function (start, end) {
      var s = Abfertigung.ymd(start), n = Abfertigung.ymd(isoOf(dayNum(end) + 1)), m = (n[0] - s[0]) * 12 + n[1] - s[1];
      if (n[2] < s[2]) m -= 1;
      return Math.max(0, m);
    },
    multiple: function (y) { var T = Abfertigung.TABLE; for (var i = 0; i < T.length; i++) if (y >= T[i][0]) return T[i][1]; return 0; },
    entitlement: function (y, reason) {
      var A = Abfertigung, m = A.multiple(y);
      if (A.NONE.indexOf(reason) >= 0) return [0, "no_claim"];
      if (m === 0) return [0, "under_3_years"];
      if (A.FULL.indexOf(reason) >= 0) return [2 * m, "full"];
      if (reason === "retirement") return y >= 10 ? [2 * m, "full"] : [0, "retirement_under_10_years"];
      if (reason === "death") return [m, "half"];
      if (y < 5) return [0, "parental_under_5_years"];
      return m > 6 ? [6, "half_capped"] : [m, "half"];
    },
    schedule: function (amount, me, half, reason, end) {
      var A = Abfertigung;
      if (amount === 0) return { rule: "none", atEnd: 0, rest: 0, n: 0, first: null, last: null };
      if (reason === "retirement") { var f = A.firstNext(end); return { rule: "retirement", atEnd: 0, rest: amount, n: half, first: f, last: A.addMonths(f, half - 1) }; }
      var atEnd = Math.min(amount, 3 * me), rest = amount - atEnd;
      if (rest === 0) return { rule: "at_end", atEnd: atEnd, rest: 0, n: 0, first: null, last: null };
      var n = Math.floor((rest + me - 1) / me), first = A.addMonths(A.firstNext(end), 3);
      return { rule: "standard", atEnd: atEnd, rest: rest, n: n, first: first, last: A.addMonths(first, n - 1) };
    },
    // o: {start, end (ISO), gross (cents), payments (12 or 14), reason, wt (cents or null), balance (cents or null),
    //     prior (months), state ("other" or "vienna")}
    compute: function (o) {
      var A = Abfertigung, sys = o.start < A.ALT_BEFORE ? "alt" : "neu", y = A.years(o.start, o.end), mo = A.months(o.start, o.end);
      var me = A.rhu(o.gross * o.payments, 12), r = { system: sys, years: y, months: mo, me: me };
      if (sys === "alt") {
        var e = A.entitlement(y, o.reason), amount = A.rhu(me * e[0], 2), wt = o.wt, src = wt === null ? null : "entered";
        if (wt === null && +o.end.slice(0, 4) === A.TAX_YEAR) {
          wt = SalaryAT.core({ gross: o.gross, payments: o.payments, state: o.state, u18: 0, o18: 0, share: "none", sole: false }).tax;
          src = "computed";
        }
        var tax = { method: "none", six: 0, mult: null, tax: 0 };
        if (amount && o.reason === "death") tax.method = "not_computed";
        else if (amount) {
          var six = A.rhu(amount * 6, 100);
          if (wt === null) tax = { method: "six_percent_only", six: six, mult: null, tax: six };
          else {
            var mult = A.rhu(wt * amount, o.gross);
            tax = mult < six ? { method: "multiplier", six: six, mult: mult, tax: mult } : { method: "six_percent", six: six, mult: mult, tax: six };
          }
        }
        r.half = e[0]; r.status = e[1]; r.multiple = A.multiple(y); r.amount = amount; r.sched = A.schedule(amount, me, e[0], o.reason, o.end);
        r.wt = wt; r.wtSource = amount && o.reason !== "death" ? src : null; r.tax = tax; r.net = amount - tax.tax;
      } else {
        var cm = Math.max(0, mo - 1), est = A.rhu(o.gross * o.payments * cm * 153, 120000), cap = o.balance === null ? est : o.balance;
        var tot = cm + o.prior, st = o.reason === "retirement" ? "pension" : o.reason === "death" ? "death" : A.NONE.indexOf(o.reason) >= 0 ? "no_claim" : tot >= 36 ? "yes" : "under_3_years";
        var ok = st === "yes" || st === "pension" || st === "death", ptax = ok && st !== "death" ? A.rhu(cap * 6, 100) : 0;
        r.contrib = cm; r.total = tot; r.estimate = est; r.capital = cap; r.balanceEntered = o.balance !== null; r.status = st; r.payable = ok;
        r.payoutTax = ptax; r.payoutNet = ok ? cap - ptax : 0; r.deadline = A.addMonths(o.end, 6);
      }
      return r;
    },
    render: function () {
      var A = Abfertigung, out = $("#result"), P = Itp.parse;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var start = $("#ab-start").value, end = $("#ab-end").value, isNeu = /^\d{4}-\d{2}-\d{2}$/.test(start) && start >= A.ALT_BEFORE;
      $("#ab-alt-box").hidden = isNeu; $("#ab-neu-box").hidden = !isNeu;
      var g = P($("#ab-gross").value);
      if (g.s === "" || start === "" || end === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!(isFinite(dayNum(start)) && isFinite(dayNum(end)) && start >= A.MIN_START && end >= A.MIN_END && end <= A.MAX_END && start <= end)) { hint("ab_err_dates"); return; }
      if (!(isFinite(g.c) && g.c > 0 && g.c <= A.MAXG)) { hint("ab_err_gross"); return; }
      var o = { start: start, end: end, gross: g.c, payments: $("#ab-payments").value === "12" ? 12 : 14, reason: $("#ab-reason").value,
                wt: null, balance: null, prior: 0, state: $("#ab-state").value === "vienna" ? "vienna" : "other" };
      if (!isNeu) {
        var w = P($("#ab-wt").value);
        if (w.s !== "") { if (!(isFinite(w.c) && w.c >= 0 && w.c <= g.c)) { hint("ab_err_wt"); return; } o.wt = w.c; }
      } else {
        var b = P($("#ab-balance").value), pr = $("#ab-prior").value.trim();
        if (b.s !== "") { if (!(isFinite(b.c) && b.c >= 0 && b.c <= A.MAXB)) { hint("ab_err_balance"); return; } o.balance = b.c; }
        if (pr !== "") { if (!/^\d+$/.test(pr) || +pr > A.MAXPRIOR) { hint("ab_err_prior"); return; } o.prior = +pr; }
      }
      var r = A.compute(o), e = function (c) { return money(c / 100, "EUR"); }, day = function (iso) { return longDate(dayNum(iso)); };
      var num = function (x, d) { return fmt(x, d); };
      var kv = function (k, key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "' data-k='" + k + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "", notes = [];
      if (r.system === "alt") {
        var due = r.half / 2, dueTxt = num(due, due % 1 ? 1 : 0);
        h += "<div class='big'><span>" + esc(t("ab_big_alt")) + "</span><strong>" + e(r.amount) + "</strong></div>";
        h += "<p class='small' id='ab-sub'>" + esc(r.amount ? t("ab_sub_alt", { m: dueTxt, p: e(r.me), y: r.years }) : t("ab_sub_alt0", { y: r.years })) + "</p>";
        h += kv("years", t("ab_r_years"), String(r.years)) + kv("me", t("ab_r_me"), e(r.me)) + kv("due", t("ab_r_due"), dueTxt);
        h += kv("gross", t("ab_r_gross"), e(r.amount));
        if (r.amount) {
          h += kv("atend", t("ab_r_at_end"), e(r.sched.atEnd));
          if (r.sched.rest) h += kv("rest", t("ab_r_rest"), e(r.sched.rest));
          if (r.wt !== null && r.tax.method !== "not_computed") h += kv("wt", t("ab_r_wt"), e(r.wt));
          h += kv("tax", t("ab_r_tax_" + r.tax.method), e(r.tax.tax));
          h += kv("net", t("ab_r_net"), e(r.net), "total");
          if (r.tax.tax) h += chart([{ l: t("ch_net"), v: r.net }, { l: t("ch_tax"), v: r.tax.tax }]);
        }
        notes.push(t("ab_note_alt"));
        if (r.status === "full") notes.push(t("ab_note_full", { m: r.multiple, y: r.years }));
        else if (r.status === "half") notes.push(t(o.reason === "death" ? "ab_note_half_death" : "ab_note_half_parental"));
        else notes.push(t("ab_note_" + r.status));
        var s = r.sched;
        if (s.rule === "standard") notes.push(t("ab_note_sched", { a: e(s.atEnd), r: e(s.rest), n: s.n, f: day(s.first), l: day(s.last) }));
        if (s.rule === "retirement") notes.push(t("ab_note_sched_ret", { n: s.n, f: day(s.first), l: day(s.last) }));
        var x = num(Math.round(r.amount * 10000 / o.gross) / 10000, 4);
        if (r.tax.method === "multiplier") notes.push(t("ab_note_tax_multiplier", { w: e(r.wt), x: x, t: e(r.tax.tax), s: e(r.tax.six) }));
        else if (r.tax.method === "six_percent") notes.push(t("ab_note_tax_six_percent", { w: e(r.wt), x: x, t: e(r.tax.tax), m: e(r.tax.mult) }));
        else if (r.tax.method === "six_percent_only") notes.push(t("ab_note_tax_six_percent_only"));
        else if (r.tax.method === "not_computed") notes.push(t("ab_note_tax_not_computed"));
        if (r.wtSource === "computed") notes.push(t("ab_note_wt_computed", { w: e(r.wt) }));
      } else {
        h += "<div class='big'><span>" + esc(t("ab_big_neu")) + "</span><strong>" + e(r.capital) + "</strong></div>";
        h += "<p class='small' id='ab-sub'>" + esc(t("ab_sub_neu", { n: r.contrib })) + "</p>";
        h += kv("months", t("ab_r_months"), String(r.months)) + kv("contrib", t("ab_r_contrib"), String(r.total));
        h += kv("estimate", t("ab_r_estimate"), e(r.estimate)) + kv("capital", t("ab_r_capital"), e(r.capital));
        h += kv("payout", t("ab_r_payout"), esc(t(r.payable ? "ab_yes" : "ab_no")));
        if (r.payable && r.status !== "death") {
          h += kv("ptax", t("ab_r_payout_tax"), e(r.payoutTax)) + kv("pnet", t("ab_r_payout_net"), e(r.payoutNet), "total");
          h += kv("deadline", t("ab_r_deadline"), esc(day(r.deadline)));
          if (r.payoutTax) h += chart([{ l: t("ch_net"), v: r.payoutNet }, { l: t("ch_tax"), v: r.payoutTax }]);
        }
        notes.push(t("ab_note_neu"));
        notes.push(r.status === "under_3_years" ? t("ab_note_neu_under_3_years", { n: r.total }) : t("ab_note_neu_" + r.status));
        if (!r.balanceEntered) notes.push(t("ab_note_neu_estimate"));
        if (r.payable && r.status !== "death") notes.push(t("ab_note_neu_choice", { d: day(r.deadline) }));
      }
      notes.push(t("ab_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };
  // German tax on a severance payment (abfindung): same rules as the abfindungde engine (agent-factory/severance-germany),
  // in integer cents and euros. Tariff of § 32a EStG 2026 (taxable income and tax rounded down to the euro); joint
  // assessment: twice the tariff on half the income; Fünftelregelung (§ 34 Abs. 1 EStG): tax(rest) + 5 x (tax(rest +
  // severance / 5) - tax(rest)), or 5 x tax(taxable income / 5) when the rest is negative; solidarity surcharge 5.5 %,
  // nothing up to 20,350 euros of income tax (40,700 joint), at most 11.9 % of the excess, fractions of a cent dropped;
  // church tax 8 or 9 % of the income tax; statutory severance of § 1a KSchG: half a monthly pay per year, more than 6
  // months = one more year, half up to the cent. Checked against the Python engine by cp-tests/abfindung_test.js.
  var Abfindung = {
    GFB: 12348, Z2: 17799, Z3: 69878, Z4: 277825, SOLZ: { single: 20350, joint: 40700 },
    MAXS: 1000000000, MAXI: 1000000000, MAXM: 100000000, MAXY: 60,
    idiv: function (n, d) { var q = Math.floor(n / d); if (q * d > n) q -= 1; else if ((q + 1) * d <= n) q += 1; return q; },
    tariff: function (x) {
      var A = Abfindung, d;
      if (x <= A.GFB) return 0;
      if (x <= A.Z2) { d = x - A.GFB; return A.idiv((91451 * d + 1400000000) * d, 1e10); }
      if (x <= A.Z3) { d = x - A.Z2; return A.idiv((17310 * d + 2397000000) * d + 10348700000000, 1e10); }
      if (x <= A.Z4) return A.idiv(42 * x - 1113563, 100);
      return A.idiv(45 * x - 1947038, 100);
    },
    est: function (x, filing) { var A = Abfindung; if (x <= 0) return 0; return filing === "joint" ? 2 * A.tariff(A.idiv(x, 2)) : A.tariff(x); },
    linearFrom: function (filing) { return (Abfindung.Z3 + 1) * (filing === "joint" ? 2 : 1); },
    fuenftel: function (rest, extra, filing) {
      var A = Abfindung, total = rest + extra, tax = function (x) { return A.est(x, filing); };
      if (total <= 0) return { kase: "no_taxable_income", remaining: A.idiv(rest, 100), fifthIncome: 0, baseTax: 0, fifthTax: 0, est: 0 };
      if (rest < 0) {
        var fi = A.idiv(total, 500), ft = tax(fi);
        return { kase: "negative_remaining_income", remaining: A.idiv(rest, 100), fifthIncome: fi, baseTax: 0, fifthTax: ft, est: 5 * ft };
      }
      var b = tax(A.idiv(rest, 100)), fi2 = A.idiv(5 * rest + extra, 500), ft2 = tax(fi2);
      return { kase: "standard", remaining: A.idiv(rest, 100), fifthIncome: fi2, baseTax: b, fifthTax: ft2, est: b + 5 * (ft2 - b) };
    },
    soli: function (est, filing) {
      var A = Abfindung, l = A.SOLZ[filing];
      return est <= l ? 0 : Math.min(A.idiv(est * 55, 10), A.idiv((est - l) * 119, 10));
    },
    taxes: function (est, filing, rate) { var s = Abfindung.soli(est, filing), k = est * rate; return { est: est * 100, soli: s, church: k, total: est * 100 + s + k }; },
    statutory: function (monthly, years, months) { var y = years + (months > 6 ? 1 : 0); return { years: y, amount: Math.floor((monthly * y + 1) / 2) }; },
    // o: {severance (cents), other (cents, may be negative), filing ("single" or "joint"), rate (0, 8 or 9)}
    compute: function (o) {
      var A = Abfindung, f = A.fuenftel(o.other, o.severance, o.filing);
      var base = A.taxes(A.est(A.idiv(o.other, 100), o.filing), o.filing, o.rate);
      var reg = A.taxes(A.est(A.idiv(o.other + o.severance, 100), o.filing), o.filing, o.rate);
      var fifth = A.taxes(f.est, o.filing, o.rate), x5 = fifth.total - base.total, xn = reg.total - base.total;
      return { f: f, base: base, regular: reg, fifth: fifth, zve0: A.idiv(o.other, 100), zve1: A.idiv(o.other + o.severance, 100),
               extraFifth: x5, extraRegular: xn, saving: xn - x5, net: o.severance - x5,
               rate10: A.idiv(x5 * 2000 + o.severance, 2 * o.severance) };   // tax / severance in tenths of a percent, half up
    },
    render: function () {
      var A = Abfindung, out = $("#result"), P = Itp.parse;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var signed = function (raw) {
        var s = String(raw || "").trim(), neg = /^[-−–]/.test(s), p = P(neg ? s.replace(/^[-−–]\s*/, "") : s);
        if (neg && p.s !== "") p.c = -p.c;
        return p;
      };
      var am = P($("#fu-amount").value), inc = signed($("#fu-income").value), mo = P($("#fu-monthly").value);
      var ys = $("#fu-years").value.trim(), ms = $("#fu-months").value.trim();
      if (inc.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!(isFinite(inc.c) && Math.abs(inc.c) <= A.MAXI)) { hint("fu_err_income"); return; }
      var stat = null, monthly = null;
      if (mo.s !== "" && ys !== "") {
        if (!(isFinite(mo.c) && mo.c >= 1 && mo.c <= A.MAXM) || !/^\d+$/.test(ys) || +ys > A.MAXY || !(ms === "" || (/^\d+$/.test(ms) && +ms <= 11))) { hint("fu_err_kschg"); return; }
        monthly = mo.c; stat = A.statutory(mo.c, +ys, ms === "" ? 0 : +ms);
      }
      var sev;
      if (am.s === "") {
        if (!stat || stat.amount < 1) { hint("fu_err_zero"); return; }
        sev = stat.amount;
      } else {
        if (!(isFinite(am.c) && am.c >= 1 && am.c <= A.MAXS)) { hint("fu_err_amount"); return; }
        sev = am.c;
      }
      var filing = $("#fu-filing").value === "joint" ? "joint" : "single", rate = { "8": 8, "9": 9 }[$("#fu-church").value] || 0;
      var r = A.compute({ severance: sev, other: inc.c, filing: filing, rate: rate }), f = r.f;
      var e = function (c) { return money(c / 100, "EUR"); }, eu = function (x) { return money(x, "EUR"); };
      var pc = fmt(r.rate10 / 10, 1) + (CP.lang === "en" ? "%" : " %");
      var kv = function (k, key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "' data-k='" + k + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("fu_big")) + "</span><strong>" + e(r.net) + "</strong></div>";
      h += "<p class='small' id='fu-sub'>" + esc(r.saving > 0 ? t("fu_sub", { t: e(r.extraFifth), a: e(sev), p: pc, s: e(r.saving) }) : t("fu_sub0", { t: e(r.extraFifth), a: e(sev), p: pc })) + "</p>";
      if (stat) h += kv("kschg", t("fu_r_kschg"), e(stat.amount));
      h += kv("sev", t("fu_r_sev"), e(sev)) + kv("zve0", t("fu_r_zve0"), eu(r.zve0)) + kv("zve1", t("fu_r_zve1"), eu(r.zve1));
      h += kv("est0", t("fu_r_est0"), e(r.base.est)) + kv("est5", t("fu_r_est5"), e(r.fifth.est)) + kv("estn", t("fu_r_estn"), e(r.regular.est));
      h += kv("soli", t("fu_r_soli"), e(r.fifth.soli - r.base.soli));
      if (rate) h += kv("church", t("fu_r_church"), e(r.fifth.church - r.base.church));
      h += kv("tax5", t("fu_r_tax5"), e(r.extraFifth)) + kv("taxn", t("fu_r_taxn"), e(r.extraRegular)) + kv("save", t("fu_r_save"), e(r.saving));
      h += kv("net", t("fu_r_net"), e(r.net), "total");
      if (r.extraFifth > 0) h += chart([{ l: t("ch_net"), v: r.net }, { l: t("ch_tax"), v: r.extraFifth }]);
      var notes = [];
      if (f.kase === "standard") notes.push(t("fu_note_rule", { v: eu(f.remaining), b: eu(f.baseTax), f: eu(f.fifthIncome), s: eu(f.fifthTax), e: eu(f.est) }));
      else if (f.kase === "negative_remaining_income") notes.push(t("fu_note_neg", { f: eu(f.fifthIncome), s: eu(f.fifthTax), e: eu(f.est) }));
      else notes.push(t("fu_note_none"));
      if (r.saving < 0) notes.push(t("fu_note_worse", { d: e(-r.saving) }));
      if (f.kase === "standard" && f.remaining >= A.linearFrom(filing)) notes.push(t("fu_note_linear", { l: eu(A.linearFrom(filing)) }));
      if (r.fifth.soli > 0 && r.base.soli === 0) notes.push(t("fu_note_soli", { l: eu(A.SOLZ[filing]) }));
      notes.push(t("fu_note_wht")); notes.push(t("fu_note_cond"));
      if (stat) notes.push(t("fu_note_kschg", { m: e(monthly), y: stat.years, a: e(stat.amount) }));
      notes.push(t("fu_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };
  // Year of the notarial deed: 2026 (8 %, starter limit 555 000 EUR) or 2027 (7 %, Belastingplan 2027, Staatsblad 2026,
  // 484; starter limit 615 000 EUR, Staatscourant 2025, 40375). Same rules as the ovbnl engine.
  var AchatNL = {
    Y: { 2026: { other: 800, limit: 555000 }, 2027: { other: 700, limit: 615000 } }, DEF: 2027,
    rates: function (y) { return { starter: 0, own_home: 200, other_home: AchatNL.Y[y].other, non_residential: 1040, vat_exempt: 0 }; },   // basis points
    MIN_AGE: 18, MAX_AGE: 34, MAXP: 100000000,
    rhu: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    reasons: function (v, age, used, y) {
      var r = [];
      if (age === null) r.push("age_unknown"); else if (age < AchatNL.MIN_AGE) r.push("under_18"); else if (age > AchatNL.MAX_AGE) r.push("age_35_or_more");
      if (used) r.push("used_before");
      if (v > AchatNL.Y[y || AchatNL.DEF].limit * 100) r.push("value_above_limit");
      return r;
    },
    // o: {value (cents), type: home | non_residential, vat (bool), year (2026 | 2027, default 2027), buyers: [{share (bp), main (bool), age (int|null), used (bool)}]}
    compute: function (o) {
      var A = AchatNL, rest = o.value, out = [], total = 0, y = o.year || A.DEF, R = A.rates(y);
      o.buyers.forEach(function (b, i) {
        var base = i === o.buyers.length - 1 ? rest : A.rhu(o.value * b.share, 10000), sit, rs = [];
        rest -= base;
        if (o.vat) sit = "vat_exempt";
        else if (o.type === "non_residential") sit = "non_residential";
        else if (!b.main) sit = "other_home";
        else { rs = A.reasons(o.value, b.age, b.used, y); sit = rs.length ? "own_home" : "starter"; }
        var tax = A.rhu(base * R[sit], 10000);
        out.push({ share: b.share, base: base, sit: sit, bp: R[sit], tax: tax, reasons: rs, saved: sit === "starter" ? A.rhu(base * R.own_home, 10000) : null });
        total += tax;
      });
      return { value: o.value, year: y, buyers: out, total: total, eff: o.value ? A.rhu(total * 1000000, o.value) : 0 };
    },
    compare: function (v, y) {
      var R = AchatNL.rates(y || AchatNL.DEF);
      return ["starter", "own_home", "other_home", "non_residential"].map(function (s) { return { sit: s, bp: R[s], tax: AchatNL.rhu(v * R[s], 10000) }; });
    },
    age: function (raw) {
      var s = String(raw || "").trim();
      if (s === "") return null;
      return /^\d{1,3}$/.test(s) && +s <= 120 ? +s : NaN;
    },
    render: function () {
      var A = AchatNL, out = $("#result"), P = Itp.parse, two = $("#ob-buyers").value === "2";
      var co = $("#ob-co");
      if (co) co.hidden = !two;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = P($("#ob-price").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100 || pr.c > A.MAXP * 100) { hint("ob_err_price"); return; }
      var a1 = A.age($("#ob-age").value);
      if (a1 !== null && isNaN(a1)) { hint("ob_err_age"); return; }
      var b1 = { share: 10000, main: $("#ob-use").value === "main", age: a1, used: $("#ob-used").value === "yes" }, buyers = [b1];
      if (two) {
        var sh = P($("#ob-share2").value), a2 = A.age($("#ob-age2").value);
        if (sh.s === "" || !isFinite(sh.c) || sh.c <= 0 || sh.c >= 10000) { hint("ob_err_share"); return; }
        if (a2 !== null && isNaN(a2)) { hint("ob_err_age"); return; }
        b1.share = 10000 - sh.c;
        buyers.push({ share: sh.c, main: $("#ob-use2").value === "main", age: a2, used: $("#ob-used2").value === "yes" });
      }
      var type = $("#ob-type").value, vat = $("#ob-vat").value === "yes", ys = $("#ob-year"), y = ys && A.Y[ys.value] ? +ys.value : A.DEF, lim = A.Y[y].limit;
      var r = A.compute({ value: pr.c, type: type, vat: vat, year: y, buyers: buyers });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var L = e(lim * 100).replace(/[.,]00(?=\D|$)/, "");
      var pct = function (h) { return fmt(h / 10000, 2) + sp + "%"; }, rate = function (bp) { return fmt(bp / 100, bp % 100 ? 1 : 0) + sp + "%"; };
      var share = function (bp) { return fmt(bp / 100, bp % 100 ? 2 : 0) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var head = function (k) { return "<p class='small'><b>" + esc(t(k)) + "</b></p>"; };
      var h = "<div class='big'><span>" + esc(t("ob_big")) + "</span><strong>" + e(r.total) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ob_share", { p: pct(r.eff) })) + "</p>";
      h += head("ob_h_buyers") + "<div class='table-wrap'><table class='data' id='ob-buyers-table'><thead><tr><th>" + esc(t("ob_col_buyer")) + "</th><th>" + esc(t("ob_col_part")) +
           "</th><th>" + esc(t("ob_col_sit")) + "</th><th>" + esc(t("ob_col_rate")) + "</th><th>" + esc(t("ob_col_tax")) + "</th></tr></thead><tbody>";
      r.buyers.forEach(function (b, i) {
        h += "<tr><th>" + esc(t("ob_buyer_" + (i + 1))) + (two ? " (" + share(b.share) + ")" : "") + "</th><td>" + e(b.base) + "</td><td>" + esc(t("ob_sit_" + b.sit)) + "</td><td>" + rate(b.bp) + "</td><td>" + e(b.tax) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var sep = CP.lang === "fr" ? " ; " : "; ";
      r.buyers.forEach(function (b, i) {
        if (b.reasons.length) h += "<p class='small ob-why'>" + esc(t("ob_no_starter", { b: t("ob_buyer_" + (i + 1)) }) + " " + b.reasons.map(function (x) { return t("ob_reason_" + x, { l: L, y: y }); }).join(sep)) + ".</p>";
      });
      var saved = r.buyers.reduce(function (s, b) { return s + (b.saved || 0); }, 0);
      if (saved) h += kv(t("ob_r_saved"), e(saved));
      h += kv(t("ob_r_all"), e(r.value + r.total), "total");
      h += head("ob_h_cases") + "<div class='table-wrap'><table class='data' id='ob-cases'><thead><tr><th>" + esc(t("ob_col_sit")) + "</th><th>" + esc(t("ob_col_rate")) +
           "</th><th>" + esc(t("ob_col_tax")) + "</th></tr></thead><tbody>";
      A.compare(r.value, y).forEach(function (x) { h += "<tr><th>" + esc(t("ob_sit_" + x.sit)) + "</th><td>" + rate(x.bp) + "</td><td>" + e(x.tax) + "</td></tr>"; });
      h += "</tbody></table></div>";
      var notes = [], sits = r.buyers.map(function (b) { return b.sit; });
      if (vat) notes.push(t("ob_note_vat"));
      if (type === "non_residential") notes.push(t("ob_note_nonres"));
      if (sits.indexOf("starter") >= 0) notes.push(t("ob_note_starter", { l: L, y: y }));
      if (type === "home" && !vat && buyers.some(function (b) { return b.main; }) && r.value > lim * 100) notes.push(t("ob_note_above", { d: e(r.value - lim * 100), l: L, y: y }));
      if (sits.indexOf("other_home") >= 0) notes.push(t("ob_note_other_" + y));
      if (two) notes.push(t("ob_note_two", { l: L }));
      notes.push(t("ob_note_scope", { y: y }));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Canadian home purchase (land transfer tax, down payment, CMHC)
  // Same rules as the homebuyca engine of the CalcPronto AI tools (rules read on 13 December 2026): land transfer tax
  // bracket by bracket in Ontario (and Toronto's municipal tax, rates as of April 1, 2026), British Columbia and Quebec
  // (and Montreal), each bracket rounded to the nearest cent (halves up); Ontario refund up to 4 000 $, Toronto rebate
  // up to 4 475 $, BC first time home buyers' and newly built home exemptions (the larger one); minimum down payment
  // (rounded up to the cent), CMHC premium below 20 % down (2.80 / 3.10 / 4.00 %) and the provincial sales tax on it
  // (Ontario 8 %, Quebec 9 %, 9.975 % in 2027). Integer cents.
  var AchatCA = {
    ON: [[55000, 50], [250000, 100], [400000, 150], [2000000, 200], [null, 250]],
    TOR: [[55000, 50], [250000, 100], [400000, 150], [2000000, 200], [3000000, 250], [4000000, 440], [5000000, 545], [10000000, 650], [20000000, 755], [null, 860]],
    BC: [[200000, 100], [2000000, 200], [3000000, 300], [null, 500]],
    QC: { 2026: [[62900, 50], [315000, 100], [null, 150]], 2027: [[64400, 50], [322600, 100], [null, 150]] },
    MTL_UP: [[552300, 150], [1104700, 200], [2136500, 250], [3113000, 350], [null, 400]],
    CITIES: { ON: ["toronto", "other"], BC: ["other"], QC: ["montreal", "other"] },
    PREMIUM: [[85, 280], [90, 310], [95, 400]],
    PTAX: { ON: { 2026: 8000, 2027: 8000 }, QC: { 2026: 9000, 2027: 9975 }, BC: { 2026: 0, 2027: 0 } },   // per 100 000
    MAXP: 100000000,
    rhu: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    ceil: function (n, d) { return Math.floor((n + d - 1) / d); },
    scales: function (prov, city, year) {
      var A = AchatCA;
      if (prov === "ON") return city === "toronto" ? [["provincial", A.ON], ["municipal", A.TOR]] : [["provincial", A.ON]];
      if (prov === "BC") return [["provincial", A.BC]];
      return [["provincial", city === "montreal" ? A.QC[year].slice(0, 2).concat(A.MTL_UP) : A.QC[year]]];
    },
    brackets: function (p, br) {
      var lines = [], low = 0, sum = 0;
      for (var i = 0; i < br.length; i++) {
        var up = br[i][0], hi = up === null ? p : Math.min(p, up * 100);
        if (hi > low) {
          var part = hi - low, tax = AchatCA.rhu(part * br[i][1], 10000);
          lines.push({ from: low, to: up === null ? null : up * 100, bp: br[i][1], part: part, tax: tax });
          sum += tax;
        }
        if (up === null || p <= up * 100) break;
        low = up * 100;
      }
      return { lines: lines, tax: sum };
    },
    bcFirst: function (p, tax) {
      if (p <= 50000000) return tax;
      if (p <= 83500000) return Math.min(tax, 800000);
      if (p < 86000000) return AchatCA.rhu(800000 * (86000000 - p), 2500000);
      return 0;
    },
    bcNew: function (p, tax) {
      if (p <= 110000000) return tax;
      if (p < 115000000) return AchatCA.rhu(tax * (115000000 - p), 5000000);
      return 0;
    },
    minDown: function (p) {
      if (p <= 50000000) return AchatCA.ceil(p * 5, 100);
      if (p < 150000000) return 2500000 + AchatCA.ceil((p - 50000000) * 10, 100);
      return AchatCA.ceil(p * 20, 100);
    },
    insurance: function (p, down, prov, year) {
      var A = AchatCA, loan = p - down, min = A.minDown(p);
      var o = { min: min, down: down, loan: loan, bp: 0, premium: 0, ptr: A.PTAX[prov][year], ptax: 0, mortgage: loan, status: "" };
      if (down < min) { o.status = "below_minimum"; return o; }
      if (down * 5 >= p) { o.status = "not_required"; return o; }
      for (var i = 0; i < A.PREMIUM.length; i++) if (loan * 100 <= p * A.PREMIUM[i][0]) { o.bp = A.PREMIUM[i][1]; break; }
      o.status = "required"; o.premium = A.rhu(loan * o.bp, 10000); o.ptax = A.rhu(o.premium * o.ptr, 100000); o.mortgage = loan + o.premium;
      return o;
    },
    // o: {price (cents), prov: ON | BC | QC, city: toronto | montreal | other, year: 2026 | 2027, ft, nb (bool), down (cents or null)}
    compute: function (o) {
      var A = AchatCA, parts = A.scales(o.prov, o.city, o.year).map(function (s) {
        var b = A.brackets(o.price, s[1]);
        return { level: s[0], lines: b.lines, tax: b.tax, relief: 0, kind: null };
      });
      var pr = parts[0];
      if (o.prov === "ON") {
        if (o.ft) {
          pr.relief = Math.min(pr.tax, 400000); pr.kind = "first_time";
          if (o.city === "toronto") { parts[1].relief = Math.min(parts[1].tax, 447500); parts[1].kind = "first_time"; }
        }
      } else if (o.prov === "BC") {
        var ft = o.ft ? A.bcFirst(o.price, pr.tax) : 0, nb = o.nb ? A.bcNew(o.price, pr.tax) : 0;
        if (ft || nb) { if (nb > ft) { pr.relief = nb; pr.kind = "newly_built"; } else { pr.relief = ft; pr.kind = "first_time"; } }
      }
      var gross = 0, relief = 0;
      parts.forEach(function (x) { gross += x.tax; relief += x.relief; });
      var ins = A.insurance(o.price, o.down === null ? A.minDown(o.price) : o.down, o.prov, o.year);
      return { price: o.price, parts: parts, gross: gross, relief: relief, net: gross - relief, ins: ins, cash: ins.down + gross - relief + ins.ptax };
    },
    parse: function (raw) { return Itp.parse(String(raw || "").replace(/CA\$|C\$|CAD|\$/gi, "")); },
    render: function () {
      var A = AchatCA, out = $("#result"), prov = $("#hc-prov").value, sel = $("#hc-city"), allowed = A.CITIES[prov];
      [].forEach.call(sel.options, function (op) { var ok = allowed.indexOf(op.value) >= 0; op.disabled = !ok; op.hidden = !ok; });
      if (allowed.indexOf(sel.value) < 0) sel.value = "other";
      var nw = $("#hc-new-wrap");
      if (nw) nw.hidden = prov !== "BC";
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var pr = A.parse($("#hc-price").value);
      if (pr.s === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (!isFinite(pr.c) || pr.c < 100 || pr.c > A.MAXP * 100) { hint("hc_err_price"); return; }
      var dw = A.parse($("#hc-down").value), down = null;
      if (dw.s !== "") {
        if (!isFinite(dw.c) || dw.c < 0 || dw.c > pr.c) { hint("hc_err_down"); return; }
        down = dw.c;
      }
      var city = sel.value, year = +$("#hc-year").value, ft = $("#hc-ftb").value === "yes", nb = prov === "BC" && $("#hc-new").value === "yes";
      var r = A.compute({ price: pr.c, prov: prov, city: city, year: year, ft: ft, nb: nb, down: down }), ins = r.ins;
      var e = function (c) { return money(c / 100, "CAD"); }, sp = CP.lang === "en" ? "" : " ";
      var e0 = function (c) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "CAD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(c / 100); };
      var rate = function (bp) { return fmt(bp / 100, bp % 100 === 0 ? 0 : bp % 10 === 0 ? 1 : 2) + sp + "%"; };
      var ptr = function (x) { return fmt(x / 1000, x % 1000 === 0 ? 0 : 3) + sp + "%"; };
      var share = function (n) { return fmt(A.rhu(n * 10000, r.price) / 100, 2) + sp + "%"; };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var head = function (s) { return "<p class='small'><b>" + esc(s) + "</b></p>"; };
      var h = "<div class='big'><span>" + esc(t("hc_big")) + "</span><strong>" + e(r.net) + "</strong></div>";
      h += "<p class='small'>" + esc(t("hc_share", { p: share(r.net) })) + "</p>";
      h += head(t("hc_h_brackets"));
      r.parts.forEach(function (part, i) {
        var name = part.level === "municipal" ? "hc_tax_toronto" : prov === "QC" && city === "montreal" ? "hc_tax_montreal" : "hc_tax_" + prov;
        h += "<p class='small'>" + esc(t(name)) + "</p><div class='table-wrap'><table class='data' id='hc-br-" + i + "'><thead><tr><th>" + esc(t("hc_col_bracket")) + "</th><th>" + esc(t("hc_col_rate")) +
             "</th><th>" + esc(t("hc_col_tax")) + "</th></tr></thead><tbody>";
        part.lines.forEach(function (x) {
          var label = x.from === 0 ? t("hc_upto", { b: e0(x.to) }) : x.to === null ? t("hc_above", { a: e0(x.from) }) : t("hc_from_to", { a: e0(x.from), b: e0(x.to) });
          h += "<tr><th>" + esc(label) + "</th><td>" + rate(x.bp) + "</td><td>" + e(x.tax) + "</td></tr>";
        });
        h += "<tr><th>" + esc(t("hc_sub")) + "</th><td></td><td>" + e(part.tax) + "</td></tr></tbody></table></div>";
      });
      if (r.relief) {
        var kind = r.parts.some(function (x) { return x.kind === "newly_built"; }) ? "newly_built" : "first_time";
        h += kv(t("hc_r_gross"), e(r.gross)) + kv(t("hc_r_relief_" + kind), "−" + e(r.relief));
      }
      h += kv(t("hc_r_net"), e(r.net), "total");
      h += head(t("hc_h_down"));
      h += kv(t("hc_r_min"), e(ins.min)) + kv(t("hc_r_down", { p: share(ins.down) }), e(ins.down));
      if (ins.status === "below_minimum") h += "<p class='small hc-warn'>" + esc(t("hc_below_min", { m: e(ins.min) })) + "</p>";
      else if (ins.status === "not_required") h += "<p class='small'>" + esc(t(r.price >= 150000000 ? "hc_cap" : "hc_ins_not_required")) + "</p>";
      else {
        h += kv(t("hc_r_loan"), e(ins.loan)) + kv(t("hc_r_prem", { r: rate(ins.bp) }), e(ins.premium));
        if (ins.ptax) h += kv(t("hc_r_pst", { r: ptr(ins.ptr) }), e(ins.ptax));
        h += kv(t("hc_r_mortgage"), e(ins.mortgage));
      }
      h += kv(t("hc_r_cash"), e(r.cash), "total");
      var notes = [];
      if (prov === "ON") {
        notes.push(t("hc_note_on"));
        if (ft) notes.push(t("hc_note_on_ftb"));
        if (city === "toronto") { notes.push(t("hc_note_toronto")); if (ft) notes.push(t("hc_note_toronto_ftb")); }
      } else if (prov === "BC") {
        if (r.price > 300000000) notes.push(t("hc_note_bc_further"));
        if (ft) notes.push(t("hc_note_bc_ftb"));
        if (nb) notes.push(t("hc_note_bc_new"));
        if (ft && nb) notes.push(t("hc_note_bc_both"));
      } else {
        notes.push(t("hc_note_qc", { y: String(year) }));
        if (city === "other" && r.price > 50000000) notes.push(t("hc_note_qc_other"));
        if (ft) notes.push(t("hc_note_qc_ftb"));
      }
      if (ins.status === "required") notes.push(t("hc_note_ins"));
      notes.push(t("hc_note_scope"));
      notes.forEach(function (x) { h += "<p class='small hc-note'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ German inheritance and gift tax (Erbschaftsteuer)
  // Same rules as the erbstde engine of the CalcPronto AI tools (ErbStG, rules in force on 16 December 2026): tax class
  // (§ 15), personal allowance (§ 16), pension allowance of the spouse and of a child on a death (§ 17, age band in the
  // words of the law) less the capital value of tax-free pensions, household goods and movables exempt (§ 13 Abs. 1
  // Nr. 1), 15 000 € flat estate costs times the heir's share (§ 10 Abs. 5 Nr. 3), taxable acquisition rounded down to
  // 100 €, rates of § 19 with the hardship relief, earlier gifts within ten years (§ 14: tax on the total less the higher
  // of the fictitious and the actual tax, never below the tax on this acquisition alone, at most 50 % of it), no tax up
  // to 50 € (§ 22). Integer cents.
  var ErbStDE = {
    LIMITS: [75000, 300000, 600000, 6000000, 13000000, 26000000],
    RATES: { I: [7, 11, 15, 19, 23, 27, 30], II: [15, 20, 25, 30, 35, 40, 43], III: [30, 30, 30, 30, 50, 50, 50] },
    PENSION_CHILD: { up_to_5: 52000, over_5_to_10: 41000, over_10_to_15: 30700, over_15_to_20: 20500, over_20_under_27: 10300, "27_or_more": 0 },
    CLASS_I: ["spouse", "child", "child_of_deceased_child", "grandchild", "great_grandchild"],
    CLASS_II: ["sibling", "niece_nephew", "step_parent", "child_in_law", "parent_in_law", "divorced_spouse"],
    COMPARE: ["spouse", "child", "grandchild", "sibling", "other"],
    MAXV: 1000000000,
    cls: function (rel, kind) {
      var E = ErbStDE;
      if (E.CLASS_I.indexOf(rel) >= 0) return "I";
      if (rel === "parent") return kind === "inheritance" ? "I" : "II";
      return E.CLASS_II.indexOf(rel) >= 0 ? "II" : "III";
    },
    allowance: function (rel, kind) {   // euros
      if (rel === "spouse") return 500000;
      if (rel === "child" || rel === "child_of_deceased_child") return 400000;
      if (rel === "grandchild") return 200000;
      return ErbStDE.cls(rel, kind) === "I" ? 100000 : 20000;
    },
    pensionFull: function (rel, kind, band) {   // euros
      if (kind !== "inheritance") return 0;
      if (rel === "spouse") return 256000;
      if (rel === "child" && band) return ErbStDE.PENSION_CHILD[band];
      return 0;
    },
    floor100: function (c) { return c > 0 ? Math.floor(c / 10000) * 10000 : 0; },
    tariff: function (tc, cls) {   // tc: cents, multiple of 10 000
      var E = ErbStDE, r = E.RATES[cls], i = 0;
      while (i < E.LIMITS.length && tc > E.LIMITS[i] * 100) i++;
      var rate = r[i], normal = tc * rate / 100, tax = normal, relief = 0;
      if (i > 0 && r[i] !== r[i - 1]) {
        var lim = E.LIMITS[i - 1] * 100, capped = lim * r[i - 1] / 100 + (rate <= 30 ? (tc - lim) / 2 : (tc - lim) * 3 / 4);
        if (capped < normal) { tax = capped; relief = normal - capped; }
      }
      return { taxable: tc, bracket: i, rate: rate, normal: normal, relief: relief, tax: tax, limit_below: i > 0 ? E.LIMITS[i - 1] : 0 };
    },
    // o: {kind, rel, value, house, mov, band (null or a key of PENSION_CHILD), pension, pct, prior, ptax (cents), pused (cents or null)}
    core: function (o) {
      var E = ErbStDE, cls = E.cls(o.rel, o.kind), exH, exM;
      if (cls === "I") { exH = Math.min(o.house, 4100000); exM = Math.min(o.mov, 1200000); } else { exH = 0; exM = Math.min(o.house + o.mov, 1200000); }
      var costs = o.kind === "inheritance" ? 15000 * o.pct : 0;
      var net = Math.max(0, o.value - exH - exM - costs);
      var allow = E.allowance(o.rel, o.kind) * 100, pfull = E.pensionFull(o.rel, o.kind, o.band) * 100, pens = Math.max(0, pfull - o.pension);
      var alone = E.tariff(E.floor100(net - allow - pens), cls), tax, shown;
      var out = { tax_class: cls, value: o.value, household_exempt: exH, movables_exempt: exM, estate_costs: costs, net: net, allowance: allow,
                  pension_full: pfull, pension: pens, prior: o.prior, alone_tax: alone.tax, total_tax: null, fictitious_tax: null, deducted: null,
                  after_deduction: null, minimum_applies: false, capped: false, cap: null, prior_allowance_used: null };
      if (o.prior > 0) {
        var used = Math.min(allow, o.pused === null || o.pused === undefined ? o.prior : o.pused);
        var total = E.tariff(E.floor100(net + o.prior - allow - pens), cls), fict = E.tariff(E.floor100(o.prior - used), cls);
        var ded = Math.max(fict.tax, o.ptax), after = Math.max(0, total.tax - ded), cap = Math.floor(net * 50 / 100);
        tax = Math.max(after, alone.tax);
        out.capped = tax > cap;
        if (out.capped) tax = cap;
        out.total_tax = total.tax; out.fictitious_tax = fict.tax; out.deducted = ded; out.after_deduction = after; out.minimum_applies = alone.tax > after;
        out.cap = cap; out.prior_allowance_used = used;
        shown = total;
      } else { tax = alone.tax; shown = alone; }
      out.small_amount = tax > 0 && tax <= 5000;
      if (out.small_amount) tax = 0;
      out.taxable = shown.taxable; out.rate = shown.rate; out.normal = shown.normal; out.relief = shown.relief; out.limit_below = shown.limit_below; out.tax = tax;
      out.eff = o.value ? Number((BigInt(2) * BigInt(tax) * BigInt(1000000) + BigInt(o.value)) / (BigInt(2) * BigInt(o.value))) : 0;
      return out;
    },
    compare: function (kind, value, house, mov, pct) {
      var E = ErbStDE;
      return E.COMPARE.map(function (rel) {
        var r = E.core({ kind: kind, rel: rel, value: value, house: house, mov: mov, band: null, pension: 0, pct: pct, prior: 0, ptax: 0, pused: null });
        return { rel: rel, tax_class: r.tax_class, allowance: r.allowance, tax: r.tax };
      });
    },
    render: function () {
      var E = ErbStDE, out = $("#result"), P = Itp.parse;
      var kind = $("#ih-type").value, rel = $("#ih-rel").value, inh = kind === "inheritance";
      var childInh = inh && rel === "child", pensOn = inh && (rel === "spouse" || rel === "child");
      $("#ih-agebox").hidden = !childInh; $("#ih-pensbox").hidden = !pensOn; $("#ih-costbox").hidden = !inh;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var amt = function (id, req) {
        var p = P($(id).value);
        if (p.s === "") return req ? null : 0;
        return isFinite(p.c) && p.c >= 0 && p.c <= E.MAXV * 100 ? p.c : NaN;
      };
      var prior = amt("#ih-prior", false);
      $("#ih-priorbox").hidden = !(prior > 0);
      var v = amt("#ih-value", true);
      if (v === null) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (isNaN(v)) { hint("ih_err_value"); return; }
      var house = amt("#ih-house", false), mov = amt("#ih-mov", false);
      if (isNaN(house) || isNaN(mov) || house + mov > v) { hint("ih_err_parts"); return; }
      var pension = pensOn ? amt("#ih-pension", false) : 0;
      if (isNaN(pension)) { hint("ih_err_pension"); return; }
      var pct = 0;
      if (inh) {
        var ps = String($("#ih-costs").value || "").trim().replace("%", "").trim();
        pct = ps === "" ? 100 : (/^\d{1,3}$/.test(ps) ? +ps : NaN);
        if (!(pct >= 0 && pct <= 100)) { hint("ih_err_costs"); return; }
      }
      if (isNaN(prior)) { hint("ih_err_prior"); return; }
      var ptax = 0, pused = null;
      if (prior > 0) {
        ptax = amt("#ih-ptax", false);
        if (isNaN(ptax)) { hint("ih_err_ptax"); return; }
        var pu = P($("#ih-pused").value);
        if (pu.s !== "") {
          if (!(isFinite(pu.c) && pu.c >= 0 && pu.c <= prior)) { hint("ih_err_pused"); return; }
          pused = pu.c;
        }
      }
      var band = childInh ? $("#ih-age").value : null;
      var r = E.core({ kind: kind, rel: rel, value: v, house: house, mov: mov, band: band, pension: pension, pct: pct, prior: prior, ptax: ptax, pused: pused });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pct2 = function (h) { return fmt(h / 10000, 2) + sp + "%"; };
      var row = function (k, val, cls) { return "<tr" + (cls ? " class='" + cls + "'" : "") + "><th>" + esc(k) + "</th><td>" + val + "</td></tr>"; };
      var minus = function (c) { return c ? "−" + e(c) : e(0); };
      var h = "<div class='big'><span>" + esc(t(inh ? "ih_big_inheritance" : "ih_big_gift")) + "</span><strong>" + e(r.tax) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ih_share", { p: pct2(r.eff) })) + "</p>";
      h += "<p class='small'><b>" + esc(t("ih_h_calc")) + "</b></p><div class='table-wrap'><table class='data' id='ih-calc'><tbody>";
      h += row(t("ih_r_class"), r.tax_class);
      h += row(t("ih_r_value"), e(r.value));
      if (r.household_exempt) h += row(t("ih_r_house"), minus(r.household_exempt));
      if (r.movables_exempt) h += row(t("ih_r_mov"), minus(r.movables_exempt));
      if (inh) h += row(t("ih_r_costs"), minus(r.estate_costs));
      h += row(t("ih_r_net"), e(r.net));
      if (r.prior) h += row(t("ih_r_prior"), "+" + e(r.prior));
      h += row(t("ih_r_allow"), minus(r.allowance));
      if (r.pension_full) h += row(t("ih_r_pension"), minus(r.pension));
      h += row(t("ih_r_taxable"), e(r.taxable));
      h += row(t("ih_r_normal", { r: r.rate }), e(r.normal));
      if (r.relief) h += row(t("ih_r_relief"), minus(r.relief));
      if (r.prior) {
        h += row(t("ih_r_total"), e(r.total_tax));
        h += row(t("ih_r_deducted"), minus(r.deducted));
        h += row(t("ih_r_minimum"), e(r.alone_tax));
        if (r.capped) h += row(t("ih_r_cap"), e(r.cap));
      }
      h += row(t("ih_r_tax"), e(r.tax), "total");
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("ih_h_rel")) + "</b></p><div class='table-wrap'><table class='data' id='ih-rel'><thead><tr><th>" + esc(t("ih_col_rel")) + "</th><th>" +
           esc(t("ih_col_allow")) + "</th><th>" + esc(t("ih_col_tax")) + "</th></tr></thead><tbody>";
      E.compare(kind, v, house, mov, pct).forEach(function (x) {
        h += "<tr><th>" + esc(t("ih_cmp_" + x.rel)) + " (" + x.tax_class + ")</th><td>" + e(x.allowance) + "</td><td>" + e(x.tax) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [t("ih_note_class", { c: r.tax_class, a: e(r.allowance) })];
      if (r.pension_full) notes.push(t("ih_note_pension", { p: e(r.pension_full) }));
      if (inh) notes.push(t("ih_note_costs"));
      if (r.relief) notes.push(t("ih_note_relief", { l: e(r.limit_below * 100), f: t(r.rate <= 30 ? "ih_half" : "ih_three_quarters"), s: e(r.relief), r: r.rate }));
      if (r.prior) {
        notes.push(t("ih_note_prior"));
        if (r.minimum_applies) notes.push(t("ih_note_minimum", { m: e(r.alone_tax) }));
        if (r.capped) notes.push(t("ih_note_cap"));
      }
      if (r.small_amount) notes.push(t("ih_note_small"));
      if (rel === "other") notes.push(t("ih_note_partner"));
      if (rel === "parent") notes.push(t("ih_note_parent"));
      notes.push(t("ih_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Irish Capital Acquisitions Tax (gift and inheritance tax)
  // Same rules as the catie engine of the CalcPronto AI tools (rules in force on 14 December 2026): Group A, B and C
  // thresholds of the date of the gift or death (period index of TH), the unused balance of the threshold after the
  // prior benefits of the same group since 5 December 1991, 33 % of the excess (30 % in the first period), rounded to
  // the nearest cent (halves up); first 3 000 € of gifts from each person in a calendar year exempt (gifts only); IT38
  // above 80 % of the threshold; spouses and civil partners exempt; parent's inheritance from a child exempt under the
  // five-year rule. Integer cents.
  var CatIE = {
    TH: [[250000, 33500, 16750], [225000, 30150, 15075], [280000, 30150, 15075], [310000, 32500, 16250],
         [320000, 32500, 16250], [335000, 32500, 16250], [400000, 40000, 20000], [420000, 44000, 22000]],   // euros, A B C
    GROUPS: ["A", "B", "C"], SGE: 3000, FILING: 80, MAXV: 1000000000,
    REL: { child: "A", minor_child_of_deceased_child: "A", sibling: "B", niece_nephew: "B", grandchild: "B", grandparent: "B", other: "C" },
    rhu: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    rate: function (p) { return p === 0 ? 30 : 33; },
    groupOf: function (rel, type, lim) {
      if (rel === "spouse") return null;
      if (rel === "parent") return type === "inheritance" && !lim ? "A" : "B";
      return CatIE.REL[rel];
    },
    // o: {type: gift | inheritance, period (index of TH), group: "A" | "B" | "C", value, earlier, prior (cents), exemption: null | "spouse" | "parent"}
    core: function (o) {
      var C = CatIE, sge = o.type === "gift" ? Math.min(o.value, Math.max(0, C.SGE * 100 - o.earlier)) : 0, taxable = o.value - sge, rate = C.rate(o.period);
      if (o.exemption) {
        var sp = o.exemption === "spouse";
        return { exempt: true, exemption: o.exemption, group: o.group, threshold: null, rate: rate, value: o.value, sge: sp ? 0 : sge, taxable: sp ? 0 : taxable,
                 prior: o.prior, unused_before: null, excess: 0, tax: 0, unused_after: null, aggregate: o.prior, filing: sp ? "exempt" : "claim", eff: 0 };
      }
      var t = C.TH[o.period][C.GROUPS.indexOf(o.group)] * 100, before = Math.max(0, t - o.prior), excess = Math.max(0, taxable - before);
      var tax = C.rhu(excess * rate, 100), agg = o.prior + taxable;
      return { exempt: false, exemption: null, group: o.group, threshold: t, rate: rate, value: o.value, sge: sge, taxable: taxable, prior: o.prior,
               unused_before: before, excess: excess, tax: tax, unused_after: Math.max(0, t - agg), aggregate: agg,
               filing: agg * 100 > C.FILING * t ? "required" : "not_required", eff: o.value ? C.rhu(tax * 1000000, o.value) : 0 };
    },
    compare: function (type, period, value, earlier) {
      return CatIE.GROUPS.map(function (g) { var r = CatIE.core({ type: type, period: period, group: g, value: value, earlier: earlier, prior: 0, exemption: null }); return { group: g, threshold: r.threshold, excess: r.excess, tax: r.tax }; });
    },
    render: function () {
      var C = CatIE, out = $("#result"), P = Itp.parse;
      var type = $("#ct-type").value, rel = $("#ct-rel").value, gsel = $("#ct-group").value, period = +$("#ct-period").value;
      var gift = $("#ct-gift"), par = $("#ct-par"), isPar = rel === "parent" && type === "inheritance";
      if (gift) gift.hidden = type !== "gift";
      if (par) par.hidden = !isPar;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var amt = function (id, req) {
        var p = P($(id).value);
        if (p.s === "") return req ? null : 0;
        return isFinite(p.c) && p.c >= 0 && p.c <= C.MAXV * 100 ? p.c : NaN;
      };
      var v = amt("#ct-value", true);
      if (v === null) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (isNaN(v)) { hint("ct_err_value"); return; }
      var prior = amt("#ct-prior", false);
      if (isNaN(prior)) { hint("ct_err_prior"); return; }
      var earlier = type === "gift" ? amt("#ct-earlier", false) : 0;
      if (isNaN(earlier)) { hint("ct_err_earlier"); return; }
      if (rel === "spouse" && gsel !== "auto") { hint("ct_err_spouse_group"); return; }
      var lim = isPar && $("#ct-lim").value === "yes", pex = isPar && $("#ct-pex").value === "yes";
      var exemption = rel === "spouse" ? "spouse" : (pex ? "parent" : null);
      var g = gsel !== "auto" ? gsel : C.groupOf(rel, type, lim);
      var r = C.core({ type: type, period: period, group: g, value: v, earlier: earlier, prior: prior, exemption: exemption });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var pct = function (h) { return fmt(h / 10000, 2) + sp + "%"; };
      var row = function (k, val, cls) { return "<tr" + (cls ? " class='" + cls + "'" : "") + "><th>" + esc(k) + "</th><td>" + val + "</td></tr>"; };
      var head = function (k) { return "<p class='small'><b>" + esc(t(k)) + "</b></p>"; };
      var h = "<div class='big'><span>" + esc(t("ct_big")) + "</span><strong>" + e(r.tax) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ct_share", { p: pct(r.eff) })) + "</p>";
      var notes = [];
      if (r.exempt) {
        h += "<p class='ct-exempt'>" + esc(t("ct_ex_" + r.exemption)) + "</p>";
      } else {
        h += head("ct_h_calc") + "<div class='table-wrap'><table class='data' id='ct-calc'><tbody>";
        h += row(t("ct_r_threshold", { g: g }), e(r.threshold));
        h += row(t("ct_r_value"), e(r.value));
        if (type === "gift") h += row(t("ct_r_sge"), r.sge ? "−" + e(r.sge) : e(0));
        h += row(t("ct_r_taxable"), e(r.taxable));
        h += row(t("ct_r_prior", { g: g }), e(r.prior));
        h += row(t("ct_r_left"), e(r.unused_before));
        h += row(t("ct_r_excess"), e(r.excess));
        h += row(t("ct_r_tax", { r: r.rate }), e(r.tax), "total");
        h += row(t("ct_r_after"), e(r.unused_after));
        h += "</tbody></table></div>";
        notes.push(t("ct_note_group", { g: g, t: e(r.threshold) }));
        if (r.filing === "required") notes.push(t("ct_note_it38", { g: g, a: e(r.aggregate), f: e(r.threshold * C.FILING / 100) }));
      }
      h += "<div class='kv'><span>" + esc(t("ct_r_it38")) + "</span><b id='ct-it38'>" + esc(t("ct_it38_" + r.filing)) + "</b></div>";
      if (rel !== "spouse") {
        h += head("ct_h_groups") + "<div class='table-wrap'><table class='data' id='ct-groups'><thead><tr><th>" + esc(t("ct_col_group")) + "</th><th>" + esc(t("ct_col_threshold")) +
             "</th><th>" + esc(t("ct_col_tax")) + "</th></tr></thead><tbody>";
        C.compare(type, period, v, earlier).forEach(function (x) { h += "<tr><th>" + x.group + "</th><td>" + e(x.threshold) + "</td><td>" + e(x.tax) + "</td></tr>"; });
        h += "</tbody></table></div>";
      }
      if (type === "gift" && rel !== "spouse") notes.push(t("ct_note_sge"));
      if (rel === "niece_nephew" && g === "B") notes.push(t("ct_note_niece"));
      if (rel === "parent" && !r.exempt) notes.push(t("ct_note_parent"));
      notes.push(t("ct_note_pay"));
      notes.push(t("ct_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Dutch statutory transition payment (transitievergoeding)
  // Same rules as the transitienl engine of the CalcPronto AI tools (rules in force on 16 December 2026): one third of
  // the monthly salary per full year of service (first and last day of the contract both counted) and the salary of the
  // remaining part divided by 36 (by default, the days after the last full month at days / days of that month, or the
  // amount entered); monthly salary = base + holiday allowance + 1/12 of the fixed year-end payment + 1/12 of the fixed
  // components + 1/36 of the variable components, each part rounded to the cent; cap of the year of the end (102 000 €
  // in 2026, 106 000 € in 2027, or the annual salary if higher: 12 × the monthly salary unless entered; a year without
  // a published cap: none).
  // Integer cents, halves up.
  var Transitie = {
    MAXIMA: { 2026: 102000, 2027: 106000 }, MIN_START: "1950-01-01", MIN_END: "2026-01-01", MAX_END: "2027-12-31",
    MAXM: 1000000, MAXC: 10000000,
    rhu: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    plus: function (s, n) {   // s = [y, m (1-12), d]: the same day n months later, or that month's last day (day number)
      var k = s[0] * 12 + s[1] - 1 + n, y = Math.floor(k / 12), m = k - y * 12, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      return Math.round(Date.UTC(y, m, Math.min(s[2], last)) / 86400000);
    },
    duration: function (start, end) {
      var T = Transitie, s = start.split("-").map(Number), b = dayNum(end) + 1, n = 0;
      while (T.plus(s, n + 12) <= b) n += 12;
      while (T.plus(s, n + 1) <= b) n += 1;
      var a = T.plus(s, n);
      return { years: Math.floor(n / 12), months: n % 12, days: b - a, month_days: T.plus(s, n + 1) - a };
    },
    parts: function (base, hol, ye, fx, va) {
      var T = Transitie, p = { base: base, holiday_allowance: T.rhu(base * hol, 10000), year_end: T.rhu(ye, 12), fixed: T.rhu(fx, 12), variable: T.rhu(va, 36) };
      p.monthly_salary = p.base + p.holiday_allowance + p.year_end + p.fixed + p.variable;
      return p;
    },
    // o: {start, end (ISO), base, hol (hundredths of a %), ye, fx, va, rest (null | cents), annual (null | cents)}
    core: function (o) {
      var T = Transitie, du = T.duration(o.start, o.end), p = T.parts(o.base, o.hol, o.ye, o.fx, o.va), m = p.monthly_salary;
      var y = du.years, mo = du.months, d = du.days, md = du.month_days, est = d > 0 && o.rest === null, rest, unc;
      if (d === 0) { rest = m * mo; unc = T.rhu(12 * y * m + m * mo, 36); }
      else if (est) { rest = m * mo + T.rhu(m * d, md); unc = T.rhu(12 * y * m * md + m * mo * md + m * d, 36 * md); }
      else { rest = m * mo + o.rest; unc = T.rhu(12 * y * m + rest, 36); }
      var full = T.rhu(y * m, 3), year = +o.end.slice(0, 4), stat = null, ann = null, cap = null, basis = "not_published";
      if (T.MAXIMA[year]) {
        stat = T.MAXIMA[year] * 100; ann = o.annual !== null ? o.annual : 12 * m; cap = Math.max(stat, ann);
        basis = ann > stat ? "annual_salary" : "statutory_maximum";
      }
      var capped = cap !== null && unc > cap, amount = capped ? cap : unc;
      return { years: y, months: mo, days: d, month_days: md, base: p.base, holiday_allowance: p.holiday_allowance, year_end: p.year_end, fixed: p.fixed,
               variable: p.variable, monthly_salary: m, per_year: T.rhu(m, 3), full_years_amount: full, rest_salary: rest, rest_estimated: est,
               rest_amount: unc - full, uncapped: unc, year: year, statutory_maximum: stat, annual_salary: ann, cap: cap, cap_basis: basis,
               capped: capped, amount: amount, months_of_salary: m ? T.rhu(amount * 100, m) : 0 };
    },
    render: function () {
      var T = Transitie, out = $("#result"), P = Itp.parse;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var start = String($("#tv-start").value || "").trim(), end = String($("#tv-end").value || "").trim(), box = $("#tv-rest-box");
      if (start === "" || end === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (isNaN(dayNum(start)) || isNaN(dayNum(end)) || start < T.MIN_START || end < T.MIN_END || end > T.MAX_END || start > end) { if (box) box.hidden = true; hint("tv_err_dates"); return; }
      var du = T.duration(start, end);
      if (box) box.hidden = du.days === 0;
      var amt = function (id, lo, hi, opt) {
        var p = P($(id).value);
        if (p.s === "") return opt;
        return isFinite(p.c) && p.c >= lo && p.c <= hi ? p.c : NaN;
      };
      var base = amt("#tv-salary", 1, T.MAXM * 100, undefined);
      if (base === undefined) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (isNaN(base)) { hint("tv_err_salary"); return; }
      var hol = amt("#tv-holiday", 0, 10000, 0);
      if (isNaN(hol)) { hint("tv_err_holiday"); return; }
      var ye = amt("#tv-yearend", 0, T.MAXC * 100, 0), fx = amt("#tv-fixed", 0, T.MAXC * 100, 0), va = amt("#tv-variable", 0, T.MAXC * 100, 0);
      if (isNaN(ye) || isNaN(fx) || isNaN(va)) { hint("tv_err_comp"); return; }
      var rest = du.days > 0 ? amt("#tv-rest", 0, T.MAXM * 100, null) : null;
      if (rest !== null && isNaN(rest)) { hint("tv_err_rest"); return; }
      var annual = amt("#tv-annual", 1, 12 * T.MAXM * 100, null);
      if (annual !== null && isNaN(annual)) { hint("tv_err_annual"); return; }
      var r = T.core({ start: start, end: end, base: base, hol: hol, ye: ye, fx: fx, va: va, rest: rest, annual: annual });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var row = function (k, val, cls) { return "<tr" + (cls ? " class='" + cls + "'" : "") + "><th>" + esc(k) + "</th><td>" + val + "</td></tr>"; };
      var head = function (k) { return "<p class='small'><b>" + esc(t(k)) + "</b></p>"; };
      var h = "<div class='big'><span>" + esc(t("tv_big")) + "</span><strong>" + e(r.amount) + "</strong></div>";
      h += "<p class='small' id='tv-summary'>" + esc(t("tv_summary", { m: fmt(r.months_of_salary / 100, 2), dur: t("tv_dur", { y: r.years, mo: r.months, d: r.days }) })) + "</p>";
      h += head("tv_h_salary") + "<div class='table-wrap'><table class='data' id='tv-salary-table'><tbody>";
      h += row(t("tv_r_base"), e(r.base));
      h += row(t("tv_r_holiday", { p: fmt(hol / 100, hol % 100 ? 2 : 0) + sp + "%" }), e(r.holiday_allowance));
      if (r.year_end) h += row(t("tv_r_yearend"), e(r.year_end));
      if (r.fixed) h += row(t("tv_r_fixed"), e(r.fixed));
      if (r.variable) h += row(t("tv_r_variable"), e(r.variable));
      h += row(t("tv_r_total"), e(r.monthly_salary), "total") + "</tbody></table></div>";
      h += head("tv_h_calc") + "<div class='table-wrap'><table class='data' id='tv-calc'><tbody>";
      h += row(t("tv_r_per_year"), e(r.per_year));
      h += row(t("tv_r_full", { y: r.years, a: e(r.per_year) }), e(r.full_years_amount));
      if (r.months || r.days) {
        h += row(t("tv_r_rest_salary", { mo: r.months, d: r.days }), e(r.rest_salary));
        h += row(t("tv_r_rest"), e(r.rest_amount));
      }
      h += row(t("tv_r_before"), e(r.uncapped));
      h += row(t("tv_r_cap", { y: r.year }), r.cap === null ? esc(t("tv_cap_none")) : e(r.cap));
      h += row(t("tv_r_amount"), e(r.amount), "total") + "</tbody></table></div>";
      var notes = [];
      if (r.rest_estimated) notes.push(t("tv_note_est", { d: r.days, md: r.month_days, a: e(T.rhu(r.monthly_salary * r.days, r.month_days)) }));
      if (r.cap === null) { var last = Math.max.apply(null, Object.keys(T.MAXIMA).map(Number)); notes.push(t("tv_note_unpub", { y: r.year, p: last, s: e(T.MAXIMA[last] * 100) })); }
      else notes.push(t("tv_note_cap", { y: r.year, s: e(r.statutory_maximum), a: e(r.annual_salary), state: t(r.capped ? "tv_cap_applied" : "tv_cap_not") }));
      notes.push(t("tv_note_none"));
      notes.push(t("tv_note_claim"));
      notes.push(t("tv_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Belgian notice period and indemnity in lieu of notice (préavis, indemnité de rupture)
  // Same rules as the preavisbe engine of the CalcPronto AI tools (Law of 3 July 1978, art. 37 to 39, and SPF Emploi
  // pages read on 19 December 2026): a registered letter takes effect on the third working day after posting (Sundays
  // and the 10 legal public holidays excluded); the notice starts on the Monday after the week of notification; seniority
  // in full months from the first day to the day before the notice starts (a missing day number closes the month on the
  // last day of the shorter month); employer's notice by the table of the first five years, then + 3 weeks per year
  // (62 at 20 years, + 1 per year after), 52 weeks at most from 17 years for contracts started from 1 June 2026, 1 week
  // for the first six months of contracts started from 1 August 2026, 26 weeks at most before the pension; resignation
  // 1 to 13 weeks, counter-notice 1 to 4 weeks; indemnity = annual pay × weeks / 52 (monthly pay × 3/13 a week),
  // rounded to the cent once (BigInt), 4 weeks deducted from 30 weeks of an employer's notice (outplacement).
  var PreavisBE = {
    EMP: [[0, 1], [3, 3], [4, 4], [5, 5], [6, 6], [9, 7], [12, 8], [15, 9], [18, 10], [21, 11], [24, 12], [36, 13], [48, 15]],
    EMP_SHORT: [[0, 1], [6, 6], [9, 7], [12, 8], [15, 9], [18, 10], [21, 11], [24, 12], [36, 13], [48, 15]],
    EMPL: [[0, 1], [3, 2], [6, 3], [12, 4], [18, 5], [24, 6], [48, 7], [60, 9], [72, 10], [84, 12], [96, 13]],
    EMPL_SHORT: [[0, 1], [6, 3], [12, 4], [18, 5], [24, 6], [48, 7], [60, 9], [72, 10], [84, 12], [96, 13]],
    CTR: [[0, 1], [3, 2], [6, 3], [12, 4]], CTR_SHORT: [[0, 1], [6, 3], [12, 4]],
    FIXED: [[1, 1], [5, 1], [7, 21], [8, 15], [11, 1], [11, 11], [12, 25]], EASTER: [1, 39, 50],
    MIN_START: "1950-01-01", SINGLE: "2014-01-01", CAP_START: "2026-06-01", SHORT_START: "2026-08-01",
    MIN_NOTICE: "2024-01-01", MAX_NOTICE: "2027-12-31", MAXM: 1000000, MAXX: 10000000, cache: {},
    easter: function (y) {   // day number of Easter Sunday (anonymous Gregorian algorithm)
      var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
      var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
      var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
      return Math.round(Date.UTC(y, Math.floor(x / 31) - 1, (x % 31) + 1) / 86400000);
    },
    holidays: function (y) {
      var B = PreavisBE;
      if (!B.cache[y]) {
        var s = {}, e = B.easter(y);
        B.FIXED.forEach(function (p) { s[Math.round(Date.UTC(y, p[0] - 1, p[1]) / 86400000)] = 1; });
        B.EASTER.forEach(function (n) { s[e + n] = 1; });
        B.cache[y] = s;
      }
      return B.cache[y];
    },
    working: function (n) { return (n + 4) % 7 !== 0 && !PreavisBE.holidays(new Date(n * 86400000).getUTCFullYear())[n]; },
    notified: function (sent, method) {
      var n = dayNum(sent), k = 0;
      if (method !== "registered_letter") return n;
      while (k < 3) { n += 1; if (PreavisBE.working(n)) k += 1; }
      return n;
    },
    monday: function (n) { return n + 7 - ((n + 3) % 7); },   // the Monday after the week (Monday to Sunday) of day n
    anniv: function (s, months) {   // s = [y, m (1-12), d]: day on which `months` months are completed
      var k = s[0] * 12 + s[1] - 1 + months, y = Math.floor(k / 12), m = k - y * 12, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      return Math.round((s[2] <= last ? Date.UTC(y, m, s[2]) : Date.UTC(y, m + 1, 1)) / 86400000);
    },
    seniority: function (start, first) {
      var B = PreavisBE, s = start.split("-").map(Number), n = 0;
      while (B.anniv(s, n + 12) <= first) n += 12;
      while (B.anniv(s, n + 1) <= first) n += 1;
      return { years: Math.floor(n / 12), months: n % 12, days: first - B.anniv(s, n), total_months: n };
    },
    table: function (months, rows) {
      var w = rows[0][1];
      for (var i = 0; i < rows.length; i++) if (months >= rows[i][0]) w = rows[i][1];
      return w;
    },
    employerWeeks: function (n, start) {
      var B = PreavisBE, y = Math.floor(n / 12), w;
      if (y < 5) w = B.table(n, start >= B.SHORT_START ? B.EMP_SHORT : B.EMP);
      else if (y < 20) w = 15 + 3 * (y - 4);
      else w = 62 + (y - 20);
      if (start >= B.CAP_START && y >= 17) w = 52;
      return w;
    },
    regime: function (start) { var B = PreavisBE; return start >= B.SHORT_START ? "from_2026_08" : start >= B.CAP_START ? "from_2026_06" : "before_2026_06"; },
    rhu: function (n, d) { return Number((2n * n + d) / (2n * d)); },
    // o: {start, sent (ISO), who ("employer" | "employee" | "counter_notice"), method, pension (bool), salary (null | cents),
    //     thirteenth, dbl (bool), extras (cents), medical (bool)}
    core: function (o) {
      var B = PreavisBE, emp = o.who === "employer", eff = B.notified(o.sent, o.method), first = B.monday(eff), sen = B.seniority(o.start, first);
      var short = o.start >= B.SHORT_START, tw;
      if (emp) tw = B.employerWeeks(sen.total_months, o.start);
      else if (o.who === "employee") tw = B.table(sen.total_months, short ? B.EMPL_SHORT : B.EMPL);
      else tw = B.table(sen.total_months, short ? B.CTR_SHORT : B.CTR);
      var cap = emp && !!o.pension && tw > 26, weeks = cap ? 26 : tw, out = emp && weeks >= 30, ded = out && !o.medical ? 4 : 0, paid = weeks - ded;
      var annual = null, weekly = null, ind = null, dedAmt = null, annualC = null;
      if (o.salary !== null) {
        var a = BigInt(o.salary) * BigInt(1200 + (o.thirteenth ? 100 : 0) + (o.dbl ? 92 : 0)) + 100n * BigInt(o.extras || 0);
        annualC = B.rhu(a, 100n); weekly = B.rhu(a, 5200n); ind = B.rhu(a * BigInt(paid), 5200n); dedAmt = B.rhu(a * BigInt(weeks), 5200n) - ind;
      }
      return { initiator: o.who, method: o.method, sent: o.sent, notified: isoOf(eff), notice_start: isoOf(first), regime: B.regime(o.start),
               seniority: sen, table_weeks: tw, pension_cap: cap, notice_weeks: weeks, notice_last_day: isoOf(first + 7 * weeks - 1),
               outplacement: out, deduction_weeks: ded, indemnity_weeks: paid, annual_pay: annualC, weekly_pay: weekly, indemnity: ind,
               deduction_amount: dedAmt };
    },
    render: function () {
      var B = PreavisBE, out = $("#result"), P = Itp.parse;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var who = $("#pb-who").value, method = $("#pb-method").value;
      if (["employer", "employee", "counter_notice"].indexOf(who) < 0) who = "employer";
      if (["registered_letter", "bailiff", "hand_delivery"].indexOf(method) < 0) method = "registered_letter";
      var emp = who === "employer", pb = $("#pb-pension-box"), mb = $("#pb-medical-box");
      if (pb) pb.hidden = !emp;
      if (mb) mb.hidden = !emp;
      var start = String($("#pb-start").value || "").trim(), sent = String($("#pb-sent").value || "").trim();
      if (start === "" || sent === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (isNaN(dayNum(start)) || isNaN(dayNum(sent)) || start < B.MIN_START || sent < B.MIN_NOTICE || sent > B.MAX_NOTICE || start > sent) { hint("pb_err_dates"); return; }
      if (emp && start < B.SINGLE) { hint("pb_err_2014"); return; }
      if (emp && method === "hand_delivery") { hint("pb_err_hand"); return; }
      var amt = function (id, lo, hi) {
        var p = P($(id).value);
        if (p.s === "") return null;
        return isFinite(p.c) && p.c >= lo && p.c <= hi ? p.c : NaN;
      };
      var salary = amt("#pb-salary", 1, B.MAXM * 100);
      if (salary !== null && isNaN(salary)) { hint("pb_err_salary"); return; }
      var extras = amt("#pb-extra", 0, B.MAXX * 100);
      if (extras !== null && isNaN(extras)) { hint("pb_err_extra"); return; }
      var r = B.core({ start: start, sent: sent, who: who, method: method, pension: emp && $("#pb-pension").checked, salary: salary,
                       thirteenth: $("#pb-13").checked, dbl: $("#pb-dp").checked, extras: extras || 0, medical: emp && $("#pb-medical").checked });
      var e = function (c) { return money(c / 100, "EUR"); };
      var wk = function (n) { return n === 1 ? t("pb_w1") : t("pb_wn", { n: n }); };
      var s = r.seniority, dur = t("pb_dur", { y: s.years === 1 ? t("pb_y1") : t("pb_yn", { n: s.years }), mo: s.months === 1 ? t("pb_m1") : t("pb_mn", { n: s.months }),
                                             d: s.days === 1 ? t("pb_d1") : t("pb_dn", { n: s.days }) });
      var day = function (iso) { return longDate(dayNum(iso)); };
      var row = function (k, val, cls) { return "<tr" + (cls ? " class='" + cls + "'" : "") + "><th>" + esc(k) + "</th><td>" + esc(val) + "</td></tr>"; };
      var h = "<div class='big'><span>" + esc(t("pb_big")) + "</span><strong>" + esc(wk(r.notice_weeks)) + "</strong></div>";
      var a = day(r.notice_start), b = day(r.notice_last_day);
      var sum = salary === null ? t("pb_summary", { a: a, b: b }) : t("pb_summary_ind", { a: a, b: b, x: e(r.indemnity), w: wk(r.indemnity_weeks) });
      h += "<p class='small' id='pb-summary'>" + esc(sum) + "</p>";
      h += "<div class='table-wrap'><table class='data' id='pb-table'><tbody>";
      h += row(t("pb_r_eff"), day(r.notified)) + row(t("pb_r_sen"), dur) + row(t("pb_r_notice"), wk(r.notice_weeks));
      h += row(t("pb_r_first"), a) + row(t("pb_r_last"), b);
      if (salary !== null) {
        h += row(t("pb_r_annual"), e(r.annual_pay)) + row(t("pb_r_weekly"), e(r.weekly_pay));
        h += row(t("pb_r_weeks"), r.deduction_weeks ? t("pb_weeks_out", { w: wk(r.indemnity_weeks), n: r.notice_weeks }) : wk(r.indemnity_weeks));
        h += row(t(emp ? "pb_r_ind" : "pb_r_ind_emp"), e(r.indemnity), "total");
      }
      h += "</tbody></table></div>";
      var notes = [];
      if (method === "registered_letter") notes.push(t("pb_note_registered", { s: day(sent), d: day(r.notified) }));
      if (r.pension_cap) notes.push(t("pb_note_pension", { n: wk(r.table_weeks) }));
      if (emp && r.regime !== "before_2026_06") notes.push(t("pb_note_cap"));
      if (r.regime === "from_2026_08") notes.push(t("pb_note_short"));
      if (emp) notes.push(t("pb_note_suspend"));
      if (r.outplacement) notes.push(r.deduction_weeks ? (salary !== null ? t("pb_note_out", { x: e(r.deduction_amount) }) : t("pb_note_out0")) : t("pb_note_out_med"));
      if (who === "counter_notice") notes.push(t("pb_note_counter"));
      if (who === "employee") notes.push(t("pb_note_resign"));
      notes.push(t("pb_note_leave"));
      notes.push(t("pb_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Luxembourg notice period and severance pay (préavis, indemnité de départ)
  // Same rules as the preavislu engine of the CalcPronto AI tools (Code du travail art. L.124-3, L.124-4 and L.124-7,
  // read on 17 December 2026): notice of 2, 4 or 6 months by seniority at the letter (half on resignation), from the
  // 15th when the letter is sent before the 15th, otherwise from the 1st of the next month, last day = the day before
  // the same day number N months later; severance pay of 1 to 12 months by seniority at the last day of the notice
  // (first and last day both counted); employers with fewer than 20 employees: extended notice of 5 to 18 months
  // instead, computed only when the seniority band is the same at the letter and at the end of the normal notice; one
  // month of salary pro rata over full-time and part-time years, rounded to the cent (BigInt), times the months.
  var PreavisLU = {
    EMP: [[10, 6], [5, 4], [0, 2]], EMPL: [[10, 3], [5, 2], [0, 1]],
    SEV: [[30, 12], [25, 9], [20, 6], [15, 3], [10, 2], [5, 1], [0, 0]], EXT: [[30, 18], [25, 15], [20, 12], [15, 9], [10, 8], [5, 5]],
    MIN_START: "1950-01-01", MIN_NOTICE: "2024-01-01", MAX_NOTICE: "2027-12-31", MAXM: 1000000, MAXY: 8000,
    parts: function (iso) { return iso.split("-").map(Number); },
    plus: function (s, n) {   // s = [y, m (1-12), d]: the same day n months later, or that month's last day (day number)
      var k = s[0] * 12 + s[1] - 1 + n, y = Math.floor(k / 12), m = k - y * 12, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      return Math.round(Date.UTC(y, m, Math.min(s[2], last)) / 86400000);
    },
    seniority: function (start, on) {
      var L = PreavisLU, s = L.parts(start), b = dayNum(on) + 1, n = 0;
      while (L.plus(s, n + 12) <= b) n += 12;
      while (L.plus(s, n + 1) <= b) n += 1;
      return { years: Math.floor(n / 12), months: n % 12, days: b - L.plus(s, n) };
    },
    band: function (years, table) {
      for (var i = 0; i < table.length; i++) if (years >= table[i][0]) return table[i][1];
      return 0;
    },
    noticeStart: function (iso) {
      var p = PreavisLU.parts(iso);
      return p[2] <= 14 ? isoOf(Math.round(Date.UTC(p[0], p[1] - 1, 15) / 86400000)) : isoOf(PreavisLU.plus([p[0], p[1], 1], 1));
    },
    lastDay: function (iso, months) { return isoOf(PreavisLU.plus(PreavisLU.parts(iso), months) - 1); },
    monthly: function (salary, cur, periods) {
      if (!periods || !periods.length) return salary;
      var w = 0n, y = 0n;
      periods.forEach(function (p) { w += BigInt(p[0]) * BigInt(p[1]); y += BigInt(p[0]); });
      var n = BigInt(salary) * w, d = BigInt(cur) * y;
      return Number((2n * n + d) / (2n * d));
    },
    // o: {start, sent (ISO), who ("employer" | "employee"), salary (null | cents), small (bool), cur (hundredths of a %), periods (null | [[years in hundredths, % in hundredths]])}
    core: function (o) {
      var L = PreavisLU, emp = o.who === "employer", s0 = L.seniority(o.start, o.sent), tab = emp ? L.EMP : L.EMPL;
      var months = L.band(s0.years, tab), first = L.noticeStart(o.sent), end = L.lastDay(first, months), s1 = L.seniority(o.start, end);
      var boundary = (s0.years === 5 || s0.years === 10) && s0.months === 0 && s0.days === 0;
      var sev = emp ? L.band(s1.years, L.SEV) : 0, option = emp && !!o.small, ext = null, extEnd = null, undet = false;
      if (option) {
        var b0 = L.band(s0.years, L.EXT), b1 = L.band(s1.years, L.EXT);
        if (b0 === b1) { if (b0) { ext = b0; extEnd = L.lastDay(first, b0); } }
        else undet = true;
      }
      var paid = option ? 0 : sev, base = o.salary === null ? null : L.monthly(o.salary, o.cur, o.periods);
      return { initiator: o.who, notified: o.sent, seniority_at_notification: s0, notification_boundary: boundary,
               notice_months_if_day_excluded: boundary ? L.band(s0.years - 1, tab) : null, notice_months: months, notice_start: first,
               notice_last_day: end, seniority_at_end: s1, severance_months: sev, small_employer_option: option, extended_notice_months: ext,
               extended_last_day: extEnd, extended_undetermined: undet, contract_last_day: ext ? extEnd : (undet ? null : end),
               paid_severance_months: paid, monthly_amount: base, severance: base === null ? null : paid * base };
    },
    render: function () {
      var L = PreavisLU, out = $("#result"), P = Itp.parse;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var who = $("#lx-who").value === "employee" ? "employee" : "employer", emp = who === "employer";
      var smallBox = $("#lx-small-box"), ptOn = $("#lx-pt").checked, ptBox = $("#lx-pt-box");
      if (smallBox) smallBox.hidden = !emp;
      if (ptBox) ptBox.hidden = !ptOn;
      var start = String($("#lx-start").value || "").trim(), sent = String($("#lx-sent").value || "").trim();
      if (start === "" || sent === "") { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (isNaN(dayNum(start)) || isNaN(dayNum(sent)) || start < L.MIN_START || sent < L.MIN_NOTICE || sent > L.MAX_NOTICE || start > sent) { hint("lx_err_dates"); return; }
      var amt = function (id, lo, hi, opt) {
        var p = P($(id).value);
        if (p.s === "") return opt;
        return isFinite(p.c) && p.c >= lo && p.c <= hi ? p.c : NaN;
      };
      var salary = amt("#lx-salary", 1, L.MAXM * 100, null);
      if (salary !== null && isNaN(salary)) { hint("lx_err_salary"); return; }
      var cur = 10000, periods = null;
      if (ptOn) {
        cur = amt("#lx-cur", 100, 10000, NaN);
        var pp = amt("#lx-pt-pct", 100, 10000, NaN);
        if (isNaN(cur) || isNaN(pp)) { hint("lx_err_pct"); return; }
        var fy = amt("#lx-ft-years", 0, L.MAXY, 0), py = amt("#lx-pt-years", 0, L.MAXY, 0);
        if (isNaN(fy) || isNaN(py) || fy + py === 0) { hint("lx_err_years"); return; }
        periods = [];
        if (fy) periods.push([fy, 10000]);
        if (py) periods.push([py, pp]);
      }
      var small = emp && $("#lx-small").checked;
      var r = L.core({ start: start, sent: sent, who: who, salary: salary, small: small, cur: cur, periods: periods });
      var e = function (c) { return money(c / 100, "EUR"); }, sp = CP.lang === "en" ? "" : " ";
      var mo = function (n) { return n === 1 ? t("lx_m1") : t("lx_mn", { n: n }); };
      var dur = function (s) {
        return t("lx_dur", { y: s.years === 1 ? t("lx_y1") : t("lx_yn", { n: s.years }), mo: mo(s.months), d: s.days === 1 ? t("lx_d1") : t("lx_dn", { n: s.days }) });
      };
      var day = function (iso) { return longDate(dayNum(iso)); };
      var row = function (k, val, cls) { return "<tr" + (cls ? " class='" + cls + "'" : "") + "><th>" + esc(k) + "</th><td>" + esc(val) + "</td></tr>"; };
      var label, value;
      if (!emp) { label = t("lx_big_notice"); value = mo(r.notice_months); }
      else if (r.small_employer_option) { label = t("lx_big_ext"); value = r.extended_notice_months ? mo(r.extended_notice_months) : t(r.extended_undetermined ? "lx_ext_undet" : "lx_ext_none"); }
      else { label = t("lx_big_sev"); value = salary !== null ? e(r.severance) : (r.severance_months ? t("lx_of_salary", { n: mo(r.severance_months) }) : t("lx_none")); }
      var h = "<div class='big'><span>" + esc(label) + "</span><strong>" + esc(value) + "</strong></div>";
      var dates = { n: mo(r.notice_months), a: day(r.notice_start), b: day(r.notice_last_day) };
      var sum = !emp ? t("lx_summary_res", dates) : r.small_employer_option ? t("lx_summary_opt", dates)
        : r.severance_months ? t("lx_summary_emp", { n: dates.n, a: dates.a, b: dates.b, s: mo(r.severance_months) }) : t("lx_summary_emp0", dates);
      h += "<p class='small' id='lx-summary'>" + esc(sum) + "</p>";
      h += "<div class='table-wrap'><table class='data' id='lx-table'><tbody>";
      h += row(t("lx_r_sen0"), dur(r.seniority_at_notification)) + row(t("lx_r_notice"), mo(r.notice_months));
      h += row(t("lx_r_first"), day(r.notice_start)) + row(t("lx_r_last"), day(r.notice_last_day));
      if (emp) {
        h += row(t("lx_r_sen1"), dur(r.seniority_at_end)) + row(t("lx_r_sev_m"), r.severance_months ? mo(r.severance_months) : t("lx_none"));
        if (r.small_employer_option) {
          h += row(t("lx_r_ext"), r.extended_notice_months ? t("lx_ext_val", { n: mo(r.extended_notice_months), d: day(r.extended_last_day) }) : t(r.extended_undetermined ? "lx_ext_undet" : "lx_ext_none"), "total");
        } else if (salary !== null) {
          h += row(t("lx_r_base"), e(r.monthly_amount)) + row(t("lx_r_sev"), e(r.severance), "total");
        }
      }
      h += "</tbody></table></div>";
      var notes = [];
      if (r.notification_boundary) notes.push(t("lx_note_boundary", { y: r.seniority_at_notification.years, n: mo(r.notice_months_if_day_excluded) }));
      if (emp && r.small_employer_option) {
        if (r.extended_notice_months) notes.push(t("lx_note_option", { n: mo(r.extended_notice_months), d: day(r.extended_last_day) }));
        else notes.push(t(r.extended_undetermined ? "lx_note_undet" : "lx_note_option_none"));
      }
      if (emp && !r.small_employer_option && salary !== null && periods) {
        var w = 0, yy = 0;
        periods.forEach(function (p) { w += p[0] * p[1]; yy += p[0]; });
        var pc = function (x) { return fmt(x / 100, x % 100 ? 2 : 0) + sp + "%"; };
        notes.push(t("lx_note_pt", { s: e(salary), c: pc(cur), w: fmt(w / yy / 100, 2) + sp + "%", a: e(r.monthly_amount) }));
      }
      notes.push(t(emp ? "lx_note_leave" : "lx_note_resign"));
      notes.push(t("lx_note_fixed"));
      notes.push(t("lx_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ German property purchase costs (Grunderwerbsteuer)
  // Same rules as the grunderwerbde engine of the CalcPronto AI tools: transfer tax at the rate of the Land in force on
  // 4 December 2026 (hundredths of a %), rounded down to the euro (§ 11 GrEStG), none up to 2 500 € or within the family
  // (§ 3), movable items not taxed; notary and land registry fees by table B of the GNotKG (§ 34), usual purchase.
  // Integer cents.
  var Grunderwerb = {
    CODES: ["BW", "BY", "BE", "BB", "HB", "HH", "HE", "MV", "NI", "NW", "RP", "SL", "SN", "ST", "SH", "TH"],
    RATE: { BW: 500, BY: 350, BE: 600, BB: 650, HB: 550, HH: 550, HE: 600, MV: 600, NI: 500, NW: 650, RP: 500, SL: 650, SN: 550, ST: 500, SH: 650, TH: 500 },
    FIRST: [500, 1500],
    STEPS: [[2000, 500, 400], [10000, 1000, 600], [25000, 3000, 800], [50000, 5000, 1000], [200000, 15000, 2700], [500000, 30000, 5000],
            [5000000, 50000, 8000], [10000000, 200000, 13000], [20000000, 250000, 15000], [30000000, 500000, 28000], [0, 1000000, 12000]],
    MIN: 1500, FREE: 250000, MAXP: 10000000000, MAXB: 1000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    tableB: function (v) {
      var G = Grunderwerb, fee = G.FIRST[1], lower = G.FIRST[0] * 100;
      for (var i = 0; i < G.STEPS.length; i++) {
        var up = G.STEPS[i][0], step = G.STEPS[i][1] * 100;
        if (v <= lower) break;
        var top = up ? Math.min(v, up * 100) : v;
        fee += Math.ceil((top - lower) / step) * G.STEPS[i][2];
        if (!up) break;
        lower = up * 100;
      }
      return fee;
    },
    fee: function (v, f, mn) { return Math.max(Grunderwerb.rdiv(Grunderwerb.tableB(v) * f, 10), mn); },
    tax: function (base, rate, rel) {
      if (rel !== "none" || base <= Grunderwerb.FREE) return 0;
      return Math.floor(base * rate / 1000000) * 100;
    },
    block: function (fees) {
      var G = Grunderwerb, f = fees.reduce(function (a, x) { return a + x; }, 0), post = Math.min(G.rdiv(f * 20, 100), 2000), vat = G.rdiv((f + post) * 19, 100);
      return { lines: fees, fees: f, post: post, vat: vat, total: f + post + vat };
    },
    // o: {price, state, movables, charge (cents), broker (hundredths of a %), rel: none | spouse | direct_line}
    compute: function (o) {
      var G = Grunderwerb, rate = G.RATE[o.state], base = o.price - o.movables;
      var tax = G.tax(base, rate, o.rel), full = G.tax(o.price, rate, o.rel);
      var exempt = o.rel === "spouse" ? "spouse" : (o.rel === "direct_line" ? "direct" : (base <= G.FREE ? "free" : null));
      var notary = G.block([G.fee(o.price, 20, 12000), G.fee(o.price, 5, G.MIN), G.fee(o.price, 5, G.MIN)]);
      var reg = [G.fee(base, 5, G.MIN), G.fee(base, 10, G.MIN), 2500], registry = reg[0] + reg[1] + reg[2];
      var cn = o.charge ? G.block([G.fee(o.charge, 10, 6000)]) : null, cr = o.charge ? G.fee(o.charge, 10, G.MIN) : 0;
      var ct = (cn ? cn.total : 0) + cr, broker = G.rdiv(o.price * o.broker, 10000), nr = notary.total + registry + ct, total = tax + nr + broker;
      var states = G.CODES.slice().sort(function (a, b) { return G.RATE[a] - G.RATE[b] || G.CODES.indexOf(a) - G.CODES.indexOf(b); })
        .map(function (c) { return { state: c, rate: G.RATE[c], tax: G.tax(base, G.RATE[c], o.rel) }; });
      return { rate: rate, base: base, tax: tax, exempt: exempt, saving: full - tax, notary: notary, reg: reg, registry: registry,
               purchaseNR: notary.total + registry, chargeNotary: cn, chargeRegistry: cr, chargeTotal: ct, broker: broker,
               notaryRegistry: nr, total: total, totalPct: G.rdiv(total * 10000, o.price), grand: o.price + total, states: states };
    },
    pct: function (h) { return fmt(h / 100, h % 100 ? (h % 10 ? 2 : 1) : 0) + (CP.lang === "en" ? "%" : " %"); },
    render: function () {
      var G = Grunderwerb, out = $("#result");
      var raw = String($("#gw-price").value || "").trim(), price = num(raw);
      var mov = num($("#gw-movables").value || "0"), chg = num($("#gw-charge").value || "0"), br = num($("#gw-broker").value || "0");
      var state = $("#gw-state").value, relv = $("#gw-rel").value, rel = relv === "direct" ? "direct_line" : relv;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      if (raw === "" || !isFinite(price)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var p = Math.round(price * 100);
      if (p < 100 || p > G.MAXP || Math.abs(price * 100 - p) > 1e-6) { hint("gw_err_price"); return; }
      var m = Math.round(mov * 100), c = Math.round(chg * 100), b = Math.round(br * 100);
      if (!isFinite(mov) || mov < 0 || m >= p || Math.abs(mov * 100 - m) > 1e-6) { hint("gw_err_movables"); return; }
      if (!isFinite(chg) || chg < 0 || c > G.MAXP || Math.abs(chg * 100 - c) > 1e-6) { hint("gw_err_price"); return; }
      if (!isFinite(br) || br < 0 || b > G.MAXB || Math.abs(br * 100 - b) > 1e-6) { hint("gw_err_broker"); return; }
      var r = G.compute({ price: p, state: state, movables: m, charge: c, broker: b, rel: rel });
      var e = function (x) { return money(x / 100, "EUR"); }, pct = G.pct, sn = function (code) { return t("bn_st_" + code); };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("gw_big")) + "</span><strong>" + e(r.total) + "</strong></div>";
      h += "<p class='small'>" + esc(t("gw_share", { p: pct(r.totalPct) })) + "</p>";
      h += kv(t("gw_r_tax", { r: pct(r.rate) }), e(r.tax)) + kv(t("gw_r_notary"), e(r.notary.total)) + kv(t("gw_r_registry"), e(r.registry));
      if (c) h += kv(t("gw_r_charge"), e(r.chargeTotal));
      if (b) h += kv(t("gw_r_broker", { r: pct(b) }), e(r.broker));
      h += kv(t("gw_r_total"), e(r.total), "total") + kv(t("gw_r_all"), e(r.grand));
      h += chart([{ l: t("gw_ch_tax"), v: r.tax }, { l: t("gw_ch_notary"), v: r.notaryRegistry }, { l: t("gw_ch_broker"), v: r.broker }]);
      var row = function (label, k, v, strong) { return "<tr><th>" + (strong ? "<b>" + esc(label) + "</b>" : esc(label)) + "</th><td>" + k + "</td><td>" + (strong ? "<b>" + v + "</b>" : v) + "</td></tr>"; };
      h += "<p class='small'><b>" + esc(t("gw_h_fees")) + "</b></p><div class='table-wrap'><table class='data' id='gw-fees'><thead><tr><th>" + esc(t("gw_col_item")) +
           "</th><th>" + esc(t("gw_col_kv")) + "</th><th>" + esc(t("gw_col_amount")) + "</th></tr></thead><tbody>";
      h += row(t("gw_i_contract"), "21100", e(r.notary.lines[0])) + row(t("gw_i_vollzug"), "22110", e(r.notary.lines[1])) + row(t("gw_i_betreuung"), "22200", e(r.notary.lines[2])) +
           row(t("gw_i_post"), "32005", e(r.notary.post)) + row(t("gw_i_vat"), "32014", e(r.notary.vat)) + row(t("gw_i_sub_notary"), "", e(r.notary.total), true) +
           row(t("gw_i_vormerkung"), "14150", e(r.reg[0])) + row(t("gw_i_owner"), "14110", e(r.reg[1])) + row(t("gw_i_delete"), "14152", e(r.reg[2])) +
           row(t("gw_i_sub_registry"), "", e(r.registry), true);
      if (r.chargeNotary) {
        h += row(t("gw_i_charge_notary"), "21200", e(r.chargeNotary.lines[0])) + row(t("gw_i_post"), "32005", e(r.chargeNotary.post)) + row(t("gw_i_vat"), "32014", e(r.chargeNotary.vat)) +
             row(t("gw_i_charge_registry"), "14121", e(r.chargeRegistry)) + row(t("gw_r_charge"), "", e(r.chargeTotal), true);
      }
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("gw_h_states")) + "</b></p><div class='table-wrap'><table class='data' id='gw-states'><thead><tr><th>" + esc(t("gw_col_state")) +
           "</th><th>" + esc(t("gw_col_rate")) + "</th><th>" + esc(t("gw_col_tax")) + "</th></tr></thead><tbody>";
      r.states.forEach(function (x) {
        var cell = function (v) { return x.state === state ? "<b>" + v + "</b>" : v; };
        h += "<tr><th>" + cell(esc(sn(x.state))) + "</th><td>" + cell(pct(x.rate)) + "</td><td>" + cell(e(x.tax)) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [];
      if (r.exempt === "spouse") notes.push(t("gw_note_spouse"));
      else if (r.exempt === "direct") notes.push(t("gw_note_direct"));
      else if (r.exempt === "free") notes.push(t("gw_note_threshold"));
      else notes.push(t("gw_note_rate", { r: pct(r.rate), s: sn(state) }));
      if (m && r.saving > 0) notes.push(t("gw_note_movables", { m: e(m), x: e(r.saving) }));
      if (state === "HB") notes.push(t("gw_note_bremen"));
      if (state === "BY") notes.push(t("gw_note_bavaria"));
      notes.push(t("gw_note_scope"));
      if (b) notes.push(t("gw_note_broker"));
      if (r.tax) notes.push(t("gw_note_due"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French debt-to-income ratio (taux d'endettement, HCSF)
  // Same rules as the debtratiofr engine of the CalcPronto AI tools (décision D-HCSF-2021-7 amended in 2023): yearly
  // loan charges of all the loans, insurance included, over yearly income, maximum over the years of the loans, 35 %.
  // Integers only: charges in cents, income in hundredths of a cent (rents x retained %), ratios in hundredths of a %.
  var DebtRatio = {
    MAT: 300, MAT_DEF: 324, TERM_DEFAULT: 300, MAX_INCOME: 1000000000, MAX_PAY: 100000000, MAX_CAP: 10000000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    fdiv: function (a, b) { var m = ((a % b) + b) % b; return (a - m) / b; },
    overlap: function (s, n, y) { var f = 12 * (y - 1) + 1, l = 12 * y; return Math.max(0, Math.min(s + n - 1, l) - Math.max(s, f) + 1); },
    yearly: function (loans, years) {
      var out = [];
      for (var y = 1; y <= years; y++) { var c = 0; loans.forEach(function (L) { c += L.pay * DebtRatio.overlap(L.start, L.months, y); }); out.push(c); }
      return out;
    },
    // charges (cents) / income (hundredths of a cent), in hundredths of a percent, rounded half up
    pct: function (charges, inc100) { var n = BigInt(charges) * 1000000n, d = BigInt(inc100); return Number((2n * n + d) / (2n * d)); },
    ok: function (charges, a100) { return 10000 * charges <= 35 * a100; },
    largest: function (a100, existing, months) {
      var D = DebtRatio, years = Math.ceil(months / 12), ex = D.yearly(existing, years), best = null;
      for (var y = 1; y <= years; y++) {
        var cap = D.fdiv(35 * a100 - 10000 * ex[y - 1], 10000 * D.overlap(1, months, y));
        if (best === null || cap < best) best = cap;
      }
      return Math.max(0, best);
    },
    ins: function (cap, im) { return DebtRatio.rdiv(cap * im, 1200000); },
    maxPrincipal: function (budget, rm, n, im) {
      if (budget <= 0) return 0;
      var cost = function (e) { return Prepay.pay(e * 100, rm, n) + DebtRatio.ins(e * 100, im); };
      var lo = 0, hi = Math.floor(budget * n / 100) + 1;
      while (cost(hi) <= budget) hi *= 2;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (cost(mid) <= budget) lo = mid; else hi = mid; }
      return lo;
    },
    // o: {income, rent, deduct (cents), retained (%), loans: [{pay (cents), months}], mode ('amount' | 'payment' | 'none'),
    // cap (cents), rm, im (thousandths of a percent), pay (cents), months, def (months), tol (bool)}
    compute: function (o) {
      var D = DebtRatio, inc100 = 100 * o.income + o.rent * o.retained - 100 * o.deduct;
      if (inc100 <= 0) return { error: "income" };
      var a100 = 12 * inc100, existing = o.loans.map(function (L) { return { pay: L.pay, start: 1, months: L.months }; });
      var nw = [], loan = null, months = null;
      if (o.mode === "amount") {
        months = o.months;
        var p = Prepay.pay(o.cap, o.rm, months), i = D.ins(o.cap, o.im);
        nw = [{ pay: p + i, start: 1, months: months }]; loan = { pay: p + i, excl: p, ins: i };
      } else if (o.mode === "payment") {
        months = o.months; nw = [{ pay: o.pay, start: 1, months: months }]; loan = { pay: o.pay };
      }
      var all = existing.concat(nw), horizon = all.length ? Math.max.apply(null, all.map(function (L) { return L.start + L.months - 1; })) : 12;
      var years = Math.ceil(horizon / 12), ch = D.yearly(all, years), ex = D.yearly(existing, years);
      var m1 = 0, exm1 = 0;
      all.forEach(function (L) { if (L.start === 1) m1 += L.pay; });
      existing.forEach(function (L) { exm1 += L.pay; });
      var worst = 0;
      for (var k = 1; k < years; k++) if (ch[k] > ch[worst]) worst = k;
      var term = months !== null ? months : D.TERM_DEFAULT, maxPay = D.largest(a100, existing, term);
      var periods = [];
      ch.forEach(function (c, idx) {
        var last = periods[periods.length - 1];
        if (last && last.c === c) last.b = idx + 1; else periods.push({ a: idx + 1, b: idx + 1, c: c });
      });
      periods.forEach(function (P) { P.avg = D.rdiv(P.c, 12); P.pct = D.pct(P.c, a100); P.ok = D.ok(P.c, a100); });
      var left100 = inc100 - 100 * m1;
      var r = { income: D.rdiv(inc100, 100), annual: D.rdiv(a100, 100), rentRet: D.rdiv(o.rent * o.retained, 100),
                exM1: exm1, exPct: D.pct(ex[0], a100), exPct1: D.pct(exm1, inc100), exOk: D.ok(Math.max.apply(null, ex), a100),
                maxPay: maxPay, term: term, periods: periods, loan: loan, n: all.length };
      if (loan) {
        var total = months + o.def;
        r.m1 = m1; r.first = D.pct(m1, inc100); r.pct = D.pct(ch[worst], a100); r.worst = worst + 1; r.charges = ch[worst];
        r.ok = D.ok(ch[worst], a100); r.left = left100 >= 0 ? D.rdiv(left100, 100) : -D.rdiv(-left100, 100);
        r.margin = maxPay - loan.pay;
        r.matOk = total <= D.MAT || (o.def > 0 && o.tol && total <= D.MAT_DEF && months <= D.MAT);
        r.maturity = total; r.compliant = r.ok && r.matOk;
        if (o.mode === "amount") r.maxCap = D.maxPrincipal(maxPay, o.rm, months, o.im);
      } else {
        r.charges = ex[0]; r.compliant = r.exOk;
      }
      return r;
    },
    pctText: function (h) { return fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); },
    read: function () {
      var v = function (id) { var x = num($("#" + id).value); return isFinite(x) ? x : 0; };
      var income = num($("#dr-income").value), mode = $("#dr-mode").value;
      $("#dr-amount-box").hidden = mode !== "amount";
      $("#dr-payment-box").hidden = mode !== "payment";
      $("#dr-term-box").hidden = mode === "none";
      if (!isFinite(income) || income < 0) return { hint: "fill_fields" };
      var loans = [];
      for (var i = 1; i <= 2; i++) {
        var p = v("dr-p" + i), m = v("dr-m" + i);
        if (p > 0 || m > 0) {
          if (!(p > 0) || !(m >= 1 && m <= 600 && m === Math.floor(m))) return { hint: "dr_err_term" };
          loans.push({ pay: Math.round(p * 100), months: m });
        }
      }
      var o = { income: Math.round(income * 100), rent: Math.round(v("dr-rent") * 100), retained: Math.round(v("dr-retained")),
                deduct: Math.round(v("dr-deduct") * 100), loans: loans, mode: mode, def: Math.round(v("dr-def")), tol: $("#dr-tol").checked };
      if (o.retained < 0 || o.retained > 100 || o.def < 0 || o.def > 60) return { hint: "fill_fields" };
      if (o.income > DebtRatio.MAX_INCOME || o.rent > DebtRatio.MAX_INCOME || loans.some(function (L) { return L.pay > DebtRatio.MAX_PAY; })) return { hint: "dr_max" };
      if (mode !== "none") {
        var years = num($("#dr-years").value);
        if (!(years > 0 && years <= 40 && Math.round(years * 12) === years * 12)) return { hint: "dr_err_term" };
        o.months = Math.round(years * 12);
        if (mode === "amount") {
          var cap = num($("#dr-amount").value), rate = num($("#dr-rate").value), ins = v("dr-ins");
          if (!(cap > 0) || !(rate >= 0 && rate <= 20) || ins < 0 || ins > 5) return { hint: "fill_fields" };
          if (Math.round(cap * 100) > DebtRatio.MAX_CAP) return { hint: "dr_max" };
          o.cap = Math.round(cap * 100); o.rm = Math.round(rate * 1000); o.im = Math.round(ins * 1000);
        } else {
          var pay = num($("#dr-pay").value);
          if (!(pay > 0)) return { hint: "fill_fields" };
          if (Math.round(pay * 100) > DebtRatio.MAX_PAY) return { hint: "dr_max" };
          o.pay = Math.round(pay * 100);
        }
      }
      return { o: o };
    },
    render: function () {
      var D = DebtRatio, out = $("#result"), rd = D.read();
      if (rd.hint) { out.innerHTML = "<p class='hint'>" + esc(t(rd.hint)) + "</p>"; return; }
      var r = D.compute(rd.o);
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("dr_err_income")) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); }, P = D.pctText;
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var yrs = function (m) { return fmt(m / 12, m % 12 ? 1 : 0); };
      var h = "<div class='big'><span>" + t(r.loan ? "dr_big" : "dr_big_now") + "</span><strong>" + P(r.loan ? r.pct : r.exPct) + "</strong></div>";
      h += "<p class='" + ((r.loan ? r.ok : r.exOk) ? "small" : "warn") + "' id='dr-verdict'><b>" + esc(t(r.loan ? (r.ok ? "dr_ok" : "dr_ko") : (r.exOk ? "dr_ok" : "dr_ko"))) + "</b></p>";
      h += kv(t("dr_income_ret"), e(r.income));
      if (r.loan) {
        h += kv(t("dr_new_pay"), e(r.loan.pay) + (r.loan.ins !== undefined && r.loan.ins > 0 ? " <small>(" + esc(t("dr_new_detail", { p: e(r.loan.excl), i: e(r.loan.ins) })) + ")</small>" : ""));
        h += kv(t("dr_charges1"), e(r.m1));
        h += kv(t("dr_first"), P(r.first));
        if (r.n > 1) h += kv(t("dr_current"), P(r.exPct));
      } else {
        h += kv(t("dr_charges1"), e(r.exM1));
      }
      h += kv(t("dr_max_pay", { y: yrs(r.term) }), e(r.maxPay), "total");
      if (r.maxCap !== undefined) h += kv(t("dr_max_amount"), e(r.maxCap * 100));
      if (r.loan) {
        h += kv(t(r.margin >= 0 ? "dr_margin" : "dr_over"), e(Math.abs(r.margin)));
        h += kv(t("dr_left"), e(r.left));
        h += kv(t("dr_maturity"), esc(t(r.matOk ? "dr_mat_ok" : "dr_mat_ko", { y: yrs(r.maturity) })));
        h += chart([{ l: t("dr_ch_charges"), v: r.m1 }, { l: t("dr_ch_left"), v: Math.max(r.left, 0) }]);
      }
      if (r.n) {
        h += "<p class='small'><b>" + esc(t("dr_by_year")) + "</b></p><div class='table-wrap'><table class='data' id='dr-by'><thead><tr><th>" + esc(t("dr_col_years")) +
             "</th><th>" + esc(t("dr_col_charges")) + "</th><th>" + esc(t("dr_col_ratio")) + "</th></tr></thead><tbody>";
        r.periods.forEach(function (p) {
          var lab = p.a === p.b ? t("dr_year_1", { a: p.a }) : t("dr_years_ab", { a: p.a, b: p.b }), cell = function (x) { return p.ok ? x : "<b>" + x + "</b>"; };
          h += "<tr><th>" + esc(lab) + "</th><td>" + e(p.c) + "</td><td>" + cell(P(p.pct)) + "</td></tr>";
        });
        h += "</tbody></table></div>";
      }
      var notes = [];
      if (r.loan) notes.push(t("dr_note_calc", { c: e(r.charges), y: r.worst, i: e(r.annual), r: P(r.pct) }));
      else notes.push(t("dr_note_now", { c: e(r.charges), i: e(r.annual), r: P(r.exPct) }));
      notes.push(t("dr_note_rule"));
      if (r.loan && !r.matOk) notes.push(t("dr_note_mat"));
      if (r.loan && !r.compliant) notes.push(t("dr_note_flex"));
      if (r.loan && r.first !== r.pct) notes.push(t("dr_note_year"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French borrower insurance (assurance emprunteur)
  // Same rules as the loaninsfr engine of the CalcPronto AI tools: premium of each insured person = base x rate x
  // share / 12 rounded half up to the cent (base: capital borrowed, or capital still due before each payment), cost per
  // month, over the next 8 years and until the end (code de la consommation L313-8), saving of a switch after k payments
  // (loi Lemoine), health questionnaire rule (code des assurances L113-2-1: 200 000 € per person, end before 60).
  // Integers only: amounts in cents, rates in thousandths of a percent, shares in %.
  var LoanIns = {
    PD: 120000000, CAP_Q: 20000000, AGE: 60, H8: 96, MAX_CAP: 1000000000, MAX_PREM: 1000000, MAX_FEES: 10000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    schedule: function (cap, rm, n) {
      var P = Prepay, pay = P.pay(cap, rm, n), crd = cap, before = [];
      for (var m = 1; m <= n; m++) {
        before.push(crd);
        if (crd === 0) continue;
        var it = P.rdiv(crd * rm, P.MD);
        if (m === n || crd + it <= pay) crd = 0; else crd -= pay - it;
      }
      return { pay: pay, before: before };
    },
    prem: function (base, rm, q) { return LoanIns.rdiv(base * rm * q, LoanIns.PD); },
    premiums: function (basis, fixed, persons, key, cap, before) {
      return before.map(function (crd) {
        if (basis === "premium") return fixed;
        var base = basis === "initial" ? cap : crd, s = 0;
        persons.forEach(function (p) { s += LoanIns.prem(base, p[key], p.q); });
        return s;
      });
    },
    sum: function (a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; },
    stats: function (a) {
      var lo = Math.min.apply(null, a), hi = Math.max.apply(null, a);
      return { first: a[0], low: lo, high: hi, avg: LoanIns.rdiv(LoanIns.sum(a), a.length), constant: lo === hi };
    },
    age: function (age, rest) {
      var sure = (LoanIns.AGE - 1 - age) * 12, no = (LoanIns.AGE - age) * 12;
      return age >= LoanIns.AGE || rest >= no ? "no" : (rest <= sure ? "yes" : "depends");
    },
    // o: {cap, rm, n, k, persons: [{q, c, nw (thousandths of a %), age (or null)}], cb, nb ('initial' | 'remaining' |
    // 'premium'), cp, np (cents a month, for 'premium'), fees (cents)}
    compute: function (o) {
      var L = LoanIns, sch = L.schedule(o.cap, o.rm, o.n), before = sch.before, k = o.k, rest = o.n - k;
      var cur = L.premiums(o.cb, o.cp, o.persons, "c", o.cap, before), nw = L.premiums(o.nb, o.np, o.persons, "nw", o.cap, before);
      var h = Math.min(L.H8, rest), crd = before[k];
      var side = function (a) {
        var st = L.stats(a.slice(k)), wh = L.stats(a);
        return { first: st.first, low: st.low, high: st.high, avg: st.avg, constant: st.constant, c8: L.sum(a.slice(k, k + h)),
                 end: L.sum(a.slice(k)), whole: L.sum(a), whole8: L.sum(a.slice(0, L.H8)), wfirst: wh.first, wavg: wh.avg, wconst: wh.constant };
      };
      var c = side(cur), w = side(nw), paid = L.sum(cur.slice(0, k));
      var saving = c.end - w.end - o.fees, s8 = c.c8 - w.c8 - o.fees, be = null;
      if (o.fees > 0) {
        var acc = 0;
        for (var j = k; j < o.n; j++) { acc += cur[j] - nw[j]; if (acc >= o.fees) { be = j - k + 1; break; } }
      }
      var q = o.persons.map(function (p) {
        var ins = L.rdiv(crd * p.q, 100), amountOk = ins <= L.CAP_Q, st = p.age === null ? "unknown" : L.age(p.age, rest), waived;
        if (!amountOk || st === "no") waived = false; else if (st === "yes") waived = true; else waived = null;
        return { ins: ins, amountOk: amountOk, age: st, waived: waived, endMin: p.age === null ? null : p.age + Math.floor(rest / 12) };
      });
      var share = o.persons.reduce(function (a, p) { return a + p.q; }, 0);
      return { pay: sch.pay, crd: crd, rest: rest, k: k, cur: c, nw: w, paid: paid, saving: saving, s8: s8, m1: cur[k] - nw[k],
               perYear: saving >= 0 ? L.rdiv(saving * 12, rest) : -L.rdiv(-saving * 12, rest), be: be, fees: o.fees,
               withSwitch: paid + w.end + o.fees, without: paid + c.end, q: q, share: share };
    },
    read: function () {
      var v = function (id) { var x = num($("#" + id).value); return isFinite(x) ? x : 0; };
      var two = $("#li-persons").value === "2", cb = $("#li-cb").value, nb = $("#li-nb").value;
      $("#li-p2-box").hidden = !two;
      $("#li-cp-box").hidden = cb !== "premium"; $("#li-np-box").hidden = nb !== "premium";
      $all(".li-cur-rate").forEach(function (el) { el.hidden = cb === "premium"; });
      $all(".li-new-rate").forEach(function (el) { el.hidden = nb === "premium"; });
      var cap = num($("#li-amount").value), rate = num($("#li-rate").value), years = num($("#li-years").value), el = v("li-elapsed");
      if (!(cap > 0) || !(rate >= 0 && rate <= 20)) return { hint: "fill_fields" };
      if (Math.round(cap * 100) > LoanIns.MAX_CAP) return { hint: "li_max" };
      if (!(years > 0 && years <= 40 && Math.round(years * 12) === years * 12)) return { hint: "li_err_term" };
      var n = Math.round(years * 12), k = Math.round(el * 12);
      if (!(el >= 0 && k === el * 12 && k < n)) return { hint: "li_err_term" };
      var persons = [];
      for (var i = 1; i <= (two ? 2 : 1); i++) {
        var q = num($("#li-q" + i).value), c = num($("#li-c" + i).value), w = num($("#li-n" + i).value), a = $("#li-a" + i).value.trim();
        if (!(q >= 1 && q <= 100 && q === Math.floor(q))) return { hint: "li_err_rate" };
        if (cb !== "premium" && !(c > 0 && c <= 5 && Math.round(c * 1000) > 0)) return { hint: "li_err_rate" };
        if (nb !== "premium" && !(w > 0 && w <= 5 && Math.round(w * 1000) > 0)) return { hint: "li_err_rate" };
        var age = null;
        if (a !== "") { age = num(a); if (!(age >= 18 && age <= 100 && age === Math.floor(age))) return { hint: "li_err_age" }; }
        persons.push({ q: q, c: cb === "premium" ? 0 : Math.round(c * 1000), nw: nb === "premium" ? 0 : Math.round(w * 1000), age: age });
      }
      var o = { cap: Math.round(cap * 100), rm: Math.round(rate * 1000), n: n, k: k, persons: persons, cb: cb, nb: nb,
                cp: Math.round(v("li-cp") * 100), np: Math.round(v("li-np") * 100), fees: Math.round(v("li-fees") * 100) };
      if ((cb === "premium" && !(o.cp > 0)) || (nb === "premium" && !(o.np > 0)) || o.fees < 0) return { hint: "fill_fields" };
      if (o.cp > LoanIns.MAX_PREM || o.np > LoanIns.MAX_PREM || o.fees > LoanIns.MAX_FEES) return { hint: "li_max" };
      return { o: o };
    },
    render: function () {
      var L = LoanIns, out = $("#result"), rd = L.read();
      if (rd.hint) { out.innerHTML = "<p class='hint'>" + esc(t(rd.hint)) + "</p>"; return; }
      var o = rd.o, r = L.compute(o), e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var month = function (s) { return s.constant ? e(s.first) : esc(t("li_first_avg", { f: e(s.first), a: e(s.avg) })); };
      var h = "<div class='big'><span>" + t(r.saving >= 0 ? "li_big" : "li_big_loss") + "</span><strong>" + e(Math.abs(r.saving)) + "</strong></div>";
      h += "<p class='" + (r.saving > 0 ? "small" : "warn") + "' id='li-verdict'><b>" + esc(t(r.saving > 0 ? "li_ok" : "li_ko")) + "</b></p>";
      h += kv(t("li_cur_month"), month(r.cur));
      h += kv(t("li_new_month"), month(r.nw));
      h += kv(t(r.m1 >= 0 ? "li_save_month" : "li_more_month"), e(Math.abs(r.m1)));
      h += kv(t("li_save_year"), (r.perYear < 0 ? "−" : "") + e(Math.abs(r.perYear)));
      h += kv(t("li_save_8", { y: fmt(Math.min(r.rest, L.H8) / 12, Math.min(r.rest, L.H8) % 12 ? 1 : 0) }), (r.s8 < 0 ? "−" : "") + e(Math.abs(r.s8)), "total");
      if (r.fees) {
        h += kv(t("li_fees_kv"), e(r.fees));
        h += kv(t("li_breakeven"), r.be === null ? "—" : esc(t("li_months", { m: r.be })));
      }
      h += kv(t("li_crd", { m: r.k }), e(r.crd));
      h += kv(t("li_payment"), e(r.pay));
      h += kv(t("li_total_with"), e(r.withSwitch));
      h += kv(t("li_total_without"), e(r.without));
      if (r.saving > 0) h += chart([{ l: t("li_ch_new"), v: r.nw.end + r.fees }, { l: t("li_ch_save"), v: r.saving }]);
      var row = function (lab, a, b) { return "<tr><th>" + esc(lab) + "</th><td>" + a + "</td><td>" + b + "</td></tr>"; };
      h += "<p class='small'><b>" + esc(t("li_table")) + "</b></p><div class='table-wrap'><table class='data' id='li-costs'><thead><tr><th></th><th>" +
           esc(t("li_col_cur")) + "</th><th>" + esc(t("li_col_new")) + "</th></tr></thead><tbody>";
      h += row(t("li_row_month"), e(r.cur.first), e(r.nw.first));
      if (!r.cur.constant || !r.nw.constant) {
        h += row(t("li_row_low"), e(r.cur.low), e(r.nw.low));
        h += row(t("li_row_high"), e(r.cur.high), e(r.nw.high));
        h += row(t("li_row_avg"), e(r.cur.avg), e(r.nw.avg));
      }
      h += row(t("li_row_8", { y: fmt(Math.min(r.rest, L.H8) / 12, Math.min(r.rest, L.H8) % 12 ? 1 : 0) }), e(r.cur.c8), e(r.nw.c8));
      h += row(t("li_row_end", { m: r.rest }), e(r.cur.end), e(r.nw.end));
      h += row(t("li_row_whole8"), e(r.cur.whole8), e(r.nw.whole8));
      h += row(t("li_row_whole", { m: o.n }), e(r.cur.whole), e(r.nw.whole));
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("li_q_title")) + "</b></p>";
      r.q.forEach(function (x, i) {
        var key = x.waived === true ? "li_q_yes" : (!x.amountOk ? "li_q_amount" : (x.age === "no" ? "li_q_age" : (x.age === "depends" ? "li_q_depends" : "li_q_noage")));
        h += "<p class='small li-q'>" + esc(t(key, { n: i + 1, x: e(x.ins), a: x.endMin })) + "</p>";
      });
      var notes = [t("li_note_calc", { c: e(r.cur.end), n: e(r.nw.end), f: r.fees ? t("li_note_fees", { f: e(r.fees) }) : "", s: (r.saving < 0 ? "−" : "") + e(Math.abs(r.saving)), m: r.rest })];
      if (o.cb === "remaining" || o.nb === "remaining") notes.push(t("li_note_rem"));
      if (r.share < 100) notes.push(t("li_note_share"));
      notes.push(t("li_note_rule"));
      notes.push(t("li_note_l313"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French debt consolidation (rachat de crédits)
  // Same rules as the rachatfr engine of the CalcPronto AI tools (code de la consommation art. L314-10 to L314-13,
  // R314-18, annex to R314-20, L312-34, D312-15, R313-25; arrêté du 24 août 2006; usury thresholds 2026-Q4): money in
  // integer cents, schedule by Prepay.pay / Prepay.amort, APR by the same bisection as the engine (IEEE doubles).
  var Rachat = {
    MD: 1200000, SIX: 200000, THR: 1000000, SHARE: 60, MAX: 500000000, MAX_PAY: 10000000, MAX_FEES: 50000000, STEPS: 100,
    UC: [[300000, 2360, "rc_cat_c1"], [600000, 1576, "rc_cat_c2"], [null, 856, "rc_cat_c3"]],
    UR: [[120, 409, "rc_cat_r1"], [240, 468, "rc_cat_r2"], [null, 540, "rc_cat_r3"]],
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    // legal maximum indemnity of a loan repaid in full (cents)
    ira: function (kind, crd, n, interest, rm) {
      var R = Rachat;
      if (kind === "mortgage") {
        var six = R.rdiv(crd * rm, R.SIX), three = R.rdiv(crd * 3, 100);
        return { legal: Math.min(six, three), six: six, three: three, basis: six <= three ? "six" : "three" };
      }
      if (kind === "revolving") return { legal: 0, basis: "revolving" };
      if (crd <= R.THR) return { legal: 0, basis: "under", pm: null, pct: 0, cap: interest };
      var pm = n > 12 ? 10 : 5, pct = R.rdiv(crd * pm, 1000);
      return { legal: Math.min(pct, interest), basis: pct <= interest ? "pct" : "cap", pm: pm, pct: pct, cap: interest };
    },
    usury: function (cat, amount, n) {
      var list = cat === "real_estate" ? Rachat.UR : Rachat.UC, x = cat === "real_estate" ? n : amount;
      for (var i = 0; i < list.length; i++) {
        var b = list[i][0];
        if (b === null || (cat === "real_estate" ? x < b : x <= b)) return { thr: list[i][1], label: list[i][2] };
      }
    },
    pv: function (r, flows) {
      var v = 1.0 / (1.0 + r), acc = 0.0;
      for (var k = flows.length - 1; k >= 0; k--) acc = (acc + flows[k]) * v;
      return acc;
    },
    apr: function (net, flows) {
      var s = 0;
      for (var k = 0; k < flows.length; k++) s += flows[k];
      if (s <= net) return 0.0;
      var lo = 0.0, hi = 1.0;
      for (var it = 0; it < Rachat.STEPS; it++) {
        var mid = (lo + hi) / 2;
        if (Rachat.pv(mid, flows) > net) lo = mid; else hi = mid;
      }
      var r = (lo + hi) / 2, a = 1.0;
      for (var m = 0; m < 12; m++) a *= 1.0 + r;
      return a - 1.0;
    },
    flows: function (cap, rm, n, ins, inApr) {
      var pay = Prepay.pay(cap, rm, n), am = Prepay.amort(cap, rm, pay, n), x = inApr ? ins : 0, f = [];
      for (var k = 1; k < am.count; k++) f.push(pay + x);
      f.push(am.last + x);
      return { pay: pay, interest: am.interest, last: am.last, count: am.count, flows: f };
    },
    maxRate: function (amount, n, insm, inApr, aprFees, thr) {
      var R = Rachat, ins = R.rdiv(amount * insm, R.MD), net = amount - aprFees;
      var ok = function (r100) { return R.apr(net, R.flows(amount, r100 * 10, n, ins, inApr).flows) * 10000 <= thr; };
      if (!ok(0)) return null;
      var lo = 0, hi = 2000;
      if (ok(hi)) return hi;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (ok(mid)) lo = mid; else hi = mid; }
      return lo;
    },
    // amount of the new loan (cents) and the loans with their interest left and indemnity
    amountOf: function (o) {
      var R = Rachat, items = o.loans.map(function (l) {
        var total = l.pay * l.n, interest = total - l.crd, lg = null, due = 0;
        if (l.rule === "legal_max") { lg = R.ira(l.kind, l.crd, l.n, interest, l.rm); due = lg.legal; }
        return { kind: l.kind, crd: l.crd, pay: l.pay, n: l.n, ins: l.ins, total: total, interest: interest, legal: lg, ira: due };
      });
      var crd = 0, ira = 0;
      items.forEach(function (x) { crd += x.crd; ira += x.ira; });
      var fees = o.fapp + o.fbrk + o.fgar + o.frel, costs = ira + fees;
      return { items: items, crd: crd, ira: ira, fees: fees, costs: costs, amount: crd + o.debts + o.cash + (o.fin ? costs : 0) };
    },
    // o: {loans: [{kind, crd, pay, n, ins (cents), rm (thousandths of a % or null), rule}], rm, n, insm, inApr, debts,
    // cash, fapp, fbrk, fgar, frel (cents), fin, hyp (booleans), income (cents or null)}
    compute: function (o) {
      var R = Rachat, A = R.amountOf(o), items = A.items;
      var sum = function (f) { var s = 0; items.forEach(function (x) { s += f(x); }); return s; };
      var crd = A.crd, ira = A.ira, fees = A.fees, amount = A.amount, upfront = o.fin ? 0 : A.costs, aprFees = o.fapp + o.fbrk + o.fgar;
      var mort = items.filter(function (x) { return x.kind === "mortgage"; });
      var re = 0;
      mort.forEach(function (x) { re += x.crd; });
      if (o.fin && mort.length) { mort.forEach(function (x) { re += x.ira; }); re += o.frel; }
      var above = 100 * re > R.SHARE * amount, exactly = 100 * re === R.SHARE * amount && mort.length > 0;
      var onlyMort = mort.length === items.length && o.debts === 0 && o.cash === 0, regime;
      if (!mort.length) regime = o.hyp ? "real_estate" : "consumer";
      else if (onlyMort || above || o.hyp) regime = "real_estate";
      else regime = "consumer";
      var cat = above ? "real_estate" : "consumer", u = R.usury(cat, amount, o.n);
      var ins = R.rdiv(amount * o.insm, R.MD), s = R.flows(amount, o.rm, o.n, ins, o.inApr), a = R.apr(amount - aprFees, s.flows);
      var newDue = amount + s.interest, newIns = ins * s.count, newMonthly = s.pay + ins, newPaid = newDue + newIns + upfront;
      var curPay = sum(function (x) { return x.pay; }), curIns = sum(function (x) { return x.ins; }), curMonthly = curPay + curIns;
      var curDue = o.debts + crd + sum(function (x) { return x.interest; }), curInsTotal = sum(function (x) { return x.ins * x.n; });
      var curPaid = curDue + curInsTotal, longest = Math.max.apply(null, items.map(function (x) { return x.n; }));
      return {
        items: items, amount: amount, crd: crd, ira: ira, fees: fees, upfront: upfront, re: re,
        share: R.rdiv(re * 10000, amount), regime: regime, exactly: exactly, cat: cat, thr: u.thr, catLabel: u.label,
        pay: s.pay, last: s.last, ins: ins, newMonthly: newMonthly, interest: s.interest, newIns: newIns, newDue: newDue,
        apr: Math.floor(a * 10000 + 0.5), usurious: a * 10000 > u.thr,
        maxRate: R.maxRate(amount, o.n, o.insm, o.inApr, aprFees, u.thr),
        curPay: curPay, curIns: curIns, curMonthly: curMonthly, curDue: curDue, curInsTotal: curInsTotal, longest: longest,
        save: curMonthly - newMonthly, curPaid: curPaid, newPaid: newPaid, extra: newPaid - curPaid - o.cash, termChange: o.n - longest,
        ratioCur: o.income === null ? null : R.rdiv(curMonthly * 10000, o.income),
        ratioNew: o.income === null ? null : R.rdiv(newMonthly * 10000, o.income)
      };
    },
    read: function () {
      var R = Rachat, cents = function (x) { return Math.round(x * 100); };
      var opt = function (id) { var s = $("#" + id).value.trim(); if (s === "") return 0; var x = num(s); return isFinite(x) ? x : NaN; };
      var count = +$("#rc-count").value, loans = [];
      for (var i = 1; i <= 4; i++) {
        var kind = $("#rc-k" + i).value;
        $("#rc-l" + i + "-box").hidden = i > count;
        $("#rc-r" + i + "-box").hidden = kind !== "mortgage";
      }
      for (var j = 1; j <= count; j++) {
        var k = $("#rc-k" + j).value, c = num($("#rc-c" + j).value), p = num($("#rc-p" + j).value), m = num($("#rc-m" + j).value);
        var ins = opt("rc-i" + j), rule = $("#rc-x" + j).value, rs = $("#rc-r" + j).value.trim(), rm = null;
        if (!(c > 0) || !(p > 0) || !(m >= 1 && m <= 480 && m === Math.floor(m)) || !(ins >= 0)) return { hint: "rc_err_loan" };
        if (cents(c) > R.MAX || cents(p) > R.MAX_PAY || cents(ins) > R.MAX_PAY) return { hint: "rc_max" };
        if (cents(p) * m < cents(c)) return { hint: "rc_err_loan" };
        if (k === "mortgage" && rule === "legal_max") {
          var r = num(rs);
          if (!(r >= 0 && r <= 30) || Math.abs(Math.round(r * 1000) - r * 1000) > 1e-6) return { hint: "rc_err_rate" };
          rm = Math.round(r * 1000);
        }
        loans.push({ kind: k, crd: cents(c), pay: cents(p), n: m, ins: cents(ins), rm: rm, rule: rule });
      }
      var rate = num($("#rc-rate").value), years = num($("#rc-years").value), insp = opt("rc-ins");
      if (!(rate >= 0 && rate <= 20) || !(years > 0) || !(insp >= 0 && insp <= 3)) return { hint: "rc_err_new" };
      var n = Math.round(years * 12);
      if (Math.abs(n - years * 12) > 1e-9 || n < 6 || n > 480) return { hint: "rc_err_new" };
      var vals = {};
      var ids = ["debts", "cash", "fapp", "fbrk", "fgar", "frel"];
      for (var q = 0; q < ids.length; q++) {
        var v = opt("rc-" + ids[q]);
        if (!(v >= 0)) return { hint: "fill_fields" };
        vals[ids[q]] = cents(v);
      }
      if (vals.debts > R.MAX || vals.cash > R.MAX) return { hint: "rc_max" };
      if (vals.fapp > R.MAX_FEES || vals.fbrk > R.MAX_FEES || vals.fgar > R.MAX_FEES || vals.frel > R.MAX_FEES) return { hint: "rc_max" };
      var inc = $("#rc-income").value.trim(), income = null;
      if (inc !== "") { var iv = num(inc); if (!(iv > 0)) return { hint: "fill_fields" }; income = cents(iv); if (income > R.MAX_PAY) return { hint: "rc_max" }; }
      var o = { loans: loans, rm: Math.round(rate * 1000), n: n, insm: Math.round(insp * 1000), inApr: true, debts: vals.debts, cash: vals.cash,
                fapp: vals.fapp, fbrk: vals.fbrk, fgar: vals.fgar, frel: vals.frel, fin: $("#rc-fin").value === "yes",
                hyp: $("#rc-hyp").value === "yes", income: income };
      var am = R.amountOf(o);
      if (am.amount > R.MAX) return { hint: "rc_max" };
      if (o.fapp + o.fbrk + o.fgar >= am.amount) return { hint: "rc_err_fees" };
      return { o: o };
    },
    render: function () {
      var R = Rachat, out = $("#result"), rd = R.read();
      if (rd.hint) { out.innerHTML = "<p class='hint'>" + esc(t(rd.hint)) + "</p>"; return; }
      var o = rd.o, r = R.compute(o), e = function (c) { return money(c / 100, "EUR"); };
      var pc = function (h) { return fmt(h / 100, 2) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("rc_big")) + "</span><strong>" + e(r.newMonthly) + "</strong></div>";
      h += "<p class='" + (r.save >= 0 ? "small" : "warn") + "' id='rc-verdict'><b>" + esc(t(r.save >= 0 ? "rc_less" : "rc_plus", { x: e(Math.abs(r.save)) })) + "</b></p>";
      h += kv(t("rc_cur_month"), e(r.curMonthly));
      h += kv(t("rc_new_pay"), e(r.pay));
      if (r.ins) h += kv(t("rc_new_ins"), e(r.ins));
      h += kv(t("rc_amount"), e(r.amount), "total");
      if (r.ira) h += kv(t("rc_ira_kv"), e(r.ira));
      if (r.fees) h += kv(t("rc_fees_kv"), e(r.fees));
      if (r.upfront) h += kv(t("rc_upfront"), e(r.upfront));
      h += kv(t("rc_term"), esc(r.termChange > 0 ? t("rc_longer", { n: o.n, d: r.termChange }) : r.termChange < 0 ? t("rc_shorter", { n: o.n, d: -r.termChange }) : t("rc_months_v", { n: o.n })));
      h += kv(t(r.extra >= 0 ? "rc_cost" : "rc_gain"), e(Math.abs(r.extra)), "total");
      h += kv(t("rc_apr"), pc(r.apr));
      h += kv(t("rc_usury", { c: t(r.catLabel) }), pc(r.thr));
      h += "<p class='" + (r.usurious ? "warn" : "small") + "' id='rc-usury'><b>" + esc(t(r.usurious ? "rc_usury_ko" : "rc_usury_ok")) + "</b></p>";
      h += kv(t("rc_maxrate"), r.maxRate === null ? esc(t("rc_maxrate_none")) : pc(r.maxRate));
      h += kv(t("rc_regime"), esc(t("rc_share", { r: t("rc_regime_" + r.regime), p: pc(r.share) })));
      if (r.ratioCur !== null) h += kv(t("rc_ratio"), esc(t("rc_ratio_v", { a: pc(r.ratioCur), b: pc(r.ratioNew) })));
      h += chart([{ l: t("ch_capital"), v: r.amount }, { l: t("rc_ch_int"), v: r.interest }, { l: t("rc_ch_ins"), v: r.newIns }]);
      h += "<p class='small'><b>" + esc(t("rc_table")) + "</b></p><div class='table-wrap'><table class='data' id='rc-loans'><thead><tr><th>" + esc(t("rc_col_loan")) +
           "</th><th>" + esc(t("rc_col_crd")) + "</th><th>" + esc(t("rc_col_int")) + "</th><th>" + esc(t("rc_col_ira")) + "</th></tr></thead><tbody>";
      r.items.forEach(function (x, i) {
        h += "<tr><th>" + esc(t("rc_loan", { n: i + 1 })) + "<br><span class='small'>" + esc(t("rc_kind_" + x.kind)) + "</span></th><td>" + e(x.crd) + "</td><td>" + e(x.interest) + "</td><td>" + e(x.ira) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      h += "<p class='small'><b>" + esc(t("rc_tbl2")) + "</b></p><div class='table-wrap'><table class='data' id='rc-official'><tbody>";
      h += "<tr><th>" + esc(t("rc_row_cur")) + "</th><td>" + e(r.curDue) + "</td></tr><tr><th>" + esc(t("rc_row_new")) + "</th><td>" + e(r.newDue) + "</td></tr>";
      if (r.upfront) h += "<tr><th>" + esc(t("rc_row_add")) + "</th><td>" + e(r.upfront) + "</td></tr>";
      h += "</tbody></table></div>";
      var notes = [t("rc_note_cost", { n: e(r.newPaid), c: e(r.curPaid), u: r.upfront ? t("rc_note_cost_u") : "", t: o.cash ? t("rc_note_cost_t", { x: e(o.cash) }) : "", d: (r.extra < 0 ? "−" : "") + e(Math.abs(r.extra)) })];
      notes.push(t(r.regime === "consumer" ? "rc_note_consumer" : "rc_note_real_estate"));
      if (r.exactly) notes.push(t("rc_note_exact60"));
      if (r.regime === "real_estate" && r.cat === "consumer") notes.push(t("rc_note_literal"));
      if (r.items.some(function (x) { return x.kind === "revolving"; })) notes.push(t("rc_note_revolving"));
      if (r.items.some(function (x) { return x.kind === "consumer"; })) notes.push(t("rc_note_ira"));
      if (r.termChange > 0) notes.push(t("rc_note_longer", { d: r.termChange }));
      notes.push(t("rc_note_usury_q"));
      notes.push(t("rc_note_hcsf"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French notice period (préavis, délai de prévenance)
  // Same rules as the preavisfr engine of the CalcPronto AI tools (code du travail art. L1234-1 to L1234-5, L1237-1,
  // L1237-6, L1237-10, L5213-9, L1221-25, L1221-26): legal notice by seniority, longer agreement, disabled worker
  // doubled up to 3 months, last day counted « de date à date » on day numbers (UTC), compensatory indemnity in
  // integer cents (months x salary, paid leave at least one tenth).
  var Preavis = {
    MAX: { months: 24, weeks: 104, days: 730 }, MAX_SALARY: 100000000, DMIN: 10957, DMAX: 47846,
    TRIAL_EMP: { under_8_days: [24, "hours"], "8_days_to_1_month": [48, "hours"], over_1_month: [2, "weeks"], over_3_months: [1, "months"] },
    TRIAL_SAL: { under_8_days: [24, "hours"], "8_days_to_1_month": [48, "hours"], over_1_month: [48, "hours"], over_3_months: [48, "hours"] },
    CAP: [3, "months"],
    bounds: {},
    endOfMonths: function (s, m) {
      var d = new Date(s * 86400000), day = d.getUTCDate(), k = d.getUTCMonth() + m;
      var y = d.getUTCFullYear() + Math.floor(k / 12), mo = k % 12;
      var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
      if (day <= last) return [Math.round(Date.UTC(y, mo, day) / 86400000) - 1, false];
      return [Math.round(Date.UTC(y, mo, last) / 86400000), true];
    },
    lastDay: function (s, d) {
      if (d[1] === "months") return Preavis.endOfMonths(s, d[0]);
      if (d[1] === "weeks") return [s + 7 * d[0] - 1, false];
      if (d[1] === "days") return [s + d[0] - 1, false];
      return [s + d[0] / 24, false];
    },
    monthBounds: function (m) {
      var P = Preavis;
      if (!P.bounds[m]) {
        var lo = Infinity, hi = -Infinity, a = dayNum("2024-01-01"), b = dayNum("2032-01-01");
        for (var s = a; s < b; s++) { var n = P.endOfMonths(s, m)[0] - s + 1; if (n < lo) lo = n; if (n > hi) hi = n; }
        P.bounds[m] = [lo, hi];
      }
      return P.bounds[m];
    },
    len: function (d, s) {
      if (d[1] === "months") {
        if (s !== null) { var n = Preavis.endOfMonths(s, d[0])[0] - s + 1; return [n, n]; }
        return Preavis.monthBounds(d[0]);
      }
      var x = d[1] === "weeks" ? 7 * d[0] : d[1] === "days" ? d[0] : d[0] / 24;
      return [x, x];
    },
    // a strictly longer than b / a at least as long as b; null when it depends on the dates (no start date)
    gt: function (a, b, s) {
      if (a[1] === b[1]) return a[0] > b[0];
      var A = Preavis.len(a, s), B = Preavis.len(b, s);
      if (A[0] > B[1]) return true;
      if (A[1] <= B[0]) return false;
      return null;
    },
    ge: function (a, b, s) {
      if (a[1] === b[1]) return a[0] >= b[0];
      var A = Preavis.len(a, s), B = Preavis.len(b, s);
      if (A[0] >= B[1]) return true;
      if (A[1] < B[0]) return false;
      return null;
    },
    same: function (a, b) { return a !== null && b !== null && a[0] === b[0] && a[1] === b[1]; },
    // o: {rupture, years, months, presence, fault, rqth, agr ([value, unit] or null), start (day number or null),
    // salary (cents or null), trialEnd (day number or null)}
    compute: function (o) {
      var P = Preavis, r = o.rupture, trial = r === "trial_employer" || r === "trial_employee";
      var fault = r === "dismissal" && !!o.fault, rqth = r === "dismissal" && !!o.rqth, agr = o.agr, s = o.start;
      var trialEnd = r === "trial_employer" ? o.trialEnd : null;
      if (agr && agr[0] === 0) agr = null;
      if (agr && (agr[0] < 1 || agr[0] > P.MAX[agr[1]] || agr[0] !== Math.floor(agr[0]))) return { error: "max" };
      if (o.salary !== null && (o.salary <= 0 || o.salary > P.MAX_SALARY)) return { error: "max" };
      if ((s !== null && (s < P.DMIN || s > P.DMAX)) || (trialEnd !== null && (trialEnd < P.DMIN || trialEnd > P.DMAX))) return { error: "date" };
      var total = trial || o.years === null ? null : 12 * o.years + o.months;
      var legal = null, notice = null, source = null, doubled = false, capped = false, base = null, noNotice = false, amb = null;
      var others = null, othersSource = null;
      var longer = function (a, b) {
        if (a === null) return b;
        if (b === null) return a;
        var g = P.gt(b, a, s);
        if (g === null) { amb = [b, a]; return a; }
        return g ? b : a;
      };
      if (fault) { legal = [0, "months"]; notice = [0, "months"]; source = "none"; noNotice = true; }
      else if (r === "dismissal" || r === "forced_retirement" || r === "retirement") {
        legal = total < 6 ? null : total < 24 ? [1, "months"] : [2, "months"];
        if (r === "retirement") { notice = legal === null ? agr : legal; source = notice === null ? null : legal === null ? "agreement" : "law"; }
        else {
          notice = longer(legal, agr);
          source = notice === null ? null : (notice === legal ? "law" : "agreement");
          others = notice; othersSource = source;
          if (rqth && notice !== null) {
            base = notice;
            var keep = agr ? P.ge(agr, P.CAP, s) : false;
            if (keep === null) amb = [agr, P.CAP];
            else if (!keep) {
              var dbl = [2 * base[0], base[1]], over = P.gt(dbl, P.CAP, s);
              if (over === null) amb = [dbl, P.CAP];
              else { notice = over ? P.CAP : dbl; capped = over; doubled = true; source = "law_doubled"; }
            }
          }
        }
      } else if (r === "resignation") { notice = agr; source = agr ? "agreement" : null; }
      else {
        legal = (r === "trial_employer" ? P.TRIAL_EMP : P.TRIAL_SAL)[o.presence];
        if (r === "trial_employer") { notice = longer(legal, agr); source = notice === legal ? "law" : "agreement"; others = notice; othersSource = source; }
        else { notice = legal; source = "law"; }
      }
      if (amb) return { error: "ambiguous", a: amb[0], b: amb[1] };
      var out = { legal: legal, notice: notice, source: source, noNotice: noNotice, determined: notice !== null, doubled: doubled,
                  capped: capped, base: base, others: others, othersSource: othersSource, last: null, eom: false, days: null, hours: false, contractEnd: null, cut: false,
                  daysNotGiven: 0, pay: null, leaveMin: null, leaveHalf: null, totalMin: null, total: total, agr: agr, rupture: r };
      if (s !== null && notice !== null && !noNotice) {
        var ld = P.lastDay(s, notice);
        out.last = ld[0]; out.eom = ld[1]; out.hours = notice[1] === "hours";
        out.days = out.hours ? null : ld[0] - s + 1; out.contractEnd = ld[0];
      }
      if (trialEnd !== null) {
        if (s === null) return { error: "trial_start" };
        if (trialEnd < s) return { error: "trial_end" };
        if (out.last > trialEnd) { out.cut = true; out.contractEnd = trialEnd; out.daysNotGiven = out.last - trialEnd; }
      }
      if (notice !== null && !noNotice && !trial && notice[1] === "months" && o.salary !== null) {
        out.pay = o.salary * notice[0];
        out.leaveMin = Math.floor((2 * out.pay + 10) / 20);
        out.leaveHalf = 5 * notice[0];
        out.totalMin = out.pay + out.leaveMin;
      }
      return out;
    },
    dur: function (d) {
      if (d[1] === "hours") return t("pr_u_hours", { n: d[0] });
      return t("pr_u_" + d[1] + (d[0] === 1 ? "1" : ""), { n: d[0] });
    },
    sen: function (y, m) {
      var Y = t(y === 1 ? "pr_s_y1" : "pr_s_y", { n: y }), M = t(m === 1 ? "pr_s_m1" : "pr_s_m", { n: m });
      if (y && m) return Y + t("pr_s_and") + M;
      return y ? Y : M;
    },
    sync: function () {
      var r = $("#pr-rupture").value;
      $all("#pr-sen-box, #pr-pres-box, #pr-dis-box, #pr-trial-box").forEach(function (el) {
        el.hidden = el.getAttribute("data-r").split(" ").indexOf(r) < 0;
      });
      return r;
    },
    render: function () {
      var P = Preavis, out = $("#result"), r = P.sync();
      var agrTxt = String($("#pr-agr").value).trim(), salTxt = String($("#pr-salary").value).trim();
      var startTxt = String($("#pr-start").value).trim(), endTxt = String($("#pr-trialend").value).trim();
      var agrV = agrTxt === "" ? null : num(agrTxt), sal = salTxt === "" ? null : num(salTxt);
      var start = startTxt === "" ? null : dayNum(startTxt), tEnd = endTxt === "" ? null : dayNum(endTxt);
      if ((agrV !== null && !isFinite(agrV)) || (sal !== null && !isFinite(sal))) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if ((start !== null && isNaN(start)) || (tEnd !== null && isNaN(tEnd))) { out.innerHTML = "<p class='hint'>" + esc(t("pr_err_date")) + "</p>"; return; }
      var o = { rupture: r, years: +$("#pr-years").value, months: +$("#pr-months").value, presence: $("#pr-presence").value,
                fault: $("#pr-fault").value === "yes", rqth: $("#pr-rqth").value === "yes",
                agr: agrV === null || agrV === 0 ? null : [agrV, $("#pr-unit").value], start: start,
                salary: sal === null ? null : Math.round(sal * 100), trialEnd: tEnd };
      var x = P.compute(o);
      if (x.error === "max") { out.innerHTML = "<p class='hint'>" + esc(t("pr_max")) + "</p>"; return; }
      if (x.error === "date") { out.innerHTML = "<p class='hint'>" + esc(t("pr_err_date")) + "</p>"; return; }
      if (x.error === "ambiguous") { out.innerHTML = "<p class='hint'>" + esc(t("pr_err_ambig", { a: P.dur(x.a), b: P.dur(x.b) })) + "</p>"; return; }
      if (x.error === "trial_start") { out.innerHTML = "<p class='hint'>" + esc(t("pr_err_trial_start")) + "</p>"; return; }
      if (x.error === "trial_end") { out.innerHTML = "<p class='hint'>" + esc(t("pr_err_trial_end")) + "</p>"; return; }
      var trial = r === "trial_employer" || r === "trial_employee";
      var e = function (c) { return money(c / 100, "EUR"); };
      var d = function (n) { return "<span data-iso='" + isoOf(n) + "'>" + esc(showDate(n)) + "</span>"; };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var big = x.noNotice ? t("pr_none") : x.determined ? P.dur(x.notice) : t("pr_undetermined");
      var h = "<div class='big'><span>" + t(trial ? "pr_big_trial" : "pr_big") + "</span><strong id='pr-notice'>" + esc(big) + "</strong></div>";
      h += kv(t("pr_legal"), esc(x.noNotice ? t("pr_none") : x.legal ? P.dur(x.legal) : t("pr_legal_none")));
      if (x.agr) h += kv(t("pr_agr_kv"), esc(P.dur(x.agr)));
      if (x.last !== null) {
        h += kv(t("pr_start_kv"), d(o.start));
        h += kv(t(x.hours ? "pr_last_h" : "pr_last"), d(x.last), "total");
        h += kv(t("pr_contract_end"), d(x.contractEnd));
        if (x.days !== null) h += kv(t("pr_days_kv"), esc(t("pr_days_val", { d: x.days })));
      }
      if (x.pay !== null) {
        h += kv(t("pr_pay"), e(x.pay));
        h += kv(t("pr_leave_days"), esc(t("pr_leave_days_val", { d: fmt(x.leaveHalf / 2, x.leaveHalf % 2 ? 1 : 0) })));
        h += kv(t("pr_leave"), e(x.leaveMin));
        h += kv(t("pr_total"), e(x.totalMin), "total");
        h += chart([{ l: t("pr_pay"), v: x.pay }, { l: t("pr_leave"), v: x.leaveMin }]);
      }
      var notes = [], sen = P.sen(o.years, o.months), lc = function (s) { return s.charAt(0).toLowerCase() + s.slice(1); };
      var agrNotes = function () {
        if (!x.agr || x.legal === null) return;
        if (x.othersSource === "agreement") notes.push(t("pr_n_agr_longer", { a: P.dur(x.agr) }));
        else if (!P.same(x.agr, x.legal)) notes.push(t("pr_n_agr_shorter", { a: P.dur(x.agr), l: P.dur(x.legal) }));
      };
      if (r === "dismissal") {
        if (x.noNotice) notes.push(t("pr_n_fault"));
        else if (x.legal === null) { if (!x.determined) notes.push(t("pr_n_short")); }
        else { notes.push(t("pr_n_dis", { s: sen, d: P.dur(x.legal) })); agrNotes(); }
        if (o.rqth && !x.noNotice && x.base !== null) {
          if (x.doubled) notes.push(t(x.capped ? "pr_n_rqth_cap" : "pr_n_rqth", { b: P.dur(x.base) }));
          else notes.push(t("pr_n_rqth_no"));
        }
      } else if (r === "retirement" || r === "forced_retirement") {
        if (x.legal === null) { if (!x.determined) notes.push(t("pr_n_short")); }
        else {
          notes.push(t("pr_n_ret", { s: sen, d: P.dur(x.legal) }));
          if (r === "retirement") { if (x.agr) notes.push(t("pr_n_ret_agr")); }
          else agrNotes();
        }
      } else if (r === "resignation") {
        notes.push(x.determined ? t("pr_n_res_ok", { a: P.dur(x.agr) }) : t("pr_n_res"));
      } else if (r === "trial_employer") {
        notes.push(t("pr_n_trial_emp", { p: lc(t("pr_p_" + o.presence)), d: P.dur(x.legal) }));
        if (x.othersSource === "agreement") notes.push(t("pr_n_agr_longer", { a: P.dur(x.agr) }));
      } else {
        notes.push(t("pr_n_trial_sal", { p: lc(t("pr_p_" + o.presence)), d: P.dur(x.legal) }));
        if (x.agr) notes.push(t("pr_n_trial_agr"));
      }
      if (x.cut) notes.push(t("pr_n_cut", { t: showDate(x.contractEnd), e: showDate(x.last), n: x.daysNotGiven }));
      if (x.eom) notes.push(t("pr_n_eom", { d: new Date(o.start * 86400000).getUTCDate() }));
      if (x.pay !== null) {
        var kind = r === "dismissal" ? "dismissal" : r === "resignation" ? "resignation" : "retirement";
        notes.push(t("pr_n_pay_" + kind, { s: e(o.salary), m: P.dur(x.notice) }));
        notes.push(t("pr_n_leave"));
      } else if (x.determined && !x.noNotice && !trial && o.salary !== null) notes.push(t("pr_n_weeks_pay"));
      if (x.determined && !x.noNotice && !trial) notes.push(t("pr_n_end"));
      if ((r === "dismissal" || r === "forced_retirement") && !x.noNotice) notes.push(t("pr_n_sen"));
      if (r === "dismissal" && !x.noNotice) notes.push(t("pr_n_other"));
      if (r === "resignation") notes.push(t("pr_n_res_none"));
      notes.push(t("pr_n_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French end of a CDD or a temp mission (prime de précarité)
  // Same rules as the fincddfr engine of the CalcPronto AI tools (code du travail art. L1243-8 to L1243-10, L1242-16,
  // L1251-32, L1251-33): precarity indemnity = total gross pay x rate; compensatory paid leave indemnity = (pay +
  // precarity) / 10, pro rata of the days left when leave was taken. Integer cents, each amount rounded half up once.
  var FinCdd = {
    MAX_SALARY: 100000000, MAX_TOTAL: 3600000000,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    reason: function (type, kind, end) {
      if (end === "cdi_hired") return "cdi_hired";
      if (type === "cdd") {
        if (["seasonal", "usage", "aided", "student_holidays"].indexOf(kind) >= 0) return kind;
        if (["cdi_refused", "employee_early_termination", "serious_misconduct", "force_majeure"].indexOf(end) >= 0) return end;
        return null;
      }
      if (kind === "seasonal" || kind === "training") return kind;
      if (["employee_early_termination", "serious_misconduct", "force_majeure"].indexOf(end) >= 0) return end;
      return null;
    },
    // o: {type ('cdd' | 'interim'), kind, end, salary (cents or null), months (whole months or null), total (cents or
    // null: salary x months), rateBp (hundredths of a percent), taken (whole days), unit ('ouvrables' | 'ouvres')}
    compute: function (o) {
      var F = FinCdd, total = o.total !== null ? o.total : o.salary * o.months;
      if (!(o.type === "cdd" && o.rateBp === 600) && (o.rateBp < 1000 || o.rateBp > 10000)) return { error: "rate" };
      var acquired = o.months !== null && o.months <= 12 ? Math.ceil(5 * o.months / 2) : null;
      if (o.taken) {
        if (o.months === null) return { error: "months" };
        if (o.months > 12) return { error: "long" };
      }
      var taken5 = o.taken * (o.unit === "ouvres" ? 6 : 5);
      if (acquired !== null && taken5 > 5 * acquired) return { error: "taken", days: acquired };
      var reason = F.reason(o.type, o.kind, o.end);
      var prec = reason ? 0 : F.rdiv(total * o.rateBp, 10000);
      var base = total + prec, tenthFull = F.rdiv(base, 10);
      var paid = !(o.type === "cdd" && o.end === "cdi_hired"), leave, rem5 = null;
      if (!paid) leave = 0;
      else if (o.taken) { rem5 = 5 * acquired - taken5; leave = F.rdiv(base * rem5, 50 * acquired); }
      else { rem5 = acquired === null ? null : 5 * acquired; leave = tenthFull; }
      var end = prec + leave;
      return { total: total, reason: reason, prec: prec, rateBp: o.rateBp, base: base, tenthFull: tenthFull, acquired: acquired,
               rem5: rem5, paid: paid, leave: leave, end: end, grand: total + end,
               perMonth: o.months ? F.rdiv(end, o.months) : null, taken: o.taken, months: o.months, type: o.type, end_reason: o.end };
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) && v > 0 ? v : NaN;
    },
    sync: function () {
      var type = $("#fc-type").value, sel = $("#fc-kind");
      $all("#fc-kind option").forEach(function (op) { var ok = op.getAttribute("data-t").split(" ").indexOf(type) >= 0; op.hidden = !ok; op.disabled = !ok; });
      var cur = sel.options[sel.selectedIndex];
      if (!cur || cur.disabled) sel.value = "standard";
    },
    pct: function (bp) { return fmt(bp / 100, bp % 100 ? 2 : 0) + (CP.lang === "en" ? "%" : " %"); },
    render: function () {
      var F = FinCdd, out = $("#result");
      F.sync();
      var type = $("#fc-type").value, kind = $("#fc-kind").value, end = $("#fc-end").value, unit = $("#fc-unit").value;
      var months = +$("#fc-months").value, salary = F.opt("fc-salary"), total = F.opt("fc-total");
      var rateEl = $("#fc-rate"), rate = String(rateEl.value).trim() === "" ? 10 : num(rateEl.value);
      var takenEl = $("#fc-taken"), taken = String(takenEl.value).trim() === "" ? 0 : num(takenEl.value);
      if ([salary, total].some(function (x) { return x !== null && isNaN(x); }) || (salary === null && total === null) || !isFinite(rate) || !isFinite(taken)) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      if ((salary !== null && Math.round(salary * 100) > F.MAX_SALARY) || (total !== null && Math.round(total * 100) > F.MAX_TOTAL) ||
          taken < 0 || taken !== Math.floor(taken) || taken > 366) {
        out.innerHTML = "<p class='hint'>" + esc(t("fc_max")) + "</p>"; return;
      }
      var rateBp = Math.round(rate * 100);
      if (Math.abs(rate * 100 - rateBp) > 1e-6) rateBp = -1;
      var r = F.compute({ type: type, kind: kind, end: end, salary: salary === null ? null : Math.round(salary * 100), months: months,
                          total: total === null ? null : Math.round(total * 100), rateBp: rateBp, taken: taken, unit: unit });
      if (r.error === "rate") { out.innerHTML = "<p class='hint'>" + esc(t(type === "cdd" ? "fc_err_rate" : "fc_err_rate_interim")) + "</p>"; return; }
      if (r.error === "long") { out.innerHTML = "<p class='hint'>" + esc(t("fc_err_long")) + "</p>"; return; }
      if (r.error === "taken") { out.innerHTML = "<p class='hint'>" + esc(t("fc_err_taken", { d: r.days, o: fmt(r.days * 5 / 6, 2) })) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var precName = t(type === "cdd" ? "fc_prec_none" : "fc_prec_none_interim");
      var h = "<div class='big'><span>" + t("fc_big") + "</span><strong>" + e(r.end) + "</strong></div>";
      h += kv(t("fc_pay"), e(r.total));
      h += r.reason ? kv(precName, esc(t("fc_not_due"))) : kv(t(type === "cdd" ? "fc_prec" : "fc_prec_interim", { r: F.pct(r.rateBp) }), e(r.prec));
      h += kv(t("fc_leave"), r.paid ? e(r.leave) : esc(t("fc_leave_none")));
      if (r.acquired !== null) h += kv(t("fc_days"), esc(t("fc_days_val", { d: r.acquired })));
      if (r.taken && r.paid) h += kv(t("fc_days_left"), esc(t("fc_days_val", { d: fmt(r.rem5 / 5, r.rem5 % 5 ? 1 : 0) })));
      h += kv(t("fc_end_total"), e(r.end), "total");
      if (r.perMonth !== null) h += kv(t("fc_per_month"), e(r.perMonth));
      h += kv(t("fc_grand"), e(r.grand));
      h += chart([{ l: t("fc_pay"), v: r.total }, { l: precName, v: r.prec }, { l: t("fc_leave"), v: r.leave }]);
      var notes = [];
      if (r.reason) {
        notes.push(t("fc_nd_" + type + "_" + r.reason));
        if (["seasonal", "usage", "aided"].indexOf(r.reason) >= 0) notes.push(t("fc_note_conv"));
      } else {
        if (r.rateBp === 600) notes.push(t("fc_note_rate6"));
        else if (r.rateBp > 1000) notes.push(t("fc_note_rate_hi", { r: F.pct(r.rateBp) }));
        notes.push(t("fc_note_pay"));
        if (type === "interim" && end === "cdi_refused") notes.push(t("fc_note_refused_interim"));
      }
      if (r.paid) {
        if (r.taken) notes.push(t("fc_note_taken", { n: r.taken, r: fmt(r.rem5 / 5, r.rem5 % 5 ? 1 : 0), d: r.acquired, l: e(r.tenthFull) }));
        else notes.push(t("fc_note_leave", { t: e(r.total), p: e(r.prec), l: e(r.leave) }));
        if (months > 12) notes.push(t("fc_note_long"));
        if (type === "cdd") notes.push(t("fc_note_tenth"));
      }
      notes.push(t("fc_note_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French overtime pay (heures supplémentaires)
  // Same rules as the overtimefr engine of the CalcPronto AI tools: pay of the hours in integer cents (hours in
  // hundredths, premiums in hundredths of a percent, products in BigInt), contributions by Salary.compute, reduction
  // of 11,31 % of the overtime pay (above the ceiling: average pension rate of the whole pay rounded to 0,01 %, at most
  // 11,31 %) imputed on the basic old-age contributions, income tax exemption up to 7 500 € over 12 identical months.
  var Overtime = {
    H35: 15167, CAP: 750000, RMAX: 1131, PMSS: 400500, SMIC: 1251, MAXM: 5633,
    OLD: ["vieillesse_plafonnee", "vieillesse_deplafonnee", "agirc_arrco_t1", "ceg_t1", "agirc_arrco_t2", "ceg_t2", "cet"],
    BASIC: ["vieillesse_plafonnee", "vieillesse_deplafonnee"],
    rd: function (n, d) { return Number((2n * BigInt(n) + BigInt(d)) / (2n * BigInt(d))); },
    slip: function (g, cadre, am) {
      var s = Salary.compute(g, cadre, am, 10000, null, 0, 0), O = Overtime, r = { lines: s.lines, total: s.social, ded: 0, csg: 0, old: 0, basic: 0 };
      s.lines.forEach(function (l) {
        if (l.ded && l.code !== "csg_deductible") r.ded += l.amount;
        if (l.code === "csg_deductible") r.csg += l.amount;
        if (O.OLD.indexOf(l.code) >= 0) r.old += l.amount;
        if (O.BASIC.indexOf(l.code) >= 0) r.basic += l.amount;
      });
      return r;
    },
    wh: function (taxable, pas) {
      var rate = pas === null ? Salary.neutral(taxable) : pas;
      return { rate: rate, amount: taxable > 0 ? Salary.pct(taxable, rate) : 0 };
    },
    // o: {salary (cents) | hourly (1/10 000 €), includes, weekly (hundredths of an hour) | h1, h2 (hundredths a month),
    //     m1, m2 (hundredths of a percent), tier (hundredths of an hour), cadre, hc, pas (thousandths of a percent or
    //     null), am, weeks, quota}
    compute: function (o) {
      var O = Overtime, h1, h2, w1 = null, w2 = null, otWeek = null;
      if (o.weekly !== null) {
        if (o.weekly <= 3500 || o.weekly > 4800) return { error: "week" };
        otWeek = o.weekly - 3500; w1 = Math.min(otWeek, o.tier); w2 = otWeek - w1;
        h1 = O.rd(w1 * 52, 12); h2 = O.rd(w2 * 52, 12);
      } else {
        h1 = o.h1 || 0; h2 = o.h2 || 0;
        if (h1 + h2 <= 0 || h1 + h2 > O.MAXM) return { error: "month" };
      }
      var f1 = 10000 + o.m1, f2 = 10000 + o.m2, base, p1, p2, hourly;   // hourly: € an hour (display only)
      if (o.hourly !== null) {
        base = O.rd(o.hourly * O.H35, 10000); p1 = O.rd(BigInt(o.hourly) * BigInt(h1 * f1), 100000000); p2 = O.rd(BigInt(o.hourly) * BigInt(h2 * f2), 100000000);
        hourly = o.hourly / 10000;
      } else if (o.includes) {
        var den = O.H35 * 10000 + h1 * f1 + h2 * f2;
        p1 = O.rd(BigInt(o.salary) * BigInt(h1 * f1), den); p2 = O.rd(BigInt(o.salary) * BigInt(h2 * f2), den);
        base = o.salary - p1 - p2; hourly = o.salary * 10000 / den;
      } else {
        base = o.salary; p1 = O.rd(BigInt(o.salary) * BigInt(h1 * f1), O.H35 * 10000); p2 = O.rd(BigInt(o.salary) * BigInt(h2 * f2), O.H35 * 10000);
        hourly = o.salary / O.H35;
      }
      if (base <= 0) return { error: "low" };
      var ot = p1 + p2, g = base + ot, tot = O.slip(g, o.cadre, o.am), bas = O.slip(base, o.cadre, o.am);
      var rate = g <= O.PMSS ? O.RMAX : Math.min(O.RMAX, O.rd(tot.old * 10000, g));
      var full = O.rd(ot * rate, 10000), red = Math.min(full, tot.basic), contrib = tot.total - red, before = g - contrib;
      var otNet = ot - Math.max(0, tot.ded - bas.ded - red), csgOt = Math.max(0, tot.csg - bas.csg);
      if (otNet < 0) otNet = 0;
      var plainTaxable = g - tot.ded + red - tot.csg, used = 0, months = [];
      for (var k = 0; k < 12; k++) {
        var ex = Math.min(otNet, Math.max(0, O.CAP - used)); used += ex;
        var tx = plainTaxable - ex + (otNet ? O.rd(csgOt * ex, otNet) : 0), w = O.wh(tx, o.pas);
        months.push({ exempt: ex, taxable: tx, rate: w.rate, withheld: w.amount, paid: before - w.amount });
      }
      var m = months[0], capMonth = null;
      for (k = 0; k < 12; k++) { if (months[k].exempt < otNet) { capMonth = k + 1; break; } }
      var bBefore = base - bas.total, bTax = base - bas.ded - bas.csg, bw = O.wh(bTax, o.pas);
      var pBefore = g - tot.total, pTax = g - tot.ded - tot.csg, pw = O.wh(pTax, o.pas);
      var yearPaid = 0, yearEx = 0;
      months.forEach(function (x) { yearPaid += x.paid; yearEx += x.exempt; });
      var hours = h1 + h2, perHour = o.hc < 20 ? 150 : 50, quota = null;
      if (otWeek !== null) {
        var yh = otWeek * o.weeks, beyond = Math.max(0, yh - o.quota * 100), rp = o.hc <= 20 ? 50 : 100;
        quota = { yearHours: yh, beyond: beyond, restPct: rp, rest: O.rd(beyond * rp, 100) };
      }
      return {
        h1: h1, h2: h2, w1: w1, w2: w2, otWeek: otWeek, hours: hours, hourly: hourly, base: base, p1: p1, p2: p2, ot: ot, gross: g,
        lines: tot.lines, contribBefore: tot.total, pension: tot.old, rate: rate, redFull: full, red: red, carried: full - red,
        contrib: contrib, before: before, otNet: otNet, exempt: m.exempt, csgReclass: otNet ? O.rd(csgOt * m.exempt, otNet) : 0,
        taxable: m.taxable, whRate: m.rate, withheld: m.withheld, paid: m.paid,
        baseContrib: bas.total, baseBefore: bBefore, baseTaxable: bTax, baseRate: bw.rate, baseWithheld: bw.amount, basePaid: bBefore - bw.amount,
        plainBefore: pBefore, plainTaxable: pTax, plainRate: pw.rate, plainWithheld: pw.amount, plainPaid: pBefore - pw.amount,
        gainBefore: before - bBefore, gain: m.paid - (bBefore - bw.amount), relief: m.paid - (pBefore - pw.amount),
        perHourGain: (m.paid < bBefore - bw.amount ? -1 : 1) * O.rd(Math.abs(m.paid - (bBefore - bw.amount)) * 100, hours),
        yearExempt: yearEx, yearPaid: yearPaid, yearGain: yearPaid - 12 * (bBefore - bw.amount), yearRelief: yearPaid - 12 * (pBefore - pw.amount),
        capMonth: capMonth, dedPerHour: perHour, deduction: O.rd(hours * perHour, 100), quota: quota
      };
    },
    // form value: null when empty, NaN when invalid, else the number
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) ? v : NaN;
    },
    scaled: function (v, places, lo, hi) {   // integer in 10^-places, or NaN when out of range or too many decimals
      if (v === null || isNaN(v) || v < lo || v > hi) return NaN;
      var f = Math.pow(10, places), x = Math.round(v * f);
      return Math.abs(v * f - x) > 1e-6 ? NaN : x;
    },
    toggle: function () {
      var kind = $("#ot-kind").value, week = $("#ot-mode").value === "week";
      $("#ot-amount-label").textContent = t(kind === "hourly" ? "ot_amount_hourly" : (kind === "includes" ? "ot_amount_includes" : "ot_amount_monthly"));
      $("#ot-week-box").hidden = !week; $("#ot-month-box").hidden = week;
    },
    render: function () {
      var O = Overtime, out = $("#result");
      O.toggle();
      var kind = $("#ot-kind").value, week = $("#ot-mode").value === "week", S = O.scaled;
      var amount = O.opt("ot-amount"), hc = O.opt("ot-hc");
      var o = { salary: null, hourly: null, includes: kind === "includes", weekly: null, h1: null, h2: null,
                cadre: $("#ot-status").value === "cadre", am: $("#ot-am").checked };
      if (amount === null || isNaN(amount)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (kind === "hourly") o.hourly = S(amount, 4, 1, 1000); else o.salary = S(amount, 2, 100, 100000);
      var r1 = O.opt("ot-r1"), r2 = O.opt("ot-r2"), tier = O.opt("ot-tier"), pas = O.opt("ot-pas"), weeks = O.opt("ot-weeks"), quota = O.opt("ot-quota");
      o.m1 = S(r1 === null ? 25 : r1, 2, 10, 100); o.m2 = S(r2 === null ? 50 : r2, 2, 10, 200);
      o.tier = S(tier === null ? 8 : tier, 2, 0, 13); o.pas = pas === null ? null : S(pas, 3, 0, 43);
      o.hc = hc === null ? 10 : hc; o.weeks = weeks === null ? 47 : weeks; o.quota = quota === null ? 220 : quota;
      var bad = [o.salary, o.hourly, o.m1, o.m2, o.tier, o.pas].some(function (x) { return x !== null && isNaN(x); })
                || !(o.hc >= 1 && o.hc <= 1000000 && o.hc === Math.floor(o.hc)) || !(o.weeks >= 1 && o.weeks <= 52 && o.weeks === Math.floor(o.weeks))
                || !(o.quota >= 0 && o.quota <= 2000 && o.quota === Math.floor(o.quota));
      if (bad) { out.innerHTML = "<p class='hint'>" + esc(t("ot_err_range")) + "</p>"; return; }
      if (week) {
        var wk = O.opt("ot-weekly");
        if (wk === null || isNaN(wk)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
        o.weekly = S(wk, 2, 35.01, 48);
        if (isNaN(o.weekly)) { out.innerHTML = "<p class='hint'>" + esc(t("ot_err_week")) + "</p>"; return; }
      } else {
        var a = O.opt("ot-h1"), b = O.opt("ot-h2");
        o.h1 = a === null ? 0 : S(a, 2, 0, 56.33); o.h2 = b === null ? 0 : S(b, 2, 0, 56.33);
        if (isNaN(o.h1) || isNaN(o.h2)) { out.innerHTML = "<p class='hint'>" + esc(t("ot_err_month")) + "</p>"; return; }
      }
      var r = O.compute(o);
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("ot_err_" + r.error)) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); }, hh = function (x) { return t("ot_h", { h: fmt(x / 100, x % 100 ? 2 : 0) }); };
      var pc = function (x) { return fmt(x / 100, x % 100 ? 2 : 0) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("ot_big") + "</span><strong>" + (r.gain < 0 ? "−\u00a0" + e(-r.gain) : "+\u00a0" + e(r.gain)) + "</strong></div>";
      h += "<p class='small'>" + esc(t("ot_big_sub", { b: e(r.gainBefore), hp: e(r.perHourGain) })) + "</p>";
      var split = (r.h1 ? hh(r.h1) + " × " + pc(o.m1) : "") + (r.h1 && r.h2 ? " + " : "") + (r.h2 ? hh(r.h2) + " × " + pc(o.m2) : "");
      h += kv(t("ot_hours"), esc(r.h1 && r.h2 ? hh(r.hours) + " (" + split + ")" : split));
      h += kv(t("ot_rate"), esc(money(r.hourly, "EUR")));
      h += kv(t("ot_pay"), e(r.ot));
      h += kv(t("ot_gross"), e(r.gross));
      h += kv(t("ot_contrib"), "−\u00a0" + e(r.contribBefore));
      h += kv(t("ot_reduction", { r: pc(r.rate) }), "+\u00a0" + e(r.red));
      h += kv(t("ot_before"), e(r.before), "total");
      h += kv(t("ot_exempt"), e(r.exempt));
      h += kv(t("ot_taxable"), e(r.taxable));
      h += kv(t("ot_withheld", { rate: fmt(r.whRate / 1000, r.whRate % 1000 ? (r.whRate % 100 ? 2 : 1) : 0), kind: t(o.pas === null ? "sal_kind_neutral" : "sal_kind_personal") }), "−\u00a0" + e(r.withheld));
      h += kv(t("ot_paid"), e(r.paid), "total");
      h += kv(t("ot_paid_without"), e(r.basePaid));
      h += kv(t("ot_relief"), e(r.relief));
      h += chart([{ l: t("ot_ch_gain"), v: r.gain }, { l: t("ch_contrib"), v: r.contrib - r.baseContrib }, { l: t("ch_tax"), v: r.withheld - r.baseWithheld }]);
      h += "<h3>" + esc(t("ot_year_h")) + "</h3>";
      h += kv(t("ot_year_gain"), e(r.yearGain));
      h += kv(t("ot_year_exempt"), e(r.yearExempt) + (r.capMonth ? " " + esc(t("ot_cap_month", { m: r.capMonth })) : ""));
      h += kv(t("ot_year_relief"), e(r.yearRelief));
      if (r.quota) h += kv(t("ot_quota_line", { q: o.quota }), esc(hh(r.quota.yearHours) + (r.quota.beyond ? " · " + t("ot_rest", { h: hh(r.quota.rest) }) : "")));
      h += kv(t("ot_deduction", { d: e(r.dedPerHour) }), e(r.deduction));
      var notes = [];
      if (r.otWeek !== null) notes.push(t("ot_note_week", { w: hh(r.otWeek), m: hh(r.hours) }));
      if (r.otWeek !== null && o.weekly > 4400) notes.push(t("ot_note_44"));
      if (o.m1 < 2500 || o.m2 < 5000 || (r.otWeek !== null && o.tier !== 800)) notes.push(t("ot_note_agreement"));
      if (Math.round(r.hourly * 100) < O.SMIC) notes.push(t("ot_note_smic"));
      if (r.gross > O.PMSS) notes.push(t("ot_note_ceiling"));
      if (r.carried) notes.push(t("ot_note_carried", { a: e(r.carried) }));
      if (r.capMonth) notes.push(t("ot_note_cap", { m: r.capMonth }));
      if (o.includes) notes.push(t("ot_note_includes"));
      notes.push(t("ot_note_csg"));
      notes.push(t("ot_note_rfr"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French tax on a securities gain (plus-values mobilières)
  // Same rules as the secgainsfr engine of the CalcPronto AI tools (sales of 2026): exact integers, amounts in cents,
  // rates in hundredths of a percent; the progressive scale option uses IncomeTax.compute (same rules as incometaxfr).
  var PvMob = {
    MAX: 10000000000, IR: 1280, PS: 1860, CSG: 680, AB: 6500,
    pct: function (c, r) { return Math.floor((2 * c * r + 10000) / 20000); },               // c >= 0, half up
    tax: function (cents, o) {                                                            // income tax due (cents)
      var inc = Math.floor((2 * cents + 100) / 200);                                     // euros, half up
      var r = IncomeTax.compute(inc, { couple: o.couple, children: o.children, shared: 0, alone: false, disabled: 0,
                                       veteran: false, caseL: false, dchildren: 0, dshared: 0 });
      return { due: r.due * 100, marginal: inc > 0 ? r.marginal : 0 };
    },
    // o: {gain, yl, cl (cents), account ('cto' | 'pea'), pea5 (bool), ab (hundredths of a percent), income (euros or
    // null), couple (bool), children}. Returns the integers of compute_cents of the Python engine.
    compute: function (o) {
      var P = PvMob, pea = o.account === "pea", yl = pea ? 0 : o.yl, cl = pea ? 0 : o.cl, ab = pea ? 0 : o.ab;
      var net0 = o.gain - yl, used = Math.min(Math.max(net0, 0), cl), net = Math.max(net0, 0) - used;
      var exempt = pea && o.pea5, ir = exempt ? 0 : P.pct(net, P.IR), ps = P.pct(net, P.PS);
      var r = { gain: o.gain, yearLosses: yl, carriedLosses: cl, net0: net0, carriedUsed: used, net: net,
                lossYear: Math.max(-net0, 0), carriedLeft: cl - used, carry: Math.max(-net0, 0) + cl - used, irExempt: exempt,
                flatIr: ir, flatPs: ps, flatTotal: ir + ps, abatementRate: ab, abatement: null, taxable: null, irWithout: null,
                irWith: null, barIr: null, barTotal: null, csgDed: null, marginal: null, marginalWith: null,
                best: net === 0 ? "none" : (exempt ? "pea" : "flat"), saving: 0 };
      if (o.income === null || exempt) return r;
      var a = P.pct(net, ab), taxable = net - a, w0 = P.tax(o.income * 100, o), w1 = P.tax(o.income * 100 + taxable, o);
      r.abatement = a; r.taxable = taxable; r.irWithout = w0.due; r.irWith = w1.due; r.barIr = w1.due - w0.due;
      r.barTotal = r.barIr + ps; r.csgDed = P.pct(net, P.CSG); r.marginal = w0.marginal; r.marginalWith = w1.marginal;
      if (net > 0) { r.best = r.barIr < ir ? "scale" : "flat"; r.saving = Math.abs(ir - r.barIr); }
      return r;
    },
    cents: function (s) { var x = num(s); return isFinite(x) ? Math.round(x * 100) : NaN; },
    render: function () {
      var P = PvMob, out = $("#result"), acc = $("#vm-account").value, mode = $("#vm-mode").value, pea = acc === "pea";
      var show = function (id, on) { var el = document.getElementById(id); if (el) el.hidden = !on; };
      show("vm-pea5-box", pea); show("vm-cto-box", !pea); show("vm-prices-box", mode === "prices"); show("vm-gain-box", mode === "gain");
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var opt = function (id, dflt) { var s = String($(id).value || "").trim(); return s === "" ? dflt : P.cents(s); };
      var gain, sale = null, buy = null, fees = 0;
      if (mode === "prices") {
        sale = opt("#vm-sale", NaN); buy = opt("#vm-buy", NaN); fees = opt("#vm-fees", 0);
        if (!isFinite(sale) || !isFinite(buy) || !isFinite(fees) || sale < 0 || buy < 0 || fees < 0) return fill();
        if (sale > P.MAX || buy > P.MAX || fees > P.MAX) return bad("vm_err_max");
        gain = sale - buy - fees;
      } else {
        gain = opt("#vm-gain", NaN);
        if (!isFinite(gain)) return fill();
        if (Math.abs(gain) > P.MAX) return bad("vm_err_max");
      }
      var yl = pea ? 0 : opt("#vm-ylosses", 0), cl = pea ? 0 : opt("#vm-closses", 0);
      if (!isFinite(yl) || !isFinite(cl) || yl < 0 || cl < 0) return fill();
      if (yl > P.MAX || cl > P.MAX) return bad("vm_err_max");
      var incS = String($("#vm-income").value || "").trim(), income = null;
      if (incS !== "") {
        var ix = num(incS);
        if (!isFinite(ix) || ix < 0) return fill();
        if (ix > 100000000) return bad("vm_err_max");
        income = Math.floor((2 * Math.round(ix * 100) + 100) / 200);
      }
      var couple = $("#vm-sit").value === "couple", kids = IncomeTax.int("vm-children");
      var before = !pea && $("#vm-before2018").checked, pea5 = $("#vm-pea5").value === "over";
      var r = P.compute({ gain: gain, yl: yl, cl: cl, account: acc, pea5: pea5, ab: before ? P.AB : 0, income: income, couple: couple, children: kids });
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var due = r.best === "scale" ? r.barTotal : r.flatTotal, h;
      h = "<div class='big'><span>" + esc(t("vm_big")) + "</span><strong>" + e(due) + "</strong></div>";
      if (r.best === "scale") h += "<p class='small'>" + esc(t("vm_big_scale")) + "</p>";
      if (mode === "prices") h += kv(t("vm_r_sale"), e(sale)) + kv(t("vm_r_buy"), "− " + e(buy)) + (fees ? kv(t("vm_r_fees"), "− " + e(fees)) : "");
      h += kv(t(gain < 0 ? (pea ? "vm_r_pea_loss" : "vm_r_loss") : (pea ? "vm_r_pea_gain" : "vm_r_gain")), e(gain));
      if (r.yearLosses) h += kv(t("vm_r_ylosses"), "− " + e(r.yearLosses));
      if (r.carriedUsed) h += kv(t("vm_r_cused"), "− " + e(r.carriedUsed));
      h += kv(t("vm_r_net"), e(r.net), "total");
      if (r.net > 0) {
        h += "<h3>" + esc(t(r.irExempt ? "vm_h_pea" : "vm_h_flat")) + "</h3>";
        h += kv(t("vm_r_ir_flat"), r.irExempt ? esc(t("vm_exempt")) : e(r.flatIr));
        h += kv(t("vm_r_ps"), e(r.flatPs)) + kv(t("vm_r_total"), e(r.flatTotal), "total");
        if (r.barIr !== null) {
          h += "<h3>" + esc(t("vm_h_scale")) + "</h3>";
          if (r.abatementRate) h += kv(t("vm_r_ab"), "− " + e(r.abatement));
          h += kv(t("vm_r_taxable"), e(r.taxable));
          h += kv(t("vm_r_ir0"), e(r.irWithout)) + kv(t("vm_r_ir1"), e(r.irWith));
          h += kv(t("vm_r_ir_scale"), e(r.barIr)) + kv(t("vm_r_ps"), e(r.flatPs)) + kv(t("vm_r_total"), e(r.barTotal), "total");
          var pc = CP.lang === "en" ? "%" : "\u00a0%";
          h += kv(t("vm_r_tmi"), r.marginal + pc + " → " + r.marginalWith + pc);
          h += kv(t("vm_r_csg"), e(r.csgDed));
          h += "<p><b>" + esc(r.saving === 0 ? t("vm_same") : t(r.best === "scale" ? "vm_best_scale" : "vm_best_flat", { x: e(r.saving) })) + "</b></p>";
        }
        h += kv(t("vm_r_after"), e(gain - due), "total");
        h += chart([{ l: t("vm_ch_after"), v: gain - due }, { l: t("vm_ch_ir"), v: r.best === "scale" ? r.barIr : r.flatIr }, { l: t("vm_ch_ps"), v: r.flatPs }]);
      }
      if (r.carry > 0) h += kv(t("vm_r_carry"), e(r.carry));
      var notes = [];
      if (pea) notes.push(t(pea5 ? "vm_note_pea5" : "vm_note_pea_under"));
      else if (gain < 0) notes.push(t("vm_note_loss"));
      if (r.net > 0 && !r.irExempt) {
        notes.push(t("vm_note_option"));
        if (r.abatementRate) notes.push(t("vm_note_ab"));
        if (r.barIr === null) notes.push(t("vm_note_income"));
        else notes.push(t("vm_note_scale"));
      }
      if (r.net > 0) notes.push(t("vm_note_declare"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French tax on crypto-asset sales (art. 150 VH bis)
  // Same rules as the cryptogainsfr engine of the CalcPronto AI tools (sales of 2026): exact integers, amounts in cents,
  // rates in hundredths of a percent; capital fraction = acquisition x price / value rounded half up to the cent (BigInt:
  // the product exceeds 2^53); the progressive scale option uses IncomeTax.compute through PvMob.tax.
  var Crypto = {
    MAX: 10000000000, IR: 1280, PS: 1860, EX: 30500,
    pct: function (c, r) { return Math.floor((2 * c * r + 10000) / 20000); },               // c >= 0, half up
    frac: function (a, p, v) { var n = BigInt(a) * BigInt(p), d = BigInt(v); return Number((BigInt(2) * n + d) / (BigInt(2) * d)); },
    // list: [{price, fees, value, buy}] in cents, chronological; acq: total acquisition price before the first sale.
    // Returns the integers of sales_cents of the Python engine.
    sales: function (list, acq) {
      var a = acq, rows = [], tp = 0, tn = 0, n0 = 0, g = 0, l = 0;
      list.forEach(function (x) {
        a += x.buy;
        var f = Crypto.frac(a, x.price, x.value), gain = x.price - x.fees - f;
        rows.push({ price: x.price, fees: x.fees, value: x.value, purchases: x.buy, acquisition: a, fraction: f, gain: gain });
        a -= f; tp += x.price; tn += x.price - x.fees; n0 += gain;
        if (gain > 0) g += gain; else l -= gain;
      });
      return { sales: rows, acquisitionLeft: a, totalPrices: tp, totalNet: tn, net0: n0, gains: g, losses: l };
    },
    // Returns the integers of tax_cents of the Python engine (income: euros or null).
    tax: function (net0, total, income, o) {
      var C = Crypto, exempt = total <= C.EX, net = exempt ? 0 : Math.max(net0, 0), ir = C.pct(net, C.IR), ps = C.pct(net, C.PS);
      var r = { net0: net0, totalPrices: total, exempt: exempt, net: net, lostLoss: Math.max(-net0, 0), flatIr: ir, flatPs: ps,
                flatTotal: ir + ps, irWithout: null, irWith: null, barIr: null, barTotal: null, marginal: null, marginalWith: null,
                best: net === 0 ? "none" : "flat", saving: 0 };
      if (income === null) return r;
      var w0 = PvMob.tax(income * 100, o), w1 = PvMob.tax(income * 100 + net, o);
      r.irWithout = w0.due; r.irWith = w1.due; r.barIr = w1.due - w0.due; r.barTotal = r.barIr + ps;
      r.marginal = w0.marginal; r.marginalWith = w1.marginal;
      if (net > 0) { r.best = r.barIr < ir ? "scale" : "flat"; r.saving = Math.abs(ir - r.barIr); }
      return r;
    },
    // o: {acq, sales, income (euros or null), couple, children}: compute_cents of the Python engine.
    compute: function (o) {
      var s = Crypto.sales(o.sales, o.acq), t = Crypto.tax(s.net0, s.totalPrices, o.income, o), r = {};
      Object.keys(s).forEach(function (k) { r[k] = s[k]; });
      Object.keys(t).forEach(function (k) { r[k] = t[k]; });
      return r;
    },
    render: function () {
      var C = Crypto, out = $("#result"), n = parseInt($("#cy-n").value, 10) || 1;
      for (var k = 1; k <= 3; k++) { var box = document.getElementById("cy-box" + k); if (box) box.hidden = k > n; }
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (key) { out.innerHTML = "<p class='hint'>" + esc(t(key)) + "</p>"; };
      var opt = function (id, dflt) { var s = String($(id).value || "").trim(); return s === "" ? dflt : PvMob.cents(s); };
      var acq = opt("#cy-acq", NaN);
      if (!isFinite(acq) || acq < 0) return fill();
      if (acq > C.MAX) return bad("cy_err_max");
      var list = [];
      for (var i = 1; i <= n; i++) {
        var price = opt("#cy-p" + i, NaN), value = opt("#cy-v" + i, NaN), fees = opt("#cy-f" + i, 0), buy = i > 1 ? opt("#cy-b" + i, 0) : 0;
        if (!isFinite(price) || !isFinite(value) || !isFinite(fees) || !isFinite(buy) || price <= 0 || fees < 0 || buy < 0) return fill();
        if (price > C.MAX || value > C.MAX || fees > C.MAX || buy > C.MAX) return bad("cy_err_max");
        if (value < price) return bad("cy_err_value");
        if (fees > price) return bad("cy_err_fees");
        list.push({ price: price, fees: fees, value: value, buy: buy });
      }
      var incS = String($("#cy-income").value || "").trim(), income = null;
      if (incS !== "") {
        var ix = num(incS);
        if (!isFinite(ix) || ix < 0) return fill();
        if (ix > 100000000) return bad("cy_err_max");
        income = Math.floor((2 * Math.round(ix * 100) + 100) / 200);
      }
      var couple = $("#cy-sit").value === "couple", kids = IncomeTax.int("cy-children");
      var r = C.compute({ acq: acq, sales: list, income: income, couple: couple, children: kids });
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var due = r.best === "scale" ? r.barTotal : r.flatTotal, h;
      h = "<div class='big'><span>" + esc(t("cy_big")) + "</span><strong>" + e(due) + "</strong></div>";
      if (r.best === "scale") h += "<p class='small'>" + esc(t("cy_big_scale")) + "</p>";
      r.sales.forEach(function (x, j) {
        if (n > 1) h += "<h3>" + esc(t("cy_h_sale", { n: j + 1 })) + "</h3>";
        h += kv(t("cy_r_price"), e(x.price)) + (x.fees ? kv(t("cy_r_fees"), "−\u00a0" + e(x.fees)) : "");
        h += kv(t("cy_r_acq"), e(x.acquisition)) + kv(t("cy_r_value"), e(x.value)) + kv(t("cy_r_frac"), "−\u00a0" + e(x.fraction));
        h += kv(t(x.gain < 0 ? "cy_r_loss" : "cy_r_gain"), e(x.gain), n > 1 ? "" : "total");
      });
      if (n > 1) h += kv(t("cy_r_total"), e(r.totalPrices)) + kv(t(r.net0 < 0 ? "cy_r_netloss" : "cy_r_net"), e(r.net0), "total");
      if (r.exempt) h += "<p><b>" + esc(t("cy_exempt")) + "</b></p>";
      if (r.net > 0) {
        h += "<h3>" + esc(t("cy_h_flat")) + "</h3>";
        h += kv(t("cy_r_ir_flat"), e(r.flatIr)) + kv(t("cy_r_ps"), e(r.flatPs)) + kv(t("cy_r_sum"), e(r.flatTotal), "total");
        if (r.barIr !== null) {
          h += "<h3>" + esc(t("cy_h_scale")) + "</h3>";
          h += kv(t("cy_r_ir0"), e(r.irWithout)) + kv(t("cy_r_ir1"), e(r.irWith));
          h += kv(t("cy_r_ir_scale"), e(r.barIr)) + kv(t("cy_r_ps"), e(r.flatPs)) + kv(t("cy_r_sum"), e(r.barTotal), "total");
          var pc = CP.lang === "en" ? "%" : " %";
          h += kv(t("cy_r_tmi"), r.marginal + pc + " → " + r.marginalWith + pc);
          h += "<p><b>" + esc(r.saving === 0 ? t("cy_same") : t(r.best === "scale" ? "cy_best_scale" : "cy_best_flat", { x: e(r.saving) })) + "</b></p>";
        }
        h += kv(t("cy_r_after"), e(r.net0 - due), "total");
        h += chart([{ l: t("cy_ch_after"), v: r.net0 - due }, { l: t("cy_ch_ir"), v: r.best === "scale" ? r.barIr : r.flatIr }, { l: t("cy_ch_ps"), v: r.flatPs }]);
      }
      h += kv(t("cy_r_left"), e(r.acquisitionLeft));
      var notes = [];
      if (r.exempt) notes.push(t("cy_note_exempt"));
      else if (r.totalNet <= C.EX) notes.push(t("cy_note_fees305"));
      if (r.net0 < 0 && !r.exempt) notes.push(t("cy_note_loss"));
      if (r.net > 0) { notes.push(t("cy_note_option")); notes.push(t(r.barIr === null ? "cy_note_income" : "cy_note_scale")); }
      if (!r.exempt) notes.push(t("cy_note_declare"));
      notes.push(t("cy_note_swap"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French tax on an assurance-vie withdrawal (rachat partiel)
  // Same rules as the lifesurrenderfr engine of the CalcPronto AI tools (withdrawals of 2026): exact integers, amounts in
  // cents, rates in hundredths of a percent; premium share = premiums x withdrawal / value rounded half up to the cent and
  // capped at the withdrawal, 7.5 % share = gain x room / premiums since 2017 (BigInt: the products exceed 2^53); the
  // progressive scale option uses IncomeTax.compute through PvMob.tax.
  var RachatAv = {
    MAX: 10000000000, IR: 1280, RED: 750, PS: 1720, AB: [460000, 920000], LIM: 15000000,
    pct: function (c, r) { return Math.floor((2 * c * r + 10000) / 20000); },               // c >= 0, half up
    div: function (a, b, d) { var n = BigInt(a) * BigInt(b), q = BigInt(d); return Number((BigInt(2) * n + q) / (BigInt(2) * q)); },
    share: function (a, v, p) { return Math.min(a, RachatAv.div(p, a, v)); },
    gain: function (a, v, p) { return a - RachatAv.share(a, v, p); },
    s75: function (g, since, before) {
      var A = RachatAv;
      if (since + before <= A.LIM) return g;
      var room = Math.max(0, A.LIM - before);
      return room ? A.div(g, room, since) : 0;
    },
    maxFree: function (v, p, allow) {
      var A = RachatAv;
      if (v <= p || A.gain(v, v, p) <= allow) return v;
      var lo = 0, hi = v;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (A.gain(mid, v, p) <= allow) lo = mid; else hi = mid; }
      return lo;
    },
    // o: {amount, value, premiums, before, eight, couple, used, uc, allPrem (cents or null), allBefore, income (euros or
    // null), children}. Returns the integers of compute_cents of the Python engine.
    compute: function (o) {
      var A = RachatAv, share = A.share(o.amount, o.value, o.premiums), gain = o.amount - share;
      var abat = o.eight ? A.AB[o.couple ? 1 : 0] : 0, left = o.eight ? Math.max(0, abat - o.used) : 0, au = Math.min(left, gain);
      var g75, g128, a75, a128, credit = 0, ir, wf, ws, since = null, before = null;
      if (o.before) {
        g75 = gain; g128 = 0; a75 = au; a128 = 0;
        var pfl = A.pct(gain, A.RED); credit = A.pct(au, A.RED); ir = pfl - credit; wf = pfl; ws = 0;
      } else if (o.eight) {
        since = o.allPrem === null ? o.premiums : o.allPrem - o.allBefore; before = o.allPrem === null ? 0 : o.allBefore;
        g75 = A.s75(gain, since, before); g128 = gain - g75; a75 = Math.min(au, g75); a128 = au - a75;
        ir = A.pct(g75 - a75, A.RED) + A.pct(g128 - a128, A.IR); wf = ws = A.pct(gain, A.RED);
      } else {
        g75 = 0; g128 = gain; a75 = 0; a128 = 0; ir = A.pct(gain, A.IR); wf = ws = ir;
      }
      var ps = o.uc ? A.pct(gain, A.PS) : 0;
      var r = { amount: o.amount, value: o.value, premiums: o.premiums, share: share, gain: gain, premiumsLeft: o.premiums - share,
                valueLeft: o.value - o.amount, abatement: abat, abatementLeft: left, abatementUsed: au, sinceTotal: since,
                beforeTotal: before, g75: g75, g128: g128, base75: g75 - a75, base128: g128 - a128, credit: credit, flatIr: ir,
                ps: ps, flatTotal: ir + ps, withheldFlat: wf, withheldScale: ws, barBase: gain - au, irWithout: null, irWith: null,
                barIr: null, barTotal: null, marginal: null, marginalWith: null, best: gain === 0 ? "none" : "flat", saving: 0,
                maxFree: o.eight ? A.maxFree(o.value, o.premiums, left) : null };
      if (o.income !== null) {
        var w0 = PvMob.tax(o.income * 100, o), w1 = PvMob.tax(o.income * 100 + r.barBase, o);
        r.irWithout = w0.due; r.irWith = w1.due; r.barIr = w1.due - w0.due; r.barTotal = r.barIr + ps;
        r.marginal = w0.marginal; r.marginalWith = w1.marginal;
        if (gain > 0) { r.best = r.barIr < ir ? "scale" : "flat"; r.saving = Math.abs(ir - r.barIr); }
      }
      var sc = r.best === "scale";
      r.due = sc ? r.barTotal : r.flatTotal; r.withheld = sc ? ws : wf;
      r.balance = (sc ? r.barIr : ir) - r.withheld; r.received = o.amount - ps - r.withheld; r.after = o.amount - r.due;
      return r;
    },
    render: function () {
      var A = RachatAv, out = $("#result"), before = $("#av-period").value === "before", eight = before || $("#av-age").value === "8";
      var show = function (id, on) { var el = document.getElementById(id); if (el) el.hidden = !on; };
      show("av-age-box", !before); show("av-thr-box", !before && eight); show("av-used-box", eight);
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (key) { out.innerHTML = "<p class='hint'>" + esc(t(key)) + "</p>"; };
      var opt = function (id, dflt) { var s = String($(id).value || "").trim(); return s === "" ? dflt : PvMob.cents(s); };
      var amount = opt("#av-amount", NaN), value = opt("#av-value", NaN), prem = opt("#av-prem", NaN);
      var used = eight ? opt("#av-used", 0) : 0, allP = (!before && eight) ? opt("#av-all", null) : null, allB = (!before && eight) ? opt("#av-allb", 0) : 0;
      if (!isFinite(amount) || !isFinite(value) || !isFinite(prem) || !isFinite(used) || (allP !== null && !isFinite(allP)) || !isFinite(allB)) return fill();
      if (amount <= 0 || value < 0 || prem < 0 || used < 0 || allB < 0 || (allP !== null && allP < 0)) return fill();
      if (amount > A.MAX || value > A.MAX || prem > A.MAX || (allP !== null && allP > A.MAX) || allB > A.MAX) return bad("av_err_max");
      if (value < amount) return bad("av_err_value");
      var couple = $("#av-sit").value === "couple";
      if (used > A.AB[couple ? 1 : 0]) return bad("av_err_used");
      if (allB > 0 && allP === null) return bad("av_err_all");
      if (allP !== null && allB > allP) return bad("av_err_allb");
      var incS = String($("#av-income").value || "").trim(), income = null;
      if (incS !== "") {
        var ix = num(incS);
        if (!isFinite(ix) || ix < 0) return fill();
        if (ix > 100000000) return bad("av_err_max");
        income = Math.floor((2 * Math.round(ix * 100) + 100) / 200);
      }
      var uc = $("#av-support").value === "uc", kids = IncomeTax.int("av-children");
      var r = A.compute({ amount: amount, value: value, premiums: prem, before: before, eight: eight, couple: couple, used: used, uc: uc,
                          allPrem: allP, allBefore: allB, income: income, children: kids });
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (key, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(key) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("av_big")) + "</span><strong>" + e(r.due) + "</strong></div>";
      if (r.best === "scale") h += "<p class='small'>" + esc(t("av_big_scale")) + "</p>";
      h += kv(t("av_r_amount"), e(r.amount)) + kv(t("av_r_value"), e(r.value)) + kv(t("av_r_prem"), e(r.premiums));
      h += kv(t("av_r_share"), "− " + e(r.share)) + kv(t("av_r_gain"), e(r.gain), "total");
      if (r.gain === 0) h += "<p><b>" + esc(t("av_nogain")) + "</b></p>";
      else {
        h += "<h3>" + esc(t(before ? "av_h_pfl" : eight ? "av_h_flat8" : "av_h_flat")) + "</h3>";
        if (eight) h += kv(t("av_r_abat"), e(r.abatementLeft)) + kv(t("av_r_abat_used"), "− " + e(r.abatementUsed));
        if (before) h += kv(t("av_r_pfl"), e(r.withheldFlat)) + kv(t("av_r_credit"), "− " + e(r.credit));
        else if (eight) { h += kv(t("av_r_b75"), e(r.base75)); if (r.g128 > 0) h += kv(t("av_r_b128"), e(r.base128)); }
        h += kv(t("av_r_ir"), e(r.flatIr)) + kv(t("av_r_ps"), uc ? e(r.ps) : esc(t("av_ps_paid"))) + kv(t("av_r_sum"), e(r.flatTotal), "total");
        if (r.barIr !== null) {
          h += "<h3>" + esc(t("av_h_scale")) + "</h3>";
          h += kv(t("av_r_barbase"), e(r.barBase)) + kv(t("av_r_ir0"), e(r.irWithout)) + kv(t("av_r_ir1"), e(r.irWith));
          h += kv(t("av_r_ir_scale"), e(r.barIr)) + kv(t("av_r_ps"), uc ? e(r.ps) : esc(t("av_ps_paid"))) + kv(t("av_r_sum"), e(r.barTotal), "total");
          var pc = CP.lang === "en" ? "%" : " %";
          h += kv(t("av_r_tmi"), r.marginal + pc + " → " + r.marginalWith + pc);
          h += "<p><b>" + esc(r.saving === 0 ? t("av_same") : t(r.best === "scale" ? "av_best_scale" : (before ? "av_best_pfl" : "av_best_flat"), { x: e(r.saving) })) + "</b></p>";
        }
        h += "<h3>" + esc(t("av_h_cash")) + "</h3>";
        h += kv(t("av_r_withheld"), e(r.withheld)) + kv(t("av_r_received"), e(r.received));
        h += kv(t(r.balance < 0 ? "av_r_refund" : "av_r_balance"), e(Math.abs(r.balance))) + kv(t("av_r_after"), e(r.after), "total");
        h += chart([{ l: t("av_ch_net"), v: r.after }, { l: t("av_ch_ir"), v: r.best === "scale" ? r.barIr : r.flatIr }, { l: t("av_ch_ps"), v: r.ps }]);
      }
      if (r.maxFree !== null) h += kv(t("av_r_max"), e(r.maxFree));
      h += kv(t("av_r_left"), e(r.premiumsLeft));
      var notes = [];
      if (r.gain > 0) {
        notes.push(t(before ? "av_note_pfl" : eight ? "av_note_8" : "av_note_lt8"));
        if (r.g128 > 0) notes.push(t("av_note_150"));
        notes.push(t(r.barIr === null ? "av_note_income" : "av_note_scale"));
        if (!uc) notes.push(t("av_note_euros"));
      } else if (r.value < r.premiums) notes.push(t("av_note_loss"));
      if (eight) notes.push(t("av_note_max"));
      notes.push(t("av_note_exempt"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French real estate wealth tax (IFI) of 2026
  // Same rules as the ififr engine of the CalcPronto AI tools: whole euros, rates in hundredths of a percent, every line
  // rounded half up to the euro (notice 2042-IFI 2026); the household is taken as tax-resident in France (cap).
  var Ifi = {
    MAX: 10000000000, THR: 1300000, BR: [[0, 0], [800000, 50], [1300000, 70], [2570000, 100], [5000000, 125], [10000000, 150]],
    DFROM: 1300000, DTO: 1400000, DBASE: 17500, DRATE: 125, MRA: 30, CAPA: 5000000, CAPS: 60, CAPX: 50, DON: 75, DONCAP: 50000, INC: 75,
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },                     // n >= 0, half up
    slices: function (v) {
      var F = Ifi, rows = [];
      for (var i = 0; i < F.BR.length; i++) {
        var lo = F.BR[i][0], hi = i + 1 < F.BR.length ? F.BR[i + 1][0] : null;
        if (v <= lo) break;
        var top = hi === null ? v : Math.min(v, hi);
        rows.push({ from: lo, to: hi, rate: F.BR[i][1], base: top - lo, tax4: (top - lo) * F.BR[i][1] });
      }
      return rows;
    },
    scaleTax: function (v) { return Ifi.rdiv(Ifi.slices(v).reduce(function (s, r) { return s + r.tax4; }, 0), 10000); },
    decote: function (v) { var F = Ifi; return v >= F.DFROM && v < F.DTO ? Math.max(0, F.rdiv(F.DBASE * 10000 - v * F.DRATE, 10000)) : 0; },
    marginal: function (v) {
      var F = Ifi, rate = 0;
      if (v <= F.THR) return 0;
      F.BR.forEach(function (b) { if (v > b[0]) rate = b[1]; });
      return rate + (v >= F.DFROM && v < F.DTO ? F.DRATE : 0);
    },
    mrTaxable: function (v) { return v - Ifi.rdiv(v * Ifi.MRA, 100); },
    euros: function (net0, self, don, income, taxes) {
      var F = Ifi, ded = self ? F.scaleTax(net0) : 0, net = net0 - ded, liable = net > F.THR;
      var gross = liable ? F.scaleTax(net) : 0, dec = liable ? Math.min(F.decote(net), gross) : 0, after = gross - dec;
      var red = liable ? Math.min(F.rdiv(don * F.DON, 100), F.DONCAP, Math.max(0, after)) : 0, afterRed = after - red;
      var cap = null, ceil = null;
      if (income !== null && liable) {
        ceil = F.rdiv(income * F.INC, 100);
        cap = Math.min(Math.max(0, afterRed + taxes - ceil), Math.max(0, afterRed));
      }
      return { ded: ded, net: net, liable: liable, gross: gross, dec: dec, after: after, red: red, afterRed: afterRed,
               cap: cap, ceil: ceil, due: afterRed - (cap || 0), marginal: F.marginal(net) };
    },
    // o: {net (euros, or null to use the assets), re, mr, mrd, od, self, don, income (euros or null), taxes}.
    // Returns the integers of compute_core of the Python engine.
    compute: function (o) {
      var F = Ifi, b;
      if (o.net === null) {
        var mrt = F.mrTaxable(o.mr), mrd = Math.min(o.mrd, mrt), gross = o.re + mrt, debts = mrd + o.od, allowed = debts;
        var limit = F.rdiv(gross * F.CAPS, 100), capped = gross > F.CAPA && debts > limit;
        if (capped) allowed = limit + F.rdiv((debts - limit) * F.CAPX, 100);
        b = { mrTaxable: mrt, mrAllowance: o.mr - mrt, mrDebtsAllowed: mrd, mrDebtsExcess: o.mrd - mrd, gross: gross, debts: debts,
              debtCapLimit: capped ? limit : null, debtsAllowed: allowed, debtCapped: capped, net0: Math.max(0, gross - allowed) };
      } else {
        b = { mrTaxable: 0, mrAllowance: 0, mrDebtsAllowed: 0, mrDebtsExcess: 0, gross: o.net, debts: 0, debtCapLimit: null,
              debtsAllowed: 0, debtCapped: false, net0: o.net };
      }
      var r = F.euros(b.net0, o.self, o.don, o.income, o.taxes), alt = F.euros(b.net0, !o.self, o.don, o.income, o.taxes);
      b.ifiDeducted = r.ded; b.net = r.net; b.liable = r.liable; b.grossTax = r.gross; b.decote = r.dec; b.afterDecote = r.after;
      b.donationRed = r.red; b.afterRed = r.afterRed; b.capCeiling = r.ceil; b.cap = r.cap; b.due = r.due; b.marginal = r.marginal;
      b.dueAlt = alt.due;
      return b;
    },
    render: function () {
      var F = Ifi, out = $("#result"), mode = $("#if-mode").value, detail = mode === "detail";
      var show = function (id, on) { var el = document.getElementById(id); if (el) el.hidden = !on; };
      show("if-detail-box", detail); show("if-net-box", !detail);
      var fill = function () { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; };
      var bad = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var read = function (id, dflt) {                                    // euros, half up; dflt when empty; NaN if invalid
        var s = String($(id).value || "").trim();
        if (s === "") return dflt;
        var x = num(s);
        if (!isFinite(x) || x < 0) return NaN;
        var c = Math.round(x * 100);
        return Math.floor((c + 50) / 100);
      };
      var o = { net: null, re: 0, mr: 0, mrd: 0, od: 0, self: $("#if-self").checked };
      if (detail) {
        o.mr = read("#if-mr", 0); o.re = read("#if-re", 0); o.mrd = read("#if-mrd", 0); o.od = read("#if-od", 0);
        if ([o.mr, o.re, o.mrd, o.od].some(function (x) { return !isFinite(x); })) return fill();
        if (String($("#if-mr").value || "").trim() === "" && String($("#if-re").value || "").trim() === "") return fill();
        if ([o.mr, o.re, o.mrd, o.od].some(function (x) { return x > F.MAX; })) return bad("if_err_max");
      } else {
        o.net = read("#if-net", NaN);
        if (!isFinite(o.net)) return fill();
        if (o.net > F.MAX) return bad("if_err_max");
      }
      o.don = read("#if-don", 0); o.income = read("#if-income", null); o.taxes = read("#if-taxes", 0);
      if (!isFinite(o.don) || (o.income !== null && !isFinite(o.income)) || !isFinite(o.taxes)) return fill();
      if (o.don > 100000000 || (o.income !== null && o.income > F.MAX) || o.taxes > F.MAX) return bad("if_err_max");
      if (o.income === null) o.taxes = 0;
      var r = F.compute(o);
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n); };
      var pc = CP.lang === "en" ? "%" : " %", rate = function (h) { return fmt(h / 100, 2) + pc; };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(t("if_big")) + "</span><strong>" + e0(r.due) + "</strong></div>";
      if (detail) {
        if (o.mr) h += kv(t("if_r_mr"), e0(o.mr));
        if (r.mrAllowance) h += kv(t("if_r_ab"), "−\u00a0" + e0(r.mrAllowance));
        h += kv(t("if_r_re"), e0(o.re)) + kv(t("if_r_gross"), e0(r.gross), "total");
        if (r.debtsAllowed) h += kv(t("if_r_debts"), "−\u00a0" + e0(r.debtsAllowed));
      }
      if (r.ifiDeducted) h += kv(t("if_r_ifided"), "−\u00a0" + e0(r.ifiDeducted));
      h += kv(t("if_r_net"), e0(r.net), "total");
      if (!r.liable) {
        h += "<p><b>" + esc(t("if_not_liable")) + "</b></p>";
        h += "<p class='small'>" + esc(t("if_gap", { x: e0(F.THR - r.net + 1) })) + "</p>";
      } else {
        h += "<h3>" + esc(t("if_h_scale")) + "</h3>";
        F.slices(r.net).forEach(function (s) {
          if (!s.rate) return;
          var lbl = s.to === null ? t("if_r_slice_top", { a: e0(s.from), r: rate(s.rate) }) : t("if_r_slice", { a: e0(s.from), b: e0(s.to), r: rate(s.rate) });
          h += kv(lbl, money(F.rdiv(s.tax4, 100) / 100, "EUR"));
        });
        h += kv(t("if_r_grosstax"), e0(r.grossTax));
        if (r.decote) h += kv(t("if_r_decote"), "−\u00a0" + e0(r.decote));
        if (r.donationRed) h += kv(t("if_r_don"), "−\u00a0" + e0(r.donationRed));
        if (r.cap) h += kv(t("if_r_cap"), "−\u00a0" + e0(r.cap));
        h += kv(t("if_r_due"), e0(r.due), "total");
        h += kv(t("if_r_avg"), fmt(r.due * 100 / r.net, 2) + pc) + kv(t("if_r_marg"), rate(r.marginal));
      }
      if (r.dueAlt !== r.due) h += kv(t(o.self ? "if_r_alt_without" : "if_r_alt"), e0(r.dueAlt));
      var notes = [];
      if (r.mrDebtsExcess) notes.push(t("if_note_mrdebts", { x: e0(r.mrDebtsExcess) }));
      if (r.debtCapped) notes.push(t("if_note_debtcap", { x: e0(r.debtCapLimit) }));
      if (r.liable && r.decote) notes.push(t("if_note_decote"));
      if (!o.self && r.liable && r.dueAlt < r.due) notes.push(t("if_note_self"));
      if (r.liable && o.don && F.rdiv(o.don * F.DON, 100) > r.donationRed) notes.push(t("if_note_donlim"));
      if (r.liable && o.income === null) notes.push(t("if_note_cap_hint"));
      notes.push(t("if_note_declare"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Compound interest and French savings tax
  // Same rules as the savingsfr engine of the CalcPronto AI tools. Payments on the 1st of each month; interest of
  // rate/12 a month capitalised yearly ("annual") or monthly, or the fortnight rule of the regulated livrets (R221-4);
  // amounts in cents, rates in thousandths of a percent, products in BigInt, every rounding half up to the cent.
  var Savings = {
    REG: { livret_a: [2295000, 1700], ldds: [1200000, 1700], lep: [1000000, 2500], livret_jeune: [160000, 1700] },
    PEA_CEIL: 15000000, LIFE_LIMIT: 15000000, ABAT: [460000, 920000],
    MAX_INITIAL: 1000000000, MAX_MONTHLY: 10000000, MAX_RATE: 20000, MAX_YEARS: 60,
    rd: function (n, d) { return Number((2n * n + d) / (2n * d)); },
    pct: function (c, perMille) { return Savings.rd(BigInt(c) * BigInt(perMille), 1000n); },
    life: function (prod, prem, years, couple) {
      var S = Savings;
      if (prod <= 0) return { rule: "no_gain", abat: 0, t75: 0, t128: 0, tax: 0 };
      if (years < 8) return { rule: "before_8_years", abat: 0, t75: 0, t128: prod, tax: S.pct(prod, 128) };
      var p75 = prem <= S.LIFE_LIMIT ? prod : S.rd(BigInt(prod) * BigInt(S.LIFE_LIMIT), BigInt(prem));
      var left = S.ABAT[couple ? 1 : 0], u75 = Math.min(left, p75), p128 = prod - p75;
      left -= u75;
      var u128 = Math.min(left, p128), b75 = p75 - u75, b128 = p128 - u128;
      return { rule: "after_8_years", abat: u75 + u128, t75: b75, t128: b128, tax: S.pct(b75, 75) + S.pct(b128, 128) };
    },
    real: function (c, infl, years) {
      if (!infl) return c;
      return Savings.rd(BigInt(c) * 100000n ** BigInt(years), (100000n + BigInt(infl)) ** BigInt(years));
    },
    // o: {initial, monthly (cents), rate (thousandths of %), years, comp ('annual' | 'monthly'), env, couple, infl}
    compute: function (o) {
      var S = Savings, reg = S.REG[o.env] || null;
      if (!o.initial && !o.monthly) return { error: "zero" };
      if (reg && o.initial > reg[0]) return { error: "ceiling", ceiling: reg[0] };
      var ceil = reg ? reg[0] : null, peaRoom = o.env === "pea" ? S.PEA_CEIL : null;
      var comp = reg ? "fortnightly" : o.comp;
      var psY = o.env === "livret_bancaire" ? 186 : (o.env === "assurance_vie_euros" ? 172 : 0), irY = o.env === "livret_bancaire";
      var bal = 0, paid = 0, capped = 0, tInt = 0, tPs = 0, tIr = 0, rows = [], R = BigInt(o.rate);
      var deposit = function (a) {
        var al = a;
        if (ceil !== null) al = Math.min(al, Math.max(0, ceil - bal));
        if (peaRoom !== null) { al = Math.min(al, peaRoom); peaRoom -= al; }
        capped += a - al; bal += al; paid += al;
      };
      var credit = function (i) {
        var ps = psY ? S.pct(i, psY) : 0, ir = irY ? S.pct(i, 128) : 0;
        bal += i - ps - ir; tInt += i; tPs += ps; tIr += ir;
        return [ps, ir];
      };
      for (var y = 1; y <= o.years; y++) {
        var p0 = paid, yi = 0, yps = 0, yir = 0, acc = 0n;
        for (var m = 1; m <= 12; m++) {
          var before = bal;
          if (y === 1 && m === 1 && o.initial) deposit(o.initial);
          if (o.monthly) deposit(o.monthly);
          if (comp === "annual") acc += BigInt(bal) * R;
          else if (comp === "fortnightly") acc += BigInt(before + bal) * R;
          else { var im = S.rd(BigInt(bal) * R, 1200000n), tm = credit(im); yi += im; yps += tm[0]; yir += tm[1]; }
        }
        if (comp !== "monthly") {
          var iy = S.rd(acc, comp === "annual" ? 1200000n : 2400000n), ty = credit(iy);
          yi = iy; yps = ty[0]; yir = ty[1];
        }
        rows.push({ year: y, payments: paid - p0, total: paid, interest: yi, ps: yps, ir: yir, balance: bal });
      }
      var gain = bal - paid, exIr = 0, exPs = 0, life = null;
      if (o.env === "cto" && gain > 0) { exIr = S.pct(gain, 128); exPs = S.pct(gain, 186); }
      if (o.env === "pea" && gain > 0) { exIr = o.years < 5 ? S.pct(gain, 128) : 0; exPs = S.pct(gain, 186); }
      if (o.env === "assurance_vie_euros" || o.env === "assurance_vie_uc") {
        life = S.life(gain, paid, o.years, o.couple);
        exIr = life.tax;
        if (o.env === "assurance_vie_uc" && gain > 0) exPs = S.pct(gain, 172);
      }
      var net = bal - exIr - exPs;
      return { comp: comp, paid: paid, capped: capped, interest: tInt, psY: tPs, irY: tIr, before: bal, exIr: exIr, exPs: exPs,
               life: life, net: net, gain: net - paid, taxes: tPs + tIr + exIr + exPs, realNet: S.real(net, o.infl || 0, o.years), rows: rows };
    },
    // a percentage typed with at most 3 decimals -> thousandths (NaN otherwise); empty -> null
    milli: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      if (!isFinite(v) || v < 0) return NaN;
      var m = Math.round(v * 1000);
      return Math.abs(v * 1000 - m) > 1e-6 ? NaN : m;
    },
    cents: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return 0;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    onEnv: function () {
      var opt = $("#ep-env").selectedOptions ? $("#ep-env").selectedOptions[0] : null;
      if (opt && opt.getAttribute("data-rate")) $("#ep-rate").value = opt.getAttribute("data-rate");
    },
    render: function () {
      var S = Savings, out = $("#result");
      var initial = S.cents("ep-initial"), monthly = S.cents("ep-monthly"), rate = S.milli("ep-rate"), infl = S.milli("ep-infl");
      var yearsTxt = String($("#ep-years").value).trim(), years = num(yearsTxt), env = $("#ep-env").value;
      if ([initial, monthly, rate, infl, years].some(function (x) { return x !== null && isNaN(x); }) || rate === null) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      if (initial > S.MAX_INITIAL || monthly > S.MAX_MONTHLY || rate > S.MAX_RATE || (infl !== null && infl > S.MAX_RATE) ||
          years !== Math.floor(years) || years < 1 || years > S.MAX_YEARS) {
        out.innerHTML = "<p class='hint'>" + esc(t("ep_err_max")) + "</p>"; return;
      }
      var e = function (c) { return money(c / 100, "EUR"); };
      var r = S.compute({ initial: initial, monthly: monthly, rate: rate, years: years, comp: $("#ep-comp").value, env: env,
                          couple: $("#ep-couple").checked, infl: infl || 0 });
      if (r.error === "zero") { out.innerHTML = "<p class='hint'>" + esc(t("ep_err_zero")) + "</p>"; return; }
      if (r.error === "ceiling") { out.innerHTML = "<p class='hint'>" + esc(t("ep_err_ceiling", { l: t("ep_env_" + env).replace(/ \(.*\)$/, ""), c: e(r.ceiling) })) + "</p>"; return; }
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + esc(years === 1 ? t("ep_big1") : t("ep_big", { n: years })) + "</span><strong>" + e(r.net) + "</strong></div>";
      h += chart([{ l: t("ep_ch_paid"), v: r.paid }, { l: t("ep_ch_gain"), v: r.gain }, { l: t("ep_ch_tax"), v: r.taxes }]);
      h += kv(t("ep_paid"), e(r.paid));
      if (r.capped) h += kv(t("ep_refused"), e(r.capped));
      h += kv(t("ep_interest"), e(r.interest));
      if (r.psY) h += kv(t("ep_ps_y"), "−\u00a0" + e(r.psY));
      if (r.irY) h += kv(t("ep_ir_y"), "−\u00a0" + e(r.irY));
      if (r.exIr || r.exPs || r.life) {
        h += kv(t("ep_before"), e(r.before));
        if (r.life && r.life.abat) h += kv(t("ep_abat"), e(r.life.abat));
        if (r.exIr || r.life) h += kv(t("ep_ir_exit"), "−\u00a0" + e(r.exIr));
        if (r.exPs || env === "cto" || env === "pea" || env === "assurance_vie_uc") h += kv(t("ep_ps_exit"), "−\u00a0" + e(r.exPs));
      }
      if (r.taxes) h += kv(t("ep_taxes"), e(r.taxes));
      h += kv(t("ep_gain"), e(r.gain), "total");
      if (infl) h += kv(t("ep_real", { i: fmt(infl / 1000, infl % 1000 ? (infl % 10 ? 3 : (infl % 100 ? 2 : 1)) : 0) }), e(r.realNet));
      var step = years <= 15 ? 1 : 5, rows = r.rows.filter(function (x) { return x.year % step === 0 || x.year === years || x.year === 1; });
      h += "<h3>" + esc(t("ep_table")) + "</h3><div class='table-wrap'><table class='data' id='ep-years-table'><thead><tr><th>" + esc(t("ep_col_year")) + "</th><th>" +
           esc(t("ep_col_paid")) + "</th><th>" + esc(t("ep_col_int")) + "</th>" + (r.psY || r.irY ? "<th>" + esc(t("ep_col_tax")) + "</th>" : "") + "<th>" + esc(t("ep_col_bal")) + "</th></tr></thead><tbody>";
      rows.forEach(function (x) {
        h += "<tr><th>" + x.year + "</th><td>" + e(x.total) + "</td><td>" + e(x.interest) + "</td>" + (r.psY || r.irY ? "<td>" + e(x.ps + x.ir) + "</td>" : "") + "<td>" + e(x.balance) + "</td></tr>";
      });
      h += "</tbody></table></div>";
      var notes = [t("ep_n_payments"), t("ep_n_" + r.comp)], reg = S.REG[env];
      if (reg) notes.push(t("ep_n_reg", { l: t("ep_env_" + env).replace(/ \(.*\)$/, ""), c: e(reg[0]) }));
      if (env === "livret_bancaire") notes.push(t("ep_n_bank"));
      if (env === "cto") notes.push(t("ep_n_cto"));
      if (env === "pea") notes.push(t(years >= 5 ? "ep_n_pea5" : "ep_n_pea"));
      if (r.life) {
        notes.push(years >= 8 ? t("ep_n_av8", { a: e(S.ABAT[$("#ep-couple").checked ? 1 : 0]) }) : t("ep_n_av"));
        notes.push(t(env === "assurance_vie_euros" ? "ep_n_aveur" : "ep_n_avuc"));
        notes.push(t("ep_n_avscope"));
      }
      if (r.capped) notes.push(t("ep_n_capped", { x: e(r.capped) }));
      notes.push(t("ep_n_const"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French home loan renegotiation and early repayment
  // Same rules as the prepayfr engine of the CalcPronto AI tools (code de la consommation art. L313-47, L313-48 and
  // R313-25). Amounts in cents, rates in thousandths of a percent; the payment is computed exactly with BigInt and
  // rounded half up to the cent, each month's interest rounded half up to the cent, the last payment settling the
  // balance.
  var Prepay = {
    MD: 1200000, MAX_P: 1000000000, MAX_FEES: 100000000, MAX_INS: 1000000, ERR: { error: "repaid" },
    rdiv: function (n, d) { return Math.floor((2 * n + d) / (2 * d)); },
    pay: function (cap, rm, n) {
      if (rm === 0) return Prepay.rdiv(cap, n);
      var D = BigInt(Prepay.MD), a = (D + BigInt(rm)) ** BigInt(n), b = D ** BigInt(n);
      var nu = BigInt(cap) * BigInt(rm) * a, de = D * (a - b);
      return Number((2n * nu + de) / (2n * de));
    },
    // months: number of payments (the last settles the balance), or null: as many as the payment needs
    amort: function (cap, rm, pay, months) {
      if (cap <= 0) return { count: 0, interest: 0, last: 0 };
      var crd = cap, total = 0, k = 0;
      for (;;) {
        k++;
        var it = Prepay.rdiv(crd * rm, Prepay.MD);
        total += it;
        if (crd + it <= pay || (months !== null && k >= months)) return { count: k, interest: total, last: crd + it };
        if (pay <= it || k > 4800) throw Prepay.ERR;   // the payment does not cover the interest (engine: input error)
        crd -= pay - it;
      }
    },
    state: function (cap, rm, n, made) {
      var P = Prepay, pay = P.pay(cap, rm, n), crd = cap, paid = 0;
      for (var k = 1; k <= made; k++) {
        var it = P.rdiv(crd * rm, P.MD);
        if (crd + it <= pay || k >= n) return null;
        paid += it; crd -= pay - it;
      }
      var rest = P.amort(crd, rm, pay, n - made);
      return { payment: pay, outstanding: crd, paid: paid, remaining: rest.count, intRemaining: rest.interest, last: rest.last };
    },
    ira: function (amount, crd, rm, rule, cm, exempt) {
      var P = Prepay, six = P.rdiv(amount * rm, 200000), three = P.rdiv(crd * 3, 100), legal = Math.min(six, three);
      var r = { six: six, three: three, legal: legal, basis: six <= three ? "six" : "three", contract: null };
      if (exempt) { r.due = 0; r.applied = "exempt_sale"; }
      else if (rule === "none") { r.due = 0; r.applied = "none"; }
      else if (rule === "contract_pct") {
        r.contract = P.rdiv(amount * cm, 100000); r.due = Math.min(r.contract, legal);
        r.applied = r.contract <= legal ? "contract_pct" : "contract_pct_capped";
      } else { r.due = legal; r.applied = "legal_max"; }
      return r;
    },
    // o: {cap, rm, n, made, ins (cents a month), amount (cents or null = the whole balance), mode, rule, cm, exempt}
    prepay: function (o) {
      try { return Prepay.prepay1(o); } catch (e) { if (e === Prepay.ERR) return { error: "repaid" }; throw e; }
    },
    prepay1: function (o) {
      var P = Prepay, st = P.state(o.cap, o.rm, o.n, o.made);
      if (!st) return { error: "repaid" };
      var crd = st.outstanding, amount = o.amount === null ? crd : o.amount;
      if (amount > crd) return { error: "amount", crd: crd };
      var total = amount === crd, ira = P.ira(amount, crd, o.rm, o.rule, o.cm, o.exempt), rest = crd - amount, after, np;
      if (total) { after = { count: 0, interest: 0, last: 0 }; np = 0; }
      else if (o.mode === "reduce_term") { np = st.payment; after = P.amort(rest, o.rm, np, null); }
      else { np = P.pay(rest, o.rm, st.remaining); after = P.amort(rest, o.rm, np, st.remaining); }
      var saved = st.remaining - after.count, intSaved = st.intRemaining - after.interest, insSaved = o.ins * saved;
      return { st: st, amount: amount, total: total, rest: rest, ira: ira, newPayment: np, after: after, monthsSaved: saved,
               intSaved: intSaved, insSaved: insSaved, net: intSaved + insSaved - ira.due, small: !total && amount * 100 <= o.cap * 10 };
    },
    gain: function (st, ins, newIns, iraDue, fees, financed, nrm, newN) {
      var P = Prepay, np = st.outstanding + (financed ? iraDue + fees : 0), a = P.amort(np, nrm, P.pay(np, nrm, newN), newN);
      return st.intRemaining + ins * st.remaining - (a.interest + newIns * a.count + iraDue + fees);
    },
    breakEven: function (st, ins, newIns, iraDue, fees, financed, newN) {
      var g = function (r100) { return Prepay.gain(st, ins, newIns, iraDue, fees, financed, r100 * 10, newN); };
      if (g(0) <= 0) return null;
      var lo = 0, hi = 2000;
      if (g(hi) > 0) return hi;
      while (hi - lo > 1) { var mid = Math.floor((lo + hi) / 2); if (g(mid) > 0) lo = mid; else hi = mid; }
      return lo;
    },
    // o: {cap, rm, n, made, ins, nrm, newN (months or null = the remaining term), rule, cm, fees, financed, newIns (or null)}
    reneg: function (o) {
      try { return Prepay.reneg1(o); } catch (e) { if (e === Prepay.ERR) return { error: "repaid" }; throw e; }
    },
    reneg1: function (o) {
      var P = Prepay, st = P.state(o.cap, o.rm, o.n, o.made);
      if (!st) return { error: "repaid" };
      var newN = o.newN === null ? st.remaining : o.newN, newIns = o.newIns === null ? o.ins : o.newIns;
      var crd = st.outstanding, ira = P.ira(crd, crd, o.rm, o.rule, o.cm, false);
      var np = crd + (o.financed ? ira.due + o.fees : 0), pay = P.pay(np, o.nrm, newN), nl = P.amort(np, o.nrm, pay, newN);
      var oldIns = o.ins * st.remaining, newInsT = newIns * nl.count, oldCost = st.intRemaining + oldIns;
      var opCost = nl.interest + newInsT + ira.due + o.fees, oldM = st.payment + o.ins, newM = pay + newIns;
      var upfront = o.financed ? 0 : ira.due + o.fees, recoup = null;
      if (upfront === 0) recoup = 0;
      else if (oldM > newM) { var k = Math.ceil(upfront / (oldM - newM)); recoup = k <= Math.min(st.remaining, nl.count) ? k : null; }
      return { st: st, ira: ira, newN: newN, newIns: newIns, newPrincipal: np, newPayment: pay, nl: nl, oldIns: oldIns, newInsT: newInsT,
               oldCost: oldCost, opCost: opCost, gain: oldCost - opCost, oldM: oldM, newM: newM, upfront: upfront, recoup: recoup,
               be: P.breakEven(st, o.ins, newIns, ira.due, o.fees, o.financed, newN) };
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? v : NaN;
    },
    milli: function (x) { var m = Math.round(x * 1000); return Math.abs(x * 1000 - m) < 1e-6 ? m : NaN; },
    months: function (n) {
      var y = Math.floor(n / 12), m = n % 12, ms = m === 1 ? t("rp_month1") : t("rp_months", { n: m });
      var s = n === 1 ? t("rp_month1") : t("rp_months", { n: n });
      if (n < 12) return s;
      var ys = y === 1 ? t("rp_dur_y1") : t("rp_dur_y", { y: y });
      return s + " (" + (m ? t("rp_dur_ym", { y: ys, m: ms }) : ys) + ")";
    },
    toggle: function () {
      var reneg = $("#rp-mode").value === "reneg";
      $("#rp-reneg-box").hidden = !reneg; $("#rp-reneg-more").hidden = !reneg; $("#rp-prepay-box").hidden = reneg;
      $("#rp-pct-box").hidden = $("#rp-ira").value !== "contract_pct";
    },
    render: function () {
      var P = Prepay, out = $("#result");
      P.toggle();
      var reneg = $("#rp-mode").value === "reneg", rule = $("#rp-ira").value;
      var amount = val("rp-amount"), rate = val("rp-rate"), years = val("rp-years"), made = 12 * +$("#rp-ey").value + +$("#rp-em").value;
      var ins = P.opt("rp-ins"), pct = rule === "contract_pct" ? val("rp-pct") : null;
      var newRate = reneg ? val("rp-newrate") : 0, newYears = reneg ? P.opt("rp-newyears") : null, fees = reneg ? P.opt("rp-fees") : null;
      var newIns = reneg ? P.opt("rp-newins") : null, pre = reneg ? null : P.opt("rp-prepay");
      if (!(amount > 0) || !(rate >= 0) || !(years > 0) || !(newRate >= 0) || [ins, newYears, fees, newIns, pre].some(function (x) { return x !== null && isNaN(x); })
          || (pct !== null && !(pct >= 0)) || pre === 0 || newYears === 0) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var cap = Math.round(amount * 100), rm = P.milli(rate), n = Math.round(years * 12), cm = pct === null ? null : P.milli(pct);
      var nrm = P.milli(newRate), newN = newYears === null ? null : Math.round(newYears * 12);
      var insC = ins === null ? 0 : Math.round(ins * 100), feesC = fees === null ? 0 : Math.round(fees * 100);
      if (cap > P.MAX_P || !(rm <= 20000) || !(nrm <= 20000) || Math.abs(years * 12 - n) > 1e-9 || n < 12 || n > 480
          || (newN !== null && (Math.abs(newYears * 12 - newN) > 1e-9 || newN < 12 || newN > 480)) || (cm !== null && !(cm <= 10000))
          || insC > P.MAX_INS || (newIns !== null && Math.round(newIns * 100) > P.MAX_INS) || feesC > P.MAX_FEES || (pre !== null && Math.round(pre * 100) > P.MAX_P)) {
        out.innerHTML = "<p class='hint'>" + esc(t("rp_max")) + "</p>"; return;
      }
      if (made >= n) { out.innerHTML = "<p class='hint'>" + esc(t("rp_err_elapsed")) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var head = function (k) { return "<p class='small'><b>" + esc(t(k)) + "</b></p>"; };
      var iraLines = function (ira, amt) {
        var h = kv(t("rp_ira_six", { a: e(amt), r: fmt(rm / 1000, rm % 1000 ? (rm % 10 ? 3 : 2) : 0) }), e(ira.six));
        h += kv(t("rp_ira_three"), e(ira.three)) + kv(t("rp_ira_legal"), e(ira.legal));
        if (ira.contract !== null) h += kv(t("rp_ira_contract", { p: fmt(cm / 1000, cm % 1000 ? (cm % 10 ? 3 : 2) : 0) }), e(ira.contract));
        return h;
      };
      var notes = [], r, h;
      if (reneg) {
        r = P.reneg({ cap: cap, rm: rm, n: n, made: made, ins: insC, nrm: nrm, newN: newN, rule: rule, cm: cm, fees: feesC,
                      financed: $("#rp-financed").checked, newIns: newIns === null ? null : Math.round(newIns * 100) });
        if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("rp_err_elapsed")) + "</p>"; return; }
        var g = r.gain;
        h = "<div class='big'><span>" + t(g >= 0 ? "rp_big_gain" : "rp_big_loss") + "</span><strong>" + e(Math.abs(g)) + "</strong></div>";
        h += "<p class='small'>" + esc(g > 0 ? t("rp_yes", { g: e(g) }) : g < 0 ? t("rp_no", { g: e(-g) }) : t("rp_even")) + "</p>";
        h += kv(t("rp_crd", { m: made }), e(r.st.outstanding));
        h += kv(t("rp_cur_payment"), e(r.st.payment)) + kv(t("rp_new_payment"), e(r.newPayment));
        h += kv(t("rp_change"), (r.newM > r.oldM ? "+" : "") + e(r.newM - r.oldM));
        h += kv(t("rp_remaining"), esc(P.months(r.st.remaining))) + kv(t("rp_new_term"), esc(P.months(r.nl.count)));
        if (r.newPrincipal !== r.st.outstanding) h += kv(t("rp_new_principal"), e(r.newPrincipal));
        h += head("rp_old_h") + kv(t("rp_int_old"), e(r.st.intRemaining));
        if (r.oldIns) h += kv(t("rp_ins_old"), e(r.oldIns));
        h += kv(t("rp_old_cost"), e(r.oldCost), "total");
        h += head("rp_new_h") + kv(t("rp_int_new"), e(r.nl.interest));
        if (r.newInsT) h += kv(t("rp_ins_new"), e(r.newInsT));
        h += kv(t("rp_ira_line"), e(r.ira.due));
        if (feesC) h += kv(t("rp_fees_line"), e(feesC));
        h += kv(t("rp_op_cost"), e(r.opCost), "total");
        h += kv(t("rp_be"), esc(r.be === null ? t("rp_be_none") : t("rp_be_val", { r: fmt(r.be / 100, 2) })));
        if (r.recoup) h += kv(t("rp_recoup"), esc(P.months(r.recoup)));
        if (rule !== "none") h += head("rp_ira_line") + iraLines(r.ira, r.st.outstanding);
        if (rule === "none") notes.push(t("rp_note_none"));
        if (r.ira.applied === "contract_pct_capped") notes.push(t("rp_note_contract", { p: fmt(cm / 1000, 2), c: e(r.ira.contract), l: e(r.ira.legal) }));
        if ($("#rp-financed").checked && r.upfront === 0 && r.newPrincipal > r.st.outstanding) notes.push(t("rp_note_fin"));
        if (r.nl.count > r.st.remaining) notes.push(t("rp_note_longer"));
        if (r.nl.count < r.st.remaining) notes.push(t("rp_note_shorter"));
      } else {
        r = P.prepay({ cap: cap, rm: rm, n: n, made: made, ins: insC, amount: pre === null ? null : Math.round(pre * 100),
                       mode: $("#rp-effect").value, rule: rule, cm: cm, exempt: $("#rp-exempt").checked });
        if (r.error === "repaid") { out.innerHTML = "<p class='hint'>" + esc(t("rp_err_elapsed")) + "</p>"; return; }
        if (r.error === "amount") { out.innerHTML = "<p class='hint'>" + esc(t("rp_err_amount", { c: e(r.crd) })) + "</p>"; return; }
        h = "<div class='big'><span>" + t(r.net >= 0 ? "rp_big_net" : "rp_big_cost") + "</span><strong>" + e(Math.abs(r.net)) + "</strong></div>";
        h += kv(t("rp_crd", { m: made }), e(r.st.outstanding)) + kv(t("rp_prepay_line"), e(r.amount));
        if (r.total) h += "<p class='small'>" + esc(t("rp_total")) + "</p>";
        else {
          h += kv(t("rp_after_payment"), e(r.newPayment));
          h += kv(t("rp_after_n"), esc(t("rp_after_n_val", { a: r.after.count, b: r.st.remaining })));
          if (r.monthsSaved) h += kv(t("rp_saved_time"), esc(P.months(r.monthsSaved)));
        }
        h += kv(t("rp_int_saved"), e(r.intSaved));
        if (r.insSaved) h += kv(t("rp_ins_saved"), e(r.insSaved));
        h += kv(t("rp_ira_due"), e(r.ira.due));
        h += kv(t("rp_net"), e(r.net), "total");
        if (rule !== "none" && r.ira.applied !== "exempt_sale") h += head("rp_ira_line") + iraLines(r.ira, r.amount);
        if (r.small) notes.push(t("rp_note_small", { m: money(cap / 1000, "EUR") }));
        if (r.ira.applied === "exempt_sale") notes.push(t("rp_note_exempt"));
        if (r.ira.applied === "contract_pct_capped") notes.push(t("rp_note_contract", { p: fmt(cm / 1000, 2), c: e(r.ira.contract), l: e(r.ira.legal) }));
        if (insC && !r.total && $("#rp-effect").value === "reduce_payment") notes.push(t("rp_note_ins_payment"));
        notes.push(t("rp_note_date"));
      }
      notes.push(t("rp_note_sum"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      h += tips();
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French rental yield and rental income tax (rentabilité locative)
  // Same rules as the rentalfr engine of the CalcPronto AI tools (micro-foncier, régime réel with the split of the
  // deficit of form 2044, micro-BIC, LMNP réel with depreciation limited to the rent minus the other charges).
  // Amounts in cents, rates in thousandths of a percent, yields in hundredths of a percent; the income tax by IncomeTax.
  var Rental = {
    MICRO_FONCIER: 1500000, FORFAIT: 2000, CAP: 1070000, CAP_MAX: 2140000, LMP: 2300000, MIN_BIC: 30500,
    BIC: { long_term: [8360000, 50], tourism_classified: [8360000, 50], tourism_unclassified: [1500000, 30] },
    PS: { unfurnished: 172, furnished: 186 }, MD: 1200000,
    rdiv: function (n, d) { return n >= 0 ? Math.floor((2 * n + d) / (2 * d)) : -Math.floor((-2 * n + d) / (2 * d)); },
    bp: function (n, d) { return d > 0 ? Rental.rdiv(n * 10000, d) : null; },
    loan: function (amount, rm, years, im) {
      var R = Rental, months = years * 12, pay = Prepay.pay(amount, rm, months), crd = amount, interest = 0, paid = 0;
      for (var k = 1; k <= Math.min(12, months); k++) {
        var it = R.rdiv(crd * rm, R.MD);
        interest += it;
        if (k === months || crd + it <= pay) { paid += crd + it; crd = 0; break; }
        paid += pay; crd -= pay - it;
      }
      var ins = R.rdiv(amount * im, 100000);
      return { payment: pay, interest: interest, insurance: ins, principal: amount - crd, payments: paid + ins };
    },
    deficit: function (receipts, other, interest, energy) {
      var result = receipts - other - interest;
      if (result >= 0) return { result: result, global: 0, carried: 0, limit: null };
      var limit = Math.min(Rental.CAP + energy, Rental.CAP_MAX), g, c;
      if (interest > receipts) { g = Math.min(other, limit); c = (other - g) + (interest - receipts); }
      else { g = Math.min(-result, limit); c = -result - g; }
      return { result: result, global: g, carried: c, limit: limit };
    },
    tax: function (cents, hh) { // income tax due in cents for a net taxable income in cents
      return IncomeTax.compute(Rental.rdiv(Math.max(0, cents), 100), hh).due * 100;
    },
    // o: {rent, price, costs, works, energy, furniture, charges (sum), vac, loan: {amount, rm, years, im} | null,
    //     other (cents), couple, children, ftype, land, by, wy, fy}
    compute: function (o) {
      var R = Rental, receipts = o.rent * (12 - o.vac), gross = o.rent * 12, C = o.charges;
      var hh = { couple: o.couple, children: o.children, shared: 0, alone: false, disabled: 0, veteran: false, caseL: false, dchildren: 0, dshared: 0 };
      var ln = o.loan ? R.loan(o.loan.amount, o.loan.rm, o.loan.years, o.loan.im) : null;
      var interest = ln ? ln.interest : 0, lins = ln ? ln.insurance : 0, payments = ln ? ln.payments : 0;
      var tax0 = R.tax(o.other, hh), costUnf = o.price + o.costs + o.works, costFur = costUnf + o.furniture;
      function outcome(kind, taxable, income, psBase, cost, extra) {
        var withT = R.tax(income, hh), it = withT - tax0, ps = R.rdiv(Math.max(0, psBase) * R.PS[kind], 1000), total = it + ps;
        var net = receipts - C - total, cash = receipts - C - payments - total;
        var r = { eligible: true, taxable: taxable, it: it, ps: ps, total: total, net: net, yield: R.bp(net, cost),
                  cash: cash, cashMonth: R.rdiv(cash, 12), taxWith: withT };
        for (var k in extra) r[k] = extra[k];
        return r;
      }
      var g = {};
      if (receipts <= R.MICRO_FONCIER) {
        var mf = R.rdiv(receipts * 70, 100);
        g.micro_foncier = outcome("unfurnished", mf, o.other + mf, mf, costUnf, { allowance: receipts - mf });
      } else g.micro_foncier = { eligible: false };
      var ded = C + R.FORFAIT + lins + o.works, d = R.deficit(receipts, ded, interest, o.energy), inc, gu = 0, gl = 0;
      if (d.result >= 0) inc = o.other + d.result;
      else { gu = Math.min(d.global, o.other); gl = d.global - gu; inc = o.other - gu; }
      g.reel_foncier = outcome("unfurnished", Math.max(0, d.result), inc, Math.max(0, d.result), costUnf,
                               { deductible: ded, interest: interest, result: d.result, globalUsed: gu, globalLeft: gl, carried: d.carried, limit: d.limit });
      var bic = R.BIC[o.ftype];
      if (receipts <= bic[0]) {
        var allow = Math.min(receipts, Math.max(R.rdiv(receipts * bic[1], 100), R.MIN_BIC)), mb = receipts - allow;
        g.micro_bic = outcome("furnished", mb, o.other + mb, mb, costFur, { allowance: allow, rate: bic[1] });
      } else g.micro_bic = { eligible: false, ceiling: bic[0] };
      var depB = R.rdiv((o.price + o.costs) * (100 - o.land), 100 * o.by), depW = R.rdiv(o.works, o.wy), depF = R.rdiv(o.furniture, o.fy);
      var dep = depB + depW + depF, before = receipts - C - interest - lins, used = Math.max(0, Math.min(dep, before));
      var profit = Math.max(0, before - used);
      g.lmnp_reel = outcome("furnished", profit, o.other + profit, profit, costFur,
                            { deductible: C + lins, interest: interest, depB: depB, depW: depW, depF: depF, dep: dep, before: before,
                              depUsed: used, depCarried: dep - used, lmDeficit: Math.max(0, -before) });
      function best(names) {
        var ok = names.filter(function (n) { return g[n].eligible; });
        ok.sort(function (a, b) { return (g[a].total - g[b].total) || ((a.indexOf("micro") === 0 ? 0 : 1) - (b.indexOf("micro") === 0 ? 0 : 1)); });
        return ok[0];
      }
      return { receipts: receipts, gross: gross, charges: C, loan: ln, tax0: tax0, costUnf: costUnf, costFur: costFur,
               yGross: R.bp(gross, o.price), yNetUnf: R.bp(receipts - C, costUnf), yNetFur: R.bp(receipts - C, costFur),
               regimes: g, best: { unfurnished: best(["micro_foncier", "reel_foncier"]), furnished: best(["micro_bic", "lmnp_reel"]) } };
    },
    cents: function (id, empty) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return empty;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    whole: function (id, lo, hi) {
      var v = num(document.getElementById(id).value);
      return isFinite(v) && v === Math.floor(v) && v >= lo && v <= hi ? v : NaN;
    },
    milli: function (id, hi) {
      var v = num(document.getElementById(id).value);
      if (!isFinite(v) || v < 0 || v > hi || Math.abs(v * 1000 - Math.round(v * 1000)) > 1e-6) return NaN;
      return Math.round(v * 1000);
    },
    render: function () {
      var R = Rental, out = $("#result");
      var price = R.cents("ry-price", NaN), rent = R.cents("ry-rent", NaN);
      var vals = { costs: R.cents("ry-costs", 0), works: R.cents("ry-works", 0), energy: R.cents("ry-energy", 0), furniture: R.cents("ry-furniture", 0),
                   tax: R.cents("ry-tax", 0), condo: R.cents("ry-condo", 0), ins: R.cents("ry-ins", 0), mgmt: R.cents("ry-mgmt", 0),
                   other: R.cents("ry-other", 0), income: R.cents("ry-income", 0), loanAmt: R.cents("ry-loan", 0) };
      var bad = !(price > 0) || !(rent > 0);
      for (var k in vals) if (isNaN(vals[k])) bad = true;
      if (bad) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var land = R.whole("ry-land", 0, 90), by = R.whole("ry-byears", 10, 100), wy = R.whole("ry-wyears", 1, 50), fy = R.whole("ry-fyears", 1, 20);
      var loan = null;
      if (vals.loanAmt > 0) loan = { amount: vals.loanAmt, rm: R.milli("ry-rate", 20), years: +$("#ry-years").value, im: R.milli("ry-lins", 5) };
      if ([land, by, wy, fy].some(isNaN) || (loan && (isNaN(loan.rm) || isNaN(loan.im))) || rent > 10000000 ||
          [price, vals.costs, vals.works, vals.furniture, vals.loanAmt, vals.income].some(function (x) { return x > 10000000000; })) {
        out.innerHTML = "<p class='hint'>" + esc(t("ry_max")) + "</p>"; return;
      }
      if (vals.energy > vals.works) { out.innerHTML = "<p class='hint'>" + esc(t("ry_err_energy")) + "</p>"; return; }
      var r = R.compute({ rent: rent, price: price, costs: vals.costs, works: vals.works, energy: vals.energy, furniture: vals.furniture,
                          charges: vals.tax + vals.condo + vals.ins + vals.mgmt + vals.other, vac: +$("#ry-vacancy").value, loan: loan,
                          other: vals.income, couple: $("#ry-situation").value === "couple", children: +$("#ry-children").value,
                          ftype: $("#ry-ftype").value, land: land, by: by, wy: wy, fy: fy });
      var e = function (c) { return money(c / 100, "EUR"); };
      var sg = function (c) { return c < 0 ? "−" + e(-c) : e(c); };
      var p = function (b) { return b === null ? "—" : (b < 0 ? "−" : "") + fmt(Math.abs(b) / 100, 2) + (LOCALE.indexOf("en") === 0 ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + esc(k) + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("ry_big") + "</span><strong>" + p(r.yGross) + "</strong></div>";
      h += kv(t("ry_collected"), e(r.receipts)) + kv(t("ry_charges_year"), e(r.charges));
      h += kv(t("ry_net_unf"), p(r.yNetUnf)) + kv(t("ry_net_fur"), p(r.yNetFur));
      if (r.loan) h += kv(t("ry_payment"), e(r.loan.payment)) + kv(t("ry_interest"), e(r.loan.interest)) + kv(t("ry_lins_year"), e(r.loan.insurance));
      h += kv(t("ry_tax0"), e(r.tax0));
      h += "<h3>" + t("ry_table") + "</h3><div class='table-wrap'><table class='data' id='ry-regimes'><thead><tr><th>" + t("ry_col_regime") + "</th><th>" + t("ry_col_taxable") +
           "</th><th>" + t("ry_col_it") + "</th><th>" + t("ry_col_ps") + "</th><th>" + t("ry_col_total") + "</th><th>" + t("ry_col_yield") + "</th><th>" + t("ry_col_cash") + "</th></tr></thead><tbody>";
      ["micro_foncier", "reel_foncier", "micro_bic", "lmnp_reel"].forEach(function (n) {
        var x = r.regimes[n], name = t("ry_r_" + n), best = r.best.unfurnished === n || r.best.furnished === n;
        if (!x.eligible) {
          var why = n === "micro_foncier" ? t("ry_na_foncier") : t("ry_na_bic", { x: money(x.ceiling / 100, "EUR").replace(/[.,]00(?=\D|$)/, "") });
          h += "<tr><th>" + esc(name) + "</th><td colspan='6'>" + esc(why) + "</td></tr>"; return;
        }
        var c = function (s) { return "<td>" + (best ? "<b>" + s + "</b>" : s) + "</td>"; };
        h += "<tr><th>" + esc(name) + "</th>" + c(e(x.taxable)) + c(sg(x.it)) + c(e(x.ps)) + c(sg(x.total)) + c(p(x.yield)) + c(sg(x.cashMonth)) + "</tr>";
      });
      h += "</tbody></table></div>";
      [["unfurnished", "micro_foncier", "reel_foncier", "unf"], ["furnished", "micro_bic", "lmnp_reel", "fur"]].forEach(function (f) {
        var a = r.regimes[f[1]], b = r.regimes[f[2]], line;
        if (!a.eligible) line = t("ry_only_" + f[3]);
        else if (a.total === b.total) line = t("ry_best_same_" + f[3]);
        else { var w = r.best[f[0]], lo = r.regimes[w], hi = w === f[1] ? b : a; line = t("ry_best_" + f[3], { r: t("ry_n_" + w), d: e(hi.total - lo.total) }); }
        h += "<p class='small ry-best'>" + esc(line) + "</p>";
      });
      var rf = r.regimes.reel_foncier;
      h += "<h3>" + t("ry_reel_h") + "</h3>" + kv(t("ry_ded"), e(rf.deductible)) + kv(t("ry_int"), e(rf.interest)) + kv(t("ry_result"), sg(rf.result));
      if (rf.result < 0) {
        h += kv(t("ry_def_global"), e(rf.globalUsed));
        if (rf.globalLeft) h += kv(t("ry_def_global_left"), e(rf.globalLeft));
        h += kv(t("ry_def_carry"), e(rf.carried));
      }
      var lm = r.regimes.lmnp_reel;
      h += "<h3>" + t("ry_lmnp_h") + "</h3>" + kv(t("ry_before"), sg(lm.before));
      h += kv(t("ry_dep"), e(lm.dep)) + "<p class='small'>" + esc(t("ry_dep_detail", { b: e(lm.depB), w: e(lm.depW), f: e(lm.depF) })) + "</p>";
      h += kv(t("ry_dep_used"), e(lm.depUsed)) + kv(t("ry_dep_carry"), e(lm.depCarried));
      if (lm.lmDeficit) h += kv(t("ry_lm_def"), e(lm.lmDeficit));
      var notes = [t("ry_note_yield"), t("ry_note_tax")];
      if (rf.globalUsed) notes.push(t("ry_note_def3"));
      if (r.loan) notes.push(t("ry_note_loan"));
      if (r.receipts > R.LMP) notes.push(t("ry_note_lmp"));
      notes.push(t("ry_note_rent"), t("ry_note_dep"), t("ry_note_out"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French unemployment benefit (ARE) 2026
  // Same rules as the arefr engine of the CalcPronto AI tools. Exact integer arithmetic: amounts in cents, rates in
  // thousandths of a percent (40,4 % -> 40400), each line rounded half up to the cent.
  var Unemployment = {
    FIXED: 1318, MIN: 3213, CEIL: 1602000, SMIC_FLOOR: 6200, DEG_FLOOR: 9257, DEG_DAY: 183,
    CSG: { normal: 6200, reduced: 3800, exempt: 0 }, CRDS: 500, BASE: 98250,
    MAX_SALARY: 100000000, MAX_M100: 60000,
    pct: function (c, r) { return Math.floor((2 * c * r + 100000) / 200000); },
    pct2: function (c, r1, r2) { return Math.floor((2 * c * r1 * r2 + 1e10) / 2e10); },
    sjr: function (m) { return Math.floor((2 * m * 12 + 365) / 730); },                  // monthly x 12 / 365
    days: function (m100) { return Math.floor((2 * m100 * 365 + 1200) / 2400); },       // months x 365 / 12
    monthsOf: function (d) { return Math.floor((2 * d * 120 + 365) / 730) / 10; },       // days x 12 / 365, 1 decimal
    gross: function (sjr) {
      var U = Unemployment, a1 = U.pct(sjr, 40400) + U.FIXED, a2 = U.pct(sjr, 57000), cap = U.pct(sjr, 75000);
      var best = Math.max(a1, a2, U.MIN), g, f;
      if (cap < best) { g = cap; f = "cap_75"; }
      else if (U.MIN > a1 && U.MIN > a2) { g = U.MIN; f = "minimum"; }
      else if (a2 >= a1) { g = a2; f = "57"; }
      else { g = a1; f = "40_4_fixed"; }
      return { a1: a1, a2: a2, cap: cap, gross: g, formula: f };
    },
    ded: function (g, sjr, rate) {
      var U = Unemployment, ret = Math.min(U.pct(sjr, 3000), Math.max(0, g - U.MIN)), after = g - ret;
      var csg = rate ? U.pct2(after, U.BASE, rate) : 0, crds = rate ? U.pct2(after, U.BASE, U.CRDS) : 0;   // base: after the 3 %
      var full = csg + crds, room = Math.max(0, after - U.SMIC_FLOOR), reduced = csg + crds > room;
      if (reduced) { crds = Math.min(crds, room); csg = room - crds; }
      return { ret: ret, retFull: U.pct(sjr, 3000), csg: csg, crds: crds, net: after - csg - crds, after: after,
               reduced: reduced && full > 0, full: full };
    },
    // salary in cents, months in hundredths of a month, age in years, rc and first booleans, csg 'normal' | 'reduced' | 'exempt'
    compute: function (salary, m100, age, rc, first, csg) {
      var U = Unemployment, senior = age >= 55, ref = senior ? 36 : 24, kept = Math.min(m100, 100 * ref);
      var retained = Math.min(salary, U.CEIL), sjr = U.sjr(retained), required = first ? 5 : 6;
      var eligible = kept >= 100 * required, gr = U.gross(sjr), rate = U.CSG[csg], d = U.ded(gr.gross, sjr, rate);
      var r = { salary: salary, retained: retained, capped: salary > U.CEIL, sjr: sjr, ref: ref, kept: kept, m100: m100,
                required: required, eligible: eligible, a1: gr.a1, a2: gr.a2, cap: gr.cap, gross: gr.gross,
                formula: gr.formula, ret: d.ret, retFull: d.retFull, csg: d.csg, crds: d.crds, net: d.net,
                after: d.after, reduced: d.reduced, csgFull: d.full, monthlyGross: 30 * gr.gross, monthlyNet: 30 * d.net };
      if (!eligible) return r;
      var counted = U.days(kept), raw = Math.floor((counted * 75 + 99) / 100);
      var min = kept >= 600 ? 182 : 152, max = age >= 57 ? 822 : (age >= 55 ? 685 : 548);
      var days = Math.min(Math.max(raw, min), max), limited = raw < min ? "minimum" : (raw > max ? "maximum" : null);
      var capRc = rc ? (senior ? 624 : 456) : null;
      if (capRc !== null && days > capRc) { days = capRc; limited = "rupture_conventionnelle"; }
      r.counted = counted; r.raw = raw; r.days = days; r.months = U.monthsOf(days); r.limited = limited;
      r.minDays = min; r.maxDays = max; r.capRc = capRc;
      r.deg = age < 55 && gr.gross > U.DEG_FLOOR && days >= U.DEG_DAY;               // no 7th month with 182 days
      r.degReason = age >= 55 ? "age" : "threshold";
      if (r.deg) {
        var g2 = Math.max(U.pct(gr.gross, 70000), U.DEG_FLOOR), d2 = U.ded(g2, sjr, rate);
        var fullDays = Math.min(days, U.DEG_DAY - 1), redDays = days - fullDays;
        r.degGross = g2; r.degNet = d2.net; r.degRet = d2.ret; r.degCsg = d2.csg; r.degCrds = d2.crds;
        r.degMonthlyGross = 30 * g2; r.degMonthlyNet = 30 * d2.net; r.redDays = redDays;
        r.totalGross = fullDays * gr.gross + redDays * g2; r.totalNet = fullDays * d.net + redDays * d2.net;
      } else {
        r.redDays = 0; r.totalGross = days * gr.gross; r.totalNet = days * d.net;
      }
      return r;
    },
    render: function () {
      var U = Unemployment, out = $("#result");
      var salary = val("ue-salary"), months = val("ue-months"), age = val("ue-age");
      if (!isFinite(salary) || salary < 1 || !isFinite(months) || months < 0 || !isFinite(age) || age !== Math.floor(age)) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      var cents = Math.round(salary * 100), m100 = Math.round(months * 100);
      if (cents > U.MAX_SALARY || m100 > U.MAX_M100 || age < 16 || age > 75) { out.innerHTML = "<p class='hint'>" + esc(t("ue_max")) + "</p>"; return; }
      var rc = $("#ue-end").value === "rc", first = $("#ue-first").checked, csg = $("#ue-csg").value;
      var r = U.compute(cents, m100, age, rc, first, csg);
      var e = function (c) { return money(c / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var notes = [], h = "";
      if (r.m100 > r.kept) notes.push(t("ue_note_ref", { p: r.ref }));
      if (!r.eligible) {
        h += "<p class='hint'>" + esc(t("ue_not_eligible", { n: r.required, p: r.ref })) + "</p>";
        if (!first && r.kept >= 500) h += "<p class='small'>" + esc(t("ue_not_eligible_first")) + "</p>";
        notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
        out.innerHTML = h; return;
      }
      var fl = { "57": "ue_f_57", "40_4_fixed": "ue_f_404", minimum: "ue_f_min", cap_75: "ue_f_cap" }[r.formula];
      var pctTxt = function (x) { return fmt(x, 1); };
      h += "<div class='big'><span>" + t("ue_monthly_net") + "</span><strong>" + e(r.monthlyNet) + "</strong></div>";
      h += chart([{ l: t("ch_net"), v: r.monthlyNet }, { l: t("ch_contrib"), v: r.monthlyGross - r.monthlyNet }]);
      h += kv(t("ue_daily_gross") + " <small>(" + esc(t(fl)) + ")</small>", e(r.gross));
      h += kv(t("ue_sjr"), e(r.sjr));
      h += kv(t("ue_retirement"), "− " + e(r.ret));
      h += kv(t("ue_csg_line", { rate: pctTxt(U.CSG[csg] / 1000) }), "− " + e(r.csg));
      h += kv(t("ue_crds_line", { rate: pctTxt(U.CSG[csg] ? 0.5 : 0) }), "− " + e(r.crds));
      h += kv("<b>" + t("ue_daily_net") + "</b>", e(r.net), "total");
      h += kv(t("ue_monthly_gross"), e(r.monthlyGross));
      h += kv(t("ue_duration"), esc(t("ue_days_months", { d: r.days, m: fmt(r.months, r.months % 1 ? 1 : 0) })));
      if (r.deg) h += kv(t("ue_deg"), esc(t("ue_deg_value", { x: e(r.degMonthlyNet) })));
      h += kv(t("ue_total"), esc(t("ue_total_value", { g: e(r.totalGross), n: e(r.totalNet) })));
      if (r.capped) notes.push(t("ue_note_cap"));
      if (r.salary < 186702) notes.push(t("ue_note_parttime"));
      if (r.ret < r.retFull) notes.push(t("ue_note_ret_floor"));
      if (csg === "exempt") notes.push(t("ue_note_csg_exempt"));
      else if (r.csgFull > 0 && r.csg + r.crds === 0) notes.push(t("ue_note_no_csg"));
      else if (r.reduced) notes.push(t("ue_note_csg_floor"));
      if (r.limited === "rupture_conventionnelle") notes.push(t(age >= 55 ? "ue_note_rc55" : "ue_note_rc"));
      else if (r.limited === "maximum") notes.push(t("ue_note_max", { d: r.maxDays }));
      else if (r.limited === "minimum") notes.push(t("ue_note_min", { d: r.minDays }));
      if (r.deg) notes.push(t("ue_note_deg")); else if (age >= 55) notes.push(t("ue_note_deg55"));
      notes.push(t("ue_note_rule"));
      notes.push(t("ue_note_start"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      h += tips();                                                       // French pages only (CP.tips)
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French property capital gains tax 2026
  // Same rules as the pvimmofr engine of the CalcPronto AI tools. Exact integer arithmetic: amounts in cents, allowance
  // rates in hundredths of a percent (6 % -> 600), each line rounded half up to the cent, a co-owner's share rounded down.
  var PropertyGain = {
    BP: 10000, IR: 1900, PS: 1720, ACQ: 750, WORKS: 1500, WORKS_YEARS: 5, SURTAX_MIN: 5000000, EXEMPT_PRICE: 1500000,
    MAX: 10000000000,                       // 100 000 000 € in cents
    // surtax (CGI art. 1609 nonies G): [upper bound in cents, a, b], tax = (a x gain - b) / 100 cents
    BRACKETS: [[6000000, 7, 30000000], [10000000, 2, 0], [11000000, 13, 110000000], [15000000, 3, 0], [16000000, 19, 240000000],
               [20000000, 4, 0], [21000000, 25, 420000000], [25000000, 5, 0], [26000000, 31, 650000000], [null, 6, 0]],
    bp: function (c, r) { return Math.floor((2 * c * r + 10000) / 20000); },
    irBp: function (n) { return n <= 5 ? 0 : (n < 22 ? 600 * (n - 5) : 10000); },
    psBp: function (n) { return n <= 5 ? 0 : (n < 22 ? 165 * (n - 5) : (n < 30 ? 2800 + 900 * (n - 22) : 10000)); },
    surtax: function (c) {
      if (c <= PropertyGain.SURTAX_MIN) return 0;
      var B = PropertyGain.BRACKETS;
      for (var i = 0; i < B.length; i++) {
        if (B[i][0] === null || c <= B[i][0]) return Math.floor((2 * (B[i][1] * c - B[i][2]) + 100) / 200);
      }
      return 0;
    },
    // cents; mode 'purchase', 'gift' or 'inheritance'; costs and works: null for the default (flat rate or nothing)
    compute: function (sale, saleCosts, acq, mode, years, costs, works, owners, main) {
      var P = PropertyGain, costsM = "actual", worksM = "actual";
      if (costs === null) { if (mode === "purchase") { costs = P.bp(acq, P.ACQ); costsM = "flat"; } else { costs = 0; costsM = "none"; } }
      if (works === null) { if (mode === "purchase" && years >= P.WORKS_YEARS) { works = P.bp(acq, P.WORKS); worksM = "flat"; } else { works = 0; worksM = "none"; } }
      var netSale = sale - saleCosts, basis = acq + costs + works, gross = netSale - basis;
      var irB = P.irBp(years), psB = P.psBp(years);
      var exemption = main ? "main" : (sale <= P.EXEMPT_PRICE ? "price" : (gross <= 0 ? "loss" : (psB === P.BP ? "30" : null)));
      var base = exemption === null || exemption === "30" ? Math.max(gross, 0) : 0;   // after 30 years: allowances of 100 %
      var irAllow = P.bp(base, irB), irBase = base - irAllow, ir = P.bp(irBase, P.IR);
      var psAllow = P.bp(base, psB), psBase = base - psAllow, ps = P.bp(psBase, P.PS);
      var share = Math.floor(irBase / owners), one = P.surtax(share), sur = one * owners, total = ir + ps + sur;
      return { costs: costs, costsMethod: costsM, works: works, worksMethod: worksM, netSale: netSale, basis: basis, gross: gross,
               exemption: exemption, irBp: irB, psBp: psB, irAllow: irAllow, irBase: irBase, ir: ir, psAllow: psAllow, psBase: psBase,
               ps: ps, share: share, surtaxOne: one, surtax: sur, total: total, after: netSale - total,
               rate: gross > 0 ? Math.floor((2 * total * 10000 + gross) / (2 * gross)) / 100 : 0 };
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return null;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    render: function () {
      var P = PropertyGain, out = $("#result"), mode = $("#pv-mode").value, years = +$("#pv-years").value;
      $("#pv-costs").placeholder = t(mode === "purchase" ? "pv_costs_ph_flat" : "pv_costs_ph_free");
      $("#pv-works").placeholder = t(mode === "purchase" && years >= P.WORKS_YEARS ? "pv_works_ph_flat" : "pv_works_ph_none");
      var sale = val("pv-sale"), acq = val("pv-acq"), costs = P.opt("pv-costs"), works = P.opt("pv-works"), saleCosts = P.opt("pv-sale-costs");
      var owners = +$("#pv-owners").value, main = $("#pv-main").checked;
      if (!isFinite(sale) || sale <= 0 || !isFinite(acq) || acq < 0 || [costs, works, saleCosts].some(function (x) { return x !== null && isNaN(x); })) {
        out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return;
      }
      sale = Math.round(sale * 100); acq = Math.round(acq * 100);
      if (saleCosts === null) saleCosts = 0;
      if ([sale, acq, costs, works, saleCosts].some(function (x) { return x !== null && x > P.MAX; })) {
        out.innerHTML = "<p class='hint'>" + esc(t("pv_max")) + "</p>"; return;
      }
      if (saleCosts > sale) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var r = P.compute(sale, saleCosts, acq, mode, years, costs, works, owners, main);
      var e = function (c) { return money(c / 100, "EUR"); };
      var pc = function (b) { return fmt(b / 100, b % 100 ? 2 : 0); };
      var yl = function (n) { return n === 0 ? t("pv_years_0") : n + " " + t(n === 1 ? "pv_y1" : "pv_yn"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var taxed = r.exemption === null, h = "";
      h += "<div class='big'><span>" + t("pv_total") + "</span><strong>" + e(r.total) + "</strong></div>";
      if (taxed) h += "<p class='small'>" + esc(t("pv_rate", { r: fmt(r.rate, 1) })) + "</p>";
      // Split of the gross gain: what is left after tax, income tax, social levies, surtax
      if (taxed) h += chart([{ l: t("pv_ch_after"), v: r.gross - r.total }, { l: t("pv_ch_ir"), v: r.ir }, { l: t("pv_ch_ps"), v: r.ps }, { l: t("pv_ch_sur"), v: r.surtax }]);
      h += kv(t("pv_net_sale"), e(r.netSale)) + kv(t("pv_acq_line"), e(acq));
      h += kv(t("pv_costs_line") + (r.costsMethod === "flat" ? " (" + t("pv_flat75") + ")" : ""), e(r.costs));
      h += kv(t("pv_works_line") + (r.worksMethod === "flat" ? " (" + t("pv_flat15") + ")" : ""), e(r.works));
      h += kv("<b>" + t("pv_gross") + "</b>", e(r.gross));
      if (taxed) {
        h += kv(t("pv_ir_allow", { r: pc(r.irBp) }), "− " + e(r.irAllow)) + kv(t("pv_ir_base"), e(r.irBase)) + kv(t("pv_ir"), e(r.ir));
        h += kv(t("pv_ps_allow", { r: pc(r.psBp) }), "− " + e(r.psAllow)) + kv(t("pv_ps_base"), e(r.psBase)) + kv(t("pv_ps"), e(r.ps));
        h += kv(t("pv_surtax"), e(r.surtax));
      }
      h += kv("<b>" + t("pv_total_line") + "</b>", taxed ? e(r.total) : t("pv_exempt") + " (" + e(0) + ")", "total");
      h += kv(t("pv_after"), e(r.after));
      var notes = [];
      if (r.exemption === "main") notes.push(t("pv_note_main"));
      else if (r.exemption === "price") notes.push(t("pv_note_15000"));
      else if (r.exemption === "loss") notes.push(t("pv_note_loss"));
      else if (r.exemption === "30") notes.push(t("pv_note_30"));
      else if (r.irBp === P.BP) notes.push(t("pv_note_22"));
      else notes.push(t("pv_note_years", { n: yl(years), a: yl(22 - years), b: yl(30 - years) }));
      if (r.costsMethod === "flat") notes.push(t("pv_note_flat75"));
      else if (r.costsMethod === "none") notes.push(t("pv_note_free_costs"));
      if (r.worksMethod === "flat") notes.push(t("pv_note_flat15"));
      else if (r.worksMethod === "none") notes.push(t(mode === "purchase" ? "pv_note_works_lt5" : "pv_note_works_free"));
      if (r.surtax > 0) notes.push(t("pv_note_surtax", { x: e(r.share) }));
      if (taxed && owners > 1) notes.push(t("pv_note_owners", { n: String(owners), x: e(r.share) }));
      if (taxed) notes.push(t("pv_note_notary"));
      notes.push(t("pv_note_scope"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French PER (plan d'épargne retraite) 2026
  // Same rules as the perfr engine of the CalcPronto AI tools: ceiling of the payments of 2026 = 10 % of the 2025
  // professional income (counted within 8 PASS 2025), at least 10 % of the PASS, less company contributions, plus the
  // unused ceilings; tax with and without the payments by the income tax calculator above. Integer euros.
  var Per = {
    PASS: 47100, MULT: 8, MAX: 100000000,
    ceiling: function (act, emp) {
      var cap = Per.PASS * Per.MULT, counted = Math.min(act, cap), ten = IncomeTax.rhu(counted, 10), floor = IncomeTax.rhu(Per.PASS, 10);
      var a = Math.max(ten, floor);
      return { act: act, ten: ten, floor: floor, gross: a, rule: floor > ten ? "min" : (act > cap ? "max" : "pct"), emp: emp, ceiling: Math.max(0, a - emp) };
    },
    // largest deduction (euros) that keeps the marginal rate; null when the rate is 0 %
    room: function (inc, o) {
      var rate = IncomeTax.compute(inc, o).marginal;
      if (!rate) return null;
      var lo = 0, hi = inc;
      while (lo < hi) {
        var mid = Math.floor((lo + hi + 1) / 2);
        if (IncomeTax.compute(inc - mid, o).marginal === rate) lo = mid; else hi = mid - 1;
      }
      return lo;
    },
    // smallest deduction (euros) that brings the tax to 0; null when no tax is due
    zero: function (inc, o) {
      if (!IncomeTax.compute(inc, o).due) return null;
      var lo = 1, hi = inc;
      while (lo < hi) {
        var mid = Math.floor((lo + hi) / 2);
        if (IncomeTax.compute(inc - mid, o).due === 0) hi = mid; else lo = mid + 1;
      }
      return lo;
    },
    // pays, avail: euros per declarant (1 or 2); ages: aged 70 or more; pool: couple pooling requested
    compute: function (inc, o, pays, avail, ages, pool) {
      var n = pays.length, elig = [], own = [], tr = [], i;
      for (i = 0; i < n; i++) { elig.push(ages[i] ? 0 : pays[i]); own.push(Math.min(elig[i], avail[i])); tr.push(0); }
      var pooled = !!(pool && n === 2 && !ages[0] && !ages[1]);
      if (pooled) for (i = 0; i < 2; i++) tr[i] = Math.min(elig[i] - own[i], avail[1 - i] - own[1 - i]);
      var decl = [], ded = 0, paid = 0;
      for (i = 0; i < n; i++) {
        var used = own[i] + (n === 2 ? tr[1 - i] : 0), d = own[i] + tr[i];
        decl.push({ pay: pays[i], avail: avail[i], deducted: d, transfer: tr[i], used: used, left: avail[i] - used, excess: pays[i] - d });
        ded += d; paid += pays[i];
      }
      var after = Math.max(0, inc - ded), b = IncomeTax.compute(inc, o), a = IncomeTax.compute(after, o), saving = b.due - a.due;
      return { decl: decl, pooled: pooled, paid: paid, deducted: ded, excess: paid - ded, incomeAfter: after, before: b, after: a,
               saving: saving, per100: ded > 0 ? IncomeTax.rhu(saving * 10000, ded) / 100 : null, cost: paid - saving, room: Per.room(inc, o),
               zero: Per.zero(inc, o) };
    },
    opt: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return 0;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? IncomeTax.rhu(Math.round(v * 100), 100) : NaN;
    },
    toggle: function () {
      var couple = $("#per-situation").value === "couple", notice = $("#per-mode").value === "notice", kids = IncomeTax.int("per-children");
      $("#per-decl2-box").hidden = !couple; $("#per-alone-box").hidden = couple || !kids;
      $("#per-income-box1").hidden = notice; $("#per-notice-box1").hidden = !notice;
      $("#per-income-box2").hidden = notice; $("#per-notice-box2").hidden = !notice;
      $("#per-emp1-box").hidden = notice; $("#per-emp2-box").hidden = notice || !couple; $("#per-age2-box").hidden = !couple;
      $("#per-pay1-label").textContent = t(couple ? "per_pay1" : "per_pay");
    },
    render: function () {
      Per.toggle();
      var out = $("#result"), couple = $("#per-situation").value === "couple", notice = $("#per-mode").value === "notice";
      var kids = IncomeTax.int("per-children"), raw = val("per-income"), hint = "<p class='hint'>" + t("fill_fields") + "</p>";
      if (!isFinite(raw) || raw < 0 || (notice && String($("#per-ceil1").value).trim() === "")) { out.innerHTML = hint; return; }
      var inc = IncomeTax.euros("per-income"), ns = couple ? ["1", "2"] : ["1"];
      var pays = ns.map(function (k) { return Per.opt("per-pay" + k); }), ages = ns.map(function (k) { return $("#per-age" + k).checked; });
      var ceils = [], unused = [], avail = [], all = pays.slice();
      ns.forEach(function (k) {
        if (notice) { var v = Per.opt("per-ceil" + k); avail.push(v); all.push(v); return; }
        var act = Per.opt("per-act" + k), emp = Per.opt("per-emp" + k), un = Per.opt("per-unused" + k);
        all.push(act, emp, un);
        var c = Per.ceiling(isNaN(act) ? 0 : act, isNaN(emp) ? 0 : emp);
        ceils.push(c); unused.push(un); avail.push(c.ceiling + un);
      });
      if (all.some(function (x) { return isNaN(x); })) { out.innerHTML = hint; return; }
      if (raw > Per.MAX || all.some(function (x) { return x > Per.MAX; })) { out.innerHTML = "<p class='hint'>" + esc(t("per_max")) + "</p>"; return; }
      var o = { couple: couple, children: kids, shared: 0, alone: !couple && kids > 0 && $("#per-alone").checked, disabled: 0, veteran: false,
                caseL: false, dchildren: 0, dshared: 0 };
      var r = Per.compute(inc, o, pays, avail, ages, couple && $("#per-pool").checked), b = r.before, a = r.after;
      var e0 = function (x) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(x); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("per_saving") + "</span><strong>" + e0(r.saving) + "</strong></div>";
      if (r.deducted > 0) h += "<p class='small'>" + esc(t("per_rate", { r: money(r.per100, "EUR") })) + "</p>";
      h += chart([{ l: t("per_ch_cost"), v: r.cost }, { l: t("per_ch_saving"), v: r.saving }]);
      h += kv(t("per_paid"), e0(r.paid));
      r.decl.forEach(function (d, i) {
        var lab = function (key, extra) { return t(couple ? key + "_n" : key, Object.assign({ n: String(i + 1) }, extra || {})); };
        if (!notice) {
          var c = ceils[i];
          h += kv(lab("per_ceil_year", { rule: t("per_rule_" + c.rule) }), e0(c.gross));
          if (c.emp > 0) h += kv(t("per_minus_emp"), "− " + e0(Math.min(c.emp, c.gross)));
          if (unused[i] > 0) h += kv(t("per_unused_line"), "+ " + e0(unused[i]));
        }
        h += kv(lab("per_avail"), e0(d.avail));
      });
      h += kv("<b>" + t("per_deducted") + "</b>", e0(r.deducted));
      if (r.excess > 0) h += kv(t("per_excess"), e0(r.excess));
      h += kv(t("per_income_after"), e0(r.incomeAfter));
      h += kv(t("per_tax_before"), e0(b.due)) + kv(t("per_tax_after"), e0(a.due));
      h += kv("<b>" + t("per_cost") + "</b>", e0(r.cost), "total");
      h += kv(t("per_tmi"), b.marginal === a.marginal ? b.marginal + " %" : b.marginal + " % → " + a.marginal + " %");
      var left = 0; r.decl.forEach(function (d) { left += d.left; });
      if (left > 0) h += kv(t("per_left"), e0(left));
      var notes = [];
      if (r.deducted > 0 && b.due === 0) notes.push(t("per_note_zero"));
      else if (b.decote > 0) notes.push(t("per_note_decote"));
      if (r.zero !== null && r.deducted > r.zero) notes.push(t("per_note_zero_at", { x: e0(r.zero) }));
      else if (r.room !== null) notes.push(t(r.deducted > 0 && a.marginal < b.marginal ? "per_note_drop" : "per_note_room", { x: e0(r.room), r: String(b.marginal) }));
      if (r.excess > 0) notes.push(t("per_note_excess"));
      if (!notice && ceils.some(function (c) { return c.act === 0; })) notes.push(t("per_note_min", { x: e0(IncomeTax.rhu(Per.PASS, 10)) }));
      if (left > 0) notes.push(t("per_note_left"));
      if (r.pooled) notes.push(t("per_note_pool"));
      if (ages.some(function (x) { return x; })) notes.push(t("per_note_age"));
      notes.push(t("per_note_deadline"), t("per_note_scale"), t("per_note_scope"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French inheritance and gift tax (droits de succession et de donation, 2026)
  // Same rules as the dmtgfr engine of the CalcPronto AI tools (CGI art. 777 to 796-0 ter). Exact integer arithmetic:
  // amounts in cents; each bracket is taxed exactly (cents x rate in %, i.e. in 1/100 of a cent) and the duties are
  // rounded half up to the cent.
  var Succession = {
    SCALES: {
      direct: [[807200, 5], [1210900, 10], [1593200, 15], [55232400, 20], [90283800, 30], [180567700, 40], [null, 45]],
      spouse: [[807200, 5], [1593200, 10], [3186500, 15], [55232400, 20], [90283800, 30], [180567700, 40], [null, 45]],
      sibling: [[2443000, 35], [null, 45]],
      fourth_degree: [[null, 55]],
      other: [[null, 60]]
    },
    // tariff, allowance of a gift, allowance of an inheritance (euros; "x": exempt, "d": 1 594 € failing any other)
    REL: {
      child: ["direct", 100000, 100000], parent: ["direct", 100000, 100000], grandchild: ["direct", 31865, "d"],
      great_grandchild: ["direct", 5310, "d"], spouse: ["spouse", 80724, "x"], pacs_partner: ["spouse", 80724, "x"],
      sibling: ["sibling", 15932, 15932], nephew_niece: ["fourth_degree", 7967, 7967],
      relative_4th_degree: ["fourth_degree", 0, "d"], unrelated: ["other", 0, "d"]
    },
    DISABILITY: 159325, DEFAULT: 1594, CASH: 31865, MAX: 1000000000,
    CASH_RELS: ["child", "grandchild", "great_grandchild", "nephew_niece"],
    PRIOR_SUCC: ["child", "parent", "sibling", "nephew_niece", "spouse", "pacs_partner"],
    // duties (1/100 of a cent) on `taxable` cents, the first `lo` cents of the brackets being used by earlier gifts
    tax: function (scale, taxable, lo) {
      var S = Succession.SCALES[scale], hi = lo + taxable, start = 0, total = 0, rows = [];
      for (var i = 0; i < S.length; i++) {
        var lim = S[i][0], rate = S[i][1], a = Math.max(start, lo), b = lim === null ? hi : Math.min(lim, hi);
        if (b > a) { total += (b - a) * rate; rows.push({ from: start, to: lim, rate: rate, base: b - a, duty: Math.floor(((b - a) * rate + 50) / 100) }); }
        if (lim === null || lim >= hi) break;
        start = lim;
      }
      return { total: total, rows: rows };
    },
    // allowance in cents by kind {rel, dis, def}, null when exempt
    allowance: function (kind, rel, disabled) {
      var S = Succession, v = S.REL[rel][kind === "donation" ? 1 : 2];
      if (v === "x") return null;
      if (v === "d") return disabled ? { rel: 0, dis: S.DISABILITY * 100, def: 0 } : { rel: 0, dis: 0, def: S.DEFAULT * 100 };
      return { rel: v * 100, dis: disabled ? S.DISABILITY * 100 : 0, def: 0 };
    },
    // o: {kind, rel, amount, prior, priorCash (cents), disabled, sibex, cash}
    compute: function (o) {
      var S = Succession, scale = S.REL[o.rel][0];
      if (o.prior > 0 && o.kind === "succession" && S.PRIOR_SUCC.indexOf(o.rel) < 0) return { error: "prior" };
      var parts = S.allowance(o.kind, o.rel, o.disabled), sibex = o.sibex && o.kind === "succession" && o.rel === "sibling";
      if (parts === null || sibex) {
        return { exempt: parts === null ? "spouse" : "sibling", scale: scale, duties: 0, net: o.amount, taxable: 0, rows: [], avg: 0, marg: 0, taxFree: null };
      }
      var total = parts.rel + parts.dis + parts.def, used = Math.min(o.prior, total), avail = total - used, priorTaxable = o.prior - used;
      var cash = o.cash && o.kind === "donation" && S.CASH_RELS.indexOf(o.rel) >= 0;
      var room = cash ? S.CASH * 100 - o.priorCash : 0, cashExempt = Math.min(o.amount, room);
      var base = o.amount - cashExempt, applied = Math.min(base, avail), taxable = base - applied;
      var tx = S.tax(scale, taxable, priorTaxable), duties = Math.floor((tx.total + 50) / 100);
      return { exempt: null, scale: scale, allowance: parts, total: total, used: used, avail: avail, applied: applied, left: avail - applied,
               cashExempt: cashExempt, cashRoom: room, priorTaxable: priorTaxable, taxable: taxable, rows: tx.rows, duties: duties,
               net: o.amount - duties, avg: o.amount > 0 ? Math.floor((duties * 20000 + o.amount) / (2 * o.amount)) : 0,
               marg: taxable > 0 ? tx.rows[tx.rows.length - 1].rate : 0, taxFree: avail + room };
    },
    cents: function (id, empty) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return empty;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    render: function () {
      var S = Succession, out = $("#result");
      var kind = $("#su-kind").value, rel = $("#su-rel").value;
      var cashOk = kind === "donation" && S.CASH_RELS.indexOf(rel) >= 0, sibOk = kind === "succession" && rel === "sibling";
      $("#su-sibex-box").hidden = !sibOk;
      $("#su-cash-box").hidden = !cashOk;
      var cash = cashOk && $("#su-cash").checked;
      $("#su-priorcash-box").hidden = !cash;
      var o = { kind: kind, rel: rel, amount: S.cents("su-amount", NaN), prior: S.cents("su-prior", 0), priorCash: cash ? S.cents("su-priorcash", 0) : 0,
                disabled: $("#su-disabled").checked, sibex: sibOk && $("#su-sibex").checked, cash: cash };
      if (isNaN(o.amount) || isNaN(o.prior) || isNaN(o.priorCash)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (o.amount > S.MAX * 100 || o.prior > S.MAX * 100 || o.priorCash > S.CASH * 100) { out.innerHTML = "<p class='hint'>" + esc(t("su_max")) + "</p>"; return; }
      var r = S.compute(o);
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("su_prior_unsupported")) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var pc = function (x, d) { return fmt(x, d) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("su_big") + "</span><strong>" + e(r.duties) + "</strong></div>";
      var notes = [];
      if (r.exempt) {
        h += "<p class='small'><b>" + esc(t(r.exempt === "spouse" ? "su_ex_spouse" : "su_ex_sibling")) + "</b></p>";
        h += kv(t("su_amount_line"), e(o.amount)) + kv(t("su_net"), e(r.net));
      } else {
        h += chart([{ l: t("su_ch_net"), v: r.net }, { l: t("su_ch_tax"), v: r.duties }]);
        h += kv(t("su_amount_line"), e(o.amount));
        if (r.cashExempt) h += kv(t("su_cash_line"), "−\u00a0" + e(r.cashExempt));
        var label = t("su_rel_" + rel);
        if (CP.lang !== "de" && label.length > 1 && label.charAt(1) === label.charAt(1).toLowerCase()) label = label.charAt(0).toLowerCase() + label.slice(1);
        h += kv(esc(t("su_allow_of", { rel: label })), e(r.total));
        if (r.allowance.dis) h += kv(t("su_allow_dis"), e(r.allowance.dis));
        if (o.prior) {
          h += kv(t("su_prior_line"), e(o.prior)) + kv(t("su_used_line"), "−\u00a0" + e(r.used));
          if (r.priorTaxable) h += kv(t("su_ptax_line"), e(r.priorTaxable));
        }
        h += kv(t("su_allow_line"), "−\u00a0" + e(r.applied));
        h += kv(t("su_taxable"), e(r.taxable));
        r.rows.forEach(function (x) { h += kv(esc(t("su_bracket", { x: e(x.base), r: pc(x.rate, 0) })), e(x.duty)); });
        h += kv("<b>" + t("su_total") + "</b>", e(r.duties), "total");
        h += kv(t("su_net"), e(r.net));
        if (o.amount > 0) h += kv(t("su_avg"), pc(r.avg / 100, 2));
        if (r.taxable > 0) h += kv(t("su_marg"), pc(r.marg, 0));
        var left = r.left + r.cashRoom - r.cashExempt;
        if (kind === "donation" && left > 0) h += "<p class='small'>" + esc(t("su_left", { x: e(left) })) + "</p>";
        if (kind === "succession" && rel === "child") notes.push("su_note_child");
        if (kind === "donation" && ["child", "grandchild", "great_grandchild"].indexOf(rel) >= 0) notes.push("su_note_renew");
        if (kind === "succession" && (rel === "grandchild" || rel === "great_grandchild")) notes.push("su_note_grand");
        if (rel === "nephew_niece") notes.push("su_note_nephew");
        if (rel === "unrelated") notes.push("su_note_unrelated");
        if (kind === "donation" && (rel === "spouse" || rel === "pacs_partner")) notes.push("su_note_spouse_don");
        if (o.disabled) notes.push("su_note_disabled");
        if (cash) notes.push("su_note_cash");
        if (o.prior) notes.push("su_note_prior");
        else if (kind === "succession") notes.push("su_note_prior_hint");
      }
      notes.push("su_note_general");
      notes.forEach(function (n) { h += "<p class='small'>" + esc(t(n)) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French tax on life insurance received on a death (assurance-vie au décès, 2026)
  // Same rules as the lifedeathfr engine of the CalcPronto AI tools (CGI art. 990 I and 757 B). Exact integer
  // arithmetic in cents: the levy of art. 990 I in 1/10000 of a cent, rounded half up to the euro as in the BOFiP
  // examples; the share of the 30 500 € allowance rounded half up to the euro; the inheritance tax of the premiums paid
  // after 70 by Succession.compute, as duties(inheritance + taxable premiums) - duties(inheritance).
  var AvDeces = {
    A990: 15250000, B990: 70000000, R1: 2000, R2: 3125, A757: 3050000, MAX: 1000000000,
    levy: function (taxable) {
      var A = AvDeces, low = Math.min(taxable, A.B990), high = taxable - low, units = low * A.R1 + high * A.R2, rows = [];
      if (low) rows.push({ from: 0, to: A.B990, rate: A.R1, base: low, levy: Math.floor((low * A.R1 + 5000) / 10000) });
      if (high) rows.push({ from: A.B990, to: null, rate: A.R2, base: high, levy: Math.floor((high * A.R2 + 5000) / 10000) });
      return { rows: rows, exact: Math.floor((units + 5000) / 10000), levy: Math.floor((units + 500000) / 1000000) * 100 };
    },
    // share (cents, whole euros) of the 30 500 € allowance: 30 500 x own / all, rounded half up to the euro
    share: function (own, all) {
      if (own <= 0 || all <= 0) return 0;
      var n = 2 * 30500 * own + all, d = 2 * all, q = Math.floor(n / d);
      while (q * d > n) q--;
      while ((q + 1) * d <= n) q++;
      return q * 100;
    },
    // o: {rel, before, after, all (null: this beneficiary alone), inh (cents), disabled, sibex}
    compute: function (o) {
      var A = AvDeces, all = o.all === null || o.all === undefined ? o.after : o.all;
      if (all < o.after) return { error: "all" };
      var exempt = (o.rel === "spouse" || o.rel === "pacs_partner") ? "spouse" : (o.sibex && o.rel === "sibling" ? "sibling" : null);
      var r = { exempt: exempt, before: o.before, after: o.after, afterAll: all, inheritance: o.inh };
      if (exempt) {
        r.allow990 = 0; r.applied990 = 0; r.taxable990 = 0; r.rows990 = []; r.levyExact = 0; r.levy = 0; r.share = 0; r.taxable757 = 0;
        r.dutiesWith = 0; r.dutiesWithout = 0; r.duties = 0; r.personal = 0; r.rows757 = []; r.tax = 0; r.net = o.before + o.after;
        return r;
      }
      var applied = Math.min(o.before, A.A990), taxable990 = o.before - applied, lv = A.levy(taxable990);
      var share = A.share(o.after, all), taxable757 = Math.max(0, o.after - share);
      var succ = function (amount) { return Succession.compute({ kind: "succession", rel: o.rel, amount: amount, prior: 0, priorCash: 0, disabled: o.disabled, sibex: false, cash: false }); };
      var w = succ(o.inh + taxable757), wo = succ(o.inh);
      r.allow990 = A.A990; r.applied990 = applied; r.taxable990 = taxable990; r.rows990 = lv.rows; r.levyExact = lv.exact; r.levy = lv.levy;
      r.share = share; r.taxable757 = taxable757; r.dutiesWith = w.duties; r.dutiesWithout = wo.duties; r.duties = w.duties - wo.duties;
      r.personal = w.total; r.personalLeft = w.left; r.rows757 = w.rows; r.tax = lv.levy + r.duties; r.net = o.before + o.after - r.tax;
      return r;
    },
    cents: function (id, empty) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return empty;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    render: function () {
      var A = AvDeces, out = $("#result"), rel = $("#ld-rel").value;
      $("#ld-sibex-box").hidden = rel !== "sibling";
      var o = { rel: rel, before: A.cents("ld-before", 0), after: A.cents("ld-after", 0), all: A.cents("ld-all", null), inh: A.cents("ld-inh", 0),
                disabled: $("#ld-disabled").checked, sibex: rel === "sibling" && $("#ld-sibex").checked };
      if (isNaN(o.before) || isNaN(o.after) || isNaN(o.inh) || (o.all !== null && isNaN(o.all))) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var M = A.MAX * 100;
      if (o.before > M || o.after > M || o.inh > M || (o.all !== null && o.all > M)) { out.innerHTML = "<p class='hint'>" + esc(t("ld_max")) + "</p>"; return; }
      var r = A.compute(o);
      if (r.error) { out.innerHTML = "<p class='hint'>" + esc(t("ld_err_all")) + "</p>"; return; }
      var e = function (c) { return money(c / 100, "EUR"); };
      var pc = function (x, d) { return fmt(x, d) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("ld_big") + "</span><strong>" + e(r.tax) + "</strong></div>";
      var notes = [];
      if (r.exempt) {
        h += "<p class='small'><b>" + esc(t(r.exempt === "spouse" ? "ld_ex_spouse" : "ld_ex_sibling")) + "</b></p>";
        h += kv(t("ld_received"), e(o.before + o.after)) + kv(t("ld_net"), e(r.net));
      } else {
        h += chart([{ l: t("su_ch_net"), v: r.net }, { l: t("ch_tax"), v: r.tax }]);
        if (o.before > 0) {
          h += "<h3>" + esc(t("ld_h_before")) + "</h3>";
          h += kv(t("ld_received"), e(o.before)) + kv(t("ld_allow990"), "− " + e(r.applied990)) + kv(t("ld_taxable990"), e(r.taxable990));
          r.rows990.forEach(function (x) { h += kv(esc(t("ld_bracket990", { x: e(x.base), r: pc(x.rate / 100, x.rate % 100 ? 2 : 0) })), e(x.levy)); });
          h += kv("<b>" + t("ld_levy") + "</b>", e(r.levy), "total");
          if (r.levyExact !== r.levy) notes.push(t("ld_note_levy", { x: e(r.levyExact) }));
          notes.push(t("ld_note_each"));
        }
        if (o.after > 0) {
          h += "<h3>" + esc(t("ld_h_after")) + "</h3>";
          h += kv(t("ld_premiums"), e(o.after)) + kv(t("ld_share"), "− " + e(Math.min(r.share, o.after))) + kv(t("ld_taxable757"), e(r.taxable757));
          var label = t("su_rel_" + rel);
          if (CP.lang !== "de" && label.length > 1 && label.charAt(1) === label.charAt(1).toLowerCase()) label = label.charAt(0).toLowerCase() + label.slice(1);
          if (o.inh) h += kv(t("ld_inh_line"), e(o.inh));
          h += kv(esc(t("ld_personal", { rel: label })), e(r.personal));
          r.rows757.forEach(function (x) { h += kv(esc(t("su_bracket", { x: e(x.base), r: pc(x.rate, 0) })), e(x.duty)); });
          if (o.inh) h += kv(t("ld_duties_with"), e(r.dutiesWith)) + kv(t("ld_duties_without"), "− " + e(r.dutiesWithout));
          h += kv("<b>" + t("ld_duties") + "</b>", e(r.duties), "total");
          notes.push(r.afterAll === o.after ? t("ld_note_sole") : t("ld_note_share", { own: e(o.after), all: e(r.afterAll), x: e(r.share) }));
          notes.push(t("ld_note_gains"));
          if (!o.inh) notes.push(t("ld_note_inh_hint"));
          if (rel === "grandchild" || rel === "great_grandchild") notes.push(t("ld_note_grand"));
        }
        h += kv("<b>" + t("ld_total") + "</b>", e(r.tax), "total");
        h += kv(t("ld_net"), e(r.net));
      }
      notes.push(t("ld_note_general"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French usufruct and bare ownership value (CGI art. 669) and gift or inheritance tax
  // Same rules as the usufruitfr engine of the CalcPronto AI tools. Exact integer arithmetic in cents: each value =
  // value x % / n rounded half up to the cent, the taxable value rounded half up to the euro (CGI art. 1724), the
  // duties by Succession.compute (same rules as the dmtgfr engine).
  var Usufruit = {
    SCALE: [[21, 90], [31, 80], [41, 70], [51, 60], [61, 50], [71, 40], [81, 30], [91, 20], [null, 10]],
    RATE: 23, LEGAL_MAX: 30, MAX_YEARS: 90, HAB: 60, MAX_AGE: 130, MAX: 1000000000, MAX_N: 20,
    lifePct: function (age) {
      var S = Usufruit.SCALE;
      for (var i = 0; i < S.length; i++) if (S[i][0] === null || age < S[i][0]) return S[i][1];
    },
    bracket: function (age) {
      var S = Usufruit.SCALE, lo = 0;
      for (var i = 0; i < S.length; i++) { if (S[i][0] === null || age < S[i][0]) return [lo, S[i][0] === null ? null : S[i][0] - 1]; lo = S[i][0]; }
    },
    nextChange: function (age) {
      var b = Usufruit.bracket(age);
      if (b[1] === null) return null;
      var a = b[1] + 1, u = Usufruit.lifePct(a);
      return { age: a, years: a - age, usufruct: u, bare: 100 - u };
    },
    fixedPct: function (years, age) {
      var k = Math.floor(years / 10), raw = Usufruit.RATE * k, cap = age === null ? null : Usufruit.lifePct(age);
      return { periods: k, raw: raw, cap: cap, capped: cap !== null && raw > cap, pct: cap === null ? raw : Math.min(raw, cap) };
    },
    share: function (v, pct, n) { return Math.floor((2 * v * pct + 100 * n) / (200 * n)); },
    roundEuro: function (c) { return Math.floor((c + 50) / 100) * 100; },
    // o: {value (euros), mode, age, years, right, transfer ("" or kind), rel, n, disabled, donors, age2}
    compute: function (o) {
      var U = Usufruit, vc = o.value * 100, ages = o.donors === 2 ? [o.age, o.age2 === null || o.age2 === undefined ? o.age : o.age2] : [o.age], parts = [];
      ages.forEach(function (a) {
        var u, fx = null;
        if (o.mode === "life") u = U.lifePct(a); else { fx = U.fixedPct(o.years, a); u = fx.pct; }
        var hab = o.mode === "life" ? Math.floor(U.HAB * u / 100) : null;
        var pct = o.right === "bare_ownership" ? 100 - u : (o.right === "usufruct" ? u : hab);
        var half = Math.floor(vc / o.donors);
        parts.push({ age: a, value: half, usufruct: u, bare: 100 - u, habitation: hab, right: pct, fixed: fx,
                     usufructValue: U.share(half, u, 1), bareValue: U.share(half, 100 - u, 1),
                     habitationValue: hab === null ? null : U.share(half, hab, 1), rightValue: U.share(half, pct, 1) });
      });
      var r = { value: vc, parts: parts };
      if (!o.transfer) return r;
      var n = o.n, rows = [];
      var succ = function (base) { return Succession.compute({ kind: o.transfer, rel: o.rel, amount: base, prior: 0, priorCash: 0, disabled: o.disabled, sibex: false, cash: false }); };
      parts.forEach(function (p) {
        var rec = U.share(p.value, p.right, n), base = U.roundEuro(rec), d = succ(base);
        var full = U.share(p.value, 100, n), fbase = U.roundEuro(full), f = succ(fbase);
        rows.push({ received: rec, base: base, duties: d.duties, allowance: d.exempt ? 0 : d.applied, taxable: d.taxable, exempt: !!d.exempt,
                    total: d.exempt ? 0 : d.total, brackets: d.rows, full: full, fullBase: fbase, fullDuties: f.duties });
      });
      var per = { received: 0, base: 0, duties: 0, full: 0, fullDuties: 0 };
      rows.forEach(function (x) { ["received", "base", "duties", "full", "fullDuties"].forEach(function (k) { per[k] += x[k]; }); });
      per.saving = per.fullDuties - per.duties;
      r.rows = rows; r.per = per; r.n = n;
      r.all = { received: per.received * n, duties: per.duties * n, fullDuties: per.fullDuties * n, saving: per.saving * n };
      return r;
    },
    int: function (id) {
      var el = document.getElementById(id), v = num(el ? el.value : "");
      return isFinite(v) && v === Math.floor(v) ? v : NaN;
    },
    render: function () {
      var U = Usufruit, out = $("#result");
      var mode = $("#uf-mode").value, legal = mode === "fixed_term" && $("#uf-legal").checked, right = $("#uf-right").value, tr = $("#uf-transfer").value;
      var couple = tr === "donation" && !legal && $("#uf-couple").checked;
      $("#uf-fixed-box").hidden = mode !== "fixed_term";
      $("#uf-age-box").hidden = legal;
      $("#uf-tr-box").hidden = !tr;
      $("#uf-couple-box").hidden = tr !== "donation" || legal;
      $("#uf-age2-box").hidden = !couple;
      var hint = function (k) { out.innerHTML = "<p class='hint'>" + esc(t(k)) + "</p>"; };
      var value = U.int("uf-value"), age = legal ? null : U.int("uf-age"), years = mode === "fixed_term" ? parseInt($("#uf-years").value, 10) : null;
      var n = tr ? U.int("uf-n") : 1, age2 = couple ? U.int("uf-age2") : null;
      if (!(value >= 1 && value <= U.MAX)) return hint("uf_err_value");
      if (!legal && !(age >= 0 && age <= U.MAX_AGE)) return hint("uf_err_age");
      if (couple && !(age2 >= 0 && age2 <= U.MAX_AGE)) return hint("uf_err_age");
      if (!(n >= 1 && n <= U.MAX_N)) return hint("uf_err_n");
      if (right === "use_and_habitation" && mode !== "life") return hint("uf_err_hab");
      if (legal && years > U.LEGAL_MAX) return hint("uf_err_legal");
      var rel = $("#uf-rel").value, disabled = !!tr && $("#uf-disabled").checked;
      var r = U.compute({ value: value, mode: mode, age: age, years: years, right: right, transfer: tr, rel: rel, n: n, disabled: disabled, donors: couple ? 2 : 1, age2: age2 });
      var e = function (c) { return money(c / 100, "EUR"); };
      var pc = function (x) { return fmt(x, 0) + (CP.lang === "en" ? "%" : " %"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var p0 = r.parts[0], rightValue = 0;
      r.parts.forEach(function (p) { rightValue += p.rightValue; });
      var h = "<div class='big'><span>" + esc(t("uf_big_" + right)) + "</span><strong>" + e(rightValue) + "</strong></div>";
      var notes = [];
      if (r.parts.length === 1) {
        h += chart([{ l: t("uf_ch_usufruct"), v: p0.usufructValue }, { l: t("uf_ch_bare"), v: p0.bareValue }]);
        h += kv(t("uf_full"), e(r.value)) + kv(esc(t("uf_usufruct_line", { p: pc(p0.usufruct) })), e(p0.usufructValue)) + kv(esc(t("uf_bare_line", { p: pc(p0.bare) })), e(p0.bareValue));
        if (p0.habitation !== null) h += kv(esc(t("uf_hab_line", { p: pc(p0.habitation) })), e(p0.habitationValue));
      } else {
        h += kv(t("uf_full"), e(r.value));
        r.parts.forEach(function (p, i) {
          h += "<h3>" + esc(t("uf_half", { k: i + 1, a: p.age })) + "</h3>";
          h += kv(esc(t("uf_usufruct_line", { p: pc(p.usufruct) })), e(p.usufructValue)) + kv(esc(t("uf_bare_line", { p: pc(p.bare) })), e(p.bareValue));
          if (p.habitation !== null) h += kv(esc(t("uf_hab_line", { p: pc(p.habitation) })), e(p.habitationValue));
        });
      }
      if (mode === "life") {
        var b = U.bracket(age), nc = U.nextChange(age);
        notes.push(b[1] === null ? t("uf_note_scale_top", { lo: b[0], u: pc(p0.usufruct), n: pc(p0.bare) }) : t("uf_note_scale", { lo: b[0], hi: b[1], u: pc(p0.usufruct), n: pc(p0.bare) }));
        if (nc) notes.push(t("uf_note_next", { a: nc.age, y: nc.years, n: pc(nc.bare), u: pc(nc.usufruct) }));
        notes.push(t("uf_note_hab"));
      } else {
        var fx = p0.fixed;
        notes.push(t("uf_note_fixed", { y: years, k: fx.periods, raw: pc(fx.raw) }));
        if (fx.capped) notes.push(t("uf_note_capped", { a: age, cap: pc(fx.cap) }));
        if (legal) notes.push(t("uf_note_legal"));
        notes.push(t("uf_note_periods"));
      }
      if (tr) {
        h += "<h3>" + esc(t("uf_h_tax_" + tr)) + "</h3>";
        var label = t("su_rel_" + rel);
        if (CP.lang !== "de" && label.length > 1 && label.charAt(1) === label.charAt(1).toLowerCase()) label = label.charAt(0).toLowerCase() + label.slice(1);
        r.rows.forEach(function (x, i) {
          if (r.rows.length > 1) h += kv("<b>" + esc(t("uf_from", { k: i + 1 })) + "</b>", e(x.received));
          else h += kv(t("uf_received"), e(x.received));
          if (x.base !== x.received) h += kv(t("uf_base"), e(x.base));
          if (x.exempt) { h += kv(esc(t("uf_exempt")), e(0)); return; }
          h += kv(esc(t("uf_allow", { rel: label })), "− " + e(x.allowance));
          x.brackets.forEach(function (bk) { h += kv(esc(t("uf_bracket", { x: e(bk.base), r: pc(bk.rate) })), e(bk.duty)); });
        });
        h += kv("<b>" + esc(t("uf_duties")) + "</b>", e(r.per.duties), "total");
        h += kv(esc(t("uf_full_duties")), e(r.per.fullDuties)) + kv(esc(t("uf_saving")), e(r.per.saving));
        if (r.n > 1) h += kv(esc(t("uf_all_duties", { n: r.n })), e(r.all.duties));
        if (right === "bare_ownership") notes.push(t("uf_note_1133"));
        if (couple) notes.push(t("uf_note_couple"));
        notes.push(t("uf_note_prior"));
      }
      notes.push(t("uf_note_general"));
      notes.forEach(function (x) { h += "<p class='small'>" + esc(x) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ wiring
  function bind(ids, fn) {
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.addEventListener("input", fn); el.addEventListener("change", fn); }
    });
  }

  // "Copy the code" buttons (block "Embed this calculator" under each calculator page): data-copy = id of the textarea.
  function copyButtons() {
    $all("[data-copy]").forEach(function (b) {
      var src = document.getElementById(b.dataset.copy), label = b.textContent;
      if (!src) return;
      src.addEventListener("focus", function () { src.select(); });
      b.addEventListener("click", function () {
        var done = function () { b.textContent = b.dataset.done || label; setTimeout(function () { b.textContent = label; }, 2500); };
        var fallback = function () { src.focus(); src.select(); try { if (document.execCommand("copy")) done(); } catch (e) { /* text stays selected */ } };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(src.value).then(done, fallback);
        else fallback();
      });
    });
  }

  // ------------------------------------------------------------ French mileage allowance scale (barème kilométrique 2026)
  // Same rules as the ikfr engine of the CalcPronto AI tools (CGI annexe IV art. 6 B). Exact integer arithmetic:
  // distances in tenths of a km, rates in thousandths of a euro per km, amounts in 1/10000 € then rounded half up to
  // the cent; the 20 % increase of electric vehicles is applied before rounding.
  var Mileage = {
    SCALE: {
      car: { "3": [[529, 0], [316, 1065], [370, 0]], "4": [[606, 0], [340, 1330], [407, 0]], "5": [[636, 0], [357, 1395], [427, 0]],
             "6": [[665, 0], [374, 1457], [447, 0]], "7": [[697, 0], [394, 1515], [470, 0]] },
      motorcycle: { "1-2": [[395, 0], [99, 891], [248, 0]], "3-5": [[468, 0], [82, 1158], [275, 0]], "6": [[606, 0], [79, 1583], [343, 0]] },
      moped: { all: [[315, 0], [79, 711], [198, 0]] }
    },
    BANDS: { car: [5000, 20000], motorcycle: [3000, 6000], moped: [3000, 6000] },
    CAP: 40, DED_MIN: 509, DED_MAX: 14555, MAX_KM: 200000,
    // amount of the scale for a distance in tenths of a km: band (0-2), rate, fixed, base and allowance in cents
    amount: function (veh, cls, tenths, elec) {
      var B = Mileage.BANDS[veh], b = tenths <= B[0] * 10 ? 0 : (tenths <= B[1] * 10 ? 1 : 2), r = Mileage.SCALE[veh][cls][b];
      var m4 = tenths * r[0] + r[1] * 10000;
      var base = Math.floor((m4 + 50) / 100);
      return { band: b, rate: r[0], fixed: r[1], base: base, allowance: elec ? Math.floor((m4 * 12 + 500) / 1000) : base };
    },
    // 10 % deduction on a salary in whole euros (2025 income), in euros
    ded10: function (s) { var a = Math.floor((s + 5) / 10); return Math.max(Math.min(a, Mileage.DED_MAX), Math.min(Mileage.DED_MIN, s)); },
    // highest whole-euro salary for which costs (cents) exceed the 10 % deduction; null: whatever the salary
    breakeven: function (c) {
      if (c > Mileage.DED_MAX * 100) return null;
      if (c <= 0) return 0;
      var k = Math.floor((c + 99) / 100) - 1;
      return c <= Mileage.DED_MIN * 100 ? k : 10 * k + 4;
    },
    // o: {veh, cls, elec, mode 'total'|'commute', km, oneway, other (tenths), days, just, tolls, interest, allow, othercosts (cents), salary (euros) or null}
    compute: function (o) {
      var M = Mileage, d, commute = null;
      if (o.mode === "commute") {
        var counted = o.just ? o.oneway : Math.min(o.oneway, M.CAP * 10);
        commute = { counted: counted, km: counted * 2 * o.days, full: o.oneway * 2 * o.days, capped: !o.just && o.oneway > M.CAP * 10 };
        d = commute.km + o.other;
      } else d = o.km;
      var a = M.amount(o.veh, o.cls, d, o.elec);
      var vehicle = a.allowance + o.tolls + o.interest;
      var r = { distance: d, commute: commute, band: a.band, rate: a.rate, fixed: a.fixed, base: a.base, increase: a.allowance - a.base,
                allowance: a.allowance, tolls: o.tolls, interest: o.interest, vehicle: vehicle,
                perKm4: d > 0 ? Math.floor((2000 * a.allowance + d) / (2 * d)) : null };   // € per km in 1/10000 €, half up
      if (o.salary !== null) {
        var ded = M.ded10(o.salary) * 100, real = vehicle + o.othercosts, net = real - o.allow, gain = net - ded;
        r.cmp = { ded: ded, real: real, net: net, better: gain > 0 ? "actual_costs" : "10pct", diff: Math.abs(gain),
                  withDed: o.salary * 100 - ded, withReal: o.salary * 100 + o.allow - real, breakeven: net > 0 ? M.breakeven(net) : 0 };
      }
      return r;
    },
    cents: function (id) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return 0;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 100) : NaN;
    },
    tenths: function (id, empty) {
      var el = document.getElementById(id);
      if (!el || String(el.value).trim() === "") return empty;
      var v = num(el.value);
      return isFinite(v) && v >= 0 ? Math.round(v * 10) : NaN;
    },
    toggle: function () {
      var veh = $("#mi-vehicle").value, commute = $("#mi-mode").value === "commute";
      $("#mi-cv-car-box").hidden = veh !== "car";
      $("#mi-cv-moto-box").hidden = veh !== "motorcycle";
      $("#mi-total-box").hidden = commute;
      $("#mi-commute-box").hidden = !commute;
    },
    render: function () {
      var M = Mileage, out = $("#result");
      M.toggle();
      var veh = $("#mi-vehicle").value, mode = $("#mi-mode").value;
      var cls = veh === "car" ? $("#mi-cv-car").value : (veh === "motorcycle" ? $("#mi-cv-moto").value : "all");
      var o = { veh: veh, cls: cls, elec: $("#mi-electric").checked, mode: mode, just: $("#mi-justified").checked,
                km: M.tenths("mi-km", NaN), oneway: M.tenths("mi-oneway", NaN), other: M.tenths("mi-other", 0), days: val("mi-days"),
                tolls: M.cents("mi-tolls"), interest: M.cents("mi-interest"), allow: M.cents("mi-allow"), othercosts: M.cents("mi-othercosts"), salary: null };
      var sal = $("#mi-salary").value.trim();
      if (sal !== "") { var sv = num(sal); o.salary = isFinite(sv) && sv >= 0 ? Math.round(sv) : NaN; }
      var bad = [o.tolls, o.interest, o.allow, o.othercosts, o.salary].some(function (x) { return x !== null && isNaN(x); });
      if (mode === "commute") bad = bad || isNaN(o.oneway) || isNaN(o.other) || !isFinite(o.days) || o.days < 0 || o.days !== Math.floor(o.days);
      else bad = bad || isNaN(o.km);
      if (bad) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      var big = [o.tolls, o.interest, o.allow, o.othercosts].some(function (x) { return x > 1000000000; }) || (o.salary !== null && o.salary > 100000000);
      if (mode === "commute" && (o.oneway > 10000 || o.days > 366 || (o.just ? o.oneway : Math.min(o.oneway, 400)) * 2 * o.days + o.other > M.MAX_KM * 10)) big = true;
      if (mode === "total" && o.km > M.MAX_KM * 10) big = true;
      if (big) { out.innerHTML = "<p class='hint'>" + esc(t("mi_max")) + "</p>"; return; }
      var r = M.compute(o);
      var e = function (c) { return money(c / 100, "EUR"); };
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n); };
      var km = function (tn) { return fmt(tn / 10, tn % 10 ? 1 : 0) + " " + t("mi_km_unit"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var B = M.BANDS[veh], h = "";
      h += "<div class='big'><span>" + t("mi_big") + "</span><strong>" + e(r.allowance) + "</strong></div>";
      h += chart([{ l: t("mi_ch_scale"), v: r.base }, { l: t("mi_ch_elec"), v: r.increase }, { l: t("mi_ch_tolls"), v: r.tolls }, { l: t("mi_ch_interest"), v: r.interest }]);
      if (r.commute) {
        h += kv(esc(t("mi_commute_line", { km: fmt(r.commute.counted / 10, r.commute.counted % 10 ? 1 : 0), days: String(o.days) })), km(r.commute.km));
        if (o.other) h += kv(t("mi_other_line"), km(o.other));
      }
      h += kv(t("mi_dist"), km(r.distance));
      var lineKey = veh === "car" ? "mi_cv" + cls : (veh === "motorcycle" ? { "1-2": "mi_cvm12", "3-5": "mi_cvm35", "6": "mi_cvm6" }[cls] : "mi_moped");
      h += kv(t("mi_line"), esc(t(lineKey)));
      var bandTxt = r.band === 0 ? t("mi_band1", { b: fmt(B[0], 0) }) : (r.band === 1 ? t("mi_band2", { a: fmt(B[0] + 1, 0), b: fmt(B[1], 0) }) : t("mi_band3", { a: fmt(B[1], 0) }));
      h += kv(t("mi_band"), esc(bandTxt));
      var dTxt = fmt(r.distance / 10, r.distance % 10 ? 1 : 0), formula = dTxt + " × " + fmt(r.rate / 1000, 3);
      if (r.fixed) formula = "(" + formula + ") + " + fmt(r.fixed, 0);
      h += kv(t("mi_formula"), formula);
      h += kv(t("mi_scale"), e(r.base));
      if (o.elec) h += kv(t("mi_elec"), "+ " + e(r.increase));
      if (r.tolls || r.interest) {
        h += kv(t("mi_allowance"), e(r.allowance));
        if (r.tolls) h += kv(t("mi_tolls_line"), "+ " + e(r.tolls));
        if (r.interest) h += kv(t("mi_interest_line"), "+ " + e(r.interest));
        h += kv("<b>" + t("mi_total") + "</b>", e(r.vehicle), "total");
      }
      if (r.perKm4 !== null) h += kv(t("mi_perkm"), new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(Math.floor((r.perKm4 + 5) / 10) / 1000));
      if (r.cmp) {
        var c = r.cmp;
        h += "<h3>" + t("mi_cmp_h") + "</h3>";
        h += kv(esc(t("mi_ded10", { x: e0(o.salary) })), e(c.ded));
        h += kv(t("mi_real"), e(c.real));
        if (o.othercosts) h += kv(t("mi_other_costs_line"), e(o.othercosts));
        if (o.allow) h += kv(t("mi_allow_line"), "− " + e(o.allow));
        h += "<p class='small'><b>" + esc(c.diff === 0 ? t("mi_tie") : t(c.better === "actual_costs" ? "mi_win_real" : "mi_win_10", { x: e(c.diff) })) + "</b></p>";
        if (c.net > 0) h += "<p class='small'>" + esc(c.breakeven === null ? t("mi_breakeven_all") : t("mi_breakeven", { x: e0(c.breakeven) })) + "</p>";
      }
      var notes = [];
      if (r.commute && r.commute.capped) notes.push(t("mi_note_cap", { a: fmt(r.commute.km / 10, r.commute.km % 10 ? 1 : 0), b: fmt(r.commute.full / 10, r.commute.full % 10 ? 1 : 0) }));
      if (r.commute) notes.push(t("mi_note_days"));
      if (o.elec) notes.push(t("mi_note_elec"));
      if (veh === "car") notes.push(t("mi_note_owner"));
      notes.push(t("mi_note_cover"));
      if (r.cmp && r.cmp.better === "actual_costs") notes.push(t("mi_note_allow"));
      notes.push(t("mi_note_scale"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French car malus (malus écologique CO2 and malus au poids, 2026)
  // Same rules as the malusfr engine of the CalcPronto AI tools (CIBS art. L421-58 to L421-88). Whole euros; masses in
  // hundredths of a kg (the 15 % limit of the plug-in hybrid abatement can leave a fraction, but only under 1 500 kg).
  var Malus = {
    CO2: [50, 75, 100, 125, 150, 170, 190, 210, 230, 240, 260, 280, 310, 330, 360, 400, 450, 540, 650, 740, 818, 898, 983, 1074, 1172, 1276, 1386, 1504, 1629, 1761, 1901, 2049, 2205, 2370, 2544, 2726, 2918, 3119, 3331, 3552, 3784, 4026, 4279, 4543, 4818, 5105, 5404, 5715, 6126, 6537, 7248, 7959, 8770, 9681, 10692, 11803, 13014, 14325, 15736, 17247, 18858, 20569, 22380, 24291, 26302, 28413, 30624, 32935, 35346, 37857, 40468, 43179, 45990, 48901, 51912, 55023, 58134, 61245, 64356, 67467, 70578, 73689, 76800, 79911],   // 108 to 191 g/km
    CO2_FIRST: 108, CO2_LAST: 191, CO2_MAX: 80000,
    CV: { 3: 500, 4: 2000, 5: 4750, 6: 7500, 7: 10250, 8: 15250, 9: 21250, 10: 29000, 11: 36000, 12: 44000, 13: 52750, 14: 62500 }, CV_FIRST: 3, CV_LAST: 14, CV_MAX: 80000,
    BR: [[1500, 1699, 10], [1700, 1799, 15], [1800, 1899, 20], [1900, 1999, 25], [2000, null, 30]],
    CAP: 80000, TH: 1500,
    co2: function (g) { var M = Malus; return g < M.CO2_FIRST ? 0 : (g > M.CO2_LAST ? M.CO2_MAX : M.CO2[g - M.CO2_FIRST]); },
    cv: function (c) { var M = Malus; return c < M.CV_FIRST ? 0 : (c > M.CV_LAST ? M.CV_MAX : M.CV[c]); },
    // brackets reached by a taxable mass in hundredths of a kg (a whole number of kg from 1 500 kg)
    brackets: function (h) {
      var out = [];
      if (h < Malus.TH * 100) return out;
      var m = Math.floor(h / 100);
      Malus.BR.forEach(function (b) {
        if (m < b[0]) return;
        var kg = (b[1] === null ? m : Math.min(m, b[1])) - b[0] + 1;
        out.push({ from: b[0], to: b[1], kg: kg, rate: b[2], amount: kg * b[2] });
      });
      return out;
    },
    mass: function (h) { return Malus.brackets(h).reduce(function (a, b) { return a + b.amount; }, 0); },
    // mass abatement in hundredths of a kg
    abat: function (energy, m, range) {
      if (energy === "hybrid") return 10000;
      if (energy === "plug_in_hybrid" && range) return Math.min(20000, m * 15);
      return 0;
    },
    taxes: function (method, value, hasMass, h) {
      var M = Malus, c = method === "wltp" ? M.co2(value) : M.cv(value), b = hasMass ? M.mass(h) : 0;
      var mc = Math.min(b, Math.max(0, M.CAP - c));
      return { co2: c, before: b, mass: mc, total: c + mc };
    },
    // o: {method 'wltp'|'cv', value (g/km or CV), mass (kg or null), energy, range, children, seats, disabled}
    compute: function (o) {
      var M = Malus, hasMass = o.mass !== null;
      var exempt = o.energy === "electric" ? "electric" : (o.disabled ? "disability" : null);
      var abat = !hasMass || exempt ? 0 : M.abat(o.energy, o.mass, o.range);
      var h = hasMass ? o.mass * 100 - abat : null;
      var t = exempt ? { co2: 0, before: 0, mass: 0, total: 0 } : M.taxes(o.method, o.value, hasMass, h);
      var r = { exempt: exempt, co2: t.co2, abat: abat, taxable: h, brackets: !hasMass || exempt ? [] : M.brackets(h),
                before: t.before, mass: t.mass, cap: t.mass < t.before, total: t.total,
                next: o.method === "wltp" && !exempt && o.value <= M.CO2_LAST ? M.co2(o.value + 1) - M.co2(o.value) : null };
      if (o.children >= 3 && !exempt && t.total > 0 && o.seats) {
        var red = Math.max(o.value - (o.method === "wltp" ? 20 : 1) * o.children, 0), fam = 20000 * o.children;
        var lowH = hasMass ? Math.max(o.mass * 100 - Math.max(abat, fam), 0) : null;
        var highH = hasMass ? Math.max(o.mass * 100 - abat - fam, 0) : null;
        var low = M.taxes(o.method, red, hasMass, lowH), high = M.taxes(o.method, red, hasMass, highH);
        var unsure = hasMass && abat > 0 && high.total !== low.total;
        r.fam = { reduced: red, massH: lowH, co2After: low.co2, massAfter: low.mass, after: low.total, refund: t.total - low.total,
                  refundCo2: t.co2 - low.co2, refundMass: t.mass - low.mass, max: unsure ? t.total - high.total : null };
      } else if (o.children >= 3) r.fam = null;
      return r;
    },
    toggle: function () {
      var cvm = $("#ma-method").value === "cv";
      $("#ma-co2-box").hidden = cvm;
      $("#ma-cv-box").hidden = !cvm;
      $("#ma-range-box").hidden = $("#ma-energy").value !== "plug_in_hybrid";
    },
    whole: function (id, empty) {
      var el = document.getElementById(id), s = el ? String(el.value).trim() : "";
      if (s === "") return empty;
      var v = num(s);
      return isFinite(v) && v >= 0 && v === Math.floor(v) ? v : NaN;
    },
    render: function () {
      var M = Malus, out = $("#result");
      M.toggle();
      var method = $("#ma-method").value, energy = $("#ma-energy").value;
      var value = M.whole(method === "wltp" ? "ma-co2" : "ma-cv", NaN);
      if (energy === "electric" && method === "wltp" && $("#ma-co2").value.trim() === "") value = 0;
      var o = { method: method, value: value, mass: M.whole("ma-mass", null), energy: energy, range: $("#ma-range").checked,
                children: M.whole("ma-children", 0), seats: $("#ma-seats").checked, disabled: $("#ma-disabled").checked };
      if (isNaN(o.value) || (o.mass !== null && isNaN(o.mass)) || isNaN(o.children)) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (o.value > (method === "wltp" ? 1000 : 100) || (o.mass !== null && (o.mass < 1 || o.mass > 10000)) || o.children > 20) {
        out.innerHTML = "<p class='hint'>" + esc(t("ma_max")) + "</p>"; return;
      }
      var r = M.compute(o);
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n); };
      var kg = function (hh) { return fmt(hh / 100, hh % 100 ? 2 : 0) + " kg"; };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("ma_big") + "</span><strong>" + e0(r.total) + "</strong></div>";
      h += chart([{ l: t("ma_ch_co2"), v: r.co2 }, { l: t("ma_ch_mass"), v: r.mass }]);
      if (r.exempt) h += "<p><b>" + esc(t(r.exempt === "electric" ? "ma_exempt_electric" : "ma_exempt_disability")) + "</b></p>";
      else {
        h += kv(esc(t(method === "wltp" ? "ma_co2_line" : "ma_cv_line", { v: fmt(o.value, 0) })), e0(r.co2));
        if (r.next) h += kv(t("ma_next"), "+ " + e0(r.next));   // hidden under 107 g/km and above 191 g/km
        if (o.mass !== null) {
          h += kv(t("ma_mass_line"), kg(o.mass * 100));
          if (r.abat) { h += kv(t("ma_abat_line"), "− " + kg(r.abat)); h += kv(t("ma_taxable"), kg(r.taxable)); }
          r.brackets.forEach(function (b) {
            h += kv(esc(t(b.to === null ? "ma_bracket_open" : "ma_bracket", { a: fmt(b.from, 0), b: b.to === null ? "" : fmt(b.to, 0), kg: fmt(b.kg, 0), r: e0(b.rate) })), e0(b.amount));
          });
          h += kv(t("ma_mass_tax"), e0(r.before));
          if (r.cap) h += kv(t("ma_cap_line"), e0(r.mass));
          h += kv("<b>" + t("ma_total") + "</b>", e0(r.total), "total");
        }
      }
      if (r.fam) {
        var f = r.fam;
        h += "<h3>" + t("ma_fam_h") + "</h3>";
        h += kv(esc(t(method === "wltp" ? "ma_fam_value" : "ma_fam_value_cv", { n: String(o.children) })), fmt(f.reduced, 0) + (method === "wltp" ? " g/km" : " CV"));
        if (o.mass !== null) h += kv(esc(t("ma_fam_mass", { n: String(o.children) })), kg(f.massH));
        h += kv(t("ma_fam_after"), e0(f.after));
        h += kv("<b>" + t("ma_fam_refund") + "</b>", e0(f.refund), "total");
        if (f.max !== null) h += "<p class='small'>" + esc(t("ma_fam_max", { x: e0(f.max) })) + "</p>";
      }
      var notes = [];
      if (r.exempt === "electric") notes.push(t("ma_note_electric"));
      if (r.exempt === "disability") notes.push(t("ma_note_disabled"));
      if (!r.exempt && o.mass === null) notes.push(t("ma_note_nomass"));
      if (!r.exempt && o.mass !== null && energy === "hybrid") notes.push(t("ma_note_hybrid"));
      if (!r.exempt && o.mass !== null && energy === "plug_in_hybrid") notes.push(t(o.range ? "ma_note_phev" : "ma_note_phev_short"));
      if (r.cap) notes.push(t("ma_note_cap", { a: e0(r.before), b: e0(r.mass) }));
      if (method === "cv") notes.push(t("ma_note_cv"));
      if (o.children >= 3 && !r.exempt && r.total > 0 && !o.seats) notes.push(t("ma_note_seats"));
      if (r.fam) notes.push(t("ma_note_fam"));
      notes.push(t("ma_note_date"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ French registration certificate cost (carte grise, tariffs in force on 1 December 2026)
  // Same rules as the cartegrisefr engine of the CalcPronto AI tools (CIBS art. L421-38 to L421-56, A421-26, L421-89 and
  // CGI art. 1724). Integers: the regional tax is counted in half-cents (tariff in cents × CV × 2 for the full tariff,
  // × 1 for a half tariff), then rounded to the nearest euro, 0.50 counted as 1. The malus of a new car is Malus.compute.
  var CarteGrise = {
    // region code: [tariff per CV in cents, Île-de-France Mobilités surcharge included; surcharge in cents; electric and
    // hydrogen vehicles: "full" (no regional decision), "half" or "zero"; name]
    R: {
      "auvergne-rhone-alpes": [4300, 0, "full", "Auvergne-Rhône-Alpes"],
      "bourgogne-franche-comte": [6000, 0, "full", "Bourgogne-Franche-Comté"],
      "bretagne": [6000, 0, "full", "Bretagne"],
      "centre-val-de-loire": [6000, 0, "full", "Centre-Val de Loire"],
      "corse": [5300, 0, "full", "Corse"],
      "grand-est": [6000, 0, "full", "Grand Est"],
      "hauts-de-france": [4300, 0, "half", "Hauts-de-France"],
      "ile-de-france": [6895, 1400, "full", "Île-de-France"],
      "normandie": [6000, 0, "full", "Normandie"],
      "nouvelle-aquitaine": [5800, 0, "full", "Nouvelle-Aquitaine"],
      "occitanie": [5950, 0, "full", "Occitanie"],
      "pays-de-la-loire": [5100, 0, "full", "Pays de la Loire"],
      "provence-alpes-cote-d-azur": [6000, 0, "full", "Provence-Alpes-Côte d'Azur"],
      "guadeloupe": [4100, 0, "full", "Guadeloupe"],
      "martinique": [5300, 0, "full", "Martinique"],
      "guyane": [4250, 0, "full", "Guyane"],
      "la-reunion": [6000, 0, "full", "La Réunion"],
      "mayotte": [3000, 0, "full", "Mayotte"]
    },
    FIXED: 11, FEE: 276, VAN: 34,
    // k: 2 = full tariff, 1 = half tariff, 0 = zero tariff (reductions do not add up, CIBS art. L421-45)
    factor: function (code, vehicle, condition, energy) {
      if (vehicle === "moped") return { k: 0, why: "moped" };
      if (vehicle === "motorcycle") return { k: 1, why: "motorcycle" };
      var ev = CarteGrise.R[code][2];
      if (energy === "electric" && ev === "zero") return { k: 0, why: "electric_zero" };
      if (energy === "electric" && ev === "half") return { k: 1, why: "electric_half" };
      if (condition === "used_10_years_or_more") return { k: 1, why: "ten_years" };
      return { k: 2, why: null };
    },
    // o: {region, cv, vehicle, condition, energy, co2 (g/km or null), mass (kg or null), range}
    compute: function (o) {
      var CG = CarteGrise, R = CG.R[o.region], f = CG.factor(o.region, o.vehicle, o.condition, o.energy);
      var h = R[0] * o.cv * f.k, y1 = Math.floor((h + 100) / 200), y2 = o.vehicle === "van" ? CG.VAN : 0;
      var malus = null, status = "not_applicable";
      if (o.vehicle === "car" && o.condition === "new") {
        if (o.energy === "electric") { malus = { co2: 0, mass: 0, total: 0 }; status = "exempt_electric"; }
        else if (o.co2 === null) status = "co2_missing";
        else {
          var m = Malus.compute({ method: "wltp", value: o.co2, mass: o.mass, energy: o.energy, range: o.range, children: 0, seats: true, disabled: false });
          malus = { co2: m.co2, mass: m.mass, total: m.total };
          status = o.mass === null ? "computed_without_mass" : "computed";
        }
      }
      var y3 = malus ? malus.total : 0, taxes = y1 + y2 + y3 + CG.FIXED;
      return { rateH: R[0] * f.k, fullH: R[0] * 2, surchargeH: R[1] * f.k * o.cv, exactH: h, k: f.k, why: f.why, y1: y1, y2: y2,
               y3: y3, malus: malus, status: status, taxes: taxes, total: taxes * 100 + CG.FEE };   // total in cents
    },
    toggle: function () {
      var v = $("#cr-vehicle").value, isNew = v === "car" && $("#cr-condition").value === "new";
      $("#cr-cv-box").hidden = v === "moped";
      $("#cr-malus-box").hidden = !isNew || $("#cr-energy").value === "electric";
      $("#cr-range-box").hidden = $("#cr-energy").value !== "plug_in_hybrid";
    },
    // an amount counted in half-cents, with 0, 2 or 3 decimals as needed
    half: function (h) {
      var d = h % 200 === 0 ? 0 : (h % 2 === 0 ? 2 : 3);
      return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: d, maximumFractionDigits: d }).format(h / 200);
    },
    render: function () {
      var CG = CarteGrise, out = $("#result");
      CG.toggle();
      var region = $("#cr-region").value, vehicle = $("#cr-vehicle").value, condition = $("#cr-condition").value, energy = $("#cr-energy").value;
      var cv = vehicle === "moped" ? 1 : Malus.whole("cr-cv", NaN);
      var isNew = vehicle === "car" && condition === "new" && energy !== "electric";
      var co2 = isNew ? Malus.whole("cr-co2", null) : null, mass = isNew ? Malus.whole("cr-mass", null) : null;
      if (isNaN(cv) || (co2 !== null && isNaN(co2)) || (mass !== null && isNaN(mass))) { out.innerHTML = "<p class='hint'>" + t("fill_fields") + "</p>"; return; }
      if (cv < 1 || cv > 200 || (co2 !== null && co2 > 1000) || (mass !== null && (mass < 1 || mass > 10000))) {
        out.innerHTML = "<p class='hint'>" + esc(t("cr_max")) + "</p>"; return;
      }
      var o = { region: region, cv: cv, vehicle: vehicle, condition: condition, energy: energy, co2: co2, mass: mass, range: $("#cr-range").checked };
      var r = CG.compute(o), R = CG.R[region];
      var e0 = function (n) { return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n); };
      var e2 = function (cents) { return money(cents / 100, "EUR"); };
      var kv = function (k, v, cls) { return "<div class='kv" + (cls ? " " + cls : "") + "'><span>" + k + "</span><b>" + v + "</b></div>"; };
      var h = "<div class='big'><span>" + t("cr_big") + "</span><strong>" + e2(r.total) + "</strong></div>";
      h += chart([{ l: t("cr_ch_regional"), v: r.y1 }, { l: t("cr_ch_malus"), v: r.y3 }, { l: t("cr_ch_other"), v: r.y2 + CG.FIXED + CG.FEE / 100 }]);
      h += kv(esc(t("cr_rate", { r: R[3] })), CG.half(r.fullH));
      if (R[1]) h += "<p class='small'>" + esc(t("cr_rate_idf", { a: CG.half((R[0] - R[1]) * 2), b: CG.half(R[1] * 2) })) + "</p>";
      if (r.why) h += kv(esc(t("cr_rate_applied", { why: t("cr_why_" + r.why) })), CG.half(r.rateH));
      if (r.exactH % 200) {
        h += kv(esc(t("cr_y1_exact", { cv: fmt(cv, 0), rate: CG.half(r.rateH) })), CG.half(r.exactH));
        h += kv(t("cr_y1"), e0(r.y1));
      } else h += kv(esc(t("cr_y1_plain")), e0(r.y1));
      if (r.y2) h += kv(t("cr_y2"), e0(r.y2));
      if (r.malus) {
        h += kv(t("cr_y3"), e0(r.y3));
        if (r.status === "computed" || r.status === "computed_without_mass") {
          h += kv(esc(t("cr_y3_co2", { v: fmt(co2, 0) })), e0(r.malus.co2));
          if (mass !== null) h += kv(t("cr_y3_mass"), e0(r.malus.mass));
        }
      }
      h += kv(t("cr_y4"), e0(CG.FIXED));
      h += kv(t("cr_y5"), e2(CG.FEE));
      h += kv("<b>" + t("cr_total") + "</b>", e2(r.total), "total");
      var notes = [];
      if (r.exactH % 200) notes.push(t("cr_note_round", { a: CG.half(r.exactH) }));
      if (R[1]) notes.push(t("cr_note_idf"));
      if (r.why === "ten_years") notes.push(t("cr_note_ten"));
      if (r.why === "electric_half") notes.push(t("cr_note_ev_half"));
      if (r.why === "motorcycle") notes.push(t("cr_note_moto"));
      if (r.why === "moped") notes.push(t("cr_note_moped"));
      if (energy === "electric" && (vehicle === "car" || vehicle === "van") && R[2] === "full") notes.push(t("cr_note_ev_full"));
      if (energy === "hybrid" || energy === "plug_in_hybrid") notes.push(t("cr_note_hybrid"));
      if (vehicle === "van") notes.push(t("cr_note_van"));
      if (r.status === "co2_missing") notes.push(t("cr_note_new_nomalus"));
      if (r.status === "exempt_electric") notes.push(t("cr_note_new_ev"));
      if (r.status === "computed_without_mass") notes.push(t("cr_note_nomass"));
      if (r.status === "computed" || r.status === "computed_without_mass") notes.push(t("cr_note_new"));
      if (vehicle === "car" && condition !== "new") notes.push(t("cr_note_used"));
      notes.push(t("cr_note_fees"));
      notes.forEach(function (n) { h += "<p class='small'>" + esc(n) + "</p>"; });
      out.innerHTML = h;
    }
  };

  function init() {
    var page = CP.page;
    copyButtons();
    if (page === "loan") {
      if (CP.prefillLoan) { $("#loan-amount").value = CP.prefillLoan.amount; $("#loan-years").value = CP.prefillLoan.years; $("#loan-ins").value = CP.prefillLoan.ins; }
      bind(["loan-amount", "loan-rate", "loan-years", "loan-ins", "loan-fees", "currency"], Loan.render); Loan.render();
    }
    if (page === "capacity") {
      if (CP.prefillCapIncome) $("#cap-income").value = CP.prefillCapIncome;
      bind(["cap-income", "cap-debts", "cap-rate", "cap-years", "cap-ratio", "cap-ins", "cap-down", "currency"], Capacity.render); Capacity.render(); }
    if (page === "vat") {
      $("#vat-country").addEventListener("change", function () { VAT.fillRates(); VAT.render(); });
      $("#vat-rate").addEventListener("change", function () { VAT.toggleCustom(); VAT.render(); });
      bind(["vat-amount", "vat-mode", "vat-custom", "currency"], VAT.render);
      VAT.fillRates(); VAT.render();
    }
    if (page === "schengen") {
      var c = $("#sch-control"); if (!c.value) c.value = isoOf(todayNum());
      (CP.exampleStays || [null]).forEach(function (s) { Schengen.addRow(s && s[0], s && s[1]); });
      $("#add-stay").addEventListener("click", function () { Schengen.addRow(); });
      bind(["sch-control", "sch-entry"], Schengen.render);
      Schengen.render();
    }
    if (page === "bizdays") {
      var s = $("#bd-start"), e = $("#bd-end"), tn = todayNum();
      if (!s.value) s.value = isoOf(tn);
      if (!e.value) e.value = isoOf(tn + 30);
      bind(["bd-country", "bd-region", "bd-mode", "bd-start", "bd-end", "bd-n", "bd-inc-start", "bd-inc-end", "bd-saturday"], BizDays.render);
      BizDays.render();
    }
    if (page === "salary") {
      if (CP.prefill) $("#sal-amount").value = CP.prefill;
      $("#sal-dir").addEventListener("change", function () { Salary.toggle(); Salary.render(); });
      bind(["sal-amount", "sal-nt", "sal-period", "sal-status", "sal-am", "sal-time", "sal-pas"], Salary.render);
      Salary.toggle(); Salary.render();
    }
    if (page === "notary") {
      bind(["nf-price", "nf-dept", "nf-type", "nf-ftb", "nf-extra"], Notary.render);
      Notary.render();
    }
    if (page === "micro") {
      var pf = CP.prefillMicro;
      if (pf) { $("#me-amount").value = pf.amount; $("#me-activity").value = pf.activity; $("#me-trade").value = pf.trade; }
      bind(["me-activity", "me-trade", "me-amount", "me-period", "me-acre", "me-flat", "me-chamber", "me-zone"], Micro.render);
      Micro.render();
    }
    if (page === "ptz") {
      var pz = CP.prefillPtz;
      if (pz) { $("#pz-zone").value = pz.zone; $("#pz-persons").value = pz.persons; $("#pz-rfr").value = pz.rfr; $("#pz-cost").value = pz.cost; $("#pz-type").value = pz.type; }
      bind(["pz-zone", "pz-persons", "pz-rfr", "pz-type", "pz-cost", "pz-works"], Ptz.render);
      Ptz.render();
    }
    if (page === "severance") {
      var sv = CP.prefillSeverance;
      if (sv) { $("#sv-salary").value = sv.salary; $("#sv-years").value = sv.years; $("#sv-months").value = sv.months; }
      bind(["sv-type", "sv-salary", "sv-salary3", "sv-years", "sv-months", "sv-paid", "sv-conv", "sv-prev", "sv-pension"], Severance.render);
      Severance.render();
    }
    if (page === "salaryde") {
      var bn = CP.prefillBn;
      if (bn) { $("#bn-gross").value = bn.gross; $("#bn-period").value = bn.period; $("#bn-class").value = bn.cls; $("#bn-state").value = bn.state; $("#bn-children").value = bn.children; $("#bn-church").checked = !!bn.church; }
      bind(["bn-gross", "bn-period", "bn-class", "bn-state", "bn-children", "bn-church", "bn-age23", "bn-extra", "bn-zkf", "bn-under25"], SalaryDE.render);
      SalaryDE.render();
    }
    if (page === "salaryuk") {
      var uk = CP.prefillUk;
      if (uk) { $("#uk-gross").value = uk.gross; $("#uk-period").value = uk.period; $("#uk-region").value = uk.region; }
      bind(["uk-gross", "uk-period", "uk-region", "uk-plan_1", "uk-plan_2", "uk-plan_4", "uk-plan_5", "uk-postgraduate", "uk-pension", "uk-method", "uk-spa"], SalaryUK.render);
      SalaryUK.render();
    }
    if (page === "salaryes") {
      var sn = CP.prefillSn;
      if (sn) { $("#sn-gross").value = sn.gross; $("#sn-period").value = sn.period; $("#sn-payments").value = sn.payments; }
      bind(["sn-gross", "sn-period", "sn-payments", "sn-contract", "sn-situation", "sn-children", "sn-under3", "sn-whole", "sn-age"], SalaryES.render);
      SalaryES.render();
    }
    if (page === "salarych") {
      var sw = CP.prefillCh;
      if (sw) { $("#sw-gross").value = sw.gross; $("#sw-period").value = sw.period; $("#sw-payments").value = sw.payments; $("#sw-age").value = sw.age; $("#sw-nbu").value = sw.nbu; $("#sw-bvg").value = sw.bvg; }
      bind(["sw-gross", "sw-period", "sw-payments", "sw-age", "sw-nbu", "sw-bvg"], SalaryCH.render);
      SalaryCH.render();
    }
    if (page === "qstge") {
      var qg = CP.prefillQg;
      if (qg) { $("#qg-gross").value = qg.gross; $("#qg-payments").value = qg.payments; $("#qg-sit").value = qg.sit; $("#qg-kids").value = qg.kids; $("#qg-year").value = qg.year; }
      bind(["qg-gross", "qg-payments", "qg-sit", "qg-kids", "qg-year", "qg-age", "qg-fa", "qg-nbu", "qg-bvg"], QstGE.render);
      QstGE.render();
    }
    if (page === "salarylu") {
      var sl = CP.prefillLu;
      if (sl) { $("#lu-gross").value = sl.gross; $("#lu-class").value = sl.cls; $("#lu-deduction").value = sl.deduction; }
      bind(["lu-gross", "lu-class", "lu-deduction"], SalaryLU.render);
      SalaryLU.render();
    }
    if (page === "salarypt") {
      var sp2 = CP.prefillSpt;
      if (sp2) { $("#spt-gross").value = sp2.gross; $("#spt-sit").value = sp2.sit; $("#spt-deps").value = sp2.deps; $("#spt-jovem").value = sp2.jovem; }
      bind(["spt-gross", "spt-sit", "spt-deps", "spt-jovem"], SalaryPT.render);
      SalaryPT.render();
    }
    if (page === "salaryie") {
      var si2 = CP.prefillSie;
      if (si2) { $("#sie-gross").value = si2.gross; $("#sie-status").value = si2.status; $("#sie-age").value = si2.age; $("#sie-pension").value = si2.pension; }
      bind(["sie-gross", "sie-status", "sie-age", "sie-pension", "sie-card", "sie-rent"], SalaryIE.render);
      SalaryIE.render();
    }
    if (page === "salarynl") {
      var sl = CP.prefillNl;
      if (sl) { $("#nl-gross").value = sl.gross; $("#nl-holiday").value = sl.holiday; $("#nl-pension").value = sl.pension; $("#nl-expat").value = sl.expat; $("#nl-age").value = sl.age; }
      bind(["nl-yr", "nl-gross", "nl-holiday", "nl-pension", "nl-expat", "nl-old", "nl-age", "nl-credit"], SalaryNL.render);
      SalaryNL.render();
    }
    if (page === "salarybe") {
      var sb = CP.prefillBe;
      if (sb) { $("#be-gross").value = sb.gross; $("#be-worker").value = sb.worker; $("#be-situation").value = sb.situation; $("#be-children").value = sb.children; }
      bind(["be-gross", "be-worker", "be-situation", "be-children", "be-disabled", "be-parent"], SalaryBE.render);
      SalaryBE.render();
    }
    if (page === "salaryit") {
      var si = CP.prefillSi;
      if (si) { $("#si-gross").value = si.gross; $("#si-payments").value = si.payments; $("#si-region").value = si.region; }
      bind(["si-gross", "si-payments", "si-region", "si-com", "si-exempt", "si-after95"], SalaryIT.render);
      SalaryIT.render();
    }
    if (page === "conges") {
      var cg = CP.prefillConges;
      if (cg) { $("#cg-salary").value = cg.salary; $("#cg-worked").value = cg.worked; $("#cg-sick").value = cg.sick; $("#cg-at").value = cg.at; $("#cg-leave").value = cg.leave; $("#cg-unit").value = cg.unit; }
      bind(["cg-salary", "cg-worked", "cg-sick", "cg-at", "cg-leave", "cg-unit", "cg-month", "cg-ref"], Conges.render);
      Conges.render();
    }
    if (page === "ij") {
      var ijp = CP.prefillIJ;
      if (ijp) Object.keys(ijp).forEach(function (k) { var el = document.getElementById("ij-" + k); if (el) el.value = ijp[k]; });
      bind(["ij-type", "ij-salary", "ij-start", "ij-days", "ij-wait", "ij-seniority", "ij-children", "ij-births", "ij-months"], IJ.render);
      IJ.render();
    }
    if (page === "homeservices") {
      var hsp = CP.prefillHomeServices;
      if (hsp) Object.keys(hsp).forEach(function (k) {
        var el = document.getElementById("hs-" + k);
        if (el) { if (el.type === "checkbox") el.checked = !!hsp[k]; else el.value = hsp[k]; }
      });
      bind(["hs-year", "hs-home", "hs-garden", "hs-diy", "hs-it", "hs-aids", "hs-children", "hs-alt", "hs-over65", "hs-asc", "hs-first", "hs-dis",
            "hs-cc1", "hs-ca1", "hs-cl1", "hs-cc2", "hs-ca2", "hs-cl2", "hs-cc3", "hs-ca3", "hs-cl3"], HomeServices.render);
      HomeServices.render();
    }
    if (page === "encadrement") {
      var elp = CP.prefillEncadrement;
      if (elp) Object.keys(elp).forEach(function (k) { var el = document.getElementById("el-" + k); if (el) el.value = elp[k]; });
      bind(["el-quartier", "el-rooms", "el-era", "el-type", "el-surface", "el-grid", "el-rent", "el-supp", "el-dpe", "el-defect"], Encadrement.render);
      Encadrement.render();
    }
    if (page === "encadrementbdx") {
      var ebp = CP.prefillEncadrementBdx;
      if (ebp) Object.keys(ebp).forEach(function (k) { var el = document.getElementById("eb-" + k); if (el) el.value = ebp[k]; });
      bind(["eb-zone", "eb-housing", "eb-rooms", "eb-era", "eb-type", "eb-surface", "eb-grid", "eb-rent", "eb-supp", "eb-dpe", "eb-defect"], EncadrementBdx.render);
      EncadrementBdx.render();
    }
    if (page === "encadrementlyon") {
      var eyp = CP.prefillEncadrementLyon;
      if (eyp) Object.keys(eyp).forEach(function (k) { var el = document.getElementById("ey-" + k); if (el) el.value = eyp[k]; });
      bind(["ey-zone", "ey-rooms", "ey-era", "ey-type", "ey-surface", "ey-grid", "ey-rent", "ey-supp", "ey-dpe", "ey-defect"], EncadrementLyon.render);
      EncadrementLyon.render();
    }
    if (page === "encadrementmtp") {
      var emp = CP.prefillEncadrementMtp;
      if (emp) Object.keys(emp).forEach(function (k) { var el = document.getElementById("em-" + k); if (el) el.value = emp[k]; });
      bind(["em-zone", "em-rooms", "em-era", "em-type", "em-surface", "em-grid", "em-rent", "em-supp", "em-dpe", "em-defect"], EncadrementMtp.render);
      EncadrementMtp.render();
    }
    if (page === "encadrementlille") {
      var eip = CP.prefillEncadrementLille;
      if (eip) Object.keys(eip).forEach(function (k) { var el = document.getElementById("ei-" + k); if (el) el.value = eip[k]; });
      bind(["ei-zone", "ei-rooms", "ei-era", "ei-type", "ei-surface", "ei-grid", "ei-rent", "ei-supp", "ei-dpe", "ei-defect"], EncadrementLille.render);
      EncadrementLille.render();
    }
    if (page === "irl") {
      var rvp = CP.prefillIrl;
      if (rvp) Object.keys(rvp).forEach(function (k) { var el = document.getElementById("rv-" + k); if (el) el.value = rvp[k]; });
      bind(["rv-rent", "rv-period", "rv-region", "rv-lease", "rv-dpe", "rv-since"], Irl.render);
      Irl.render();
    }
    if (page === "latepay") {
      var lpp = CP.prefillLatePay;
      if (lpp) Object.keys(lpp).forEach(function (k) { var el = document.getElementById("lp-" + k); if (el) el.value = lpp[k]; });
      bind(["lp-amount", "lp-due", "lp-paid", "lp-debtor", "lp-rate"], LatePay.render);
      LatePay.render();
    }
    if (page === "marge") {
      var mgp = CP.prefillMarge;
      if (mgp) Object.keys(mgp).forEach(function (k) { var el = document.getElementById("mg-" + k); if (el) { if (el.type === "checkbox") el.checked = !!mgp[k]; else el.value = mgp[k]; } });
      bind(["mg-mode", "mg-cost", "mg-price", "mg-basis", "mg-markup", "mg-mrate", "mg-coef", "mg-coefbasis", "mg-costs", "mg-vat", "mg-qty", "mg-food"], Marge.render);
      Marge.render();
    }
    if (page === "ifi") {
      var ifp = CP.prefillIfi;
      if (ifp) Object.keys(ifp).forEach(function (k) { var el = document.getElementById("if-" + k); if (el) { if (el.type === "checkbox") el.checked = !!ifp[k]; else el.value = ifp[k]; } });
      bind(["if-mode", "if-mr", "if-re", "if-mrd", "if-od", "if-net", "if-self", "if-don", "if-income", "if-taxes"], Ifi.render);
      Ifi.render();
    }
    if (page === "pvmob") {
      var vmp = CP.prefillPvMob;
      if (vmp) Object.keys(vmp).forEach(function (k) { var el = document.getElementById("vm-" + k); if (el) { if (el.type === "checkbox") el.checked = !!vmp[k]; else el.value = vmp[k]; } });
      bind(["vm-account", "vm-pea5", "vm-mode", "vm-sale", "vm-buy", "vm-fees", "vm-gain", "vm-ylosses", "vm-closses", "vm-before2018", "vm-income", "vm-sit", "vm-children"], PvMob.render);
      PvMob.render();
    }
    if (page === "crypto") {
      var cyp = CP.prefillCrypto;
      if (cyp) Object.keys(cyp).forEach(function (k) { var el = document.getElementById("cy-" + k); if (el) el.value = cyp[k]; });
      bind(["cy-acq", "cy-n", "cy-p1", "cy-v1", "cy-f1", "cy-b2", "cy-p2", "cy-v2", "cy-f2", "cy-b3", "cy-p3", "cy-v3", "cy-f3", "cy-income", "cy-sit", "cy-children"], Crypto.render);
      Crypto.render();
    }
    if (page === "rachatav") {
      var avp = CP.prefillRachatAv;
      if (avp) Object.keys(avp).forEach(function (k) { var el = document.getElementById("av-" + k); if (el) el.value = avp[k]; });
      bind(["av-amount", "av-value", "av-prem", "av-period", "av-age", "av-sit", "av-used", "av-support", "av-all", "av-allb", "av-income", "av-children"], RachatAv.render);
      RachatAv.render();
    }
    if (page === "seuil") {
      var srp = CP.prefillSeuil;
      if (srp) Object.keys(srp).forEach(function (k) { var el = document.getElementById("sr-" + k); if (el) el.value = srp[k]; });
      bind(["sr-mode", "sr-period", "sr-fixed", "sr-ca", "sr-cv", "sr-rate", "sr-price", "sr-basis", "sr-vat", "sr-cvu", "sr-qty", "sr-target", "sr-days", "sr-start"], Seuil.render);
      Seuil.render();
    }
    if (page === "trajet") {
      var tcp = CP.prefillTrajet;
      if (tcp) Object.keys(tcp).forEach(function (k) { var el = document.getElementById("tc-" + k); if (el) el.value = tcp[k]; });
      bind(["tc-energy", "tc-dist", "tc-rt", "tc-cons", "tc-price", "tc-tolls", "tc-parking", "tc-occ", "tc-cv", "tc-asked"], Trajet.render);
      Trajet.render();
    }
    if (page === "bonusve") {
      var bvp = CP.prefillBonusVE;
      if (bvp) Object.keys(bvp).forEach(function (k) { var el = document.getElementById("bv-" + k); if (el) el.value = bvp[k]; });
      else if (new Date() >= new Date(2027, 0, 1)) $("#bv-date").value = "2027";
      bind(["bv-rfr", "bv-parts", "bv-price", "bv-mass", "bv-eco", "bv-eea", "bv-km", "bv-date", "bv-value"], BonusVE.render);
      BonusVE.render();
    }
    if (page === "childsupport") {
      var pap = CP.prefillChildSupport;
      if (pap) Object.keys(pap).forEach(function (k) { var el = document.getElementById("pa-" + k); if (el) el.value = pap[k]; });
      bind(["pa-income", "pa-children", "pa-custody"], ChildSupport.render);
      ChildSupport.render();
    }
    if (page === "allocfam") {
      var afp = CP.prefillAllocFam;
      if (afp) Object.keys(afp).forEach(function (k) { var el = document.getElementById("af-" + k); if (el) el.value = afp[k]; });
      bind(["af-income", "af-children", "af-older", "af-aged20"], AllocFam.render);
      AllocFam.render();
    }
    if (page === "despido") {
      var dpp = CP.prefillDp;
      if (dpp) Object.keys(dpp).forEach(function (k) { var el = document.getElementById("dp-" + k); if (el) el.value = dpp[k]; });
      bind(["dp-start", "dp-end", "dp-salary", "dp-period", "dp-type"], Despido.render);
      Despido.render();
    }
    if (page === "tfr") {
      var tfp = CP.prefillTf;
      if (tfp) Object.keys(tfp).forEach(function (k) {
        var el = document.getElementById("tf-" + k);
        if (el) { if (el.type === "checkbox") el.checked = !!tfp[k]; else el.value = tfp[k]; }
      });
      bind(["tf-salary", "tf-years", "tf-months", "tf-gross", "tf-reval", "tf-appr"], Tfr.render);
      Tfr.render();
    }
    if (page === "salaryca") {
      var cap = CP.prefillCa;
      if (cap) Object.keys(cap).forEach(function (k) { var el = document.getElementById("ca-" + k); if (el) el.value = cap[k]; });
      if (SalaryCA.ok) { bind(["ca-prov", "ca-salary"], SalaryCA.render); SalaryCA.render(); }
      else $("#result").innerHTML = "<p class='hint'>" + esc(t("ca_err_browser")) + "</p>";
    }
    if (page === "ahv") {
      var ahp = CP.prefillAh;
      if (ahp) Object.keys(ahp).forEach(function (k) { var el = document.getElementById("ah-" + k); if (el) el.value = ahp[k]; });
      bind(["ah-income", "ah-year", "ah-activity", "ah-age", "ah-salary", "ah-back", "ah-fee", "ah-cap", "ah-rate"], Ahv.render);
      Ahv.render();
    }
    if (page === "regbe") {
      var rbp = CP.prefillRb;
      if (rbp) Object.keys(rbp).forEach(function (k) { var el = document.getElementById("rb-" + k); if (el) el.value = rbp[k]; });
      bind(["rb-price", "rb-region", "rb-type", "rb-own", "rb-core", "rb-mon", "rb-energy"], RegBE.render);
      RegBE.render();
    }
    if (page === "succbe") {
      var sbp = CP.prefillSb;
      if (sbp) Object.keys(sbp).forEach(function (k) { var el = document.getElementById("sb-" + k); if (el) el.value = sbp[k]; });
      bind(["sb-transfer", "sb-region", "sb-rel", "sb-amount", "sb-age", "sb-home", "sb-imm", "sb-group", "sb-kids", "sb-kind", "sb-prior"], SuccBE.render);
      SuccBE.render();
    }
    if (page === "casait") {
      var cip = CP.prefillCi;
      if (cip) Object.keys(cip).forEach(function (k) { var el = document.getElementById("ci-" + k); if (el) el.value = cip[k]; });
      bind(["ci-price", "ci-seller", "ci-prima", "ci-cat", "ci-rendita", "ci-loan"], CasaIt.render);
      CasaIt.render();
    }
    if (page === "portage") {
      var pgp = CP.prefillPg;
      if (pgp) Object.keys(pgp).forEach(function (k) { var el = document.getElementById("pg-" + k); if (el) el.value = pgp[k]; });
      $("#pg-mode").addEventListener("change", Portage.toggle);
      Portage.toggle();
      bind(["pg-mode", "pg-tjm", "pg-days", "pg-ca", "pg-fee", "pg-exp", "pg-contract", "pg-status", "pg-hc", "pg-at", "pg-vm", "pg-mut-er",
            "pg-mut-ee", "pg-pas", "pg-am"], Portage.render);
      Portage.render();
    }
    if (page === "retraite") {
      var xrp = CP.prefillXr;
      if (xrp) Object.keys(xrp).forEach(function (k) { var el = document.getElementById("xr-" + k); if (el) el.value = xrp[k]; });
      bind(["xr-type", "xr-salary", "xr-salary3", "xr-years", "xr-months", "xr-paid", "xr-conv", "xr-prev"], Retraite.render);
      Retraite.render();
    }
    if (page === "achatlu") {
      var bkp = CP.prefillBk;
      if (bkp) Object.keys(bkp).forEach(function (k) { var el = document.getElementById("bk-" + k); if (el) el.value = bkp[k]; });
      bind(["bk-price", "bk-use", "bk-buyers", "bk-share", "bk-used1", "bk-used2"], AchatLu.render);
      AchatLu.render();
    }
    if (page === "imtpt") {
      var imp = CP.prefillIm;
      if (imp) Object.keys(imp).forEach(function (k) { var el = document.getElementById("im-" + k); if (el) el.value = imp[k]; });
      bind(["im-price", "im-use", "im-region", "im-res", "im-young", "im-vpt", "im-loan"], ImtPt.render);
      ImtPt.render();
    }
    if (page === "itpes") {
      var ipp = CP.prefillIp;
      if (ipp) Object.keys(ipp).forEach(function (k) { var el = document.getElementById("ip-" + k); if (el) el.value = ipp[k]; });
      bind(["ip-price", "ip-region", "ip-ref", "ip-case"], Itp.render);
      Itp.render();
    }
    if (page === "ivaajd") {
      var nvp = CP.prefillNv;
      if (nvp) Object.keys(nvp).forEach(function (k) { var el = document.getElementById("nv-" + k); if (!el) return; if (el.type === "checkbox") el.checked = !!nvp[k]; else el.value = nvp[k]; });
      bind(["nv-price", "nv-region", "nv-ref", "nv-hab", "nv-noh"], NewHome.render);
      NewHome.render();
    }
    if (page === "isoc") {
      var isp = CP.prefillIs;
      if (isp) Object.keys(isp).forEach(function (k) { var el = document.getElementById("is-" + k); if (el) el.value = isp[k]; });
      bind(["is-profit", "is-turnover", "is-months", "is-days", "is-cap", "is-dist", "is-own", "is-dt", "is-sit", "is-children", "is-other"], Isoc.render);
      Isoc.render();
    }
    if (page === "tam") {
      var tap = CP.prefillTa;
      if (tap) Object.keys(tap).forEach(function (k) { var el = document.getElementById("ta-" + k); if (el) el.value = tap[k]; });
      bind(["ta-year", "ta-region", "ta-use", "ta-surface", "ta-existing", "ta-pool", "ta-spaces", "ta-pvalue", "ta-rc", "ta-rd", "ta-rr"], Tam.render);
      Tam.render();
    }
    if (page === "sdlt") {
      var sdp = CP.prefillSd;
      if (sdp) Object.keys(sdp).forEach(function (k) { var el = document.getElementById("sd-" + k); if (el) el.value = sdp[k]; });
      bind(["sd-price", "sd-buyer", "sd-res", "sd-type"], Sdlt.render);
      Sdlt.render();
    }
    if (page === "achatie") {
      bind(["sx-price", "sx-vat", "sx-buyer", "sx-income", "sx-mortgage", "sx-tax", "sx-type"], AchatIE.render);
      AchatIE.render();
    }
    if (page === "achatca") {
      bind(["hc-price", "hc-prov", "hc-city", "hc-year", "hc-ftb", "hc-new", "hc-down"], AchatCA.render);
      AchatCA.render();
    }
    if (page === "abfindung") {
      bind(["fu-amount", "fu-income", "fu-filing", "fu-church", "fu-monthly", "fu-years", "fu-months"], Abfindung.render);
      Abfindung.render();
    }
    if (page === "abfertigung") {
      bind(["ab-start", "ab-end", "ab-gross", "ab-payments", "ab-reason", "ab-state", "ab-wt", "ab-balance", "ab-prior"], Abfertigung.render);
      Abfertigung.render();
    }
    if (page === "achatat") {
      bind(["ka-price", "ka-mort", "ka-agent", "ka-filing"], AchatAT.render);
      AchatAT.render();
    }
    if (page === "salaryat") {
      bind(["oe-gross", "oe-payments", "oe-state", "oe-u18", "oe-o18", "oe-fb", "oe-sole"], SalaryAT.render);
      SalaryAT.render();
    }
    if (page === "selfpt") {
      bind(["ri-regime", "ri-services", "ri-goods", "ri-profit", "ri-worker", "ri-employed", "ri-pensioner", "ri-option"], SelfPT.render);
      SelfPT.render();
    }
    if (page === "selfuk") {
      bind(["se-turnover", "se-expenses", "se-method", "se-region", "se-made", "se-spa"], SelfUK.render);
      SelfUK.render();
    }
    if (page === "rrsp" && SalaryCA.ok) {
      bind(["rs-prov", "rs-salary", "rs-contrib", "rs-limit", "rs-earned", "rs-pa", "rs-unused", "rs-age"], Rrsp.render);
      Rrsp.render();
    }
    if (page === "preavisbe") {
      bind(["pb-who", "pb-start", "pb-sent", "pb-method", "pb-pension", "pb-salary", "pb-13", "pb-dp", "pb-extra", "pb-medical"], PreavisBE.render);
      PreavisBE.render();
    }
    if (page === "preavislu") {
      bind(["lx-who", "lx-start", "lx-sent", "lx-salary", "lx-small", "lx-pt", "lx-cur", "lx-pt-pct", "lx-ft-years", "lx-pt-years"], PreavisLU.render);
      PreavisLU.render();
    }
    if (page === "transitie") {
      bind(["tv-start", "tv-end", "tv-salary", "tv-holiday", "tv-yearend", "tv-fixed", "tv-variable", "tv-rest", "tv-annual"], Transitie.render);
      Transitie.render();
    }
    if (page === "erbstde") {
      bind(["ih-type", "ih-rel", "ih-value", "ih-age", "ih-pension", "ih-costs", "ih-house", "ih-mov", "ih-prior", "ih-ptax", "ih-pused"], ErbStDE.render);
      ErbStDE.render();
    }
    if (page === "catie") {
      bind(["ct-type", "ct-rel", "ct-lim", "ct-pex", "ct-period", "ct-value", "ct-prior", "ct-earlier", "ct-group"], CatIE.render);
      CatIE.render();
    }
    if (page === "achatnl") {
      bind(["ob-year", "ob-price", "ob-type", "ob-vat", "ob-buyers", "ob-use", "ob-age", "ob-used", "ob-share2", "ob-use2", "ob-age2", "ob-used2"], AchatNL.render);
      AchatNL.render();
    }
    if (page === "grunderwerb") {
      var gwp = CP.prefillGw;
      if (gwp) Object.keys(gwp).forEach(function (k) { var el = document.getElementById("gw-" + k); if (el) el.value = gwp[k]; });
      bind(["gw-price", "gw-state", "gw-movables", "gw-charge", "gw-broker", "gw-rel"], Grunderwerb.render);
      Grunderwerb.render();
    }
    if (page === "debtratio") {
      var drp = CP.prefillDebtRatio;
      if (drp) Object.keys(drp).forEach(function (k) { var el = document.getElementById("dr-" + k); if (el) el.value = drp[k]; });
      bind(["dr-income", "dr-p1", "dr-m1", "dr-p2", "dr-m2", "dr-mode", "dr-amount", "dr-rate", "dr-ins", "dr-pay", "dr-years", "dr-rent", "dr-retained", "dr-deduct", "dr-def", "dr-tol"], DebtRatio.render);
      DebtRatio.render();
    }
    if (page === "loanins") {
      var lip = CP.prefillLoanIns;
      if (lip) Object.keys(lip).forEach(function (k) { var el = document.getElementById("li-" + k); if (el) el.value = lip[k]; });
      bind(["li-amount", "li-rate", "li-years", "li-elapsed", "li-persons", "li-q1", "li-c1", "li-n1", "li-a1", "li-q2", "li-c2", "li-n2", "li-a2", "li-cb", "li-nb", "li-cp", "li-np", "li-fees"], LoanIns.render);
      LoanIns.render();
    }
    if (page === "rachat") {
      var rcp = CP.prefillRachat;
      if (rcp) Object.keys(rcp).forEach(function (k) { var el = document.getElementById("rc-" + k); if (el) el.value = rcp[k]; });
      var rcIds = ["rc-count", "rc-rate", "rc-years", "rc-ins", "rc-debts", "rc-cash", "rc-fapp", "rc-fbrk", "rc-fgar", "rc-frel", "rc-fin", "rc-hyp", "rc-income"];
      [1, 2, 3, 4].forEach(function (i) { ["k", "c", "p", "m", "i", "r", "x"].forEach(function (f) { rcIds.push("rc-" + f + i); }); });
      bind(rcIds, Rachat.render);
      Rachat.render();
    }
    if (page === "preavis") {
      var prp = CP.prefillPreavis;
      if (prp) Object.keys(prp).forEach(function (k) { var el = document.getElementById("pr-" + k); if (el) el.value = prp[k]; });
      var prs = document.getElementById("pr-start");
      if (prs && !prs.value) prs.value = isoOf(todayNum());
      bind(["pr-rupture", "pr-years", "pr-months", "pr-presence", "pr-fault", "pr-rqth", "pr-agr", "pr-unit", "pr-start", "pr-salary", "pr-trialend"], Preavis.render);
      Preavis.render();
    }
    if (page === "fincdd") {
      var fcp = CP.prefillFinCdd;
      if (fcp) Object.keys(fcp).forEach(function (k) { var el = document.getElementById("fc-" + k); if (el) el.value = fcp[k]; });
      bind(["fc-type", "fc-kind", "fc-end", "fc-salary", "fc-months", "fc-rate", "fc-taken", "fc-unit", "fc-total"], FinCdd.render);
      FinCdd.render();
    }
    if (page === "overtime") {
      var otp = CP.prefillOvertime;
      if (otp) Object.keys(otp).forEach(function (k) { var el = document.getElementById("ot-" + k); if (el) el.value = otp[k]; });
      bind(["ot-kind", "ot-amount", "ot-mode", "ot-weekly", "ot-h1", "ot-h2", "ot-status", "ot-hc", "ot-r1", "ot-r2", "ot-tier",
            "ot-pas", "ot-am", "ot-weeks", "ot-quota"], Overtime.render);
      Overtime.render();
    }
    if (page === "savings") {
      var epf = CP.prefillSavings;
      if (epf) { $("#ep-initial").value = epf.initial; $("#ep-monthly").value = epf.monthly; $("#ep-rate").value = epf.rate; $("#ep-years").value = epf.years; $("#ep-env").value = epf.env; }
      $("#ep-env").addEventListener("change", Savings.onEnv);
      bind(["ep-initial", "ep-monthly", "ep-rate", "ep-years", "ep-env", "ep-comp", "ep-couple", "ep-infl"], Savings.render);
      Savings.render();
    }
    if (page === "employer") {
      var ecp = CP.prefillEmployer;
      if (ecp) { $("#ec-dir").value = ecp.dir; $("#ec-amount").value = ecp.amount; $("#ec-status").value = ecp.status; $("#ec-hc").value = ecp.hc; }
      $("#ec-dir").addEventListener("change", Employer.toggle);
      Employer.toggle();
      bind(["ec-dir", "ec-amount", "ec-nt", "ec-period", "ec-status", "ec-hc", "ec-at", "ec-mut-er", "ec-mut-ee", "ec-vm", "ec-time", "ec-pas",
            "ec-cdd", "ec-ta", "ec-am"], Employer.render);
      Employer.render();
    }
    if (page === "sasu") {
      var sap = CP.prefillSasu;
      if (sap) Object.keys(sap).forEach(function (k) { var el = document.getElementById("sa-" + k); if (el) el.value = sap[k]; });
      bind(["sa-ca", "sa-ex", "sa-cc", "sa-act", "sa-sit", "sa-children", "sa-other", "sa-salary", "sa-at", "sa-dt", "sa-vl", "sa-reduced", "sa-am", "sa-capital"], Sasu.render);
      Sasu.render();
    }
    if (page === "rental") {
      var rtp = CP.prefillRental;
      if (rtp) Object.keys(rtp).forEach(function (k) { var el = document.getElementById("ry-" + k); if (el) el.value = rtp[k]; });
      bind(["ry-price", "ry-rent", "ry-costs", "ry-vacancy", "ry-tax", "ry-condo", "ry-ins", "ry-mgmt", "ry-other", "ry-income", "ry-situation",
            "ry-children", "ry-loan", "ry-rate", "ry-years", "ry-lins", "ry-furniture", "ry-ftype", "ry-works", "ry-energy", "ry-land",
            "ry-byears", "ry-wyears", "ry-fyears"], Rental.render);
      Rental.render();
    }
    if (page === "prepay") {
      bind(["rp-mode", "rp-amount", "rp-rate", "rp-years", "rp-ey", "rp-em", "rp-newrate", "rp-newyears", "rp-fees", "rp-prepay",
            "rp-effect", "rp-exempt", "rp-ira", "rp-pct", "rp-ins", "rp-newins", "rp-financed"], Prepay.render);
      Prepay.render();
    }
    if (page === "pvimmo") {
      var pv = CP.prefillPv;
      if (pv) { $("#pv-sale").value = pv.sale; $("#pv-acq").value = pv.acq; $("#pv-years").value = pv.years; }
      bind(["pv-sale", "pv-mode", "pv-acq", "pv-years", "pv-costs", "pv-works", "pv-sale-costs", "pv-owners", "pv-main"], PropertyGain.render);
      PropertyGain.render();
    }
    if (page === "per") {
      var pp = CP.prefillPer;
      if (pp) { $("#per-income").value = pp.income; $("#per-pay1").value = pp.pay; $("#per-act1").value = pp.act; }
      bind(["per-situation", "per-children", "per-alone", "per-income", "per-pay1", "per-mode", "per-act1", "per-unused1", "per-ceil1",
            "per-pay2", "per-act2", "per-unused2", "per-ceil2", "per-pool", "per-emp1", "per-emp2", "per-age1", "per-age2"], Per.render);
      Per.render();
    }
    if (page === "succession") {
      var su = CP.prefillSuccession;
      if (su) { $("#su-kind").value = su.kind; $("#su-rel").value = su.rel; $("#su-amount").value = su.amount; $("#su-cash").checked = !!su.cash; }
      bind(["su-kind", "su-rel", "su-amount", "su-disabled", "su-sibex", "su-cash", "su-prior", "su-priorcash"], Succession.render);
      Succession.render();
    }
    if (page === "usufruit") {
      var uf = CP.prefillUsufruit;
      if (uf) { $("#uf-value").value = uf.value; $("#uf-age").value = uf.age; $("#uf-age2").value = uf.age; $("#uf-n").value = uf.n; }
      bind(["uf-value", "uf-mode", "uf-years", "uf-legal", "uf-age", "uf-right", "uf-transfer", "uf-rel", "uf-n", "uf-disabled", "uf-couple", "uf-age2"], Usufruit.render);
      Usufruit.render();
    }
    if (page === "avdeces") {
      var ld = CP.prefillAvDeces;
      if (ld) { $("#ld-rel").value = ld.rel; $("#ld-before").value = ld.before; $("#ld-after").value = ld.after; }
      bind(["ld-rel", "ld-before", "ld-after", "ld-disabled", "ld-sibex", "ld-all", "ld-inh"], AvDeces.render);
      AvDeces.render();
    }
    if (page === "malus") {
      var ma = CP.prefillMalus;
      if (ma) { $("#ma-co2").value = ma.co2; $("#ma-mass").value = ma.mass; $("#ma-energy").value = ma.energy; $("#ma-children").value = ma.children; }
      bind(["ma-method", "ma-co2", "ma-cv", "ma-mass", "ma-energy", "ma-range", "ma-children", "ma-seats", "ma-disabled"], Malus.render);
      Malus.render();
    }
    if (page === "cartegrise") {
      var crp = CP.prefillCarteGrise;
      if (crp) { $("#cr-region").value = crp.region; $("#cr-cv").value = crp.cv; $("#cr-vehicle").value = crp.vehicle; $("#cr-condition").value = crp.condition; $("#cr-energy").value = crp.energy; }
      bind(["cr-region", "cr-vehicle", "cr-condition", "cr-cv", "cr-energy", "cr-co2", "cr-mass", "cr-range"], CarteGrise.render);
      CarteGrise.render();
    }
    if (page === "mileage") {
      var mi = CP.prefillMileage;
      if (mi) { $("#mi-vehicle").value = mi.vehicle; $("#mi-cv-car").value = mi.cv; $("#mi-km").value = mi.km; $("#mi-electric").checked = !!mi.electric; }
      bind(["mi-vehicle", "mi-cv-car", "mi-cv-moto", "mi-electric", "mi-mode", "mi-km", "mi-oneway", "mi-days", "mi-justified", "mi-other",
            "mi-tolls", "mi-interest", "mi-salary", "mi-allow", "mi-othercosts"], Mileage.render);
      Mileage.render();
    }
    if (page === "unemployment") {
      var ue = CP.prefillUnemployment;
      if (ue) { $("#ue-salary").value = ue.salary; $("#ue-months").value = ue.months; $("#ue-age").value = ue.age; }
      bind(["ue-salary", "ue-months", "ue-age", "ue-end", "ue-first", "ue-csg"], Unemployment.render);
      Unemployment.render();
    }
    if (page === "incometax") {
      if (CP.prefillIncome) $("#ir-income").value = CP.prefillIncome;
      bind(["ir-mode", "ir-income", "ir-sal1", "ir-pen1", "ir-sal2", "ir-pen2", "ir-situation", "ir-children", "ir-shared",
            "ir-alone", "ir-casel", "ir-disabled", "ir-dchildren", "ir-veteran"], IncomeTax.render);
      IncomeTax.render();
    }
    if (page === "eu261") {
      ["eu-from", "eu-to"].forEach(function (id) {
        var el = document.getElementById(id);
        el.addEventListener("focus", function () { EU261.load(function () {}); }, { once: true });
        el.addEventListener("input", function () { EU261.load(function () { EU261.suggest(el); EU261.render(); }); });
        el.addEventListener("change", EU261.render);
      });
      bind(["eu-carrier", "eu-kind", "eu-delay-h", "eu-delay-m", "eu-notice", "eu-early-h", "eu-early-m", "eu-late-h", "eu-late-m", "eu-extra", "eu-volunteer", "eu-grounds"], EU261.render);
      var pe = CP.prefillEu261;  // pages per airline: first route of the table, arrival 3 hours late
      if (pe) { $("#eu-from").value = pe.from; $("#eu-to").value = pe.to; $("#eu-carrier").value = pe.carrier; $("#eu-kind").value = "delay"; $("#eu-delay-h").value = pe.h; $("#eu-delay-m").value = "0"; }
      $all("[data-kind]").forEach(function (el) { el.hidden = el.dataset.kind.split(" ").indexOf($("#eu-kind").value) < 0; });
      if ($("#eu-from").value) EU261.render();
    }
  }

  window.CalcPronto = { Abfindung: Abfindung, Abfertigung: Abfertigung, AchatAT: AchatAT, PreavisBE: PreavisBE, SalaryAT: SalaryAT, SelfPT: SelfPT, PreavisLU: PreavisLU, SelfUK: SelfUK, ErbStDE: ErbStDE, Rrsp: Rrsp, Transitie: Transitie, CatIE: CatIE, AchatCA: AchatCA, AchatNL: AchatNL, AchatIE: AchatIE, Isoc: Isoc, SuccBE: SuccBE, Portage: Portage, Retraite: Retraite, AchatLu: AchatLu, Encadrement: Encadrement, EncadrementBdx: EncadrementBdx, EncadrementLyon: EncadrementLyon, EncadrementLille: EncadrementLille, EncadrementMtp: EncadrementMtp, Rachat: Rachat, SalaryPT: SalaryPT, SalaryIE: SalaryIE, NewHome: NewHome, Usufruit: Usufruit, AvDeces: AvDeces, Tam: Tam, RachatAv: RachatAv, Crypto: Crypto, CasaIt: CasaIt, ImtPt: ImtPt, Itp: Itp, SalaryCA: SalaryCA, Ahv: Ahv, RegBE: RegBE, Tfr: Tfr, Despido: Despido, Sdlt: Sdlt, Grunderwerb: Grunderwerb, Preavis: Preavis, AllocFam: AllocFam, Ifi: Ifi, PvMob: PvMob, BonusVE: BonusVE, Trajet: Trajet, Seuil: Seuil, Marge: Marge, LatePay: LatePay, LoanIns: LoanIns, DebtRatio: DebtRatio, Irl: Irl, HomeServices: HomeServices, ChildSupport: ChildSupport, IJ: IJ, FinCdd: FinCdd, Overtime: Overtime, Savings: Savings, Sasu: Sasu, Employer: Employer, Rental: Rental, Prepay: Prepay, Salary: Salary, IncomeTax: IncomeTax, Notary: Notary, Micro: Micro, Ptz: Ptz, Severance: Severance, Conges: Conges, SalaryDE: SalaryDE, SalaryUK: SalaryUK, SalaryES: SalaryES, SalaryIT: SalaryIT, SalaryBE: SalaryBE, SalaryLU: SalaryLU, SalaryNL: SalaryNL, SalaryCH: SalaryCH, QstGE: QstGE, Lohnsteuer2026: Lohnsteuer2026, BD: BD, Unemployment: Unemployment, PropertyGain: PropertyGain, Per: Per, Mileage: Mileage, Malus: Malus, CarteGrise: CarteGrise, Succession: Succession, Loan: Loan, Capacity: Capacity, VAT: VAT, Schengen: Schengen, BizDays: BizDays, EU261: EU261, dayNum: dayNum, isoOf: isoOf, num: num };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
