(function () {
  const FEED_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
  const MAX_FEED_ITEMS_PER_SOURCE = 75;

  async function loadSources() {
    try {
      const [response, stored] = await Promise.all([
        fetch(chrome.runtime.getURL("data/seed-sites.json")),
        chrome.storage.local.get({ userSources: [] })
      ]);
      const data = response.ok ? await response.json() : { sites: [] };
      const builtInSources = Array.isArray(data?.sites)
        ? data.sites.map((source) => normalizeSource(source, "built-in")).filter(Boolean)
        : [];
      const userSources = Array.isArray(stored.userSources)
        ? stored.userSources.map((source) => normalizeSource(source, "user")).filter(Boolean)
        : [];

      return [...builtInSources, ...userSources];
    } catch (error) {
      return [];
    }
  }

  function normalizeSource(source, sourceGroup = "built-in") {
    if (!source || typeof source !== "object") {
      return null;
    }

    const type = source.type === "rss" ? "rss" : "url";
    const url = normalizeUrl(source.url);
    if (!url) {
      return null;
    }

    const normalized = {
      type,
      name: typeof source.name === "string" && source.name.trim() ? source.name.trim() : url,
      url,
      tags: Array.isArray(source.tags) ? source.tags.filter(Boolean).map(String) : [],
      enabled: source.enabled !== false,
      sourceGroup
    };

    if (sourceGroup === "user") {
      const id = typeof source.id === "string" && source.id.trim() ? source.id.trim() : "";
      if (!id) {
        return null;
      }
      normalized.id = id;
      normalized.createdAt = Number.isFinite(Number(source.createdAt)) ? Number(source.createdAt) : Date.now();
      normalized.updatedAt = Number.isFinite(Number(source.updatedAt)) ? Number(source.updatedAt) : normalized.createdAt;
    }

    normalized.cacheKey = feedCacheKey(normalized);
    return normalized;
  }

  function sourceKey(source) {
    if (source.sourceGroup === "user" && source.id) {
      return `user:${source.id}`;
    }
    return `${source.type}:${source.url}`;
  }

  function feedCacheKey(source) {
    return source.sourceGroup === "user" && source.id
      ? `user:${source.id}`
      : `built-in:${source.url}`;
  }

  function isSourceEnabled(source, sourceStates = {}) {
    if (source.sourceGroup === "user") {
      return source.enabled !== false;
    }
    const key = sourceKey(source);
    return typeof sourceStates[key] === "boolean" ? sourceStates[key] : source.enabled !== false;
  }

  function sourceStatesFromSources(sources, settings) {
    const existing = settings?.sourceStates && typeof settings.sourceStates === "object"
      ? settings.sourceStates
      : {};
    return Object.fromEntries(sources.map((source) => [
      sourceKey(source),
      isSourceEnabled(source, existing)
    ]));
  }

  async function refreshFeeds(options = {}) {
    const force = options.force === true;
    const sources = options.sources || await loadSources();
    const stored = await chrome.storage.local.get({
      sourceStates: {},
      feedCache: {},
      feedCacheTtlMs: FEED_CACHE_TTL_MS
    });
    const ttlMs = normalizeTtl(stored.feedCacheTtlMs);
    const feedCache = normalizeFeedCache(stored.feedCache);
    const rssSources = sources.filter((source) => (
      source.type === "rss" && isSourceEnabled(source, stored.sourceStates)
    ));

    let refreshed = 0;
    let skipped = 0;
    let failed = 0;

    for (const source of rssSources) {
      const key = source.cacheKey;
      const cached = feedCache[key] || feedCache[source.url];
      const isFresh = cached?.fetchedAt && Date.now() - Date.parse(cached.fetchedAt) < ttlMs;

      if (!force && isFresh) {
        skipped += 1;
        continue;
      }

      try {
        if (source.sourceGroup === "user" && !await hasFeedPermission(source.url)) {
          throw new Error("Permission required for this feed host.");
        }
        feedCache[key] = await fetchFeed(source);
        delete feedCache[source.url];
        refreshed += 1;
      } catch (error) {
        feedCache[source.cacheKey] = {
          cacheKey: source.cacheKey,
          sourceUrl: source.url,
          sourceName: source.name,
          sourceGroup: source.sourceGroup,
          sourceId: source.id || "",
          fetchedAt: new Date().toISOString(),
          error: error?.message || "Feed refresh failed.",
          items: Array.isArray(cached?.items) ? cached.items : []
        };
        failed += 1;
      }
    }

    const lastFeedRefreshAt = new Date().toISOString();
    await chrome.storage.local.set({ feedCache, lastFeedRefreshAt, feedCacheTtlMs: ttlMs });

    return { refreshed, skipped, failed, total: rssSources.length, lastFeedRefreshAt };
  }

  async function fetchFeed(source) {
    const response = await fetch(source.url, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Feed returned ${response.status}`);
    }

    const text = await response.text();
    const document = new DOMParser().parseFromString(text, "application/xml");
    if (document.querySelector("parsererror")) {
      throw new Error("Feed XML could not be parsed");
    }

    const items = parseFeedItems(document, source);
    if (!items.length) {
      throw new Error("Feed did not contain item links");
    }

    return {
      cacheKey: source.cacheKey,
      sourceUrl: source.url,
      sourceName: source.name,
      sourceGroup: source.sourceGroup,
      sourceId: source.id || "",
      fetchedAt: new Date().toISOString(),
      error: "",
      items
    };
  }

  function parseFeedItems(document, source) {
    const rssItems = [...document.querySelectorAll("item")]
      .map((item) => ({
        title: textFrom(item, "title") || source.name,
        url: normalizeUrl(textFrom(item, "link")),
        publishedAt: publishedAtFrom(item),
        tags: source.tags,
        sourceType: "rss",
        sourceName: source.name,
        sourceGroup: source.sourceGroup,
        sourceId: source.id || ""
      }));

    const atomItems = [...document.querySelectorAll("entry")]
      .map((entry) => ({
        title: textFrom(entry, "title") || source.name,
        url: normalizeUrl(atomLinkFrom(entry)),
        publishedAt: publishedAtFrom(entry),
        tags: source.tags,
        sourceType: "rss",
        sourceName: source.name,
        sourceGroup: source.sourceGroup,
        sourceId: source.id || ""
      }));

    return uniqueByUrl([...rssItems, ...atomItems])
      .filter((item) => item.url)
      .slice(0, MAX_FEED_ITEMS_PER_SOURCE);
  }

  function atomLinkFrom(entry) {
    const alternate = entry.querySelector("link[rel='alternate'][href]");
    const first = entry.querySelector("link[href]");
    return alternate?.getAttribute("href") || first?.getAttribute("href") || "";
  }

  function textFrom(node, selector) {
    return node.querySelector(selector)?.textContent?.trim() || "";
  }

  function publishedAtFrom(node) {
    const value = textFrom(node, "pubDate") ||
      textFrom(node, "published") ||
      textFrom(node, "updated") ||
      textFrom(node, "date");
    const time = Date.parse(value);
    return Number.isFinite(time) ? new Date(time).toISOString() : "";
  }

  function normalizeFeedCache(cache) {
    if (!cache || typeof cache !== "object" || Array.isArray(cache)) {
      return {};
    }

    return cache;
  }

  function normalizeTtl(value) {
    const ttl = Number(value);
    return Number.isFinite(ttl) && ttl > 0 ? ttl : FEED_CACHE_TTL_MS;
  }

  async function hasFeedPermission(url) {
    if (!chrome.permissions?.contains) {
      return false;
    }

    try {
      return await chrome.permissions.contains({ origins: [originPattern(url)] });
    } catch (error) {
      return false;
    }
  }

  function originPattern(url) {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}/*`;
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

  function uniqueByUrl(items) {
    const seen = new Set();
    return items.filter((item) => {
      const key = normalizeUrlForComparison(item.url);
      if (!key || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  function normalizeUrlForComparison(value) {
    const url = normalizeUrl(value);
    if (!url) {
      return "";
    }

    try {
      const parsed = new URL(url);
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

  window.StumblrFeeds = {
    FEED_CACHE_TTL_MS,
    loadSources,
    refreshFeeds,
    sourceKey,
    sourceStatesFromSources,
    isSourceEnabled,
    normalizeUrl,
    normalizeSource,
    feedCacheKey,
    originPattern
  };
}());
