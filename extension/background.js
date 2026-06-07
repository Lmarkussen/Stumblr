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

const MAX_HISTORY_ITEMS = 250;
const RECENT_VISIT_LIMIT = 80;

chrome.runtime.onInstalled.addListener(() => {
  ensureSettings();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "STUMBLE") {
    respondSafely(stumble, sendResponse);
    return true;
  }

  if (message?.type === "RATE_CURRENT_TAB") {
    respondSafely(() => rateCurrentTab(message.value), sendResponse);
    return true;
  }

  if (message?.type === "BLOCK_CURRENT_DOMAIN") {
    respondSafely(blockCurrentDomain, sendResponse);
    return true;
  }

  return false;
});

async function respondSafely(action, sendResponse) {
  try {
    sendResponse(await action());
  } catch (error) {
    sendResponse({ ok: false, message: error?.message || "Stumblr could not complete that action." });
  }
}

async function ensureSettings() {
  const settings = await getSettings();
  await chrome.storage.local.set(settings);
  return settings;
}

async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return normalizeSettings(stored);
}

function normalizeSettings(settings) {
  const interests = arrayOrDefault(settings.interests, DEFAULT_SETTINGS.interests)
    .filter((interest) => INTERESTS.includes(interest));

  return {
    interests: interests.length ? unique(interests) : [...DEFAULT_SETTINGS.interests],
    chaos: clampNumber(settings.chaos, 0, 100, DEFAULT_SETTINGS.chaos),
    blockedDomains: normalizeDomains(settings.blockedDomains),
    visitedUrls: normalizeUrls(settings.visitedUrls),
    likedUrls: normalizeUrls(settings.likedUrls),
    dislikedUrls: normalizeUrls(settings.dislikedUrls),
    domainScores: normalizeDomainScores(settings.domainScores),
    lastStumble: normalizeLastStumble(settings.lastStumble)
  };
}

async function stumble() {
  const settings = await ensureSettings();
  const activeTab = await getActiveTab();

  if (!activeTab?.id) {
    return { ok: false, message: "No active tab found." };
  }

  const sites = await loadSeedSites();
  const candidates = buildCandidates(sites, settings);

  if (!candidates.length) {
    return { ok: false, message: "No unblocked seed sites are available." };
  }

  const selected = pickWeightedCandidate(candidates, settings.chaos);

  if (!selected?.url) {
    return { ok: false, message: "Could not select a site." };
  }

  const lastStumble = buildLastStumble(selected, settings);

  try {
    await chrome.tabs.update(activeTab.id, { url: selected.url });
  } catch (error) {
    return { ok: false, message: "Stumblr cannot open a stumble from this tab." };
  }

  await recordVisitedUrl(selected.url, settings, lastStumble);

  return {
    ok: true,
    message: `Opening ${domainFromUrl(selected.url) || "selected site"}.`,
    url: selected.url,
    lastStumble
  };
}

async function loadSeedSites() {
  try {
    const seedUrl = chrome.runtime.getURL("data/seed-sites.json");
    const response = await fetch(seedUrl);
    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    return Array.isArray(data?.sites) ? data.sites : [];
  } catch (error) {
    return [];
  }
}

function buildCandidates(sites, settings) {
  const blockedDomains = new Set(settings.blockedDomains);
  const recentVisited = new Set(settings.visitedUrls.slice(0, RECENT_VISIT_LIMIT));

  const validSites = sites
    .filter((site) => site?.url && Array.isArray(site.tags))
    .filter((site) => {
      const domain = domainFromUrl(site.url);
      return domain && !isDomainBlocked(domain, blockedDomains);
    });

  const unvisited = validSites.filter((site) => !recentVisited.has(site.url));
  const pool = unvisited.length ? unvisited : validSites;

  return pool.map((site) => ({
    ...site,
    weight: scoreSite(site, settings)
  }));
}

function scoreSite(site, settings) {
  const tags = new Set(site.tags);
  const matches = settings.interests.filter((interest) => tags.has(interest)).length;
  const domain = domainFromUrl(site.url);
  const domainScore = settings.domainScores[domain] || 0;
  const interestScore = matches * 6;
  const tagBreadth = Math.min(site.tags.length, 5);

  return Math.max(1, 3 + interestScore + tagBreadth + domainScore);
}

function buildLastStumble(site, settings) {
  const matchingTags = site.tags.filter((tag) => settings.interests.includes(tag));
  const domain = domainFromUrl(site.url);
  const domainScore = settings.domainScores[domain] || 0;

  return {
    title: site.title || "",
    url: site.url,
    tags: site.tags,
    reason: explainSelection(matchingTags, domainScore, settings.chaos),
    selectedAt: new Date().toISOString()
  };
}

