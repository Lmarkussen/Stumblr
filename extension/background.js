const INTERESTS = [
  "security",
  "programming",
  "linux",
  "weird-web",
  "history",
  "science",
  "retro",
  "osint",
  "open-source",
  "funny",
  "memes",
  "nsfw",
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
  "crypto",
  "finance",
  "startups",
  "ai",
  "space",
  "nature",
  "politics",
  "news",
  "sports",
  "true-crime",
  "paranormal"
];

const DEFAULT_SETTINGS = {
  interests: ["programming", "linux", "security", "open-source"],
  chaos: 35,
  blockedDomains: [],
  visitedUrls: [],
  likedUrls: [],
  dislikedUrls: [],
  domainScores: {},
  lastStumble: null,
  sourceStates: {},
  feedCache: {},
  lastFeedRefreshAt: "",
  feedCacheTtlMs: 6 * 60 * 60 * 1000,
  allowOffTopicFallback: false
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

  if (message?.type === "GET_FEEDBACK_TARGET") {
    respondSafely(getFeedbackTarget, sendResponse);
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
    lastStumble: normalizeLastStumble(settings.lastStumble),
    sourceStates: normalizeSourceStates(settings.sourceStates),
    feedCache: normalizeFeedCache(settings.feedCache),
    lastFeedRefreshAt: typeof settings.lastFeedRefreshAt === "string" ? settings.lastFeedRefreshAt : "",
    feedCacheTtlMs: clampNumber(settings.feedCacheTtlMs, 60 * 1000, 24 * 60 * 60 * 1000, DEFAULT_SETTINGS.feedCacheTtlMs),
    allowOffTopicFallback: settings.allowOffTopicFallback === true
  };
}

