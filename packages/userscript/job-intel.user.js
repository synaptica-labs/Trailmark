// ==UserScript==
// @name         Job Intel
// @namespace    https://github.com/job-intel
// @version      0.4.8
// @description  Score job postings against your resume and log applications locally
// @author       Job Intel
// @match        https://www.linkedin.com/jobs/*
// @match        https://linkedin.com/jobs/*
// @match        https://www.upwork.com/jobs/*
// @match        https://upwork.com/jobs/*
// @match        https://www.upwork.com/nx/search/jobs/*
// @match        https://upwork.com/nx/search/jobs/*
// @grant        GM_xmlhttpRequest
// @grant        GM_addElement
// @grant        GM_setValue
// @grant        GM_getValue
// @connect      127.0.0.1
// @connect      localhost
// @run-at       document-idle
// ==/UserScript==
//
// Intentionally has no @require. Tampermonkey refuses to run a script whose
// required resource fails to fetch, which made a CDN hiccup look like the
// widget was broken. Since this only targets LinkedIn and Upwork, reading the
// posting from known containers is both more reliable and more accurate than a
// general-purpose article extractor.

(function () {
  "use strict";

  const DEFAULT_API_BASE = "http://127.0.0.1:4173";
  const TOKEN_KEY = "jobintel_api_token";
  const API_BASE_KEY = "jobintel_api_base";
  const VERSION = "0.4.8";

  // Logged unconditionally: when the widget doesn't appear, the only way to
  // tell "script never ran" from "script ran but drew nothing" is a marker in
  // the console. Filter DevTools by "Job Intel".
  function log(...args) {
    console.log(`[Job Intel ${VERSION}]`, ...args);
  }

  log("script loaded on", location.href);

  function getApiBase() {
    const stored = GM_getValue(API_BASE_KEY, DEFAULT_API_BASE);
    return typeof stored === "string" ? stored.replace(/\/$/, "") : DEFAULT_API_BASE;
  }

  function setApiBase(url) {
    GM_setValue(API_BASE_KEY, url.replace(/\/$/, ""));
  }

  function getToken() {
    return GM_getValue(TOKEN_KEY, "");
  }

  function setToken(token) {
    GM_setValue(TOKEN_KEY, token);
  }

  function apiRequest(method, path, body) {
    return new Promise((resolve, reject) => {
      const token = getToken();
      if (!token) {
        reject(new Error("API token not set. Open widget settings to configure."));
        return;
      }

      const apiBase = getApiBase();

      GM_xmlhttpRequest({
        method,
        url: `${apiBase}${path}`,
        headers: {
          "Content-Type": "application/json",
          "x-jobintel-token": token,
        },
        data: body ? JSON.stringify(body) : undefined,
        // Without a timeout a stalled backend leaves this promise unsettled,
        // so the widget's buttons would stay disabled until a page reload.
        timeout: 120000,
        ontimeout() {
          reject(new Error("Request timed out. Is the backend still running?"));
        },
        onload(response) {
          try {
            const data = JSON.parse(response.responseText);
            if (response.status === 409 && data.duplicate) {
              resolve(data);
              return;
            }
            if (response.status >= 400) {
              reject(new Error(data.error || `HTTP ${response.status}`));
            } else {
              resolve(data);
            }
          } catch {
            reject(new Error(`Invalid response: ${response.responseText.slice(0, 100)}`));
          }
        },
        onerror() {
          reject(
            new Error(
              `Backend unreachable at ${apiBase}. Is it running? Try: npm run dev:backend`,
            ),
          );
        },
      });
    });
  }

  function detectPlatform() {
    if (location.hostname.includes("linkedin")) return "linkedin";
    if (location.hostname.includes("upwork")) return "upwork";
    return "other";
  }

  /**
   * Upwork ciphertext job id (e.g. ~021964708900582486255) from any known path.
   */
  function extractUpworkJobId(pathname) {
    const direct = pathname.match(/\/jobs\/(~[0-9a-zA-Z]+)/);
    if (direct) return direct[1];

    const nxDetail = pathname.match(/\/details\/(~[0-9a-zA-Z]+)/);
    if (nxDetail) return nxDetail[1];

    const anywhere = pathname.match(/(~[0-9a-zA-Z]{10,})/);
    return anywhere ? anywhere[1] : null;
  }

  function canonicalUpworkJobUrl() {
    const id = extractUpworkJobId(location.pathname);
    if (id) return `https://www.upwork.com/jobs/${id}`;
    return null;
  }

  /**
   * A stable URL for the job currently on screen.
   *
   * Browsing LinkedIn from search or recommendations puts the job id in
   * ?currentJobId and appends tracking params (origin, refId,
   * originToLandingJobPostings) that change on every visit. Sending the raw
   * href would make the backend treat one posting as endlessly new, so it
   * would re-run the LLM and pile up duplicate rows. Collapsing to the
   * canonical /jobs/view/<id> form keeps caching and dedupe working from any
   * entry point.
   */
  function canonicalJobUrl() {
    if (location.hostname.includes("linkedin")) {
      const fromPath = location.pathname.match(/\/jobs\/view\/(\d+)/);
      const id =
        (fromPath && fromPath[1]) ||
        new URLSearchParams(location.search).get("currentJobId");
      if (id && /^\d+$/.test(id)) {
        return `https://www.linkedin.com/jobs/view/${id}`;
      }
    }

    if (location.hostname.includes("upwork")) {
      const canonical = canonicalUpworkJobUrl();
      if (canonical) return canonical;
    }

    // Unknown shape: drop the query rather than key the cache on noise.
    return `${location.origin}${location.pathname}`;
  }

  function isLinkedInHost(hostname) {
    return hostname.includes("linkedin.com");
  }

  /**
   * Best link to return to when you want to finish or revisit an application.
   * Prefers external company ATS URLs, then LinkedIn Easy Apply anchors, then
   * the job posting URL as a stable fallback.
   */
  function detectApplyUrl() {
    const jobUrl = canonicalJobUrl();

    if (location.hostname.includes("linkedin")) {
      const inApplyArea = (el) =>
        Boolean(
          el.closest(
            ".jobs-s-apply, .jobs-apply-button--top-card, .jobs-unified-top-card",
          ) ||
            el.classList?.contains("jobs-apply-button") ||
            el.closest(".jobs-apply-button"),
        );

      // External apply (company site) beats Easy Apply when both are present.
      for (const a of document.querySelectorAll('a[href^="http"]')) {
        try {
          const u = new URL(a.href);
          if (isLinkedInHost(u.hostname)) continue;
          const label = (a.textContent || "").trim().toLowerCase();
          if (
            inApplyArea(a) ||
            label === "apply" ||
            label.includes("apply on company")
          ) {
            return a.href;
          }
        } catch {
          /* skip malformed href */
        }
      }

      // Easy Apply / Apply with LinkedIn anchors.
      for (const a of document.querySelectorAll('a[href*="linkedin.com"]')) {
        const label = (a.textContent || "").trim().toLowerCase();
        if (
          label.includes("easy apply") ||
          label.includes("apply with linkedin") ||
          (label === "apply" && (a.href.includes("/apply") || inApplyArea(a)))
        ) {
          return a.href;
        }
      }

      // Easy Apply is often a button with no href — the posting URL is where
      // LinkedIn opens the application modal from.
      for (const el of document.querySelectorAll("button, a")) {
        const label = (el.textContent || "").trim().toLowerCase();
        if (
          (label.includes("easy apply") || label.includes("apply with linkedin")) &&
          inApplyArea(el)
        ) {
          return jobUrl;
        }
      }

      // Last resort on LinkedIn: any Apply control in the top card.
      for (const a of document.querySelectorAll("a[href]")) {
        if ((a.textContent || "").trim().toLowerCase() === "apply" && inApplyArea(a)) {
          return a.href;
        }
      }
    }

    if (location.hostname.includes("upwork")) {
      const link = document.querySelector(
        'a[href*="submit-proposal"], a[href*="/proposals/"]',
      );
      if (link?.href) return link.href;
    }

    return jobUrl;
  }

  // On a search or collections page the posting sits in a side pane while the
  // rest of the page lists other jobs, so a whole-page read would send the
  // wrong text to the LLM. Known containers are tried first, longest match
  // wins, and anything unrecognised falls back to the main region and then to
  // manual paste. Selectors are best-effort; these sites rename them freely.
  const JOB_PANE_SELECTORS = [
    // LinkedIn — search split-pane and standalone job view (2025–2026 layouts)
    ".jobs-search__job-details--container",
    ".jobs-search__job-details",
    '[componentkey^="JobDetails_AboutTheJob"]',
    ".job-details-jobs-unified-top-card",
    ".jobs-unified-top-card",
    ".jobs-details",
    ".jobs-details__main-content",
    ".job-view-layout",
    "#job-details",
    ".jobs-description__content",
    ".show-more-less-html__markup",
    ".jobs-box__html-content",
    // Upwork
    '[data-test="job-description"]',
    '[data-test="Description"]',
    ".job-details-content",
  ];

  function readText(el) {
    return el && el.innerText ? el.innerText.trim() : "";
  }

  function extractFromJobPane() {
    // Longest match rather than first, because these pages often contain both
    // a short summary block and the full description.
    let best = "";
    for (const selector of JOB_PANE_SELECTORS) {
      for (const el of document.querySelectorAll(selector)) {
        const text = readText(el);
        if (text.length > best.length) best = text;
      }
    }
    return best.length >= 200 ? best : null;
  }

  function extractFromMainRegion() {
    for (const selector of ["main", "[role=main]", "article"]) {
      const text = readText(document.querySelector(selector));
      if (text.length >= 200) return text;
    }
    return null;
  }

  function getPageText() {
    return extractFromJobPane() || extractFromMainRegion();
  }

  // LinkedIn enforces Trusted Types and routes every HTML string — innerHTML,
  // DOMParser, insertAdjacentHTML — through createHTML, which strips <style> and
  // leaves the rest as visible text. The widget is built with createElement and
  // textContent only; no HTML parsing anywhere.
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    const { id, className, text, attrs, style } = props;
    if (id) node.id = id;
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        node.setAttribute(key, value);
      }
    }
    if (style) {
      for (const [key, value] of Object.entries(style)) {
        node.style[key] = value;
      }
    }
    for (const child of children.flat()) {
      if (child != null) node.appendChild(child);
    }
    return node;
  }

  function clear(node) {
    node.textContent = "";
  }

  const WIDGET_CSS = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .widget {
      width: 320px; background: #1a1a2e; color: #eee;
      border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,0.4);
      overflow: hidden; font-size: 13px;
    }
    .header {
      background: #16213e; padding: 10px 14px; cursor: move;
      display: flex; justify-content: space-between; align-items: center;
      user-select: none;
    }
    .header h3 { font-size: 14px; font-weight: 600; }
    .header-actions { display: flex; gap: 6px; align-items: center; }
    .toggle-btn {
      background: none; border: none; color: #aaa;
      cursor: pointer; font-size: 18px; line-height: 1;
    }
    .body { padding: 14px; }
    .body.collapsed { display: none; }
    button.action {
      width: 100%; padding: 10px; border: none; border-radius: 8px;
      font-size: 13px; font-weight: 600; cursor: pointer; margin-bottom: 8px;
    }
    .btn-primary { background: #0f3460; color: #fff; }
    .btn-primary:hover { background: #1a4a7a; }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-secondary { background: #2a2a3e; color: #ccc; }
    .btn-secondary:hover { background: #3a3a4e; }
    .btn-secondary:disabled { opacity: 0.5; cursor: not-allowed; }
    .notice {
      background: #4a3800; border: 1px solid #8a6d00;
      padding: 8px; border-radius: 6px; font-size: 11px; margin-top: 8px;
    }
    .warning {
      background: #5c1010; border: 1px solid #b71c1c;
      padding: 8px; border-radius: 6px; font-size: 11px; margin-top: 8px;
      color: #ffcdd2;
    }
    .reliability {
      padding: 8px; border-radius: 6px; font-size: 11px; margin-top: 8px;
      border: 1px solid #444;
    }
    .reliability.risk {
      background: #5c1010; border-color: #b71c1c; color: #ffcdd2;
    }
    .reliability.caution {
      background: #4a3800; border-color: #8a6d00; color: #ffe082;
    }
    .reliability.good {
      background: #1b3a1f; border-color: #2e7d32; color: #c8e6c9;
    }
    .reliability.neutral {
      background: #1a2332; border-color: #334155; color: #cbd5e1;
    }
    .btn-success { background: #1b5e20; color: #fff; }
    .btn-success:hover { background: #2e7d32; }
    .result { margin-top: 10px; }
    .score {
      font-size: 28px; font-weight: 700; color: #4fc3f7;
      text-align: center; margin: 8px 0;
    }
    .score-label { text-align: center; color: #aaa; font-size: 11px; }
    .skills { margin-top: 8px; }
    .skills h4 {
      font-size: 11px; color: #aaa; margin-bottom: 4px;
      text-transform: uppercase;
    }
    .skill-tag {
      display: inline-block; padding: 2px 8px; border-radius: 4px;
      font-size: 11px; margin: 2px;
    }
    .matched { background: #1b5e20; }
    .missing { background: #b71c1c; }
    .gap { background: #6a1b9a; }
    .neutral { background: #2a2a3e; color: #ccc; }
    .error {
      background: #b71c1c33; border: 1px solid #b71c1c;
      padding: 8px; border-radius: 6px; font-size: 12px; margin-top: 8px;
    }
    .paste-area {
      width: 100%; height: 80px; background: #0d1117; color: #eee;
      border: 1px solid #333; border-radius: 6px; padding: 8px;
      font-size: 12px; resize: vertical; margin-bottom: 8px;
    }
    select {
      width: 100%; padding: 8px; background: #0d1117; color: #eee;
      border: 1px solid #333; border-radius: 6px; margin-bottom: 8px;
      font-size: 12px;
    }
    .settings { margin-top: 8px; }
    .settings input {
      width: 100%; padding: 6px 8px; background: #0d1117; color: #eee;
      border: 1px solid #333; border-radius: 6px; font-size: 11px;
      margin-bottom: 4px;
    }
    .settings label { font-size: 11px; color: #aaa; }
    .hidden { display: none; }
    .loading { text-align: center; color: #aaa; padding: 12px; }
    .meta { font-size: 11px; color: #888; margin-top: 6px; }
    .step-label {
      font-size: 10px; color: #888; text-transform: uppercase;
      letter-spacing: 0.05em; margin: 10px 0 6px;
    }
    .paste-hint { font-size: 11px; color: #aaa; margin-bottom: 6px; }
  `;

  function mountWidgetDom(shadow) {
    const style = document.createElement("style");
    style.textContent = WIDGET_CSS;
    shadow.appendChild(style);

    const pasteHint = el("p", {
      className: "paste-hint",
      text: "Couldn't find the job description on this page — paste it below:",
    });

    const widget = el(
      "div",
      { className: "widget" },
      el(
        "div",
        { id: "drag-handle", className: "header" },
        el("h3", { text: "Job Intel" }),
        el(
          "div",
          { className: "header-actions" },
          el("button", { id: "settings-btn", className: "toggle-btn", text: "⚙" }),
          el("button", { id: "collapse-btn", className: "toggle-btn", text: "−" }),
        ),
      ),
      el(
        "div",
        { id: "widget-body", className: "body" },
        el(
          "div",
          { id: "settings-panel", className: "settings" },
          el("label", { text: "Backend URL" }),
          el("input", {
            id: "api-base-input",
            attrs: {
              type: "url",
              placeholder: DEFAULT_API_BASE,
            },
          }),
          el("label", { text: "API Token (from .env)" }),
          el("input", {
            id: "token-input",
            attrs: { type: "password", placeholder: "Paste your API token" },
          }),
          el("button", {
            id: "save-token-btn",
            className: "action btn-primary",
            text: "Save settings",
            style: { marginTop: "4px" },
          }),
          el("div", { id: "settings-error", className: "warning hidden" }),
        ),
        el(
          "div",
          { id: "main-panel", className: "hidden" },
          el("button", {
            id: "extract-btn",
            className: "action btn-primary",
            text: "Get job details",
          }),
          el("button", {
            id: "reread-btn",
            className: "action btn-secondary hidden",
            text: "Re-read (fresh LLM)",
          }),
          el(
            "div",
            { id: "paste-fallback", className: "hidden" },
            pasteHint,
            el("textarea", {
              id: "manual-text",
              className: "paste-area",
              attrs: { placeholder: "Paste job description here..." },
            }),
          ),
          el("div", { id: "details-panel", className: "result hidden" }),
          el(
            "div",
            { id: "score-step-panel", className: "hidden" },
            el("p", { className: "step-label", text: "Score against resume" }),
            el("select", { id: "score-resume-select" }, el("option", { attrs: { value: "" }, text: "Loading resumes..." })),
            el("button", {
              id: "score-btn",
              className: "action btn-primary",
              text: "Score against resume",
            }),
          ),
          el("div", { id: "result-panel", className: "result hidden" }),
          el(
            "div",
            { id: "apply-panel", className: "hidden" },
            el("select", { id: "resume-select" }, el("option", { attrs: { value: "" }, text: "Select resume..." })),
            el("button", {
              id: "apply-btn",
              className: "action btn-success",
              text: "Mark as applied",
            }),
          ),
        ),
      ),
    );

    shadow.appendChild(widget);
  }

  function resetSelect(select, placeholder) {
    clear(select);
    select.appendChild(el("option", { attrs: { value: "" }, text: placeholder }));
  }

  function appendSkillsSection(parent, title, skills, className) {
    const section = el("div", { className: "skills" }, el("h4", { text: title }));
    if (!skills || skills.length === 0) {
      section.appendChild(el("span", { text: "None", style: { color: "#666" } }));
    } else {
      for (const skill of skills) {
        section.appendChild(el("span", { className: `skill-tag ${className}`, text: skill }));
      }
    }
    parent.appendChild(section);
  }

  // Keep in sync with APPLICATION_STATUS_LABELS in @job-intel/shared.
  const STATUS_LABELS = {
    applied: "Applied",
    response: "Next step received",
    shortlisted: "Shortlisted",
    interview: "Interview",
    offer: "Offer",
    rejected: "Rejected",
    no_reply: "No reply",
    withdrawn: "Withdrawn",
    dead: "Dead / closed",
  };

  function companyReliabilitySummary(note) {
    if (!note) return "";
    const parts = [];
    if (note.flag) {
      const riskFlags = new Set(["fraud", "scam", "blacklist"]);
      if (riskFlags.has(note.flag)) {
        parts.push(`Company flagged as ${note.flag}`);
      } else if (note.flag === "good") {
        parts.push("Company marked as trustworthy");
      } else {
        parts.push(`Company marked ${note.flag}`);
      }
    }
    if (note.rating != null) {
      parts.push(`Your rating: ${note.rating}/5`);
    }
    if (note.notes?.trim()) {
      parts.push(note.notes.trim());
    }
    return parts.join(" · ");
  }

  function companyReliabilityClass(flag) {
    const riskFlags = new Set(["fraud", "scam", "blacklist"]);
    if (flag && riskFlags.has(flag)) return "reliability risk";
    if (flag === "caution") return "reliability caution";
    if (flag === "good") return "reliability good";
    return "reliability neutral";
  }

  function getScoreResumeIds(scoreResumeSelect, resumes) {
    const selected = scoreResumeSelect.value;
    if (selected && selected !== "all") return [selected];
    if (resumes.length === 1) return [resumes[0].id];
    return undefined;
  }

  function renderCompanyReliability(panel, note) {
    if (!note || (!note.flag && note.rating == null)) return;
    const text = companyReliabilitySummary(note);
    if (!text) return;
    panel.appendChild(
      el("div", {
        className: companyReliabilityClass(note.flag),
        text,
      }),
    );
  }

  function renderJobDetails(panel, { extraction, extractResult, intel }) {
    clear(panel);
    panel.classList.remove("hidden");

    const company = extraction.company ? ` at ${extraction.company}` : "";
    panel.appendChild(
      el("div", { className: "meta", text: `${extraction.title}${company}` }),
    );

    if (extractResult.cached) {
      panel.appendChild(
        el("div", {
          className: "notice",
          text: extractResult.staleContent
            ? "Cached — page changed. Use Re-read for a fresh extraction."
            : "Cached — no LLM call was made.",
        }),
      );
    }

    const dup = extractResult.possibleDuplicateOf;
    if (dup) {
      const dupCompany = dup.company ? ` at ${dup.company}` : "";
      panel.appendChild(
        el("div", {
          className: "notice",
          text: `Repost of "${dup.title}"${dupCompany} in your history.`,
        }),
      );
    }

    if (intel) {
      renderCompanyReliability(panel, intel.companyNote);
      if (intel.thisJobApplication) {
        const prior = intel.thisJobApplication;
        const status = STATUS_LABELS[prior.status] || prior.status;
        panel.appendChild(
          el("div", {
            className: "warning",
            text: `Already applied on ${new Date(prior.appliedAt).toLocaleDateString()} (${status}).`,
          }),
        );
      }
    }

    if (extraction.descriptionSummary) {
      panel.appendChild(el("div", { className: "meta", text: extraction.descriptionSummary }));
    }

    const metaBits = [];
    if (extraction.location) metaBits.push(extraction.location);
    if (extraction.isRemote === true) metaBits.push("Remote");
    if (extraction.seniority) metaBits.push(extraction.seniority);
    if (extraction.opportunityType) metaBits.push(extraction.opportunityType);
    if (metaBits.length > 0) {
      panel.appendChild(el("div", { className: "meta", text: metaBits.join(" · ") }));
    }

    appendSkillsSection(panel, "Required", extraction.requiredSkills, "neutral");
    if (extraction.preferredSkills?.length > 0) {
      appendSkillsSection(panel, "Preferred", extraction.preferredSkills, "neutral");
    }
  }

  function renderScoreResult(panel, { best, allScores, scoreResumeId, intel }) {
    clear(panel);
    panel.classList.remove("hidden");

    if (best.scorable) {
      panel.appendChild(el("div", { className: "score", text: `${best.score}%` }));
      panel.appendChild(
        el("div", {
          className: "score-label",
          text: `Match with "${best.resumeLabel}"`,
        }),
      );
    } else {
      panel.appendChild(
        el("div", {
          className: "notice",
          text: "No skills were listed in this posting, so it can't be scored.",
        }),
      );
    }

    if (allScores && scoreResumeId === "all" && allScores.length > 1) {
      const section = el("div", { className: "skills" }, el("h4", { text: "All resume scores" }));
      for (const row of allScores) {
        section.appendChild(
          el("span", {
            className: "skill-tag gap",
            text: `${row.resumeLabel}: ${row.scorable ? `${row.score}%` : "—"}`,
          }),
        );
      }
      panel.appendChild(section);
    }

    appendSkillsSection(panel, "Matched", best.matchedSkills, "matched");
    appendSkillsSection(panel, "Missing", best.missingSkills, "missing");

    const gaps = best.experienceGaps ?? [];
    if (gaps.length > 0) {
      const section = el("div", { className: "skills" }, el("h4", { text: "Experience gaps" }));
      for (const gap of gaps) {
        const have =
          gap.resumeYears == null ? "unknown" : `${gap.resumeYears}y`;
        section.appendChild(
          el("span", {
            className: "skill-tag gap",
            text: `${gap.skill}: need ${gap.requiredYears}y, have ${have}`,
          }),
        );
      }
      panel.appendChild(section);
    }
  }

  const WIDGET_HOST_ID = "job-intel-widget-host";
  const WIDGET_HOST_STYLE = {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    zIndex: "2147483647",
    fontFamily: "system-ui, sans-serif",
  };

  function widgetHostPresent() {
    return Boolean(document.getElementById(WIDGET_HOST_ID));
  }

  function appendWidgetHost(host) {
    const parent = document.body || document.documentElement;
    parent.appendChild(host);
    return host.attachShadow({ mode: "closed" });
  }

  /**
   * Tampermonkey's GM_addElement(isolate:true) often fails on LinkedIn with
   * "failed to find created element" and returns null. Try it, then fall back
   * to a normal DOM host so the widget still mounts.
   */
  function createWidgetHost() {
    const parent = document.body || document.documentElement;

    if (typeof GM_addElement === "function" && parent) {
      for (const isolate of [false, true]) {
        try {
          const host = GM_addElement("div", {
            id: WIDGET_HOST_ID,
            parent,
            isolate,
            style: WIDGET_HOST_STYLE,
          });
          if (!host) {
            log(`GM_addElement(isolate=${isolate}) returned no element`);
            continue;
          }
          let shadow = host.shadowRoot;
          if (!shadow) {
            try {
              shadow = host.attachShadow({ mode: "closed" });
            } catch {
              /* host may already have a closed root from isolate mode */
            }
          }
          if (shadow && (host.isConnected || document.getElementById(WIDGET_HOST_ID))) {
            log(`widget host via GM_addElement (isolate=${isolate})`);
            return { host, shadow };
          }
          log(`GM_addElement(isolate=${isolate}) produced unusable host`);
        } catch (err) {
          log(`GM_addElement(isolate=${isolate}) threw:`, err);
        }
      }
    }

    const host = document.createElement("div");
    host.id = WIDGET_HOST_ID;
    for (const [key, value] of Object.entries(WIDGET_HOST_STYLE)) {
      host.style[key] = value;
    }
    const shadow = appendWidgetHost(host);
    log("widget host via DOM fallback");
    return { host, shadow };
  }

  function createWidget() {
    const { host, shadow } = createWidgetHost();
    if (!host || !shadow) {
      throw new Error("Could not create widget host element");
    }

    mountWidgetDom(shadow);

    const collapseBtn = shadow.getElementById("collapse-btn");
    const settingsBtn = shadow.getElementById("settings-btn");
    const widgetBody = shadow.getElementById("widget-body");
    const dragHandle = shadow.getElementById("drag-handle");
    const tokenInput = shadow.getElementById("token-input");
    const apiBaseInput = shadow.getElementById("api-base-input");
    const saveTokenBtn = shadow.getElementById("save-token-btn");
    const settingsError = shadow.getElementById("settings-error");
    const settingsPanel = shadow.getElementById("settings-panel");
    const mainPanel = shadow.getElementById("main-panel");
    const extractBtn = shadow.getElementById("extract-btn");
    const rereadBtn = shadow.getElementById("reread-btn");
    const scoreBtn = shadow.getElementById("score-btn");
    const pasteFallback = shadow.getElementById("paste-fallback");
    const manualText = shadow.getElementById("manual-text");
    const detailsPanel = shadow.getElementById("details-panel");
    const scoreStepPanel = shadow.getElementById("score-step-panel");
    const resultPanel = shadow.getElementById("result-panel");
    const applyPanel = shadow.getElementById("apply-panel");
    const resumeSelect = shadow.getElementById("resume-select");
    const scoreResumeSelect = shadow.getElementById("score-resume-select");
    const applyBtn = shadow.getElementById("apply-btn");

    let currentCacheId = null;
    let cachedResumes = [];
    let lastExtraction = null;
    let lastExtractResult = null;
    let lastJobIntel = null;
    let collapsed = false;

    collapseBtn.addEventListener("click", () => {
      collapsed = !collapsed;
      widgetBody.classList.toggle("collapsed", collapsed);
      collapseBtn.textContent = collapsed ? "+" : "−";
    });

    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    dragHandle.addEventListener("mousedown", (e) => {
      if (e.target === collapseBtn) return;
      isDragging = true;
      const rect = host.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      host.style.bottom = "auto";
      host.style.right = "auto";
    });

    document.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      host.style.left = `${e.clientX - offsetX}px`;
      host.style.top = `${e.clientY - offsetY}px`;
    });

    document.addEventListener("mouseup", () => {
      isDragging = false;
    });

    function showError(msg) {
      resultPanel.classList.remove("hidden");
      clear(resultPanel);
      resultPanel.appendChild(el("div", { className: "error", text: msg }));
    }

    settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      settingsError.classList.add("hidden");
      settingsError.textContent = "";
      apiBaseInput.value = getApiBase();
      tokenInput.value = getToken();
      settingsPanel.classList.remove("hidden");
      mainPanel.classList.add("hidden");
    });

    function initSettings() {
      apiBaseInput.value = getApiBase();
      if (getToken()) {
        settingsPanel.classList.add("hidden");
        mainPanel.classList.remove("hidden");
      } else {
        settingsPanel.classList.remove("hidden");
        mainPanel.classList.add("hidden");
      }
    }

    saveTokenBtn.addEventListener("click", () => {
      settingsError.classList.add("hidden");
      settingsError.textContent = "";

      const token = tokenInput.value.trim();
      const apiBase = apiBaseInput.value.trim() || DEFAULT_API_BASE;
      try {
        const parsed = new URL(apiBase);
        if (!["http:", "https:"].includes(parsed.protocol)) {
          throw new Error("unsupported protocol");
        }
      } catch {
        settingsError.textContent = "Backend URL must be a valid http(s) URL.";
        settingsError.classList.remove("hidden");
        return;
      }

      setApiBase(apiBase);
      if (token) setToken(token);

      if (!getToken()) {
        settingsError.textContent = "API token is required.";
        settingsError.classList.remove("hidden");
        return;
      }

      initSettings();
      void loadResumes();
    });

    async function loadResumes() {
      try {
        const resumes = await apiRequest("GET", "/api/resumes");
        cachedResumes = resumes;
        resetSelect(scoreResumeSelect, "Select resume...");
        resetSelect(resumeSelect, "Select resume...");
        if (resumes.length > 1) {
          const allOpt = document.createElement("option");
          allOpt.value = "all";
          allOpt.textContent = "All resumes (show best match)";
          scoreResumeSelect.appendChild(allOpt);
        }
        for (const r of resumes) {
          const scoreOpt = document.createElement("option");
          scoreOpt.value = r.id;
          scoreOpt.textContent = r.label;
          scoreResumeSelect.appendChild(scoreOpt);

          const applyOpt = document.createElement("option");
          applyOpt.value = r.id;
          applyOpt.textContent = r.label;
          resumeSelect.appendChild(applyOpt);
        }
        if (resumes.length >= 1) {
          scoreResumeSelect.value = resumes[0].id;
          resumeSelect.value = resumes[0].id;
        }
      } catch {
        // resumes not loaded yet — user can still score
      }
    }

    function getJobText() {
      const manual = manualText.value.trim();
      if (manual.length >= 50) return manual;
      return getPageText();
    }

    async function runExtract(forceRescore) {
      const text = getJobText();
      if (!text) {
        pasteFallback.classList.remove("hidden");
        showError(
          "Couldn't find the job description on this page. Paste it above.",
        );
        return;
      }

      extractBtn.disabled = true;
      rereadBtn.disabled = true;
      detailsPanel.classList.remove("hidden");
      clear(detailsPanel);
      detailsPanel.appendChild(el("div", { className: "loading", text: "Reading job..." }));
      resultPanel.classList.add("hidden");
      applyPanel.classList.add("hidden");

      try {
        const extractResult = await apiRequest("POST", "/api/extract", {
          rawText: text,
          sourcePlatform: detectPlatform(),
          sourceUrl: canonicalJobUrl(),
          forceRescore: Boolean(forceRescore),
        });

        currentCacheId = extractResult.cacheId;
        lastExtraction = extractResult.extraction;
        lastExtractResult = extractResult;
        lastJobIntel = await apiRequest(
          "GET",
          `/api/extract-cache/${currentCacheId}/intel`,
        );

        renderJobDetails(detailsPanel, {
          extraction: lastExtraction,
          extractResult,
          intel: lastJobIntel,
        });

        scoreStepPanel.classList.remove("hidden");
        rereadBtn.classList.remove("hidden");
        if (cachedResumes.length === 0) await loadResumes();
      } catch (err) {
        showError(err.message);
      } finally {
        extractBtn.disabled = false;
        rereadBtn.disabled = false;
      }
    }

    async function runScoreOnly() {
      if (!currentCacheId) return;
      if (!scoreResumeSelect.value) {
        showError("Select a resume to score against.");
        return;
      }

      scoreBtn.disabled = true;
      resultPanel.classList.remove("hidden");
      clear(resultPanel);
      resultPanel.appendChild(el("div", { className: "loading", text: "Scoring..." }));

      try {
        const scoreBody = { cacheId: currentCacheId };
        const resumeIds = getScoreResumeIds(scoreResumeSelect, cachedResumes);
        if (resumeIds) scoreBody.resumeIds = resumeIds;

        const scoreResult = await apiRequest("POST", "/api/score", scoreBody);
        const scoreResumeId = scoreResumeSelect.value || "all";

        renderScoreResult(resultPanel, {
          best: scoreResult.bestMatch,
          allScores: scoreResult.allScores,
          scoreResumeId,
          intel: lastJobIntel ?? scoreResult.intel,
        });

        if (scoreResumeId !== "all") {
          resumeSelect.value = scoreResumeId;
        } else if (scoreResult.bestMatch?.resumeId) {
          resumeSelect.value = scoreResult.bestMatch.resumeId;
        }

        applyPanel.classList.remove("hidden");
      } catch (err) {
        showError(err.message);
      } finally {
        scoreBtn.disabled = false;
      }
    }

    extractBtn.addEventListener("click", () => runExtract(false));
    rereadBtn.addEventListener("click", () => runExtract(true));
    scoreBtn.addEventListener("click", () => runScoreOnly());

    scoreResumeSelect.addEventListener("change", () => {
      const selected = scoreResumeSelect.value;
      if (selected && selected !== "all") {
        resumeSelect.value = selected;
      }
      if (currentCacheId && !resultPanel.classList.contains("hidden")) {
        void runScoreOnly();
      }
    });

    applyBtn.addEventListener("click", async () => {
      const resumeId = resumeSelect.value;
      if (!resumeId || !currentCacheId) {
        showError("Select a resume first.");
        return;
      }

      applyBtn.disabled = true;
      try {
        const body = {
          cacheId: currentCacheId,
          resumeId,
          appliedVia: detectPlatform(),
          applyUrl: detectApplyUrl(),
        };

        const result = await apiRequest("POST", "/api/applications", body);

        if (result.duplicate) {
          if (!window.confirm(result.message)) {
            return;
          }
          body.forceDuplicate = true;
          await apiRequest("POST", "/api/applications", body);
        }

        applyBtn.textContent = "Applied!";
        applyBtn.style.background = "#2e7d32";
      } catch (err) {
        showError(err.message);
      } finally {
        applyBtn.disabled = false;
      }
    });

    // LinkedIn and Upwork swap jobs via pushState without reloading, so the
    // widget would otherwise keep the previous job's id and score. Applying
    // then logs against the job the user already navigated away from.
    function resetForNewJob() {
      currentCacheId = null;
      lastExtraction = null;
      lastExtractResult = null;
      lastJobIntel = null;
      detailsPanel.classList.add("hidden");
      detailsPanel.textContent = "";
      scoreStepPanel.classList.add("hidden");
      resultPanel.classList.add("hidden");
      resultPanel.textContent = "";
      rereadBtn.classList.add("hidden");
      applyPanel.classList.add("hidden");
      applyBtn.disabled = false;
      applyBtn.textContent = "Mark as applied";
      applyBtn.style.background = "";
      manualText.value = "";
      pasteFallback.classList.add("hidden");
    }

    // pushState fires no event, so the URL is polled. History patching is
    // avoided here because these sites also navigate via replaceState.
    // Compared canonically so that filter and tracking param churn on a search
    // page doesn't wipe a score the user is still looking at.
    let lastJobUrl = canonicalJobUrl();
    setInterval(() => {
      const current = canonicalJobUrl();
      if (current === lastJobUrl) return;
      lastJobUrl = current;
      resetForNewJob();
      if (!getPageText()) pasteFallback.classList.remove("hidden");
    }, 1000);

    if (!getPageText()) {
      pasteFallback.classList.remove("hidden");
    }

    initSettings();
    if (getToken()) loadResumes();
  }

  let bootedAt = 0;

  // Guard against a second widget if the script is re-injected.
  function boot() {
    if (widgetHostPresent()) return;
    try {
      createWidget();
      bootedAt = Date.now();
      log("widget mounted");
    } catch (err) {
      // Surfaced loudly: a silent throw here is indistinguishable from the
      // script never having run.
      console.error("[Job Intel] failed to build widget:", err);
    }
  }

  // These sites re-render aggressively and can drop nodes appended to body,
  // which would remove the widget with no error anywhere. Re-mount if it goes
  // missing — but not during the first seconds after load, when remounting can
  // fight LinkedIn's React hydration and trigger error #418.
  function startWatchdog() {
    setInterval(() => {
      if (Date.now() - bootedAt < 15000) return;
      if (!widgetHostPresent()) {
        log("widget was removed from the page, re-mounting");
        waitForPageStable(boot);
      }
    }, 5000);
  }

  /**
   * LinkedIn hydrates React long after DOMContentLoaded. Wait until the DOM has
   * been quiet for a bit so we do not insert body children mid-hydration.
   */
  function waitForPageStable(callback) {
    const MIN_WAIT_MS = 3500;
    const QUIET_MS = 2000;
    const MAX_WAIT_MS = 20000;
    const started = Date.now();
    let lastMutation = Date.now();

    if (!document.body) {
      setTimeout(() => waitForPageStable(callback), 100);
      return;
    }

    const observer = new MutationObserver(() => {
      lastMutation = Date.now();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
    });

    (function tick() {
      const elapsed = Date.now() - started;
      const quietFor = Date.now() - lastMutation;
      const ready =
        elapsed >= MAX_WAIT_MS ||
        (elapsed >= MIN_WAIT_MS && quietFor >= QUIET_MS);

      if (ready) {
        observer.disconnect();
        callback();
        return;
      }
      setTimeout(tick, 250);
    })();
  }

  // LinkedIn/Upwork hydrate React after DOMContentLoaded. Mounting on body
  // before hydration completes causes their React #418 mismatch errors.
  function scheduleBoot() {
    const run = () => waitForPageStable(() => {
      boot();
      startWatchdog();
    });
    if (document.readyState === "complete") {
      run();
    } else {
      window.addEventListener("load", run, { once: true });
    }
  }

  scheduleBoot();
})();
