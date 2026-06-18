const INTERESTS = [
  "security",
  "pentesting",
  "red-team",
  "blue-team",
  "active-directory",
  "web-security",
  "appsec",
  "cloud-security",
  "malware-analysis",
  "reverse-engineering",
  "exploit-dev",
  "vulnerability-research",
  "ctf",
  "bug-bounty",
  "programming",
  "linux",
  "networking",
  "sysadmin",
  "devops",
  "kubernetes",
  "docker",
  "homelab",
  "self-hosting",
  "hardware",
  "radio",
  "ham-radio",
  "weird-web",
  "history",
  "science",
  "retro",
  "osint",
  "threat-intel",
  "forensics",
  "incident-response",
  "open-source",
  "go",
  "python",
  "rust",
  "javascript",
  "databases",
  "sqlite",
  "cli-tools",
  "terminal",
  "funny",
  "memes",
  "art",
  "music",
  "movies",
  "gaming",
  "books",
  "philosophy",
  "psychology",
  "health",
  "fitness",
  "food",
  "travel",
  "photography",
  "design",
  "diy",
  "electronics",
  "privacy",
  "cryptography",
  "social-engineering",
  "crypto",
  "finance",
  "startups",
  "ai",
  "machine-learning",
  "space",
  "nature",
  "politics",
  "news",
  "sports",
  "true-crime",
  "paranormal"
];

const INTEREST_GROUPS = [
  {
    name: "Security & Hacking",
    interests: ["security", "pentesting", "red-team", "blue-team", "active-directory", "web-security", "appsec", "cloud-security", "malware-analysis", "reverse-engineering", "exploit-dev", "vulnerability-research", "ctf", "bug-bounty", "osint", "threat-intel", "forensics", "incident-response", "privacy", "cryptography", "social-engineering"]
  },
  {
    name: "Infrastructure & Systems",
    interests: ["linux", "networking", "sysadmin", "devops", "kubernetes", "docker", "homelab", "self-hosting", "hardware", "radio", "ham-radio", "electronics", "terminal"]
  },
  {
    name: "Programming & Tech",
    interests: ["programming", "go", "python", "rust", "javascript", "databases", "sqlite", "cli-tools", "open-source", "ai", "machine-learning", "startups", "crypto"]
  },
  {
    name: "Culture & Internet",
    interests: ["funny", "memes", "art", "music", "movies", "gaming", "books", "philosophy", "design", "photography"]
  },
  {
    name: "Lifestyle",
    interests: ["psychology", "health", "fitness", "food", "travel", "diy", "sports"]
  },
  {
    name: "Science & Learning",
    interests: ["science", "history", "space", "nature"]
  },
  {
    name: "Current Events",
    interests: ["news", "politics", "finance"]
  },
  {
    name: "Weird & Retro",
    interests: ["weird-web", "retro", "true-crime", "paranormal"]
  }
];

const DEFAULT_SETTINGS = {
  interests: ["security", "pentesting", "programming", "linux", "open-source", "weird-web", "history", "science", "retro", "osint"],
  chaos: 35,
  blockedDomains: [],
  visitedUrls: [],
  likedUrls: [],
  dislikedUrls: [],
  domainScores: {},
  lastStumble: null,
  recentStumbles: [],
  recentDomains: [],
  recentSources: [],
  userSources: [],
  sourceStates: {},
  feedCache: {},
  lastFeedRefreshAt: "",
  feedCacheTtlMs: 6 * 60 * 60 * 1000,
  allowOffTopicFallback: false
};

let sources = [];

document.addEventListener("DOMContentLoaded", () => {
  try {
    renderInterestCheckboxes();
    renderUserSourceTagCheckboxes();
    bindOptionsForm();
    initializeSources();
  } catch (error) {
    setStatus("Options could not initialize.");
  }
});

function renderInterestCheckboxes() {
  const container = document.getElementById("interestCheckboxes");

  for (const group of INTEREST_GROUPS) {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "interest-group";

    const legend = document.createElement("legend");
    legend.textContent = group.name;
    fieldset.appendChild(legend);

    const grid = document.createElement("div");
    grid.className = "checkbox-grid";

    for (const interest of group.interests) {
      const label = document.createElement("label");
      label.className = "checkbox-row";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "interest";
      checkbox.value = interest;

      const text = document.createElement("span");
      text.className = "interest-label";

      const name = document.createElement("span");
      name.textContent = interest;

      const coverage = document.createElement("span");
      coverage.className = "interest-coverage";
      coverage.dataset.interestCoverage = interest;
      coverage.textContent = "-";

      text.append(name, coverage);
      label.append(checkbox, text);
      grid.appendChild(label);
    }

    fieldset.appendChild(grid);
    container.appendChild(fieldset);
  }
}

function renderUserSourceTagCheckboxes() {
  const container = document.getElementById("userSourceTags");

  for (const interest of INTERESTS) {
    const label = document.createElement("label");
    label.className = "checkbox-row";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "userSourceTag";
    checkbox.value = interest;

    const text = document.createElement("span");
    text.textContent = interest;

    label.append(checkbox, text);
    container.appendChild(label);
  }
}

