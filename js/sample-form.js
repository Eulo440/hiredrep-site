(function () {
  var form = document.getElementById("sample-form");
  if (!form) return;

  var confirmBox = document.getElementById("sample-confirm");
  var errorBox = document.getElementById("sample-error");
  var submitBtn = document.getElementById("sample-submit-btn");
  var tsInput = document.getElementById("sample-ts");
  var emailInput = document.getElementById("sample-email");
  var websiteInput = document.getElementById("sample-website");
  var targetInput = document.getElementById("sample-target");
  var notesInput = document.getElementById("sample-notes");
  var faxInput = document.getElementById("sample-fax");
  var emailHint = document.getElementById("sample-email-hint");
  var confirmSite = document.getElementById("sample-confirm-site");
  var confirmEmail = document.getElementById("sample-confirm-email");
  var MIN_FILL_MS = 2000;
  var CONSUMER_DOMAINS = {
    "gmail.com": 1,
    "googlemail.com": 1,
    "yahoo.com": 1,
    "yahoo.co.uk": 1,
    "hotmail.com": 1,
    "outlook.com": 1,
    "live.com": 1,
    "msn.com": 1,
    "icloud.com": 1,
    "me.com": 1,
    "aol.com": 1,
    "proton.me": 1,
    "protonmail.com": 1
  };

  if (tsInput) tsInput.value = String(Date.now());

  function apiUrl() {
    var params = new URLSearchParams(location.search);
    if (params.get("api") && location.hostname !== "hiredrep.ai" && location.hostname !== "www.hiredrep.ai") {
      try {
        var override = new URL(params.get("api"), location.href);
        override.pathname = "/sample";
        return override.toString();
      } catch (e) {
        return params.get("api");
      }
    }
    if (location.hostname === "hiredrep.ai" || location.hostname === "www.hiredrep.ai") {
      return "https://hiredrep-intake.hiredrep.workers.dev/sample";
    }
    return "http://127.0.0.1:8787/sample";
  }

  function setError(message) {
    if (!errorBox) return;
    if (!message) {
      errorBox.hidden = true;
      errorBox.textContent = "";
      return;
    }
    errorBox.hidden = false;
    errorBox.textContent = "";
    errorBox.appendChild(document.createTextNode(message + " "));
    var mail = document.createElement("a");
    mail.href = mailtoHref();
    mail.setAttribute("data-sample-mailto", "");
    mail.textContent = "Email john@hiredrep.ai";
    errorBox.appendChild(mail);
    errorBox.setAttribute("tabindex", "-1");
    errorBox.focus();
  }

  function mailtoHref() {
    var website = websiteInput ? String(websiteInput.value || "").trim() : "";
    var body = "My website: " + website;
    if (emailInput && emailInput.value) body += "\nWork email: " + String(emailInput.value).trim();
    if (targetInput && targetInput.value) body += "\nWho we sell to: " + String(targetInput.value).trim();
    if (notesInput && notesInput.value) body += "\nNotes: " + String(notesInput.value).trim();
    return "mailto:john@hiredrep.ai?subject=" + encodeURIComponent("Free 10-company sample") +
      "&body=" + encodeURIComponent(body);
  }

  function markInvalid(input, invalid) {
    if (!input) return;
    if (invalid) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }

  function emailDomain(value) {
    var at = String(value || "").lastIndexOf("@");
    return at >= 0 ? String(value).slice(at + 1).toLowerCase() : "";
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
  }

  function isBlockedHost(host) {
    var h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (!h) return true;
    if (h === "localhost" || h === "localhost.localdomain" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1") return true;
    if (/\.(local|internal|localhost|lan|home|corp)$/.test(h)) return true;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) return true;
    if (h.indexOf(":") !== -1) return true;
    return false;
  }

  function normalizeUrl(value) {
    var raw = String(value || "").trim();
    if (!raw || raw.length > 2048) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
    var parsed;
    try {
      parsed = new URL(raw);
    } catch (err) {
      return "";
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (parsed.username || parsed.password) return "";
    var host = (parsed.hostname || "").toLowerCase();
    if (!host || host.indexOf(".") === -1 || isBlockedHost(host)) return "";
    parsed.hash = "";
    return parsed.toString();
  }

  function showConfirm(website, email) {
    form.hidden = true;
    if (confirmSite) confirmSite.textContent = website;
    if (confirmEmail) confirmEmail.textContent = email;
    if (confirmBox) {
      confirmBox.hidden = false;
      confirmBox.focus();
    }
  }

  function updateEmailHint() {
    if (!emailHint || !emailInput) return;
    var domain = emailDomain(emailInput.value);
    emailHint.hidden = !(domain && CONSUMER_DOMAINS[domain]);
  }

  if (emailInput) {
    emailInput.addEventListener("input", updateEmailHint);
    emailInput.addEventListener("blur", updateEmailHint);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    setError("");
    markInvalid(emailInput, false);
    markInvalid(websiteInput, false);
    markInvalid(targetInput, false);

    var honeypotFilled = Boolean(faxInput && String(faxInput.value || "").trim());
    var started = Number(tsInput && tsInput.value) || 0;
    var elapsed = started ? Date.now() - started : MIN_FILL_MS;

    // Silent drop only when the honeypot is filled.
    if (honeypotFilled) {
      showConfirm(
        (websiteInput && websiteInput.value) || "your company",
        (emailInput && emailInput.value) || "your email"
      );
      return;
    }

    // Autofill or an accidental fast submit: keep the fields and ask for a retry.
    if (elapsed < MIN_FILL_MS) {
      setError("Please wait a moment, check the fields, and submit again.");
      return;
    }

    var email = emailInput ? String(emailInput.value || "").trim() : "";
    var website = normalizeUrl(websiteInput ? websiteInput.value : "");
    var target = targetInput ? String(targetInput.value || "").trim() : "";
    var notes = notesInput ? String(notesInput.value || "").trim() : "";

    if (!isValidEmail(email)) {
      markInvalid(emailInput, true);
      setError("Enter a valid work email.");
      if (emailInput) emailInput.focus();
      return;
    }
    if (!website) {
      markInvalid(websiteInput, true);
      setError("Enter a web address like amazon.com or https://amazon.com.");
      if (websiteInput) websiteInput.focus();
      return;
    }
    if (!target) {
      markInvalid(targetInput, true);
      setError("Tell us who you sell to.");
      if (targetInput) targetInput.focus();
      return;
    }

    if (websiteInput) websiteInput.value = website;
    if (submitBtn) submitBtn.disabled = true;

    fetch(apiUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email,
        website: website,
        target_buyer: target,
        notes: notes,
        company_fax: "",
        form_ts: tsInput ? tsInput.value : "",
        source: "homepage-sample"
      })
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok && data && data.ok, data: data };
        }).catch(function () {
          return { ok: false, data: null };
        });
      })
      .then(function (out) {
        if (!out.ok) {
          setError("We could not save that request just now. You can email us instead.");
          if (submitBtn) submitBtn.disabled = false;
          return;
        }
        if (window.HiredRepGA) window.HiredRepGA.trackSampleFormSubmit();
        showConfirm(website, email);
      })
      .catch(function () {
        setError("We could not save that request just now. You can email us instead.");
        if (submitBtn) submitBtn.disabled = false;
      });
  });
})();
