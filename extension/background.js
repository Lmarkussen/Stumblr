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

const MAX_HISTORY_ITEMS = 1000;
const RECENT_STUMBLES_LIMIT = 25;
const RECENT_DOMAINS_LIMIT = 15;
const RECENT_SOURCES_LIMIT = 15;
const MAX_FEED_ITEMS_PER_SOURCE = 75;
const MAX_SOURCE_POOL_SHARE = 0.2;
const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "fbclid",
  "gclid"
]);

chrome.runtime.onInstalled.addListener(() => {
  ensureSettings();
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "stumble") {
    stumble();
  }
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

  if (message?.type === "GET_DIAGNOSTICS") {
    respondSafely(getDiagnostics, sendResponse);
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
    visitedUrls: normalizeVisitedHistory(settings.visitedUrls),
    likedUrls: normalizeUrls(settings.likedUrls),
    dislikedUrls: normalizeUrls(settings.dislikedUrls),
    domainScores: normalizeDomainScores(settings.domainScores),
    lastStumble: normalizeLastStumble(settings.lastStumble),
    recentStumbles: normalizeUrlKeys(settings.recentStumbles).slice(0, RECENT_STUMBLES_LIMIT),
    recentDomains: normalizeDomains(settings.recentDomains).slice(0, RECENT_DOMAINS_LIMIT),
    recentSources: normalizeSourceNames(settings.recentSources).slice(0, RECENT_SOURCES_LIMIT),
    userSources: normalizeUserSources(settings.userSources),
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

  const sites = await loadSeedSites(settings.userSources);
  const result = buildCandidatePool(sites, settings);
  const candidates = result.candidates;

  if (!candidates.length) {
    return { ok: false, message: result.message };
  }

  const selected = pickWeightedCandidate(candidates, settings.chaos);

  if (!selected?.url) {
    return { ok: false, message: "Could not select a site." };
  }

  const lastStumble = buildLastStumble(selected, settings, result);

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

async function loadSeedSites(userSources = []) {
  try {
    const seedUrl = chrome.runtime.getURL("data/seed-sites.json");
    const response = await fetch(seedUrl);
    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    const builtInSources = Array.isArray(data?.sites)
      ? data.sites.map((source) => ({ ...source, sourceGroup: "built-in" }))
      : [];
    return [...builtInSources, ...userSources.map((source) => ({ ...source, sourceGroup: "user" }))];
  } catch (error) {
    return [];
  }
}

function buildCandidatePool(sites, settings) {
  const blockedDomains = new Set(settings.blockedDomains);
  const visitedByKey = new Map(settings.visitedUrls.map((entry) => [entry.key, entry]));
  const recentStumbles = new Set(settings.recentStumbles);
  const recentDomains = new Set(settings.recentDomains);
  const recentSources = new Set(settings.recentSources);
  const sources = sites.map(normalizeSource).filter(Boolean);
  const staticSites = sources
    .filter((source) => source.type === "url" && isSourceEnabled(source, settings.sourceStates));
  const feedSites = buildFeedCandidates(sources, settings)
    .filter((site) => isSourceEnabled(site, settings.sourceStates));

  const validSites = uniqueCandidatesByKey([...staticSites, ...feedSites]
    .filter((site) => site?.url && Array.isArray(site.tags))
    .map((site) => ({
      ...site,
      urlKey: normalizeUrlForComparison(site.url)
    }))
    .filter((site) => site.urlKey)
    .filter((site) => {
      const domain = domainFromUrl(site.url);
      return domain && !isDomainBlocked(domain, blockedDomains);
    }));

  if (!validSites.length) {
    return {
      candidates: [],
      message: "No unblocked seed sites are available."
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

  const rawInterestPool = matchingSites.length ? matchingSites : validSites;
  const interestPool = capCandidatesBySource(rawInterestPool);
  const freshCandidates = interestPool.filter((site) => (
    !visitedByKey.has(site.urlKey) && !recentStumbles.has(site.urlKey)
  ));
  const diverseFreshCandidates = freshCandidates.filter((site) => (
    !recentDomains.has(domainFromUrl(site.url)) &&
    !recentSources.has(sourceId(site))
  ));
  const domainDiverseFreshCandidates = freshCandidates.filter((site) => (
    !recentDomains.has(domainFromUrl(site.url))
  ));
  const sourceDiverseFreshCandidates = freshCandidates.filter((site) => (
    !recentSources.has(sourceId(site))
  ));
  const olderVisitedCandidates = interestPool
    .filter((site) => visitedByKey.has(site.urlKey) && !recentStumbles.has(site.urlKey))
    .sort((left, right) => visitedTime(visitedByKey.get(left.urlKey)) - visitedTime(visitedByKey.get(right.urlKey)));
  const recentCandidates = interestPool
    .filter((site) => recentStumbles.has(site.urlKey))
    .sort((left, right) => visitedTime(visitedByKey.get(left.urlKey)) - visitedTime(visitedByKey.get(right.urlKey)));
  const oldestVisitedCandidates = olderVisitedCandidates.slice(
    0,
    Math.max(1, Math.ceil(olderVisitedCandidates.length / 3))
  );
  const pool = diverseFreshCandidates.length
    ? diverseFreshCandidates
    : domainDiverseFreshCandidates.length
      ? domainDiverseFreshCandidates
      : sourceDiverseFreshCandidates.length
        ? sourceDiverseFreshCandidates
        : freshCandidates.length
          ? freshCandidates
          : oldestVisitedCandidates.length
            ? oldestVisitedCandidates
            : recentCandidates;
  const repeatReason = freshCandidates.length
    ? "new"
    : "matching pool exhausted";

  return {
    candidates: pool.map((site) => ({
      ...site,
      isRepeat: repeatReason !== "new",
      repeatReason,
      weight: scoreSite(site, settings, visitedByKey)
    })),
    message: "",
    totalCandidateCount: validSites.length,
    matchingCandidateCount: rawInterestPool.length,
    unvisitedMatchingCandidateCount: freshCandidates.length,
    diverseUnvisitedMatchingCandidateCount: diverseFreshCandidates.length,
    usingRepeats: repeatReason !== "new"
  };
}

function scoreSite(site, settings, visitedByKey = new Map()) {
  const tags = new Set(site.tags);
  const matches = settings.interests.filter((interest) => tags.has(interest)).length;
  const domain = domainFromUrl(site.url);
  const domainScore = settings.domainScores[domain] || 0;
  const interestScore = matches * 20;
  const tagBreadth = Math.min(site.tags.length, 5);
  const visitPenalty = visitedByKey.has(site.urlKey) ? 15 : 0;
  const recentDomainPenalty = settings.recentDomains.includes(domain) ? 12 : 0;
  const recentSourcePenalty = settings.recentSources.includes(sourceId(site)) ? 10 : 0;

  return Math.max(1, 3 + interestScore + tagBreadth + domainScore - visitPenalty - recentDomainPenalty - recentSourcePenalty);
}

function candidateMatchesSelectedInterests(candidate, selectedInterests) {
  const tags = new Set(candidate.tags || []);
  return selectedInterests.some((interest) => tags.has(interest));
}

function noMatchesMessage(sources, settings) {
  const hasEnabledFeed = sources.some((source) => (
    source.type === "rss" && isSourceEnabled(source, settings.sourceStates)
  ));
  const suffix = hasEnabledFeed ? " Refresh feeds in Options if you expected RSS/Atom results." : "";
  return `No matches for selected interests. Try enabling more interests or off-topic fallback.${suffix}`;
}

function buildFeedCandidates(sources, settings) {
  const enabledFeedKeys = new Set(sources
    .filter((source) => source.type === "rss" && isSourceEnabled(source, settings.sourceStates))
    .map(feedCacheKey));

  return Object.values(settings.feedCache)
    .filter((entry) => enabledFeedKeys.has(entry.cacheKey))
    .flatMap((entry) => entry.items.map((item) => ({
      name: item.title || entry.sourceName || item.url,
      title: item.title || entry.sourceName || item.url,
      url: item.url,
      tags: item.tags,
      sourceType: "rss",
      sourceName: entry.sourceName,
      sourceUrl: entry.sourceUrl,
      sourceGroup: entry.sourceGroup,
      sourceId: entry.sourceId,
      cacheKey: entry.cacheKey,
      publishedAt: item.publishedAt || ""
    })));
}

function buildLastStumble(site, settings, result = {}) {
  const matchingTags = site.tags.filter((tag) => settings.interests.includes(tag));
  const domain = domainFromUrl(site.url);
  const domainScore = settings.domainScores[domain] || 0;
  const score = scoreSite(site, settings);
  const repeatStatus = site.isRepeat ? "repeat" : "new";

  return {
    title: site.title || site.name || "",
    url: site.url,
    urlKey: site.urlKey || normalizeUrlForComparison(site.url),
    sourceName: site.sourceName || site.name || site.title || "",
    sourceType: site.sourceType || site.type || "url",
    sourceUrl: site.sourceUrl || "",
    sourceGroup: site.sourceGroup || "built-in",
    sourceId: site.sourceId || site.id || "",
    tags: site.tags,
    reason: explainSelection(matchingTags, domainScore, settings.chaos, site.sourceType, repeatStatus),
    score,
    repeatStatus,
    repeatReason: site.repeatReason || "",
    poolStats: {
      totalCandidates: result.totalCandidateCount || 0,
      matchingCandidates: result.matchingCandidateCount || 0,
      unvisitedMatchingCandidates: result.unvisitedMatchingCandidateCount || 0,
      diverseUnvisitedMatchingCandidates: result.diverseUnvisitedMatchingCandidateCount || 0
    },
    selectedAt: new Date().toISOString()
  };
}

function explainSelection(matchingTags, domainScore, chaos, sourceType, repeatStatus) {
  const parts = [];

  parts.push(sourceType === "rss" ? "from cached RSS/Atom feed" : "from static source list");
  parts.push(repeatStatus === "repeat" ? "repeated because matching pool was exhausted" : "new URL");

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
  const key = normalizeUrlForComparison(url);
  if (!key) {
    await chrome.storage.local.set({ lastStumble });
    return;
  }

  const entry = {
    key,
    url,
    visitedAt: new Date().toISOString(),
    title: lastStumble?.title || "",
    sourceName: lastStumble?.sourceName || "",
    sourceType: lastStumble?.sourceType || "",
    sourceUrl: lastStumble?.sourceUrl || "",
    sourceGroup: lastStumble?.sourceGroup || "built-in",
    sourceId: lastStumble?.sourceId || "",
    tags: arrayOrDefault(lastStumble?.tags, [])
  };
  const visitedUrls = [entry, ...settings.visitedUrls.filter((item) => item.key !== key)]
    .slice(0, MAX_HISTORY_ITEMS);
  const recentStumbles = [key, ...settings.recentStumbles.filter((item) => item !== key)]
    .slice(0, RECENT_STUMBLES_LIMIT);
  const domain = domainFromUrl(url);
  const sourceName = normalizeSourceName(lastStumble?.sourceName || "");
  const recentDomains = domain
    ? [domain, ...settings.recentDomains.filter((item) => item !== domain)].slice(0, RECENT_DOMAINS_LIMIT)
    : settings.recentDomains;
  const recentSources = sourceName
    ? [sourceName, ...settings.recentSources.filter((item) => item !== sourceName)].slice(0, RECENT_SOURCES_LIMIT)
    : settings.recentSources;

  await chrome.storage.local.set({ visitedUrls, recentStumbles, recentDomains, recentSources, lastStumble });
}

async function getDiagnostics() {
  const settings = await ensureSettings();
  const sites = await loadSeedSites(settings.userSources);
  const sources = sites.map(normalizeSource).filter(Boolean);
  const sourceStates = settings.sourceStates;
  const enabledSources = sources.filter((source) => isSourceEnabled(source, sourceStates));
  const staticCandidates = enabledSources.filter((source) => source.type === "url");
  const rssCandidates = buildFeedCandidates(sources, settings)
    .filter((site) => isSourceEnabled(site, sourceStates));
  const blockedDomains = new Set(settings.blockedDomains);
  const validCandidates = uniqueCandidatesByKey([...staticCandidates, ...rssCandidates]
    .filter((site) => site?.url && Array.isArray(site.tags))
    .map((site) => ({ ...site, urlKey: normalizeUrlForComparison(site.url) }))
    .filter((site) => site.urlKey)
    .filter((site) => {
      const domain = domainFromUrl(site.url);
      return domain && !isDomainBlocked(domain, blockedDomains);
    }));
  const matchingCandidates = validCandidates.filter((candidate) => (
    candidateMatchesSelectedInterests(candidate, settings.interests)
  ));
  const visitedByKey = new Map(settings.visitedUrls.map((entry) => [entry.key, entry]));
  const recentStumbles = new Set(settings.recentStumbles);
  const unvisitedMatchingCandidates = matchingCandidates.filter((candidate) => (
    !visitedByKey.has(candidate.urlKey) && !recentStumbles.has(candidate.urlKey)
  ));
  const recentDomains = new Set(settings.recentDomains);
  const recentSources = new Set(settings.recentSources);
  const diverseUnvisitedMatchingCandidates = unvisitedMatchingCandidates.filter((candidate) => (
    !recentDomains.has(domainFromUrl(candidate.url)) &&
    !recentSources.has(sourceId(candidate))
  ));
  const countsByInterest = Object.fromEntries(INTERESTS.map((interest) => [interest, 0]));

  for (const candidate of validCandidates) {
    for (const tag of candidate.tags) {
      if (tag in countsByInterest) {
        countsByInterest[tag] += 1;
      }
    }
  }

  const sortedInterests = Object.entries(countsByInterest).sort((left, right) => (
    right[1] - left[1] || left[0].localeCompare(right[0])
  ));

  return {
    ok: true,
    diagnostics: {
      totalSourceCount: sources.length,
      builtInSourceCount: sources.filter((source) => source.sourceGroup === "built-in").length,
      userSourceCount: sources.filter((source) => source.sourceGroup === "user").length,
      enabledSourceCount: enabledSources.length,
      enabledBuiltInSourceCount: enabledSources.filter((source) => source.sourceGroup === "built-in").length,
      enabledUserSourceCount: enabledSources.filter((source) => source.sourceGroup === "user").length,
      rssFeedCount: enabledSources.filter((source) => source.type === "rss").length,
      cachedRssItemCount: rssCandidates.length,
      totalStaticUrlCandidates: staticCandidates.length,
      totalCachedRssCandidates: rssCandidates.length,
      totalValidCandidates: validCandidates.length,
      matchingCandidates: matchingCandidates.length,
      unvisitedMatchingCandidates: unvisitedMatchingCandidates.length,
      diverseUnvisitedMatchingCandidates: diverseUnvisitedMatchingCandidates.length,
      recentStumblesCount: settings.recentStumbles.length,
      recentDomainsCount: settings.recentDomains.length,
      recentSourcesCount: settings.recentSources.length,
      candidateCountsByInterest: sortedInterests.map(([interest, count]) => ({ interest, count })),
      topInterestsByCandidateCount: sortedInterests.slice(0, 10).map(([interest, count]) => ({ interest, count })),
      zeroCandidateInterests: sortedInterests.filter(([, count]) => count === 0).map(([interest]) => interest),
      lowCoverageInterests: sortedInterests.filter(([, count]) => count > 0 && count < 5).map(([interest, count]) => ({ interest, count })),
      userSourceCoverageByTag: countCoverageByTag(sources.filter((source) => source.sourceGroup === "user"))
    }
  };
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

  const sourceGroup = source.sourceGroup === "user" ? "user" : "built-in";
  const normalized = {
    type,
    name: typeof source.name === "string" && source.name.trim() ? source.name.trim() : url,
    title: typeof source.title === "string" && source.title.trim() ? source.title.trim() : "",
    url,
    tags: arrayOrDefault(source.tags, []).filter((tag) => INTERESTS.includes(tag)),
    enabled: source.enabled !== false,
    sourceType: type === "rss" ? "rss" : "url",
    sourceGroup
  };

  if (sourceGroup === "user") {
    const id = typeof source.id === "string" ? source.id.trim() : "";
    if (!id) {
      return null;
    }
    normalized.id = id;
    normalized.sourceId = id;
  }

  normalized.cacheKey = feedCacheKey(normalized);
  return normalized;
}

function sourceKey(source) {
  if (source.sourceGroup === "user" && (source.id || source.sourceId)) {
    return `user:${source.id || source.sourceId}`;
  }
  return `${source.type}:${source.url}`;
}

function isSourceEnabled(source, sourceStates) {
  if (source.sourceGroup === "user") {
    return source.enabled !== false;
  }
  const key = sourceKey(source);
  return typeof sourceStates[key] === "boolean" ? sourceStates[key] : source.enabled !== false;
}

function feedCacheKey(source) {
  const id = source.id || source.sourceId;
  return source.sourceGroup === "user" && id
    ? `user:${id}`
    : `built-in:${source.url || source.sourceUrl}`;
}

function sourceId(site) {
  return normalizeSourceName(site.sourceName || site.name || site.sourceUrl || site.url || "");
}

function normalizeSourceName(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeSourceNames(values) {
  return unique(arrayOrDefault(values, [])
    .map(normalizeSourceName)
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

function normalizeVisitedHistory(value) {
  return arrayOrDefault(value, [])
    .map(normalizeVisitedEntry)
    .filter(Boolean)
    .sort((left, right) => visitedTime(right) - visitedTime(left))
    .reduce((entries, entry) => {
      if (!entries.some((existing) => existing.key === entry.key)) {
        entries.push(entry);
      }
      return entries;
    }, [])
    .slice(0, MAX_HISTORY_ITEMS);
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
    tags: arrayOrDefault(entry.tags, []).filter((tag) => INTERESTS.includes(tag))
  };
}

function normalizeUrlKeys(values) {
  return unique(arrayOrDefault(values, [])
    .map(normalizeUrlForComparison)
    .filter(Boolean));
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

    for (const param of TRACKING_PARAMS) {
      parsed.searchParams.delete(param);
    }

    parsed.searchParams.sort();

    const path = parsed.pathname;
    if (path.length > 1 && path.endsWith("/")) {
      parsed.pathname = path.slice(0, -1);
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
    items: arrayOrDefault(entry.items, [])
      .map(normalizeFeedItem)
      .filter(Boolean)
      .slice(0, MAX_FEED_ITEMS_PER_SOURCE)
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
    sourceName: typeof item.sourceName === "string" ? item.sourceName : "",
    publishedAt: typeof item.publishedAt === "string" ? item.publishedAt : ""
  };
}

function normalizeUserSources(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const seenUrls = new Set();
  return value
    .map(normalizeUserSource)
    .filter(Boolean)
    .filter((source) => {
      const key = normalizeUrlForComparison(source.url);
      if (!key || seenUrls.has(key)) {
        return false;
      }
      seenUrls.add(key);
      return true;
    });
}

function normalizeUserSource(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return null;
  }

  const id = typeof source.id === "string" ? source.id.trim() : "";
  const type = source.type === "rss" ? "rss" : source.type === "url" ? "url" : "";
  const name = typeof source.name === "string" ? source.name.trim() : "";
  const url = normalizeUrl(source.url);
  const tags = unique(arrayOrDefault(source.tags, []).filter((tag) => INTERESTS.includes(tag)));
  if (!id || !type || !name || !url || !tags.length) {
    return null;
  }

  const createdAt = Number.isFinite(Number(source.createdAt)) ? Number(source.createdAt) : Date.now();
  return {
    id,
    type,
    name,
    url,
    tags,
    enabled: source.enabled !== false,
    createdAt,
    updatedAt: Number.isFinite(Number(source.updatedAt)) ? Number(source.updatedAt) : createdAt
  };
}

function countCoverageByTag(sources) {
  const counts = {};
  for (const source of sources) {
    for (const tag of source.tags) {
      counts[tag] = (counts[tag] || 0) + 1;
    }
  }
  return Object.entries(counts)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([interest, count]) => ({ interest, count }));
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
    tags: arrayOrDefault(lastStumble.tags, []).filter((tag) => INTERESTS.includes(tag)),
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
    return { totalCandidates: 0, matchingCandidates: 0, unvisitedMatchingCandidates: 0 };
  }

  return {
    totalCandidates: clampNumber(poolStats.totalCandidates, 0, 100000, 0),
    matchingCandidates: clampNumber(poolStats.matchingCandidates, 0, 100000, 0),
    unvisitedMatchingCandidates: clampNumber(poolStats.unvisitedMatchingCandidates, 0, 100000, 0),
    diverseUnvisitedMatchingCandidates: clampNumber(poolStats.diverseUnvisitedMatchingCandidates, 0, 100000, 0)
  };
}

function capCandidatesBySource(candidates) {
  if (candidates.length < 10) {
    return candidates;
  }

  const groups = new Map();
  for (const candidate of candidates) {
    const key = sourceId(candidate);
    groups.set(key, [...(groups.get(key) || []), candidate]);
  }

  if (groups.size < 2) {
    return candidates;
  }

  const cap = Math.max(3, Math.ceil(candidates.length * MAX_SOURCE_POOL_SHARE));
  const capped = [];

  for (const group of groups.values()) {
    capped.push(...group.slice(0, cap));
  }

  return capped.length >= Math.min(candidates.length, groups.size * 2) ? capped : candidates;
}

function uniqueCandidatesByKey(candidates) {
  const seen = new Set();
  return candidates.filter((candidate) => {
    if (!candidate.urlKey || seen.has(candidate.urlKey)) {
      return false;
    }
    seen.add(candidate.urlKey);
    return true;
  });
}

function visitedTime(entry) {
  const time = Date.parse(entry?.visitedAt || "");
  return Number.isFinite(time) ? time : 0;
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