function bindOptionsForm() {
  const form = document.getElementById("optionsForm");
  const chaos = document.getElementById("chaos");

  form.addEventListener("submit", saveSettings);
  document.getElementById("resetButton").addEventListener("click", resetSettings);
  document.getElementById("exportButton").addEventListener("click", exportSettings);
  document.getElementById("importButton").addEventListener("click", importSettings);
  document.getElementById("refreshFeedsButton").addEventListener("click", refreshFeedsNow);
  document.getElementById("diagnosticsButton").addEventListener("click", () => recalculateDiagnostics(false));
  document.getElementById("saveUserSourceButton").addEventListener("click", saveUserSource);
  document.getElementById("cancelUserSourceButton").addEventListener("click", resetUserSourceForm);
  document.getElementById("exportSourcesButton").addEventListener("click", exportUserSources);
  document.getElementById("importSourcesButton").addEventListener("click", importUserSources);
  chaos.addEventListener("input", () => updateChaosValue(chaos.value));
}

async function initializeSources() {
  sources = window.StumblrFeeds ? await window.StumblrFeeds.loadSources() : [];
  await loadSettings();
  await recalculateDiagnostics(true);
}

async function loadSettings() {
  try {
    const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
    const settings = normalizeSettings(stored);

    for (const checkbox of document.querySelectorAll("input[name='interest']")) {
      checkbox.checked = settings.interests.includes(checkbox.value);
    }

    document.getElementById("chaos").value = settings.chaos;
    document.getElementById("allowOffTopicFallback").checked = settings.allowOffTopicFallback;
    document.getElementById("blockedDomains").value = settings.blockedDomains.join("\n");
    updateChaosValue(settings.chaos);
    renderSources(settings);
    renderSavedState(settings);
  } catch (error) {
    setStatus("Could not load local settings.");
  }
}

async function saveSettings(event) {
  event.preventDefault();

  try {
    const interests = [...document.querySelectorAll("input[name='interest']:checked")]
      .map((checkbox) => checkbox.value);
    const chaos = Number(document.getElementById("chaos").value);
    const allowOffTopicFallback = document.getElementById("allowOffTopicFallback").checked;
    const blockedDomains = normalizeDomains(document.getElementById("blockedDomains").value.split(/\s+/));
    const sourceStates = readSourceStatesFromForm();
    const current = await chrome.storage.local.get(DEFAULT_SETTINGS);

    const settings = normalizeSettings({
      ...current,
      interests,
      chaos,
      allowOffTopicFallback,
      blockedDomains,
      sourceStates
    });

    await chrome.storage.local.set(settings);
    renderSavedState(settings);
    await recalculateDiagnostics(true);
    setStatus(`Settings saved: ${settings.interests.length} interests, chaos ${settings.chaos}, ${settings.blockedDomains.length} blocked domains.`);
  } catch (error) {
    setStatus("Could not save local settings.");
  }
}

async function resetSettings() {
  try {
    const current = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
    await chrome.storage.local.set({
      ...DEFAULT_SETTINGS,
      userSources: current.userSources,
      feedCache: current.feedCache
    });
    await loadSettings();
    await recalculateDiagnostics(true);
    setStatus("Settings reset. Custom sources were preserved.");
  } catch (error) {
    setStatus("Could not reset local settings.");
  }
}

async function refreshFeedsNow() {
  setStatus("Refreshing enabled feeds...");
  setSourceControlsDisabled(true);

  try {
    const sourceStates = readSourceStatesFromForm();
    await chrome.storage.local.set({ sourceStates });
    const result = await window.StumblrFeeds.refreshFeeds({ force: true, sources });
    await loadSettings();
    await recalculateDiagnostics(true);
    setStatus(`Feed refresh complete: ${result.refreshed} refreshed, ${result.failed} failed.`);
  } catch (error) {
    setStatus("Could not refresh feeds.");
  } finally {
    setSourceControlsDisabled(false);
  }
}

async function exportSettings() {
  try {
    const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
    const settings = normalizeSettings(stored);
    document.getElementById("settingsJson").value = JSON.stringify(settings, null, 2);
    renderSavedState(settings);
    setStatus("Settings JSON exported to the import/export box.");
  } catch (error) {
    setStatus("Could not export local settings.");
  }
}

async function importSettings() {
  const textarea = document.getElementById("settingsJson");
  let parsed;

  try {
    parsed = JSON.parse(textarea.value);
  } catch (error) {
    setStatus("Import failed: settings JSON is not valid.");
    return;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    setStatus("Import failed: settings JSON must be an object.");
    return;
  }

  try {
    const current = await chrome.storage.local.get(DEFAULT_SETTINGS);
    const settings = normalizeSettings({ ...current, ...parsed });
    await chrome.storage.local.set(settings);
    await loadSettings();
    await recalculateDiagnostics(true);
    textarea.value = JSON.stringify(settings, null, 2);
    setStatus(`Settings imported: ${settings.interests.length} interests, chaos ${settings.chaos}, ${settings.blockedDomains.length} blocked domains.`);
  } catch (error) {
    setStatus("Could not import local settings.");
  }
}

