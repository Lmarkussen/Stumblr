const fs = require("fs");

const INTERESTS = new Set([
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
]);

const EXPLICIT_DOMAIN_PATTERNS = [
  /porn/i,
  /xvideos/i,
  /xnxx/i,
  /redtube/i,
  /youporn/i,
  /onlyfans/i
];

const manifest = JSON.parse(fs.readFileSync("extension/manifest.json", "utf8"));
const seedData = JSON.parse(fs.readFileSync("extension/data/seed-sites.json", "utf8"));
const sites = Array.isArray(seedData.sites) ? seedData.sites : [];
const errors = [];
const seenUrls = new Set();

for (const [index, site] of sites.entries()) {
  if (!site || typeof site !== "object" || Array.isArray(site)) {
    errors.push(`Source ${index} must be an object.`);
    continue;
  }

  if (site.type !== "url" && site.type !== "rss") {
    errors.push(`${site.name || index}: type must be url or rss.`);
  }

  if (!site.name || typeof site.name !== "string") {
    errors.push(`${site.url || index}: name is required.`);
  }

  if (typeof site.enabled !== "boolean") {
    errors.push(`${site.name || index}: enabled must be boolean.`);
  }

  if (!Array.isArray(site.tags) || site.tags.length === 0) {
    errors.push(`${site.name || index}: tags must be a non-empty array.`);
  } else {
    for (const tag of site.tags) {
      if (!INTERESTS.has(tag)) {
        errors.push(`${site.name || index}: unknown tag ${tag}.`);
      }
    }
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(site.url);
  } catch (error) {
    errors.push(`${site.name || index}: invalid URL.`);
    continue;
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    errors.push(`${site.name}: source URL must be http or https.`);
  }

  if (seenUrls.has(parsedUrl.href)) {
    errors.push(`${site.name}: duplicate source URL ${parsedUrl.href}.`);
  }
  seenUrls.add(parsedUrl.href);

  if (site.type === "rss") {
    const hostPermission = `${parsedUrl.origin}/*`;
    if (!manifest.host_permissions?.includes(hostPermission)) {
      errors.push(`${site.name}: RSS host permission missing ${hostPermission}.`);
    }
  }

  if (EXPLICIT_DOMAIN_PATTERNS.some((pattern) => pattern.test(parsedUrl.hostname))) {
    errors.push(`${site.name}: explicit default source domain is not allowed.`);
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${sites.length} sources.`);
