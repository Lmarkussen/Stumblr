const INTERESTS = [
  "security",
  "programming",
  "linux",
  "weird-web",
  "history",
  "science",
  "retro",
  "osint",
  "open-source"
];

const DEFAULT_SETTINGS = {
  interests: ["programming", "linux", "security", "open-source"],
  chaos: 35,
  blockedDomains: [],
  visitedUrls: [],
  likedUrls: [],
  dislikedUrls: [],
  domainScores: {},
  lastStumble: null
};

document.addEventListener("DOMContentLoaded", () => {
  try {
    renderInterestCheckboxes();
    bindOptionsForm();
    loadSettings();
  } catch (error) {
    setStatus("Options could not initialize.");
  }
});

function renderInterestCheckboxes() {
  const container = document.getElementById("interestCheckboxes");

  for (const interest of INTERESTS) {
    const label = document.createElement("label");
    label.className = "checkbox-row";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "interest";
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
  chaos.addEventListener("input", () => updateChaosValue(chaos.value));
}

async function loadSettings() {
  try {
    const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
    const settings = normalizeSettings(stored);

    for (const checkbox of document.querySelectorAll("input[name='interest']")) {
      checkbox.checked = settings.interests.includes(checkbox.value);
    }

    document.getElementById("chaos").value = settings.chaos;
    document.getElementById("blockedDomains").value = settings.blockedDomains.join("\n");
    updateChaosValue(settings.chaos);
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
    const blockedDomains = normalizeDomains(document.getElementById("blockedDomains").value.split(/\s+/));
    const current = await chrome.storage.local.get(DEFAULT_SETTINGS);

    const settings = normalizeSettings({
      ...current,
      interests,
      chaos,
      blockedDomains
    });

    await chrome.storage.local.set(settings);
    renderSavedState(settings);
    setStatus(`Settings saved: ${settings.interests.length} interests, chaos ${settings.chaos}, ${settings.blockedDomains.length} blocked domains.`);
  } catch (error) {
    setStatus("Could not save local settings.");
  }
}

async function resetSettings() {
  try {
    await chrome.storage.local.set({ ...DEFAULT_SETTINGS });
    await loadSettings();
    setStatus("Settings reset.");
  } catch (error) {
    setStatus("Could not reset local settings.");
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
    textarea.value = JSON.stringify(settings, null, 2);
    setStatus(`Settings imported: ${settings.interests.length} interests, chaos ${settings.chaos}, ${settings.blockedDomains.length} blocked domains.`);
  } catch (error) {
    setStatus("Could not import local settings.");
  }
}

function normalizeSettings(settings) {
  const interests = Array.isArray(settings.interests)
    ? settings.interests.filter((interest) => INTERESTS.includes(interest))
    : DEFAULT_SETTINGS.interests;

  return {
    interests: interests.length ? [...new Set(interests)] : [...DEFAULT_SETTINGS.interests],
    chaos: clampNumber(settings.chaos, 0, 100, DEFAULT_SETTINGS.chaos),
    blockedDomains: normalizeDomains(settings.blockedDomains),
    visitedUrls: normalizeUrls(settings.visitedUrls),
    likedUrls: normalizeUrls(settings.likedUrls),
    dislikedUrls: normalizeUrls(settings.dislikedUrls),
    domainScores: normalizeDomainScores(settings.domainScores),
    lastStumble: normalizeLastStumble(settings.lastStumble)
  };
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
    tags: Array.isArray(lastStumble.tags)
      ? lastStumble.tags.filter((tag) => INTERESTS.includes(tag))
      : [],
    reason: typeof lastStumble.reason === "string" ? lastStumble.reason : "",
    selectedAt: typeof lastStumble.selectedAt === "string" ? lastStumble.selectedAt : ""
  };
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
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
}