async function saveUserSource() {
  const currentId = document.getElementById("userSourceId").value;
  const name = document.getElementById("userSourceName").value.trim();
  const type = document.getElementById("userSourceType").value;
  const url = normalizeUrl(document.getElementById("userSourceUrl").value);
  const tags = [...document.querySelectorAll("input[name='userSourceTag']:checked")]
    .map((checkbox) => checkbox.value);
  const enabled = document.getElementById("userSourceEnabled").checked;

  if (!name || !url || !["url", "rss"].includes(type) || !tags.length) {
    setStatus("Custom source requires a name, HTTP/HTTPS URL, type, and at least one tag.");
    return;
  }

  const settings = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
  const duplicate = sources.find((source) => (
    normalizeUrlForComparison(source.url) === normalizeUrlForComparison(url) &&
    !(source.sourceGroup === "user" && source.id === currentId)
  ));
  if (duplicate) {
    setStatus(`Source URL already exists: ${duplicate.name}.`);
    return;
  }

  if (type === "rss" && !await requestFeedPermission(url)) {
    setStatus("RSS source was not saved because feed host access was not granted.");
    return;
  }

  const now = Date.now();
  const existing = settings.userSources.find((source) => source.id === currentId);
  const userSource = {
    id: existing?.id || createLocalId(),
    type,
    name,
    url,
    tags,
    enabled,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  const userSources = existing
    ? settings.userSources.map((source) => source.id === existing.id ? userSource : source)
    : [...settings.userSources, userSource];

  await chrome.storage.local.set({ userSources });
  if (existing?.type === "rss" && (type !== "rss" || originPattern(existing.url) !== originPattern(url))) {
    await removeUnusedFeedPermission(existing.url, userSources);
  }
  resetUserSourceForm();
  await reloadSourcesAndSettings();
  setStatus(existing ? `Updated custom source: ${name}.` : `Added custom source: ${name}.`);
}

async function deleteUserSource(id) {
  const settings = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
  const source = settings.userSources.find((item) => item.id === id);
  if (!source || !window.confirm(`Delete custom source "${source.name}"?`)) {
    return;
  }

  const userSources = settings.userSources.filter((item) => item.id !== id);
  const feedCache = { ...settings.feedCache };
  delete feedCache[`user:${id}`];
  await chrome.storage.local.set({ userSources, feedCache });
  if (source.type === "rss") {
    await removeUnusedFeedPermission(source.url, userSources);
  }
  resetUserSourceForm();
  await reloadSourcesAndSettings();
  setStatus(`Deleted custom source: ${source.name}.`);
}

function editUserSource(id) {
  const source = sources.find((item) => item.sourceGroup === "user" && item.id === id);
  if (!source) {
    setStatus("Custom source could not be found.");
    return;
  }

  document.getElementById("userSourceId").value = source.id;
  document.getElementById("userSourceName").value = source.name;
  document.getElementById("userSourceType").value = source.type;
  document.getElementById("userSourceUrl").value = source.url;
  document.getElementById("userSourceEnabled").checked = source.enabled !== false;
  for (const checkbox of document.querySelectorAll("input[name='userSourceTag']")) {
    checkbox.checked = source.tags.includes(checkbox.value);
  }
  document.getElementById("saveUserSourceButton").textContent = "Save custom source";
  document.getElementById("cancelUserSourceButton").hidden = false;
  document.getElementById("userSourceName").focus();
}

async function toggleUserSource(id, enabled) {
  const settings = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
  const target = settings.userSources.find((source) => source.id === id);
  if (enabled && target?.type === "rss" && !await requestFeedPermission(target.url)) {
    await reloadSourcesAndSettings();
    setStatus("RSS source remains disabled because feed host access was not granted.");
    return;
  }
  const userSources = settings.userSources.map((source) => (
    source.id === id ? { ...source, enabled, updatedAt: Date.now() } : source
  ));
  await chrome.storage.local.set({ userSources });
  await reloadSourcesAndSettings();
  setStatus(enabled ? "Custom source enabled." : "Custom source disabled.");
}

function resetUserSourceForm() {
  document.getElementById("userSourceId").value = "";
  document.getElementById("userSourceName").value = "";
  document.getElementById("userSourceType").value = "url";
  document.getElementById("userSourceUrl").value = "";
  document.getElementById("userSourceEnabled").checked = true;
  for (const checkbox of document.querySelectorAll("input[name='userSourceTag']")) {
    checkbox.checked = false;
  }
  document.getElementById("saveUserSourceButton").textContent = "Add custom source";
  document.getElementById("cancelUserSourceButton").hidden = true;
}

async function exportUserSources() {
  const settings = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
  const sourcePack = {
    format: "stumblr-source-pack",
    version: 1,
    exportedAt: new Date().toISOString(),
    sources: settings.userSources
  };
  document.getElementById("sourcePackJson").value = JSON.stringify(sourcePack, null, 2);
  setStatus(`Exported ${settings.userSources.length} custom sources.`);
}

async function importUserSources() {
  let sourcePack;
  try {
    sourcePack = JSON.parse(document.getElementById("sourcePackJson").value);
  } catch (error) {
    setStatus("Source pack import failed: invalid JSON.");
    return;
  }

  if (sourcePack?.format !== "stumblr-source-pack" || sourcePack?.version !== 1 || !Array.isArray(sourcePack.sources)) {
    setStatus("Source pack import failed: unsupported format or version.");
    return;
  }

  const settings = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
  const existingUrls = new Set(sources.map((source) => normalizeUrlForComparison(source.url)));
  const existingIds = new Set(settings.userSources.map((source) => source.id));
  const candidates = [];
  let invalid = 0;
  let skippedDuplicate = 0;

  for (const rawSource of sourcePack.sources) {
    const source = normalizeImportedUserSource(rawSource);
    if (!source) {
      invalid += 1;
      continue;
    }

    const urlKey = normalizeUrlForComparison(source.url);
    if (existingUrls.has(urlKey)) {
      skippedDuplicate += 1;
      continue;
    }

    if (existingIds.has(source.id)) {
      source.id = createLocalId();
    }

    existingUrls.add(urlKey);
    existingIds.add(source.id);
    candidates.push(source);
  }

  const rssOrigins = unique(candidates
    .filter((source) => source.type === "rss")
    .map((source) => originPattern(source.url)));
  let permissionGranted = true;
  if (rssOrigins.length) {
    permissionGranted = await requestOrigins(rssOrigins);
  }
  if (!permissionGranted) {
    for (const source of candidates) {
      if (source.type === "rss") {
        source.enabled = false;
      }
    }
  }

  await chrome.storage.local.set({ userSources: [...settings.userSources, ...candidates] });
  await reloadSourcesAndSettings();
  const permissionNote = permissionGranted ? "" : " Imported RSS sources were disabled because host access was denied.";
  setStatus(`Source pack import: ${candidates.length} imported, ${skippedDuplicate} duplicates skipped, ${invalid} invalid.${permissionNote}`);
}

function normalizeImportedUserSource(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return null;
  }

  const type = source.type === "url" || source.type === "rss" ? source.type : "";
  const id = typeof source.id === "string" ? source.id.trim() : "";
  const name = typeof source.name === "string" ? source.name.trim() : "";
  const url = normalizeUrl(source.url);
  const tags = Array.isArray(source.tags)
    ? unique(source.tags.filter((tag) => INTERESTS.includes(tag)))
    : [];
  if (!id || !type || !name || !url || !tags.length) {
    return null;
  }

  const now = Date.now();
  return {
    id,
    type,
    name,
    url,
    tags,
    enabled: source.enabled !== false,
    createdAt: Number.isFinite(Number(source.createdAt)) ? Number(source.createdAt) : now,
    updatedAt: Number.isFinite(Number(source.updatedAt)) ? Number(source.updatedAt) : now
  };
}

