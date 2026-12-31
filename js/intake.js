(function () {
  var STRIPE_LINK = "https://buy.stripe.com/6oU28q4Pj2nr8fEgHD3ZK00";
  var STRIPE_NO_TRIAL_LINK = "https://buy.stripe.com/3cIaEW1D73rv8fE4YV3ZK01";
  var DEFAULT_API = "http://127.0.0.1:8787/analyze";
  var AGREE_TRIAL_HTML = 'I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms of Service</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>, and understand that HiredRep is an AI-run outbound service, that I will take the meetings it books, and that starting the free month on Stripe requires a card ($0 today, then $100 a month after 30 days unless I cancel before then). I can cancel anytime; no refunds on months already started. HiredRep only emails business contacts in the United States.';
  var AGREE_NO_TRIAL_HTML = 'I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms of Service</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>, and understand that HiredRep is an AI-run outbound service, that I will take the meetings it books, and that starting at $100 a month on Stripe requires a card (charged $100 today, then $100 a month). I can cancel anytime; no refunds on months already started. HiredRep only emails business contacts in the United States.';

  function apiUrl(path) {
    path = path || "/analyze";
    var params = new URLSearchParams(location.search);
    if (params.get("api") && location.hostname !== "hiredrep.ai" && location.hostname !== "www.hiredrep.ai") {
      try {
        var override = new URL(params.get("api"), location.href);
        override.pathname = path;
        return override.toString();
      } catch (e) {
        return params.get("api");
      }
    }
    if (location.hostname === "hiredrep.ai" || location.hostname === "www.hiredrep.ai") {
      return "https://hiredrep-intake.hiredrep.workers.dev" + path;
    }
    try {
      var local = new URL(DEFAULT_API);
      local.pathname = path;
      return local.toString();
    } catch (e) {
      return DEFAULT_API;
    }
  }

  var startForm = document.getElementById("start-form");
  if (!startForm) return;

  var step1 = document.getElementById("step-1");
  var stepReading = document.getElementById("step-reading");
  var step2 = document.getElementById("step-2");
  var stepQualified = document.getElementById("step-qualified");
  var stepResult = document.getElementById("step-result");
  var startError = document.getElementById("start-error");
  var intakeForm = document.getElementById("intake-form");
  var resumeToken = "";
  var autosaveTimer = null;
  var submittedOk = false;
  var lastAutosaveAt = 0;

  function show(el) {
    [step1, stepReading, stepQualified, step2, stepResult].forEach(function (n) {
      if (n) n.classList.toggle("intake-hidden", n !== el);
    });
    if (el === stepQualified) {
      var banner = document.getElementById("fit-banner");
      if (banner) {
        if (!banner.hasAttribute("tabindex")) banner.setAttribute("tabindex", "-1");
        banner.focus();
      }
    } else if (el === stepResult) {
      var title = document.getElementById("result-title");
      if (title) {
        title.setAttribute("tabindex", "-1");
        title.focus();
      }
    }
  }

  function setError(node, message) {
    if (!node) return;
    if (!message) {
      node.hidden = true;
      node.textContent = "";
      node.removeAttribute("role");
      return;
    }
    node.hidden = false;
    node.textContent = message;
    node.setAttribute("role", "alert");
    node.setAttribute("tabindex", "-1");
    node.focus();
  }

  function isBlockedHost(host) {
    var h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (!h) return true;
    if (h === "localhost" || h === "localhost.localdomain" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1") return true;
    if (h === "metadata.google.internal" || h === "metadata.google.com" || h === "169.254.169.254") return true;
    if (/\.(local|internal|localhost|lan|home|corp)$/.test(h)) return true;
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (m) {
      var o = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
      if (o.some(function (n) { return n > 255; })) return true;
      var a = o[0], b = o[1];
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
      return true; // no raw IP addresses as company websites
    }
    if (h.indexOf(":") !== -1) return true;
    if (/(?:^|\.)((?:\d{1,3}\.){3}\d{1,3})(?:\.|$)/.test(h)) {
      var ip = h.match(/(?:^|\.)((?:\d{1,3}\.){3}\d{1,3})(?:\.|$)/)[1];
      var parts = ip.split(".").map(Number);
      var a = parts[0], b = parts[1];
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
    }
    return false;
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeUrl(value) {
    var raw = String(value || "").trim();
    if (!raw) {
      return { ok: false, url: "", error: "Enter a web address like amazon.com or https://amazon.com." };
    }
    if (raw.length > 2048) {
      return { ok: false, url: "", error: "Enter a web address like amazon.com or https://amazon.com." };
    }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
    var parsed;
    try {
      parsed = new URL(raw);
    } catch (err) {
      return { ok: false, url: "", error: "Enter a web address like amazon.com or https://amazon.com." };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, url: "", error: "Enter a web address like amazon.com or https://amazon.com." };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, url: "", error: "Enter a web address like amazon.com or https://amazon.com." };
    }
    var host = (parsed.hostname || "").toLowerCase();
    if (!host || host.indexOf(".") === -1 || isBlockedHost(host)) {
      return { ok: false, url: "", error: "Enter a web address like amazon.com or https://amazon.com." };
    }
    parsed.hash = "";
    return { ok: true, url: parsed.toString(), error: "" };
  }

  function applyNormalizedUrl(input, options) {
    options = options || {};
    var raw = (input.value || "").trim();
    if (!raw) {
      input.setCustomValidity(options.required ? "Enter a web address like amazon.com or https://amazon.com." : "");
      if (options.errorNode && options.required) setError(options.errorNode, "Enter a web address like amazon.com or https://amazon.com.");
      else if (options.errorNode) setError(options.errorNode, "");
      return "";
    }
    var out = normalizeUrl(raw);
    if (out.ok) {
      input.value = out.url;
      input.setCustomValidity("");
      if (options.errorNode) setError(options.errorNode, "");
      return out.url;
    }
    input.setCustomValidity(out.error);
    if (options.errorNode) setError(options.errorNode, out.error);
    return "";
  }

  function domainFromWebsite(website) {
    try {
      var host = new URL(website).hostname.replace(/^www\./, "");
      return host || "yourdomain.com";
    } catch (e) {
      return "yourdomain.com";
    }
  }

  function slugFromHost(host) {
    var parts = String(host || "").split(".");
    return (parts.length >= 2 ? parts[0] : host).replace(/[^a-z0-9]/gi, "").toLowerCase() || "yourcompany";
  }

  function setVal(id, value) {
    var el = document.getElementById(id);
    if (el) el.value = value == null ? "" : value;
  }

  function clearSuggested() {
    Array.prototype.forEach.call(document.querySelectorAll(".field.is-suggested"), function (el) {
      el.classList.remove("is-suggested");
    });
  }

  function markSuggested(ids) {
    clearSuggested();
    (ids || []).forEach(function (id) {
      var input = document.getElementById(id);
      if (!input || !(input.value || "").trim()) return;
      var field = input.closest(".field");
      if (field) field.classList.add("is-suggested");
    });
  }

  function fillDraft(website, email, payload) {
    var draft = (payload && payload.draft) || {};
    var ic = draft.ideal_customers || {};
    var host = domainFromWebsite(payload && payload.website ? payload.website : website);
    setVal("website_found", (payload && payload.website) || website || "");
    setVal("status_email_confirm", email || "");
    setVal("company_name", draft.company_name || "");
    setVal("phone", draft.phone || "");
    setVal("postal_address", draft.address || "");
    setVal("what_you_sell", draft.what_you_sell || "");
    setVal("problem_why_now", draft.problem_why_now || "");
    setVal("ideal_industries", ic.industries || "");
    setVal("ideal_titles", ic.titles || "");
    setVal("ideal_size", ic.size || "");
    setVal("best_customers", Array.isArray(draft.best_customers) ? draft.best_customers.join("\n") : (draft.best_customers || ""));
    setVal("proof_points", Array.isArray(draft.proof_points) ? draft.proof_points.join("\n") : (draft.proof_points || ""));
    setVal("great_fit", draft.great_fit || "");
    setVal("bad_fit", draft.bad_fit || "");
    setVal("suggested_sender_name", draft.suggested_sender_name || "");
    setVal("qualified_meeting", draft.qualified_meeting || "");
    setVal("calendar_link", draft.calendar_link || "");
    setVal("meeting_owner_email", email);
    if (draft.meeting_owner_name) setVal("meeting_owner_name", draft.meeting_owner_name);
    else if (draft.suggested_sender_name) setVal("meeting_owner_name", draft.suggested_sender_name);
    var sendA = document.getElementById("send-label-a");
    var sendB = document.getElementById("send-label-b");
    if (sendA) sendA.textContent = "hiredrep@" + host + " — a mailbox on your own domain (recommended)";
    if (sendB) sendB.textContent = slugFromHost(host) + "@gethiredrep.com — we provision and warm it up for you (14-day deliverability warm-up, no IT setup required)";
    setVal("fit_decision", (draft.fit && draft.fit.decision) || "review");
    setVal("fit_reasons", ((draft.fit && draft.fit.reasons) || []).join(" | "));
    setVal("pages_read", ((payload && payload.pages_read) || []).join("\n"));
    setVal("analyze_source", (payload && payload.source) || "");
    markSuggested((draft.inferred || []).filter(function (id) { return id !== "ideal_geo"; }));
  }

  function setAgreeCopy(html) {
    var el = document.getElementById("agree-copy");
    if (el) el.innerHTML = html;
  }

  // Only "accept" and "returning" reach the qualified screen. Decline and
  // review are screened out on step 1 (see screenOut).
  function applyDecision(decision, reasons, trial) {
    var banner = document.getElementById("fit-banner");
    var btn = document.getElementById("checkout-btn");
    var payNote = document.getElementById("pay-note");
    var eyebrow = document.getElementById("qualified-eyebrow");
    var points = document.getElementById("qualified-points");
    if (decision === "returning") {
      if (banner) banner.textContent = "You're a fit. This company has already used its free month, so HiredRep starts at $100 a month with no trial.";
      if (btn) btn.textContent = "Start at $100 a month";
      if (payNote) payNote.textContent = "Card required. You will be charged $100 today, then $100 a month. You can cancel anytime from your account.";
      if (eyebrow) eyebrow.textContent = "Step 1 complete · Start at $100 a month";
      if (points) {
        points.innerHTML = "<ul style=\"margin:0;padding-left:1.15rem\"><li><strong>You pay $100 today</strong> — this company has already used its free month, then $100/mo, cancel anytime.</li><li><strong>Nothing is sent without your approval</strong> — you review and approve your target companies and outreach copy before any email goes out.</li><li><strong>US B2B email only</strong> — plain-text outreach, reply handling, and meetings booked directly on your calendar.</li></ul>";
      }
      setAgreeCopy(AGREE_NO_TRIAL_HTML);
      return;
    }
    if (banner) banner.textContent = "You're a fit. Start your free month.";
    if (btn) btn.textContent = "Start your free month";
    if (payNote) payNote.textContent = "Card required. You pay $0 today. Your first $100 charge is on day 31, and you can cancel anytime before then from your account.";
    if (eyebrow) eyebrow.textContent = "Step 1 complete · Start your 30-day free trial";
    setAgreeCopy(AGREE_TRIAL_HTML);
  }

  function isQualified(decision) {
    return decision === "accept" || decision === "returning";
  }

  function showQualified() {
    var q = document.getElementById("q_company_name");
    var c = document.getElementById("company_name");
    if (q && c && !q.value) q.value = c.value || "";
    show(stepQualified);
  }

  // Decline or manual review: save what we have (no card) and show the result.
  function screenOut(decision) {
    setVal("fit_decision", decision);
    var data = collectPayload();
    data.stage = "screened";
    return saveIntake(data).then(function () {
      submittedOk = true;
      showSavedResult(decision);
    });
  }

  function enterQuestionnaire() {
    var eyebrow = document.getElementById("hero-eyebrow");
    var title = document.getElementById("hero-title");
    var lede = document.getElementById("hero-lede");
    if (eyebrow) eyebrow.textContent = "You're in";
    if (title) title.textContent = "Before we run your first campaign, let's dial it in.";
    if (lede) lede.hidden = true;
    document.title = "Dial in your first campaign — HiredRep";
    show(step2);
  }

  function checkoutUrl(link, token, email) {
    var params = [];
    if (/^[a-f0-9]{32}$/i.test(token || "")) params.push("client_reference_id=" + encodeURIComponent(token));
    if (email) params.push("prefilled_email=" + encodeURIComponent(email));
    if (!params.length) return link;
    return link + (link.indexOf("?") >= 0 ? "&" : "?") + params.join("&");
  }

  function showFallback(website, email, message) {
    var reasons = ["Site reading failed; manual review."];
    fillDraft(website, email, { website: website, draft: { fit: { decision: "review", reasons: reasons } }, source: "fallback" });
    savePartial({ website: website, email: email, source: "step1-fallback" }).then(function () {
      screenOut("review");
    });
  }

  ["website", "website_found", "calendar_link"].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("blur", function () {
      var required = el.hasAttribute("required");
      var errorNode = id === "website" ? startError : document.getElementById("submit-error");
      if (!(el.value || "").trim()) {
        el.setCustomValidity(required ? "Enter a web address like amazon.com or https://amazon.com." : "");
        if (id === "website") setError(startError, "");
        return;
      }
      applyNormalizedUrl(el, { required: required, errorNode: errorNode });
    });
  });


  function setResumeToken(token) {
    resumeToken = token || "";
    var hidden = document.getElementById("resume_token");
    if (hidden) hidden.value = resumeToken;
    if (token && window.history && window.history.replaceState) {
      try {
        var next = new URL(location.href);
        if (next.searchParams.get("resume") !== token) {
          next.searchParams.set("resume", token);
          history.replaceState(null, "", next.pathname + next.search + next.hash);
        }
      } catch (e) { /* ignore */ }
    }
  }

  function currentEmail() {
    return (
      (document.getElementById("status_email_confirm") && document.getElementById("status_email_confirm").value) ||
      (document.getElementById("status_email") && document.getElementById("status_email").value) ||
      ""
    ).trim();
  }

  function currentWebsite() {
    return (
      (document.getElementById("website_found") && document.getElementById("website_found").value) ||
      (document.getElementById("website") && document.getElementById("website").value) ||
      ""
    ).trim();
  }

  function collectFields() {
    var data = {};
    if (!intakeForm) return data;
    Array.prototype.forEach.call(intakeForm.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.name === "agree_service" || el.name === "resume_token") return;
      if ((el.type === "radio" || el.type === "checkbox") && !el.checked) return;
      data[el.name] = el.value;
    });
    return data;
  }

  function savePartial(extra) {
    extra = extra || {};
    var website = extra.website || currentWebsite();
    var email = extra.email || currentEmail();
    if (!website || !email) return Promise.resolve(null);
    // Never autosave while the final submit is in flight or after it succeeded.
    if (submitting || submittedOk) return Promise.resolve(null);
    var body = {
      token: resumeToken || extra.token || "",
      website: website,
      email: email,
      fields: extra.fields || collectFields(),
      source: extra.source || "autosave",
    };
    if (extra.prefill) body.prefill = extra.prefill;
    return fetch(apiUrl("/partial"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: body.source === "autosave",
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return data && typeof data === "object" ? data : null;
        }).catch(function () { return null; });
      })
      .then(function (data) {
        if (data && data.ok && data.token) setResumeToken(data.token);
        lastAutosaveAt = Date.now();
        return data;
      })
      .catch(function () { return null; });
  }

  function scheduleAutosave() {
    if (step2.classList.contains("intake-hidden")) return;
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(function () {
      savePartial({ source: "autosave" });
    }, 30000);
  }

  function applyResumePayload(payload) {
    var email = payload.email || "";
    var website = payload.website || "";
    var startWebsite = document.getElementById("website");
    var startEmail = document.getElementById("status_email");
    if (startWebsite && website) startWebsite.value = website;
    if (startEmail && email) startEmail.value = email;
    fillDraft(website, email, {
      website: website,
      draft: payload.prefill || {},
      source: (payload.fields && payload.fields.analyze_source) || "resume",
    });
    var fields = payload.fields || {};
    Object.keys(fields).forEach(function (name) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return;
      var nodes = intakeForm.querySelectorAll("[name='" + name + "']");
      if (!nodes.length) {
        var byId = document.getElementById(name);
        if (byId) byId.value = fields[name];
        return;
      }
      Array.prototype.forEach.call(nodes, function (el) {
        if (el.type === "radio") {
          el.checked = el.value === fields[name];
        } else if (el.type === "checkbox") {
          el.checked = fields[name] === el.value || fields[name] === "yes";
        } else {
          el.value = fields[name];
        }
      });
    });
    var decision = (fields.fit_decision) || (payload.prefill && payload.prefill.fit && payload.prefill.fit.decision) || "review";
    var reasons = fields.fit_reasons ? String(fields.fit_reasons).split(" | ") : ((payload.prefill && payload.prefill.fit && payload.prefill.fit.reasons) || []);
    var trial = payload.prefill && payload.prefill.fit ? payload.prefill.fit.trial : undefined;
    applyDecision(decision, reasons, trial);
    ["target_customer", "sell_geography", "differentiator", "avg_deal_size"].forEach(function (name) {
      var src = document.getElementById(name);
      var dst = document.getElementById("f_" + name);
      if (src && dst && dst.value && !src.value) src.value = dst.value;
    });
    var inferred = ((payload.prefill && payload.prefill.inferred) || (payload.draft && payload.draft.inferred) || []).filter(function (id) { return id !== "ideal_geo"; });
    if (inferred.length) markSuggested(inferred);
  }

  function tryResume() {
    var params = new URLSearchParams(location.search);
    var token = (params.get("resume") || "").trim();
    if (!token) return false;
    show(stepReading);
    fetch(apiUrl("/partial") + (apiUrl("/partial").indexOf("?") >= 0 ? "&" : "?") + "token=" + encodeURIComponent(token))
      .then(function (res) { return res.json().then(function (data) { return { res: res, data: data }; }); })
      .then(function (out) {
        if (!out.data || !out.data.ok) {
          setError(startError, out.data && out.data.expired
            ? "This resume link has expired. Enter your website and email to start again."
            : "We could not find that saved form. Enter your website and email to start again.");
          show(step1);
          return;
        }
        setResumeToken(out.data.token || token);
        if (out.data.status === "complete" && out.data.paid && out.data.stage !== "done") {
          // Approved after manual review and paid: open the questionnaire.
          applyResumePayload(out.data);
          enterQuestionnaire();
          return;
        }
        if (out.data.status === "complete") {
          document.getElementById("result-title").textContent = "We already have your intake.";
          document.getElementById("result-body").textContent =
            "Thanks — your HiredRep onboarding details are already saved. If you have questions, email john@hiredrep.ai.";
          show(stepResult);
          return;
        }
        applyResumePayload(out.data);
        var stage = out.data.stage || "";
        var dec = document.getElementById("fit_decision").value || "";
        var paidParam = params.get("paid") === "1";
        if (stage === "paid" || out.data.paid || (stage === "checkout" && paidParam)) {
          // Paid (webhook), or back from Stripe's success page: detailed questionnaire.
          if (window.HiredRepGA) window.HiredRepGA.trackCheckoutReturn("paid", dec !== "returning");
          enterQuestionnaire();
        } else if (isQualified(dec) || stage === "checkout") {
          // Qualified but payment not confirmed: offer checkout again, plus a
          // way into setup for anyone who did finish checkout.
          showQualified();
          if (stage === "checkout") {
            var note = document.getElementById("already-paid");
            var link = document.getElementById("already-paid-link");
            if (link) link.setAttribute("href", "signup.html?resume=" + encodeURIComponent(out.data.token || token) + "&paid=1");
            if (note) note.hidden = false;
          }
        } else {
          show(step1);
        }
      })
      .catch(function () {
        setError(startError, "We could not load your saved form. Enter your website and email to start again.");
        show(step1);
      });
    return true;
  }

  // Step 1 asks three positioning questions. Their answers ride into the step 2
  // form as hidden inputs (same names), so autosave and the final submit carry
  // them. Website research never writes to these.
  var STEP1_EXTRAS = ["target_customer", "sell_geography", "differentiator", "avg_deal_size"];
  function syncStep1Extras() {
    STEP1_EXTRAS.forEach(function (name) {
      var src = document.getElementById(name);
      var dst = document.getElementById("f_" + name);
      if (src && dst) dst.value = src.value || "";
    });
  }
  STEP1_EXTRAS.forEach(function (name) {
    var el = document.getElementById(name);
    if (el) el.addEventListener("input", syncStep1Extras);
  });

  startForm.addEventListener("submit", function (event) {
    event.preventDefault();
    syncStep1Extras();
    setError(startError, "");
    var websiteInput = document.getElementById("website");
    var email = (document.getElementById("status_email").value || "").trim();
    var website = applyNormalizedUrl(websiteInput, { required: true, errorNode: startError });
    if (!website) {
      if (websiteInput.reportValidity) websiteInput.reportValidity();
      return;
    }
    if (!email) {
      setError(startError, "Enter your website and email.");
      return;
    }
    show(stepReading);
    postAnalyze(website, email).then(function (out) {
      if (!out || !out.ok) {
        showFallback(website, email, (out && out.data && out.data.error) || "We could not finish setup.");
        return;
      }
      if (out.data.resume_token) setResumeToken(out.data.resume_token);
      fillDraft(website, email, out.data);
      var decision = (out.data.draft && out.data.draft.fit && out.data.draft.fit.decision) || "review";
      var reasons = (out.data.draft && out.data.draft.fit && out.data.draft.fit.reasons) || [];
      var trial = out.data.draft && out.data.draft.fit ? out.data.draft.fit.trial : undefined;
      setVal("fit_decision", decision);
      if (window.HiredRepGA) window.HiredRepGA.trackAnalyzeResult(decision, decision !== "returning" && trial !== false);
      if (isQualified(decision)) {
        applyDecision(decision, reasons, trial);
        showQualified();
        savePartial({ website: website, email: email, prefill: out.data.draft || null, source: "step1" });
      } else {
        savePartial({ website: website, email: email, prefill: out.data.draft || null, source: "step1" }).then(function () {
          screenOut(decision);
        });
      }
    });
  });

  function step1Answers() {
    var out = {};
    ["target_customer", "sell_geography", "differentiator", "avg_deal_size"].forEach(function (name) {
      var el = document.getElementById(name);
      out[name] = el ? (el.value || "").trim() : "";
    });
    return out;
  }

  function postAnalyze(website, email) {
    return analyzeOnce(website, email, 25000).then(function (out) {
      if (out.ok) return out;
      if (!shouldRetryAnalyze(out)) return out;
      return analyzeOnce(website, email, 25000);
    }).catch(function () {
      return { ok: false, data: null };
    });
  }

  function shouldRetryAnalyze(out) {
    if (!out || out.ok) return false;
    if (out.ms > 3000) return false;
    var status = out.status || (out.res && out.res.status) || 0;
    if (status && status < 500 && status !== 0 && status !== 429) return false;
    return true;
  }

  function analyzeOnce(website, email, timeoutMs) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
    var started = Date.now();
    return fetch(apiUrl("/analyze"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ website: website, email: email, answers: step1Answers() }),
      signal: controller.signal,
    }).then(function (res) {
      return res.json().then(function (data) {
        return { res: res, data: data, status: res.status, ms: Date.now() - started, ok: !!(data && data.ok) };
      }).catch(function () {
        return { res: res, data: null, status: res.status, ms: Date.now() - started, ok: false };
      });
    }).then(function (out) {
      clearTimeout(timer);
      return out;
    }).catch(function () {
      clearTimeout(timer);
      return { res: null, data: null, status: 0, ms: Date.now() - started, ok: false, network: true };
    });
  }

  function collectPayload() {
    var data = {};
    Array.prototype.forEach.call(intakeForm.elements, function (el) {
      if (!el.name || el.disabled) return;
      if ((el.type === "radio" || el.type === "checkbox") && !el.checked) return;
      data[el.name] = el.value;
    });
    var decision = data.fit_decision || "review";
    var company = data.company_name || "unknown";
    data._subject = "HiredRep intake: " + decision + ": " + company;
    if (data.status_email && !data._replyto) data._replyto = data.status_email;
    if (resumeToken) data.resume_token = resumeToken;
    return data;
  }

  function saveIntake(data) {
    return fetch(apiUrl("/intake"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(function (res) {
      return res.json().then(function (body) {
        return body && typeof body === "object" ? body : { ok: false };
      }).catch(function () { return { ok: false }; });
    }).catch(function () {
      return { ok: false };
    });
  }

  function showSavedResult(decision) {
    document.getElementById("result-title").textContent =
      decision === "decline" ? "Thank you for considering HiredRep." : "We'll confirm within one business day.";
    document.getElementById("result-body").textContent =
      decision === "decline"
        ? "HiredRep is not the right fit in this case, so we have not started a free month or taken a card. If you have questions, email john@hiredrep.ai."
        : "We received your details and will email you from john@hiredrep.ai within one business day. There is no charge now.";
    show(stepResult);
  }

  var submitting = false;
  intakeForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (submitting) return;
    var err = document.getElementById("submit-error");
    setError(err, "");
    var calendarInput = document.getElementById("calendar_link");
    var foundInput = document.getElementById("website_found");
    if (!applyNormalizedUrl(calendarInput, { required: true, errorNode: err })) {
      if (calendarInput.reportValidity) calendarInput.reportValidity();
      return;
    }
    if ((foundInput.value || "").trim() && !applyNormalizedUrl(foundInput, { required: false, errorNode: err })) {
      if (foundInput.reportValidity) foundInput.reportValidity();
      return;
    }
    if (!intakeForm.reportValidity()) return;
    var decision = document.getElementById("fit_decision").value || "review";
    var data = collectPayload();
    var submitBtn = document.getElementById("submit-btn");
    submitting = true;
    submitBtn.disabled = true;

    data.stage = "questionnaire";
    saveIntake(data).then(function (saved) {
      if (!saved || !saved.ok) {
        setError(err, "We could not save your details just now. Please email john@hiredrep.ai or try again.");
        submitting = false;
        submitBtn.disabled = false;
        return;
      }
      submittedOk = true;
      if (autosaveTimer) clearTimeout(autosaveTimer);
      try { localStorage.removeItem("hr_resume_token"); } catch (e) { /* ignore */ }
      if (window.HiredRepGA) {
        var checkedPref = intakeForm.querySelector('input[name="sending_preference"]:checked');
        window.HiredRepGA.trackSetupComplete(checkedPref ? checkedPref.value : "client_domain_mailbox");
      }
      document.getElementById("result-title").textContent = "You're all set.";
      document.getElementById("result-body").textContent =
        "We'll email you from john@hiredrep.ai within one business day with a sample of 10 target companies and your first emails to approve. Nothing goes out until you approve them.";
      show(stepResult);
      submitting = false;
      submitBtn.disabled = false;
    });
  });

  // Qualified screen: save the intake (step 1 answers included), then go to Stripe.
  var qualifyForm = document.getElementById("qualify-form");
  var checkingOut = false;
  // Back button from Stripe restores this page from the back/forward cache:
  // re-enable the checkout button.
  window.addEventListener("pageshow", function (event) {
    if (!event.persisted) return;
    checkingOut = false;
    var btn = document.getElementById("checkout-btn");
    if (btn) btn.disabled = false;
  });
  if (qualifyForm) {
    qualifyForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (checkingOut) return;
      var err = document.getElementById("checkout-error");
      var btn = document.getElementById("checkout-btn");
      setError(err, "");
      if (!qualifyForm.reportValidity()) return;
      var decision = document.getElementById("fit_decision").value || "review";
      if (!isQualified(decision)) return;
      setVal("company_name", (document.getElementById("q_company_name").value || "").trim());
      var data = collectPayload();
      data.stage = "checkout";
      data.agree_service = "yes";
      checkingOut = true;
      btn.disabled = true;
      saveIntake(data).then(function (saved) {
        if (!saved || !saved.ok) {
          setError(err, "We could not save your details just now. Please email john@hiredrep.ai or try again.");
          checkingOut = false;
          btn.disabled = false;
          return;
        }
        var link = decision === "returning" || saved.already ? STRIPE_NO_TRIAL_LINK : STRIPE_LINK;
        try { localStorage.setItem("hr_resume_token", resumeToken || ""); } catch (e) { /* ignore */ }
        var targetUrl = checkoutUrl(link, resumeToken, currentEmail());
        if (window.HiredRepGA) {
          window.HiredRepGA.trackBeginCheckout(decision !== "returning" && !saved.already, function () { window.location.href = targetUrl; });
        } else {
          window.location.href = targetUrl;
        }
      });
    });
  }

  if (intakeForm) {
    intakeForm.addEventListener("blur", function (event) {
      if (!event.target || !event.target.name) return;
      if (step2.classList.contains("intake-hidden")) return;
      if (autosaveTimer) clearTimeout(autosaveTimer);
      // Focus moving to the submit button: the submit itself saves everything.
      if (event.relatedTarget && event.relatedTarget.id === "submit-btn") return;
      savePartial({ source: "blur" });
    }, true);
    intakeForm.addEventListener("input", scheduleAutosave);
    intakeForm.addEventListener("change", scheduleAutosave);
  }
  setInterval(function () {
    if (step2.classList.contains("intake-hidden")) return;
    if (Date.now() - lastAutosaveAt < 30000) return;
    savePartial({ source: "interval" });
  }, 30000);

  tryResume();
})();
