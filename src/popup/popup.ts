import { fetchDownloadHistory } from "../downloads/history";
import { loadSettings, onSettingsChanged, updateSettings } from "../storage/settings";
import type { ExtensionSettings } from "../types/index";
import { formatRelativeTime, openChromeDownloadSettings } from "../utils/dom";

const toggleEnabledEl = document.getElementById("toggle-enabled") as HTMLInputElement;
const statusSubtitleEl = document.getElementById(
  "status-subtitle",
) as HTMLParagraphElement;
const ruleCountEl = document.getElementById("rule-count") as HTMLSpanElement;
const filetypeCountEl = document.getElementById("filetype-count") as HTMLSpanElement;
const fallbackFolderEl = document.getElementById("fallback-folder") as HTMLSpanElement;
const recentListEl = document.getElementById("recent-list") as HTMLUListElement;
const openOptionsBtn = document.getElementById("open-options-btn") as HTMLButtonElement;
const viewHistoryBtn = document.getElementById("view-history-btn") as HTMLButtonElement;
const openChromeDownloadsBtn = document.getElementById(
  "open-chrome-downloads",
) as HTMLButtonElement;

function renderSettings(settings: ExtensionSettings): void {
  toggleEnabledEl.checked = settings.enabled;
  statusSubtitleEl.textContent = settings.enabled
    ? "Auto-organizing active"
    : "Paused — using Chrome defaults";
  statusSubtitleEl.className = `brand-subtitle ${
    settings.enabled ? "is-active" : "is-paused"
  }`;

  const activeRuleCount = settings.rules.filter((rule) => rule.enabled).length;
  ruleCountEl.textContent = String(activeRuleCount);
  filetypeCountEl.textContent = String(Object.keys(settings.fileTypeMappings).length);
  fallbackFolderEl.textContent = `${settings.fallbackFolder}/`;
  fallbackFolderEl.title = `Fallback destination: ${settings.fallbackFolder}/`;
}

async function renderRecentDownloads(): Promise<void> {
  try {
    const entries = await fetchDownloadHistory(5);
    recentListEl.replaceChildren();

    if (entries.length === 0) {
      const empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "No recent downloads recorded by Chrome yet.";
      recentListEl.appendChild(empty);
      return;
    }

    for (const entry of entries) {
      const li = document.createElement("li");
      li.className = "recent-item";

      const main = document.createElement("div");
      main.className = "recent-main";

      const nameEl = document.createElement("div");
      nameEl.className = "recent-filename";
      nameEl.textContent = entry.filename;
      nameEl.title = entry.fullPath || entry.filename;

      const metaEl = document.createElement("div");
      metaEl.className = "recent-meta";
      metaEl.textContent = `${entry.folderDisplay} · ${entry.sourceSite}`;
      metaEl.title = `Destination: ${entry.fullPath || entry.folderDisplay}\nSource: ${entry.sourceSite}`;

      main.append(nameEl, metaEl);

      const aside = document.createElement("div");
      aside.className = "recent-aside";

      const statusEl = document.createElement("span");
      statusEl.className = `status-pill ${entry.status}`;
      statusEl.textContent = entry.statusLabel;

      const timeEl = document.createElement("span");
      timeEl.className = "recent-time";
      timeEl.textContent = formatRelativeTime(entry.startTime);

      aside.append(statusEl, timeEl);
      li.append(main, aside);
      recentListEl.appendChild(li);
    }
  } catch {
    recentListEl.replaceChildren();
    const err = document.createElement("li");
    err.className = "empty-state";
    err.textContent = "Unable to read Chrome download history.";
    recentListEl.appendChild(err);
  }
}

function openOptions(tab?: string): void {
  if (!tab) {
    void chrome.runtime.openOptionsPage();
    return;
  }
  const url = chrome.runtime.getURL(`options.html#${tab}`);
  void chrome.tabs.create({ url });
}

toggleEnabledEl.addEventListener("change", () => {
  void updateSettings({ enabled: toggleEnabledEl.checked }).then(renderSettings);
});

openOptionsBtn.addEventListener("click", () => openOptions());
viewHistoryBtn.addEventListener("click", () => openOptions("history"));
openChromeDownloadsBtn.addEventListener("click", () => {
  void openChromeDownloadSettings();
});

onSettingsChanged(renderSettings);

void loadSettings().then(renderSettings);
void renderRecentDownloads();
