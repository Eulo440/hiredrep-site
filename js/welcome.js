(function () {
  // Stripe success lands here (welcome.html?session_id=...). Find this
  // prospect's saved intake and open the detailed questionnaire.
  var params = new URLSearchParams(location.search);
  var TOKEN_RE = /^[a-f0-9]{32}$/i;

  function apiBase() {
    if (location.hostname === "hiredrep.ai" || location.hostname === "www.hiredrep.ai") {
      return "https://hiredrep-intake.hiredrep.workers.dev";
    }
    var api = params.get("api");
    if (api) {
      try { return new URL(api, location.href).origin; } catch (e) { /* ignore */ }
    }
    return "http://127.0.0.1:8787";
  }

  function go(token) {
    var next = "signup.html?resume=" + encodeURIComponent(token) + "&paid=1";
    if (params.get("api") && location.hostname !== "hiredrep.ai" && location.hostname !== "www.hiredrep.ai") {
      next += "&api=" + encodeURIComponent(params.get("api"));
    }
    location.replace(next);
  }

  function fallback() {
    var status = document.getElementById("welcome-status");
    var box = document.getElementById("welcome-fallback");
    if (status) status.textContent = "Your checkout is complete.";
    if (box) box.hidden = false;
  }

  function storedToken() {
    try { return localStorage.getItem("hr_resume_token") || ""; } catch (e) { return ""; }
  }
  // If the session can't be matched, fall back to the token this browser saved at checkout.
  function lastResort() {
    var saved = storedToken();
    if (TOKEN_RE.test(saved)) return go(saved);
    fallback();
  }

  var token = (params.get("resume") || "").trim();
  if (TOKEN_RE.test(token)) return go(token);

  // Prefer the Stripe session (it names exactly who paid) over a token saved
  // in this browser, which could belong to an earlier visit.
  var session = (params.get("session_id") || "").trim();
  if (!/^cs_[A-Za-z0-9_]+$/.test(session)) return lastResort();
  var tries = 0;
  (function lookup() {
    tries++;
    fetch(apiBase() + "/partial?session_id=" + encodeURIComponent(session))
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data && data.ok && TOKEN_RE.test(data.token || "")) return go(data.token);
        if (tries < 4) return setTimeout(lookup, 2500);
        lastResort();
      })
      .catch(function () {
        if (tries < 4) return setTimeout(lookup, 2500);
        lastResort();
      });
  })();
})();
