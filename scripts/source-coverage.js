const fs = require("fs");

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

const interestSet = new Set(INTERESTS);
const manifest = JSON.parse(fs.readFileSync("extension/manifest.json", "utf8"));
const seedData = JSON.parse(fs.readFileSync("extension/data/seed-sites.json", "utf8"));
const sites = Array.isArray(seedData.sites) ? seedData.sites : [];
const errors = [];
const duplicateUrls = [];
const counts = Object.fromEntries(INTERESTS.map((interest) => [interest, 0]));
const enabledCounts = Object.fromEntries(INTERESTS.map((interest) => [interest, 0]));
const domainCounts = {};
const urls = new Map();

for (const [index, site] of sites.entries()) {
  if (!site || typeof site !== "object" || Array.isArray(site)) {
    errors.push(`Source ${index} must be an object.`);
    continue;
  }

  if (site.type !== "url" && site.type !== "rss") {
    errors.push(`${site.name || index}: type must be url or rss.`);
  }

  if (typeof site.enabled !== "boolean") {
    errors.push(`${site.name || index}: enabled must be boolean.`);
  }

  let parsed;
  try {
    parsed = new URL(site.url);
  } catch (error) {
    errors.push(`${site.name || index}: invalid URL.`);
    continue;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    errors.push(`${site.name || index}: URL must be http or https.`);
  }

  const normalized = normalizeUrlForComparison(parsed.href);
  if (urls.has(normalized)) {
    const duplicate = `${site.name || index}: duplicate normalized URL also used by ${urls.get(normalized)}.`;
    duplicateUrls.push(duplicate);
    errors.push(duplicate);
  }
  urls.set(normalized, site.name || String(index));

  const domain = parsed.hostname.toLowerCase().replace(/^www\./, "");
  domainCounts[domain] = (domainCounts[domain] || 0) + 1;

  if (site.type === "rss") {
    const hostPermission = `${parsed.origin}/*`;
    if (!manifest.host_permissions?.includes(hostPermission)) {
      errors.push(`${site.name || index}: RSS host permission missing ${hostPermission}.`);
    }
  }

  if (!Array.isArray(site.tags) || !site.tags.length) {
    errors.push(`${site.name || index}: tags must be a non-empty array.`);
    continue;
  }

  for (const tag of site.tags) {
    if (!interestSet.has(tag)) {
      errors.push(`${site.name || index}: unknown tag ${tag}.`);
      continue;
    }

    counts[tag] += 1;
    if (site.enabled) {
      enabledCounts[tag] += 1;
    }
  }
}

const lowCoverage = INTERESTS
  .filter((interest) => counts[interest] > 0 && counts[interest] < 3)
  .map((interest) => `${interest}: ${counts[interest]} (${enabledCounts[interest]} enabled)`);
const zeroCoverage = INTERESTS.filter((interest) => counts[interest] === 0);
const topDomains = Object.entries(domainCounts)
  .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
  .slice(0, 15);

console.log(`Built-in sources: ${sites.length}`);
console.log(`Built-in URL sources: ${sites.filter((site) => site.type === "url").length}`);
console.log(`Built-in RSS sources: ${sites.filter((site) => site.type === "rss").length}`);
console.log("Source coverage by interest:");
for (const interest of INTERESTS) {
  console.log(`  ${interest}: ${counts[interest]} (${enabledCounts[interest]} enabled)`);
}
console.log("Top source domains:");
for (const [domain, count] of topDomains) {
  console.log(`  ${domain}: ${count}`);
}

console.log("Interests with fewer than 3 sources:");
console.log(lowCoverage.length ? lowCoverage.map((line) => `  ${line}`).join("\n") : "  none");

console.log("Interests with zero sources:");
console.log(zeroCoverage.length ? zeroCoverage.map((interest) => `  ${interest}`).join("\n") : "  none");
console.log("Duplicate normalized URLs:");
console.log(duplicateUrls.length ? duplicateUrls.map((duplicate) => `  ${duplicate}`).join("\n") : "  none");

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

function normalizeUrlForComparison(value) {
  try {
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
  } catch (error) {
    return "";
  }
}