async function reloadSourcesAndSettings() {
  sources = window.StumblrFeeds ? await window.StumblrFeeds.loadSources() : [];
  const settings = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
  renderSources(settings);
  renderSavedState(settings);
  await recalculateDiagnostics(true);
}

async function requestFeedPermission(url) {
  return requestOrigins([originPattern(url)]);
}

async function requestOrigins(origins) {
  try {
    if (await chrome.permissions.contains({ origins })) {
      return true;
    }
    return await chrome.permissions.request({ origins });
  } catch (error) {
    return false;
  }
}

async function removeUnusedFeedPermission(url, userSources) {
  const origin = originPattern(url);
  const stillUsed = userSources.some((source) => (
    source.type === "rss" && originPattern(source.url) === origin
  ));
  if (stillUsed) {
    return;
  }

  try {
    await chrome.permissions.remove({ origins: [origin] });
  } catch (error) {
    // Permission cleanup is best-effort and does not affect source deletion.
  }
}

function originPattern(url) {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.host}/*`;
}

function createLocalId() {
  if (globalThis.crypto?.randomUUID) {
    return crypto.randomUUID();
  }
  return `source-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeSettings(settings) {
  const interests = Array.isArray(settings.interests)
    ? settings.interests.filter((interest) => INTERESTS.includes(interest))
    : DEFAULT_SETTINGS.interests;

  return {
    interests: interests.length ? [...new Set(interests)] : [...DEFAULT_SETTINGS.interests],
    chaos: clampNumber(settings.chaos, 0, 100, DEFAULT_SETTINGS.chaos),
    blockedDomains: normalizeDomains(settings.blockedDomains),
    visitedUrls: normalizeVisitedHistory(settings.visitedUrls),
    likedUrls: normalizeUrls(settings.likedUrls),
    dislikedUrls: normalizeUrls(settings.dislikedUrls),
    domainScores: normalizeDomainScores(settings.domainScores),
    lastStumble: normalizeLastStumble(settings.lastStumble),
    recentStumbles: normalizeUrlKeys(settings.recentStumbles).slice(0, 25),
    recentDomains: normalizeDomains(settings.recentDomains).slice(0, 15),
    recentSources: normalizeSourceNames(settings.recentSources).slice(0, 15),
    userSources: normalizeUserSources(settings.userSources),
    sourceStates: normalizeSourceStates(settings.sourceStates),
    feedCache: normalizeFeedCache(settings.feedCache),
    lastFeedRefreshAt: typeof settings.lastFeedRefreshAt === "string" ? settings.lastFeedRefreshAt : "",
    feedCacheTtlMs: clampNumber(settings.feedCacheTtlMs, 60 * 1000, 24 * 60 * 60 * 1000, DEFAULT_SETTINGS.feedCacheTtlMs),
    allowOffTopicFallback: settings.allowOffTopicFallback === true
  };
}

function normalizeUserSources(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set();
  return value
    .map(normalizeImportedUserSource)
    .filter(Boolean)
    .filter((source) => {
      const key = normalizeUrlForComparison(source.url);
      if (!key || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

function normalizeDomains(domains) {
  if (!Array.isArray(domains)) {
    return [];
  }

  return [...new Set(domains
    .map(normalizeDomainInput)
    .filter(Boolean))];
}

function normalizeDomainInput(value) {
  const input = String(value).trim().toLowerCase();
  if (!input) {
    return "";
  }

  try {
    return normalizeHostname(new URL(input.includes("://") ? input : `https://${input}`).hostname);
  } catch (error) {
    return normalizeHostname(input.split("/")[0].split(":")[0]);
  }
}

function normalizeHostname(hostname) {
  return hostname
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

function normalizeUrls(urls) {
  if (!Array.isArray(urls)) {
    return [];
  }

  return [...new Set(urls
    .map(normalizeUrl)
    .filter(Boolean)
    .filter((url) => {
      try {
        const parsed = new URL(url);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch (error) {
        return false;
      }
    }))].slice(0, 250);
}

function normalizeVisitedHistory(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const entries = [];
  for (const item of value) {
    const entry = normalizeVisitedEntry(item);
    if (entry && !entries.some((existing) => existing.key === entry.key)) {
      entries.push(entry);
    }
  }

  return entries
    .sort((left, right) => visitedTime(right) - visitedTime(left))
    .slice(0, 1000);
}

function normalizeVisitedEntry(entry) {
  if (typeof entry === "string") {
    const url = normalizeUrl(entry);
    const key = normalizeUrlForComparison(url);
    return key ? { key, url, visitedAt: "", title: "", sourceName: "", sourceType: "", tags: [] } : null;
  }

  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return null;
  }

  const url = normalizeUrl(entry.url);
  const key = normalizeUrlForComparison(entry.key || url);
  if (!url || !key) {
    return null;
  }

  return {
    key,
    url,
    visitedAt: typeof entry.visitedAt === "string" ? entry.visitedAt : "",
    title: typeof entry.title === "string" ? entry.title : "",
    sourceName: typeof entry.sourceName === "string" ? entry.sourceName : "",
    sourceType: typeof entry.sourceType === "string" ? entry.sourceType : "",
    sourceUrl: typeof entry.sourceUrl === "string" ? entry.sourceUrl : "",
    sourceGroup: entry.sourceGroup === "user" ? "user" : "built-in",
    sourceId: typeof entry.sourceId === "string" ? entry.sourceId : "",
    tags: Array.isArray(entry.tags)
      ? entry.tags.filter((tag) => INTERESTS.includes(tag))
      : []
  };
}

function normalizeUrlKeys(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  return [...new Set(values
    .map(normalizeUrlForComparison)
    .filter(Boolean))];
}

function normalizeSourceNames(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  return [...new Set(values
    .map((value) => String(value || "").trim().toLowerCase())
    .filter(Boolean))];
}

function normalizeUrl(value) {
  const url = String(value || "").trim();
  if (!url) {
    return "";
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.href;
  } catch (error) {
    return "";
  }
}

function normalizeUrlForComparison(value) {
  const url = String(value || "").trim();
  if (!url) {
    return "";
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }

    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase();

    for (const param of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"]) {
      parsed.searchParams.delete(param);
    }

    parsed.searchParams.sort();

    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }

    return parsed.href;
  } catch (error) {
    return "";
  }
}

function normalizeDomainScores(scores) {
  if (!scores || typeof scores !== "object" || Array.isArray(scores)) {
    return {};
  }

  return Object.fromEntries(Object.entries(scores)
    .map(([domain, score]) => [
      normalizeDomains([domain])[0],
      clampNumber(score, -25, 25, 0)
    ])
    .filter(([domain]) => Boolean(domain)));
}

function normalizeSourceStates(sourceStates) {
  if (!sourceStates || typeof sourceStates !== "object" || Array.isArray(sourceStates)) {
    return {};
  }

  return Object.fromEntries(Object.entries(sourceStates)
    .filter(([key, value]) => (
      typeof key === "string" &&
      (key.startsWith("url:") || key.startsWith("rss:")) &&
      typeof value === "boolean"
    )));
}

function normalizeFeedCache(feedCache) {
  if (!feedCache || typeof feedCache !== "object" || Array.isArray(feedCache)) {
    return {};
  }

  return Object.fromEntries(Object.values(feedCache)
    .map(normalizeFeedCacheEntry)
    .filter(Boolean)
    .map((entry) => [entry.cacheKey, entry]));
}

function normalizeFeedCacheEntry(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return null;
  }

  const sourceUrl = normalizeUrl(entry.sourceUrl);
  if (!sourceUrl) {
    return null;
  }

  return {
    cacheKey: typeof entry.cacheKey === "string" && entry.cacheKey
      ? entry.cacheKey
      : entry.sourceGroup === "user" && entry.sourceId
        ? `user:${entry.sourceId}`
        : `built-in:${sourceUrl}`,
    sourceUrl,
    sourceName: typeof entry.sourceName === "string" ? entry.sourceName : sourceUrl,
    sourceGroup: entry.sourceGroup === "user" ? "user" : "built-in",
    sourceId: typeof entry.sourceId === "string" ? entry.sourceId : "",
    fetchedAt: typeof entry.fetchedAt === "string" ? entry.fetchedAt : "",
    error: typeof entry.error === "string" ? entry.error : "",
    items: Array.isArray(entry.items)
      ? entry.items.map(normalizeFeedItem).filter(Boolean).slice(0, 75)
      : []
  };
}

function normalizeFeedItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return null;
  }

  const url = normalizeUrl(item.url);
  if (!url) {
    return null;
  }

  return {
    title: typeof item.title === "string" ? item.title : "",
    url,
    tags: Array.isArray(item.tags)
      ? item.tags.filter((tag) => INTERESTS.includes(tag))
      : [],
    sourceType: "rss",
    sourceName: typeof item.sourceName === "string" ? item.sourceName : "",
    publishedAt: typeof item.publishedAt === "string" ? item.publishedAt : ""
  };
}

function normalizeLastStumble(lastStumble) {
  if (!lastStumble || typeof lastStumble !== "object" || Array.isArray(lastStumble)) {
    return null;
  }

  const url = normalizeUrl(lastStumble.url);
  if (!url) {
    return null;
  }

  return {
    title: typeof lastStumble.title === "string" ? lastStumble.title : "",
    url,
    urlKey: normalizeUrlForComparison(lastStumble.url),
    sourceName: typeof lastStumble.sourceName === "string" ? lastStumble.sourceName : "",
    sourceType: typeof lastStumble.sourceType === "string" ? lastStumble.sourceType : "",
    sourceUrl: typeof lastStumble.sourceUrl === "string" ? lastStumble.sourceUrl : "",
    sourceGroup: lastStumble.sourceGroup === "user" ? "user" : "built-in",
    sourceId: typeof lastStumble.sourceId === "string" ? lastStumble.sourceId : "",
    tags: Array.isArray(lastStumble.tags)
      ? lastStumble.tags.filter((tag) => INTERESTS.includes(tag))
      : [],
    reason: typeof lastStumble.reason === "string" ? lastStumble.reason : "",
    score: clampNumber(lastStumble.score, 0, 1000, 0),
    repeatStatus: lastStumble.repeatStatus === "repeat" ? "repeat" : "new",
    repeatReason: typeof lastStumble.repeatReason === "string" ? lastStumble.repeatReason : "",
    poolStats: normalizePoolStats(lastStumble.poolStats),
    selectedAt: typeof lastStumble.selectedAt === "string" ? lastStumble.selectedAt : ""
  };
}

function normalizePoolStats(poolStats) {
  if (!poolStats || typeof poolStats !== "object" || Array.isArray(poolStats)) {
    return { totalCandidates: 0, matchingCandidates: 0, unvisitedMatchingCandidates: 0, diverseUnvisitedMatchingCandidates: 0 };
  }

  return {
    totalCandidates: clampNumber(poolStats.totalCandidates, 0, 100000, 0),
    matchingCandidates: clampNumber(poolStats.matchingCandidates, 0, 100000, 0),
    unvisitedMatchingCandidates: clampNumber(poolStats.unvisitedMatchingCandidates, 0, 100000, 0),
    diverseUnvisitedMatchingCandidates: clampNumber(poolStats.diverseUnvisitedMatchingCandidates, 0, 100000, 0)
  };
}

function visitedTime(entry) {
  const time = Date.parse(entry?.visitedAt || "");
  return Number.isFinite(time) ? time : 0;
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}

function unique(values) {
  return [...new Set(values)];
}

function updateChaosValue(value) {
  document.getElementById("chaosValue").textContent = clampNumber(value, 0, 100, DEFAULT_SETTINGS.chaos);
}

function setStatus(message) {
  document.getElementById("status").textContent = message;
}

function renderSavedState(settings) {
  document.getElementById("savedInterests").textContent = settings.interests.join(", ");
  document.getElementById("savedChaos").textContent = String(settings.chaos);
  document.getElementById("savedBlocked").textContent = String(settings.blockedDomains.length);
  document.getElementById("savedVisited").textContent = String(settings.visitedUrls.length);
  document.getElementById("savedRecentStumbles").textContent = String(settings.recentStumbles.length);
  document.getElementById("savedRecentDomains").textContent = String(settings.recentDomains.length);
  document.getElementById("savedRecentSources").textContent = String(settings.recentSources.length);
  const poolStats = settings.lastStumble?.poolStats || {};
  document.getElementById("savedTotalCandidates").textContent = String(poolStats.totalCandidates ?? "-");
  document.getElementById("savedMatchingCandidates").textContent = String(poolStats.matchingCandidates ?? "-");
  document.getElementById("savedUnvisitedCandidates").textContent = String(poolStats.unvisitedMatchingCandidates ?? "-");
  renderDiagnostics(null);
}

async function recalculateDiagnostics(silent = false) {
  if (!silent) {
    setStatus("Recalculating diagnostics...");
  }

  try {
    const response = await chrome.runtime.sendMessage({ type: "GET_DIAGNOSTICS" });
    if (!response?.ok) {
      if (!silent) {
        setStatus(response?.message || "Could not recalculate diagnostics.");
      }
      return;
    }

    renderDiagnostics(response.diagnostics);
    if (!silent) {
      setStatus("Diagnostics recalculated.");
    }
  } catch (error) {
    if (!silent) {
      setStatus("Could not recalculate diagnostics.");
    }
  }
}

function renderDiagnostics(diagnostics) {
  document.getElementById("diagnosticTotalSources").textContent = valueOrDash(diagnostics?.totalSourceCount);
  document.getElementById("diagnosticBuiltInSources").textContent = valueOrDash(diagnostics?.builtInSourceCount);
  document.getElementById("diagnosticUserSources").textContent = valueOrDash(diagnostics?.userSourceCount);
  document.getElementById("diagnosticEnabledSources").textContent = valueOrDash(diagnostics?.enabledSourceCount);
  document.getElementById("diagnosticEnabledBuiltIn").textContent = valueOrDash(diagnostics?.enabledBuiltInSourceCount);
  document.getElementById("diagnosticEnabledUser").textContent = valueOrDash(diagnostics?.enabledUserSourceCount);
  document.getElementById("diagnosticRssFeeds").textContent = valueOrDash(diagnostics?.rssFeedCount);
  document.getElementById("diagnosticCachedRssItems").textContent = valueOrDash(diagnostics?.cachedRssItemCount);
  document.getElementById("diagnosticStaticCandidates").textContent = valueOrDash(diagnostics?.totalStaticUrlCandidates);
  document.getElementById("diagnosticRssCandidates").textContent = valueOrDash(diagnostics?.totalCachedRssCandidates);
  document.getElementById("diagnosticDiverseFreshCandidates").textContent = valueOrDash(diagnostics?.diverseUnvisitedMatchingCandidates);
  if (diagnostics) {
    document.getElementById("savedTotalCandidates").textContent = valueOrDash(diagnostics.totalValidCandidates);
    document.getElementById("savedMatchingCandidates").textContent = valueOrDash(diagnostics.matchingCandidates);
    document.getElementById("savedUnvisitedCandidates").textContent = valueOrDash(diagnostics.unvisitedMatchingCandidates);
  }
  document.getElementById("diagnosticTopInterests").textContent = Array.isArray(diagnostics?.topInterestsByCandidateCount)
    ? diagnostics.topInterestsByCandidateCount.map((item) => `${item.interest}: ${item.count}`).join(", ") || "-"
    : "-";
  document.getElementById("diagnosticZeroInterests").textContent = Array.isArray(diagnostics?.zeroCandidateInterests)
    ? diagnostics.zeroCandidateInterests.join(", ") || "none"
    : "-";
  document.getElementById("diagnosticLowCoverage").textContent = Array.isArray(diagnostics?.lowCoverageInterests)
    ? diagnostics.lowCoverageInterests.map((item) => `${item.interest}: ${item.count}`).join(", ") || "none"
    : "-";
  document.getElementById("diagnosticUserCoverage").textContent = Array.isArray(diagnostics?.userSourceCoverageByTag)
    ? diagnostics.userSourceCoverageByTag.map((item) => `${item.interest}: ${item.count}`).join(", ") || "none"
    : "-";
  renderInterestCoverage(diagnostics?.candidateCountsByInterest);
}

function renderInterestCoverage(counts) {
  const countMap = new Map(Array.isArray(counts)
    ? counts.map((item) => [item.interest, Number(item.count) || 0])
    : []);

  for (const badge of document.querySelectorAll("[data-interest-coverage]")) {
    const count = countMap.get(badge.dataset.interestCoverage);
    badge.textContent = Number.isFinite(count) ? String(count) : "-";
    badge.dataset.coverage = !Number.isFinite(count)
      ? "unknown"
      : count === 0
        ? "zero"
        : count < 5
          ? "low"
          : "ok";
    badge.title = count === 0
      ? "No enabled candidates. Add custom sources or enable related interests."
      : count < 5
        ? "Low coverage. Add custom sources or enable related interests."
        : `${count} enabled candidates`;
  }
}

function valueOrDash(value) {
  return Number.isFinite(Number(value)) ? String(value) : "-";
}

function renderSources(settings) {
  const builtInContainer = document.getElementById("builtInSourceList");
  const userContainer = document.getElementById("userSourceList");
  builtInContainer.textContent = "";
  userContainer.textContent = "";

  const sourceStates = window.StumblrFeeds
    ? window.StumblrFeeds.sourceStatesFromSources(sources, settings)
    : settings.sourceStates;
  const builtInSources = sources.filter((source) => source.sourceGroup !== "user");
  const userSources = sources.filter((source) => source.sourceGroup === "user");

  for (const source of builtInSources) {
    builtInContainer.appendChild(createBuiltInSourceRow(source, sourceStates));
  }

  if (!userSources.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No custom sources yet.";
    userContainer.appendChild(empty);
  } else {
    for (const source of userSources) {
      userContainer.appendChild(createUserSourceRow(source, settings));
    }
  }

  renderLastFeedRefresh(settings);
}

function createBuiltInSourceRow(source, sourceStates) {
  const key = window.StumblrFeeds.sourceKey(source);
  const row = document.createElement("label");
  row.className = "source-row";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.name = "source";
  checkbox.value = key;
  checkbox.checked = sourceStates[key] !== false;

  const details = sourceDetails(source, "Built-in");
  row.append(checkbox, details);
  return row;
}

function createUserSourceRow(source, settings) {
  const row = document.createElement("div");
  row.className = "source-row user-source-row";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = source.enabled !== false;
  checkbox.addEventListener("change", () => toggleUserSource(source.id, checkbox.checked));

  const details = sourceDetails(source, "Custom", feedStatusText(source, settings));
  const actions = document.createElement("span");
  actions.className = "source-row-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.textContent = "Edit";
  editButton.addEventListener("click", () => editUserSource(source.id));

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", () => deleteUserSource(source.id));

  actions.append(editButton, deleteButton);
  row.append(checkbox, details, actions);
  return row;
}

function sourceDetails(source, label, status = "") {
  const details = document.createElement("span");
  details.className = "source-details";

  const name = document.createElement("span");
  name.className = "source-name";
  name.textContent = `${source.name} · ${label}`;

  const meta = document.createElement("span");
  meta.className = "source-meta";
  meta.textContent = `${source.type.toUpperCase()} · ${source.tags.join(", ") || "untagged"}`;
  details.append(name, meta);

  if (status) {
    const feedStatus = document.createElement("span");
    feedStatus.className = "source-meta";
    feedStatus.textContent = status;
    details.appendChild(feedStatus);
  }
  return details;
}

function feedStatusText(source, settings) {
  if (source.type !== "rss") {
    return "";
  }

  const entry = settings.feedCache[`user:${source.id}`];
  if (!entry) {
    return "Not refreshed";
  }
  const refreshed = entry.fetchedAt ? new Date(entry.fetchedAt).toLocaleString() : "Never";
  const stale = !entry.fetchedAt || Date.now() - Date.parse(entry.fetchedAt) > settings.feedCacheTtlMs;
  const state = entry.error ? `Failed: ${entry.error}` : stale ? "Stale" : "Fresh";
  return `${state} · ${entry.items.length} items · ${refreshed}`;
}

function renderLastFeedRefresh(settings) {
  const lastRefresh = document.getElementById("lastFeedRefresh");
  const itemCount = Object.values(settings.feedCache)
    .reduce((total, entry) => total + entry.items.length, 0);
  const date = settings.lastFeedRefreshAt ? new Date(settings.lastFeedRefreshAt) : null;
  const when = date && !Number.isNaN(date.getTime())
    ? date.toLocaleString()
    : "Never refreshed";

  lastRefresh.textContent = `${when} · ${itemCount} cached feed items`;
}

function readSourceStatesFromForm() {
  return Object.fromEntries([...document.querySelectorAll("input[name='source']")]
    .map((checkbox) => [checkbox.value, checkbox.checked]));
}

function setSourceControlsDisabled(disabled) {
  document.getElementById("refreshFeedsButton").disabled = disabled;
  for (const checkbox of document.querySelectorAll("input[name='source']")) {
    checkbox.disabled = disabled;
  }
}
