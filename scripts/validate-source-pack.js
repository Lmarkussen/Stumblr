const fs = require("fs");

const filePath = process.argv[2];
if (!filePath) {
  console.error("Usage: node scripts/validate-source-pack.js path/to/source-pack.json");
  process.exit(2);
}

const seedData = JSON.parse(fs.readFileSync("extension/data/seed-sites.json", "utf8"));
const knownTags = new Set((seedData.sites || []).flatMap((source) => source.tags || []));
const builtInUrls = new Map((seedData.sites || []).map((source) => [
  normalizeUrlForComparison(source.url),
  source.name
]));
let sourcePack;

try {
  sourcePack = JSON.parse(fs.readFileSync(filePath, "utf8"));
} catch (error) {
  console.error(`Could not parse source pack: ${error.message}`);
  process.exit(1);
}

const errors = [];
const seenIds = new Set();
const seenUrls = new Set();

if (sourcePack?.format !== "stumblr-source-pack") {
  errors.push("format must be stumblr-source-pack.");
}

if (sourcePack?.version !== 1) {
  errors.push("version must be 1.");
}

if (!Array.isArray(sourcePack?.sources)) {
  errors.push("sources must be an array.");
} else {
  for (const [index, source] of sourcePack.sources.entries()) {
    const label = source?.name || `Source ${index}`;
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      errors.push(`Source ${index} must be an object.`);
      continue;
    }

    if (typeof source.id !== "string" || !source.id.trim()) {
      errors.push(`${label}: id is required.`);
    } else if (seenIds.has(source.id)) {
      errors.push(`${label}: duplicate id ${source.id}.`);
    } else {
      seenIds.add(source.id);
    }

    if (source.type !== "url" && source.type !== "rss") {
      errors.push(`${label}: type must be url or rss.`);
    }

    if (typeof source.name !== "string" || !source.name.trim()) {
      errors.push(`${label}: name is required.`);
    }

    let urlKey = "";
    try {
      const parsed = new URL(source.url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        errors.push(`${label}: URL must use http or https.`);
      }
      urlKey = normalizeUrlForComparison(parsed.href);
    } catch (error) {
      errors.push(`${label}: URL is invalid.`);
    }

    if (urlKey) {
      if (seenUrls.has(urlKey)) {
        errors.push(`${label}: duplicate URL in source pack.`);
      } else {
        seenUrls.add(urlKey);
      }
      if (builtInUrls.has(urlKey)) {
        errors.push(`${label}: duplicates built-in source ${builtInUrls.get(urlKey)}.`);
      }
    }

    if (!Array.isArray(source.tags) || !source.tags.length) {
      errors.push(`${label}: tags must be a non-empty array.`);
    } else {
      for (const tag of source.tags) {
        if (!knownTags.has(tag)) {
          errors.push(`${label}: unknown tag ${tag}.`);
        }
      }
    }

    if (typeof source.enabled !== "boolean") {
      errors.push(`${label}: enabled must be boolean.`);
    }

    if (!Number.isFinite(Number(source.createdAt)) || !Number.isFinite(Number(source.updatedAt))) {
      errors.push(`${label}: createdAt and updatedAt must be numeric timestamps.`);
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${sourcePack.sources.length} custom sources.`);

function normalizeUrlForComparison(value) {
  const parsed = new URL(value);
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
}
