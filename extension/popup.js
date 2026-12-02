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
  sourceStates: {},
  feedCache: {},
  lastFeedRefreshAt: "",
  feedCacheTtlMs: 6 * 60 * 60 * 1000,
  allowOffTopicFallback: false
};

document.addEventListener("DOMContentLoaded", () => {
  try {
    bindPopupActions();
    renderPopupState();
  } catch (error) {
    setStatus("Popup could not initialize.", "error");
  }
});

function bindPopupActions() {
  document.getElementById("stumbleButton").addEventListener("click", () => sendAction("STUMBLE"));
  document.getElementById("likeButton").addEventListener("click", () => sendAction("RATE_CURRENT_TAB", { value: 1 }));
  document.getElementById("dislikeButton").addEventListener("click", () => sendAction("RATE_CURRENT_TAB", { value: -1 }));
  document.getElementById("blockButton").addEventListener("click", () => sendAction("BLOCK_CURRENT_DOMAIN"));
  document.getElementById("optionsButton").addEventListener("click", openOptions);
  document.getElementById("detailsToggle").addEventListener("click", () => {
    const toggle = document.getElementById("detailsToggle");
    setDetailsExpanded(toggle.getAttribute("aria-expanded") !== "true");
  });
}

async function renderPopupState() {
  try {
    const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
    const storedInterests = Array.isArray(settings.interests)
      ? settings.interests.filter((interest) => INTERESTS.includes(interest))
      : [];
    const interests = storedInterests.length
      ? storedInterests
      : DEFAULT_SETTINGS.interests;
    renderInterests(interests);
    renderLastStumble(settings.lastStumble);
    renderFeedbackTarget();
  } catch (error) {
    setStatus("Could not load local Stumblr settings.", "error");
  }
}

async function renderFeedbackTarget() {
  const target = document.getElementById("feedbackTarget");
  target.textContent = "Checking current tab...";

  try {
    const response = await chrome.runtime.sendMessage({ type: "GET_FEEDBACK_TARGET" });
    const feedbackTarget = response?.target;

    if (!response?.ok || !feedbackTarget?.domain) {
      target.textContent = "No rateable page or last stumble found.";
      target.dataset.tone = "error";
      return;
    }

    target.dataset.tone = feedbackTarget.source === "activeTab" ? "active" : "fallback";
    target.textContent = feedbackTarget.source === "activeTab"
      ? `Current tab: ${feedbackTarget.domain}`
      : `Fallback: ${feedbackTarget.domain} · ${feedbackTarget.url}`;
  } catch (error) {
    target.textContent = "Could not detect feedback target.";
    target.dataset.tone = "error";
  }
}

function renderInterests(interests) {
  const container = document.getElementById("interests");
  const visibleInterests = interests.slice(0, 12);
  const hiddenCount = interests.length - visibleInterests.length;

  container.textContent = "";

  for (const interest of visibleInterests) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = interest;
    container.appendChild(tag);
  }

  if (hiddenCount > 0) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = `+${hiddenCount}`;
    container.appendChild(tag);
  }
}

function renderLastStumble(lastStumble) {
  const hasLastStumble = lastStumble?.url;
  document.getElementById("lastStumbleEmpty").hidden = hasLastStumble;
  document.getElementById("lastStumbleDetails").hidden = !hasLastStumble;
  document.getElementById("lastStumbleTime").textContent = hasLastStumble
    ? formatSelectedAt(lastStumble.selectedAt)
    : "";

  if (!hasLastStumble) {
    return;
  }

  document.getElementById("lastStumbleTitle").textContent = lastStumble.title || "Untitled page";

  const urlLink = document.getElementById("lastStumbleUrl");
  urlLink.href = lastStumble.url;
  urlLink.textContent = lastStumble.url;

  const tags = document.getElementById("lastStumbleTags");
  tags.textContent = "";
  for (const tagText of Array.isArray(lastStumble.tags) ? lastStumble.tags : []) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = tagText;
    tags.appendChild(tag);
  }

  const repeatMessage = lastStumble.repeatStatus === "repeat"
    ? "No fresh matches left for these interests. Repeating older results."
    : "";
  document.getElementById("lastStumbleReason").textContent = [
    repeatMessage,
    lastStumble.reason || "Selected from the local seed list."
  ].filter(Boolean).join(" ");
}

async function sendAction(type, payload = {}) {
  setStatus("Working...");
  setButtonsDisabled(true);

  try {
    if (type === "STUMBLE" && window.StumblrFeeds) {
      try {
        await window.StumblrFeeds.refreshFeeds();
      } catch (error) {
        // Stumbling should still work from static URLs or existing feed cache.
      }
    }

    const response = await chrome.runtime.sendMessage({ type, ...payload });
    setStatus(response?.message || "Done.", response?.ok === false ? "error" : "success");
  } catch (error) {
    setStatus("Stumblr could not complete that action.", "error");
  } finally {
    setButtonsDisabled(false);
    renderPopupState();
  }
}

function openOptions() {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
    return;
  }

  chrome.tabs.create({ url: chrome.runtime.getURL("options.html") });
}

function setStatus(message, tone = "info") {
  const status = document.getElementById("status");
  status.textContent = message;
  status.dataset.tone = tone;
  if (tone === "error") {
    setDetailsExpanded(true);
  }
}

function setDetailsExpanded(expanded) {
  const toggle = document.getElementById("detailsToggle");
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.setAttribute("aria-label", expanded ? "Show less" : "Show more");
  toggle.querySelector(".details-toggle-label").textContent = expanded ? "less" : "more";
  document.getElementById("popupDetails").hidden = !expanded;
}

function setButtonsDisabled(disabled) {
  for (const button of document.querySelectorAll("button")) {
    button.disabled = disabled;
  }
}

function formatSelectedAt(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
