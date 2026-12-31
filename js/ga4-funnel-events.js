/**
 * HiredRep GA4 (G-CBBD7RN64V) non-PII funnel event helper.
 *
 * Events:
 *   1.  cta_click
 *   2.  sample_form_view
 *   3.  sample_form_start
 *   4.  sample_form_submit / sample_mailto_fallback_click
 *   5.  signup_view
 *   6.  signup_step1_start
 *   7.  signup_step1_submit / signup_field_error
 *   8.  signup_analyze_result
 *   9.  begin_checkout
 *   10. signup_checkout_return
 *   11. signup_setup_complete
 *   12. sample_report_view / sample_report_cta_click
 *
 * Never transmits email addresses, company names, entered URLs, postal
 * addresses, or resume/Stripe session tokens. Allowlists paid, canceled,
 * and utm_* in page_location. Safe no-op if gtag is blocked.
 */
(function (window, document) {
  "use strict";

  var MEASUREMENT_ID = "G-CBBD7RN64V";
  var SAFE_QUERY_ALLOWLIST = [
    "paid",
    "canceled",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content"
  ];
  var OPTIONAL_STEP1_IDS = [
    "target_customer",
    "sell_geography",
    "differentiator",
    "avg_deal_size"
  ];

  var firedOnce = {};

  function track(eventName, params) {
    if (!eventName || typeof window.gtag !== "function") return;
    try {
      window.gtag("event", eventName, params || {});
    } catch (_err) {
      // Never break user flow if analytics throws
    }
  }

  function trackOnce(key, eventName, params) {
    if (firedOnce[key]) return;
    firedOnce[key] = true;
    track(eventName, params);
  }

  function buildSanitizedPageLocation(loc) {
    var l = loc || window.location;
    var base = l.origin + l.pathname;
    if (!l.search || typeof window.URLSearchParams !== "function") {
      return base;
    }
    var incoming = new window.URLSearchParams(l.search);
    var safe = new window.URLSearchParams();
    for (var i = 0; i < SAFE_QUERY_ALLOWLIST.length; i++) {
      var key = SAFE_QUERY_ALLOWLIST[i];
      var val = incoming.get(key);
      if (val !== null && val !== "") {
        if (key === "paid" || key === "canceled") {
          if (val === "1") safe.set(key, "1");
        } else {
          safe.set(key, String(val).slice(0, 80));
        }
      }
    }
    var qs = safe.toString();
    return qs ? base + "?" + qs : base;
  }

  function configSanitizedPageView(measurementId) {
    if (typeof window.gtag !== "function") return;
    var id = measurementId || MEASUREMENT_ID;
    window.gtag("config", id, {
      page_location: buildSanitizedPageLocation(window.location)
    });
  }

  function countFilledOptionalStep1() {
    var count = 0;
    for (var i = 0; i < OPTIONAL_STEP1_IDS.length; i++) {
      var el = document.getElementById(OPTIONAL_STEP1_IDS[i]);
      if (el && String(el.value || "").trim().length > 0) count++;
    }
    return count;
  }

  function inferCtaLocation(anchor) {
    if (!anchor || !anchor.closest) return "body";
    if (anchor.closest("header, .site-header, nav")) return "nav";
    if (anchor.closest(".mbar")) return "mbar";
    if (anchor.closest(".hero, .page-hero")) return "hero";
    if (anchor.closest(".cta-band")) return "cta_band";
    if (anchor.closest("footer, .site-footer")) return "footer";
    if (anchor.closest("#step-qualified")) return "signup_qualified";
    return "body";
  }

  function bindGlobalCtaClicks() {
    document.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      var link = target.closest("a[href]");
      if (!link) return;

      var href = link.getAttribute("href") || "";
      var path = window.location.pathname || "/";
      var locationTag = inferCtaLocation(link);

      if (href.indexOf("mailto:john@hiredrep.ai") === 0 && link.closest("#sample")) {
        track("sample_mailto_fallback_click", {
          method: "mailto",
          page_path: path
        });
        return;
      }

      if (path.indexOf("dashboard.html") >= 0) {
        if (href.indexOf("#sample") >= 0 || href.indexOf("signup.html") >= 0) {
          track("sample_report_cta_click", {
            cta_target: href.indexOf("#sample") >= 0 ? "sample" : "signup",
            cta_location: locationTag
          });
        }
        return;
      }

      if (href === "#sample" || href === "/#sample" || href === "index.html#sample") {
        track("cta_click", {
          cta_type: "sample",
          cta_location: locationTag,
          page_path: path
        });
      } else if (href === "signup.html" || href === "/signup.html") {
        track("cta_click", {
          cta_type: "signup",
          cta_location: locationTag,
          page_path: path
        });
      }
    });
  }

  function bindSampleSection() {
    var sampleEl = document.getElementById("sample");
    if (!sampleEl) return;

    var path = window.location.pathname || "/";
    if (typeof window.IntersectionObserver === "function") {
      var observer = new window.IntersectionObserver(
        function (entries) {
          for (var i = 0; i < entries.length; i++) {
            if (entries[i].isIntersecting) {
              trackOnce("sample_form_view", "sample_form_view", { page_path: path });
              observer.disconnect();
              break;
            }
          }
        },
        { threshold: 0.25 }
      );
      observer.observe(sampleEl);
    } else {
      trackOnce("sample_form_view", "sample_form_view", { page_path: path });
    }

    var sampleForm = sampleEl.querySelector("form");
    if (sampleForm) {
      sampleForm.addEventListener("focusin", function () {
        trackOnce("sample_form_start", "sample_form_start", { page_path: path });
      });
    }
  }

  function bindSignupPage() {
    var startForm = document.getElementById("start-form");
    if (!startForm) return;

    var params =
      typeof window.URLSearchParams === "function"
        ? new window.URLSearchParams(window.location.search)
        : null;
    var hasResume = Boolean(params && params.get("resume"));
    var paidParam = Boolean(params && params.get("paid") === "1");
    var canceledParam = Boolean(params && params.get("canceled") === "1");

    trackOnce("signup_view", "signup_view", {
      has_resume_token: hasResume
    });

    if (paidParam) {
      trackOnce("signup_checkout_return_paid", "signup_checkout_return", {
        return_status: "paid",
        has_resume_token: hasResume
      });
    } else if (canceledParam) {
      trackOnce("signup_checkout_return_canceled", "signup_checkout_return", {
        return_status: "canceled",
        has_resume_token: hasResume
      });
    }

    startForm.addEventListener("input", function (event) {
      var fieldId = event.target && event.target.id ? String(event.target.id) : "unknown";
      trackOnce("signup_step1_start", "signup_step1_start", {
        first_field: fieldId
      });
    });

    startForm.addEventListener("submit", function () {
      track("signup_step1_submit", {
        optional_fields_filled: countFilledOptionalStep1()
      });
    });
  }

  function bindDashboardPage() {
    var path = window.location.pathname || "";
    if (path.indexOf("dashboard.html") >= 0) {
      trackOnce("sample_report_view", "sample_report_view", {
        page_path: path
      });
    }
  }

  var api = {
    track: track,
    buildSanitizedPageLocation: buildSanitizedPageLocation,
    configSanitizedPageView: configSanitizedPageView,

    trackSampleFormSubmit: function () {
      track("sample_form_submit", {
        method: "form",
        page_path: window.location.pathname || "/"
      });
    },

    trackFieldError: function (stepName, errorType) {
      track("signup_field_error", {
        step: String(stepName || "unknown"),
        error_type: String(errorType || "validation")
      });
    },

    trackAnalyzeResult: function (decision, trialEligible) {
      var normalized =
        decision === "qualified" || decision === "accept" || decision === "returning"
          ? "qualified"
          : decision === "error"
            ? "error"
            : "not_fit";
      track("signup_analyze_result", {
        decision: normalized,
        trial_eligible: Boolean(trialEligible)
      });
    },

    trackBeginCheckout: function (trialEligible, redirectFn) {
      var isTrial = Boolean(trialEligible);
      var done = false;
      function go() {
        if (done) return;
        done = true;
        if (typeof redirectFn === "function") redirectFn();
      }
      if (typeof window.gtag !== "function") {
        go();
        return;
      }
      window.gtag("event", "begin_checkout", {
        currency: "USD",
        value: isTrial ? 0 : 100,
        trial_eligible: isTrial,
        transport_type: "beacon",
        event_callback: go
      });
      window.setTimeout(go, 250);
    },

    trackCheckoutReturn: function (returnStatus, trialEligible) {
      var status = returnStatus === "canceled" ? "canceled" : "paid";
      trackOnce("signup_checkout_return_" + status, "signup_checkout_return", {
        return_status: status,
        trial_eligible: typeof trialEligible === "boolean" ? trialEligible : undefined
      });
    },

    trackSetupComplete: function (sendingPreference) {
      var pref =
        sendingPreference === "gethiredrep_mailbox"
          ? "gethiredrep_mailbox"
          : "client_domain_mailbox";
      track("signup_setup_complete", {
        sending_preference: pref
      });
    }
  };

  window.HiredRepGA = api;

  function init() {
    bindGlobalCtaClicks();
    bindSampleSection();
    bindSignupPage();
    bindDashboardPage();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window, document);