function explainSelection(matchingTags, domainScore, chaos) {
  const parts = [];

  if (matchingTags.length) {
    parts.push(`matched ${matchingTags.join(", ")}`);
  } else {
    parts.push("outside selected interests");
  }

  if (domainScore > 0) {
    parts.push("boosted by thumbs up history");
  }

  if (domainScore < 0) {
    parts.push("downranked by thumbs down history");
  }

  parts.push(chaos >= 70 ? "high chaos allowed more randomness" : "weighted toward your interests");

  return parts.join("; ");
}

function pickWeightedCandidate(candidates, chaos) {
  const randomChance = chaos / 100;

  if (Math.random() < randomChance) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  const totalWeight = candidates.reduce((total, candidate) => total + candidate.weight, 0);
  let target = Math.random() * totalWeight;

  for (const candidate of candidates) {
    target -= candidate.weight;
    if (target <= 0) {
      return candidate;
    }
  }

  return candidates[candidates.length - 1];
}

async function rateCurrentTab(value) {
  if (value !== 1 && value !== -1) {
    return { ok: false, message: "Invalid feedback value." };
  }

  const activeTab = await getActiveTab();
  const url = normalizeUrl(activeTab?.url);
  const domain = domainFromUrl(url);

  if (!url || !domain) {
    return { ok: false, message: "No rateable page found." };
  }

  const settings = await ensureSettings();
  const likedUrls = value > 0
    ? pushUnique(url, settings.likedUrls).slice(0, MAX_HISTORY_ITEMS)
    : settings.likedUrls.filter((likedUrl) => likedUrl !== url);
  const dislikedUrls = value < 0
    ? pushUnique(url, settings.dislikedUrls).slice(0, MAX_HISTORY_ITEMS)
    : settings.dislikedUrls.filter((dislikedUrl) => dislikedUrl !== url);
  const domainScores = {
    ...settings.domainScores,
    [domain]: clampNumber((settings.domainScores[domain] || 0) + value, -25, 25, 0)
  };

  await chrome.storage.local.set({ likedUrls, dislikedUrls, domainScores });

  return {
    ok: true,
    message: value > 0 ? `Liked ${domain}.` : `Disliked ${domain}.`
  };
}

async function blockCurrentDomain() {
  const activeTab = await getActiveTab();
  const domain = domainFromUrl(normalizeUrl(activeTab?.url));

  if (!domain) {
    return { ok: false, message: "No blockable domain found." };
  }

  const settings = await ensureSettings();
  const blockedDomains = pushUnique(domain, settings.blockedDomains);
  await chrome.storage.local.set({ blockedDomains });

  return { ok: true, message: `Blocked ${domain}.` };
}

async function recordVisitedUrl(url, settings, lastStumble) {
  const visitedUrls = pushUnique(url, settings.visitedUrls).slice(0, MAX_HISTORY_ITEMS);
  await chrome.storage.local.set({ visitedUrls, lastStumble });
}

async function getActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs?.[0] || null;
  } catch (error) {
    return null;
  }
}

function domainFromUrl(url) {
  try {
    return normalizeHostname(new URL(url).hostname);
  } catch (error) {
    return "";
  }
}

function isDomainBlocked(domain, blockedDomains) {
  return [...blockedDomains].some((blockedDomain) => (
    domain === blockedDomain || domain.endsWith(`.${blockedDomain}`)
  ));
}

function normalizeDomains(domains) {
  return unique(arrayOrDefault(domains, [])
    .map(normalizeDomainInput)
    .filter(Boolean));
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
  return unique(arrayOrDefault(urls, [])
    .map(normalizeUrl)
    .filter(Boolean)
    .filter((url) => {
      try {
        const parsed = new URL(url);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch (error) {
        return false;
      }
    }))
    .slice(0, MAX_HISTORY_ITEMS);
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
    tags: arrayOrDefault(lastStumble.tags, []).filter((tag) => INTERESTS.includes(tag)),
    reason: typeof lastStumble.reason === "string" ? lastStumble.reason : "",
    selectedAt: typeof lastStumble.selectedAt === "string" ? lastStumble.selectedAt : ""
  };
}

function arrayOrDefault(value, fallback) {
  return Array.isArray(value) ? value : [...fallback];
}

function pushUnique(value, values) {
  return [value, ...values.filter((item) => item !== value)];
}

function unique(values) {
  return [...new Set(values)];
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}