async function stumble() {
  const settings = await ensureSettings();
  const activeTab = await getActiveTab();

  if (!activeTab?.id) {
    return { ok: false, message: "No active tab found." };
  }

  const sites = await loadSeedSites();
  const result = buildCandidatePool(sites, settings);
  const candidates = result.candidates;

  if (!candidates.length) {
    return { ok: false, message: result.message };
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

function buildCandidatePool(sites, settings) {
  const blockedDomains = new Set(settings.blockedDomains);
  const recentVisited = new Set(settings.visitedUrls.slice(0, RECENT_VISIT_LIMIT));
  const sources = sites.map(normalizeSource).filter(Boolean);
  const staticSites = sources
    .filter((source) => source.type === "url" && isSourceEnabled(source, settings.sourceStates));
  const feedSites = buildFeedCandidates(sources, settings)
    .filter((site) => isSourceEnabled({ type: "rss", url: site.sourceUrl, enabled: true }, settings.sourceStates));

  const validSites = [...staticSites, ...feedSites]
    .filter((site) => site?.url && Array.isArray(site.tags))
    .filter((site) => !sourceIsNsfw(site) || isNsfwAllowed(settings))
    .filter((site) => {
      const domain = domainFromUrl(site.url);
      return domain && !isDomainBlocked(domain, blockedDomains);
    });

  if (!validSites.length) {
    return {
      candidates: [],
      message: "No unblocked seed sites are available."
    };
  }

  if (isNsfwOnly(settings.interests) && !validSites.some(sourceIsNsfw)) {
    return {
      candidates: [],
      message: "No NSFW sources are configured. Add your own NSFW sources in Options."
    };
  }

  const matchingSites = validSites.filter((site) => (
    candidateMatchesSelectedInterests(site, settings.interests)
  ));

  if (!matchingSites.length && !settings.allowOffTopicFallback) {
    return {
      candidates: [],
      message: noMatchesMessage(sources, settings)
    };
  }

  const interestPool = matchingSites.length ? matchingSites : validSites;
  const unvisited = interestPool.filter((site) => !recentVisited.has(site.url));
  const pool = unvisited.length ? unvisited : interestPool;

  return {
    candidates: pool.map((site) => ({
      ...site,
      weight: scoreSite(site, settings)
    })),
    message: ""
  };
}

function scoreSite(site, settings) {
  const tags = new Set(site.tags);
  const matches = settings.interests.filter((interest) => tags.has(interest)).length;
  const domain = domainFromUrl(site.url);
  const domainScore = settings.domainScores[domain] || 0;
  const interestScore = matches * 20;
  const tagBreadth = Math.min(site.tags.length, 5);

  return Math.max(1, 3 + interestScore + tagBreadth + domainScore);
}

function isNsfwAllowed(settings) {
  return settings.interests.includes("nsfw");
}

function sourceIsNsfw(sourceOrCandidate) {
  return Array.isArray(sourceOrCandidate.tags) && sourceOrCandidate.tags.includes("nsfw");
}

function candidateMatchesSelectedInterests(candidate, selectedInterests) {
  const tags = new Set(candidate.tags || []);
  return selectedInterests.some((interest) => tags.has(interest));
}

function isNsfwOnly(interests) {
  return interests.length === 1 && interests[0] === "nsfw";
}

function noMatchesMessage(sources, settings) {
  const hasEnabledFeed = sources.some((source) => (
    source.type === "rss" && isSourceEnabled(source, settings.sourceStates)
  ));
  const suffix = hasEnabledFeed ? " Refresh feeds in Options if you expected RSS/Atom results." : "";
  return `No matches for selected interests. Try enabling more interests or off-topic fallback.${suffix}`;
}

function buildFeedCandidates(sources, settings) {
  const enabledFeedUrls = new Set(sources
    .filter((source) => source.type === "rss" && isSourceEnabled(source, settings.sourceStates))
    .map((source) => source.url));

  return Object.values(settings.feedCache)
    .filter((entry) => enabledFeedUrls.has(entry.sourceUrl))
    .flatMap((entry) => entry.items.map((item) => ({
      name: item.title || entry.sourceName || item.url,
      title: item.title || entry.sourceName || item.url,
      url: item.url,
      tags: item.tags,
      sourceType: "rss",
      sourceName: entry.sourceName,
      sourceUrl: entry.sourceUrl
    })));
}

function buildLastStumble(site, settings) {
  const matchingTags = site.tags.filter((tag) => settings.interests.includes(tag));
  const domain = domainFromUrl(site.url);
  const domainScore = settings.domainScores[domain] || 0;
  const score = scoreSite(site, settings);

  return {
    title: site.title || site.name || "",
    url: site.url,
    sourceName: site.sourceName || site.name || site.title || "",
    sourceType: site.sourceType || site.type || "url",
    tags: site.tags,
    reason: explainSelection(matchingTags, domainScore, settings.chaos, site.sourceType),
    score,
    selectedAt: new Date().toISOString()
  };
}

function explainSelection(matchingTags, domainScore, chaos, sourceType) {
  const parts = [];

  parts.push(sourceType === "rss" ? "from cached RSS/Atom feed" : "from static source list");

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

  const settings = await ensureSettings();
  const target = await resolveFeedbackTarget(settings);
  const url = target?.url || "";
  const domain = target?.domain || "";

  if (!url || !domain) {
    return { ok: false, message: "No rateable page found." };
  }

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
  const settings = await ensureSettings();
  const target = await resolveFeedbackTarget(settings);
  const domain = target?.domain || "";

  if (!domain) {
    return { ok: false, message: "No blockable domain found." };
  }

  const blockedDomains = pushUnique(domain, settings.blockedDomains);
  await chrome.storage.local.set({ blockedDomains });

  return { ok: true, message: `Blocked ${domain}.` };
}

async function getFeedbackTarget() {
  const settings = await ensureSettings();
  const target = await resolveFeedbackTarget(settings);

  if (!target) {
    return {
      ok: false,
      message: "No rateable page found.",
      target: null
    };
  }

  return {
    ok: true,
    message: target.source === "activeTab"
      ? `Current tab: ${target.domain}`
      : `Using last stumble: ${target.domain}`,
    target
  };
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

async function resolveFeedbackTarget(settings) {
  const activeUrl = await getActiveTabHttpUrl();
  const activeDomain = domainFromUrl(activeUrl);

  if (activeUrl && activeDomain) {
    return {
      url: activeUrl,
      domain: activeDomain,
      source: "activeTab"
    };
  }

  const fallbackUrl = normalizeUrl(settings.lastStumble?.url);
  const fallbackDomain = domainFromUrl(fallbackUrl);

  if (fallbackUrl && fallbackDomain) {
    return {
      url: fallbackUrl,
      domain: fallbackDomain,
      source: "lastStumble",
      sourceName: settings.lastStumble?.sourceName || "",
      sourceType: settings.lastStumble?.sourceType || "",
      selectedAt: settings.lastStumble?.selectedAt || ""
    };
  }

  return null;
}

async function getActiveTabHttpUrl() {
  const activeTab = await getActiveTab();
  return normalizeUrl(activeTab?.url);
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

function normalizeSource(source) {
  if (!source || typeof source !== "object") {
    return null;
  }

  const type = source.type === "rss" ? "rss" : "url";
  const url = normalizeUrl(source.url);
  if (!url) {
    return null;
  }

  return {
    type,
    name: typeof source.name === "string" && source.name.trim() ? source.name.trim() : url,
    title: typeof source.title === "string" && source.title.trim() ? source.title.trim() : "",
    url,
    tags: arrayOrDefault(source.tags, []).filter((tag) => INTERESTS.includes(tag)),
    enabled: source.enabled !== false,
    sourceType: type === "rss" ? "rss" : "url"
  };
}

function sourceKey(source) {
  return `${source.type}:${source.url}`;
}

function isSourceEnabled(source, sourceStates) {
  const key = sourceKey(source);
  return typeof sourceStates[key] === "boolean" ? sourceStates[key] : source.enabled !== false;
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
    .map((entry) => [entry.sourceUrl, entry]));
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
    sourceUrl,
    sourceName: typeof entry.sourceName === "string" ? entry.sourceName : sourceUrl,
    fetchedAt: typeof entry.fetchedAt === "string" ? entry.fetchedAt : "",
    error: typeof entry.error === "string" ? entry.error : "",
    items: arrayOrDefault(entry.items, [])
      .map(normalizeFeedItem)
      .filter(Boolean)
      .slice(0, 25)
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
    tags: arrayOrDefault(item.tags, []).filter((tag) => INTERESTS.includes(tag)),
    sourceType: "rss",
    sourceName: typeof item.sourceName === "string" ? item.sourceName : ""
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
    sourceName: typeof lastStumble.sourceName === "string" ? lastStumble.sourceName : "",
    sourceType: typeof lastStumble.sourceType === "string" ? lastStumble.sourceType : "",
    tags: arrayOrDefault(lastStumble.tags, []).filter((tag) => INTERESTS.includes(tag)),
    reason: typeof lastStumble.reason === "string" ? lastStumble.reason : "",
    score: clampNumber(lastStumble.score, 0, 1000, 0),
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
