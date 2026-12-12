import { buildRelativeDownloadPath } from "../downloads/filename";
import { fetchDownloadHistory, type DownloadHistoryEntry } from "../downloads/history";
import { classifyDownloadWithDetails, getSortedEnabledRules } from "../rules/engine";
import {
  loadSettings,
  onSettingsChanged,
  resetSettings,
  saveSettings,
  updateSettings,
} from "../storage/settings";
import type { DownloadRule, ExtensionSettings, RuleType } from "../types/index";
import { formatDateTime, openChromeDownloadSettings } from "../utils/dom";
import { normalizeExtension, sanitizeDestinationPath } from "../utils/sanitize";

let currentSettings: ExtensionSettings;
let historyCache: DownloadHistoryEntry[] = [];
let toastTimer: number | undefined;

// Navigation & Global elements
const navButtons = Array.from(document.querySelectorAll<HTMLButtonElement>(".nav-btn"));
const tabPanels = Array.from(document.querySelectorAll<HTMLElement>(".tab-panel"));
const globalEnabledToggle = document.getElementById(
  "global-enabled-toggle",
) as HTMLInputElement;
const toastEl = document.getElementById("toast") as HTMLDivElement;

// General tab
const openChromeDownloadsBtn = document.getElementById(
  "open-chrome-downloads-btn",
) as HTMLButtonElement;
const fallbackForm = document.getElementById("fallback-form") as HTMLFormElement;
const fallbackInput = document.getElementById("fallback-input") as HTMLInputElement;
const fallbackPreview = document.getElementById("fallback-preview") as HTMLSpanElement;
const resetDefaultsBtn = document.getElementById(
  "reset-defaults-btn",
) as HTMLButtonElement;

// Website rules tab
const websiteFormTitle = document.getElementById(
  "website-form-title",
) as HTMLHeadingElement;
const websiteRuleForm = document.getElementById("website-rule-form") as HTMLFormElement;
const websiteRuleIdInput = document.getElementById("website-rule-id") as HTMLInputElement;
const websiteNameInput = document.getElementById("website-name") as HTMLInputElement;
const websiteDomainInput = document.getElementById("website-domain") as HTMLInputElement;
const websiteKeywordInput = document.getElementById(
  "website-keyword",
) as HTMLInputElement;
const websiteDestInput = document.getElementById("website-dest") as HTMLInputElement;
const websitePriorityInput = document.getElementById(
  "website-priority",
) as HTMLInputElement;
const websiteSubmitBtn = document.getElementById(
  "website-submit-btn",
) as HTMLButtonElement;
const websiteCancelBtn = document.getElementById(
  "website-cancel-btn",
) as HTMLButtonElement;
const websiteRulesBody = document.getElementById(
  "website-rules-body",
) as HTMLTableSectionElement;

// File-type tab
const filetypeAddForm = document.getElementById("filetype-add-form") as HTMLFormElement;
const filetypeExtsInput = document.getElementById("filetype-exts") as HTMLInputElement;
const filetypeDestInput = document.getElementById("filetype-dest") as HTMLInputElement;
const filetypeCategoriesEl = document.getElementById(
  "filetype-categories",
) as HTMLDivElement;

// Custom rules tab
const customFormTitle = document.getElementById(
  "custom-form-title",
) as HTMLHeadingElement;
const customRuleForm = document.getElementById("custom-rule-form") as HTMLFormElement;
const customRuleIdInput = document.getElementById("custom-rule-id") as HTMLInputElement;
const customNameInput = document.getElementById("custom-name") as HTMLInputElement;
const customTypeSelect = document.getElementById("custom-type") as HTMLSelectElement;
const customConditionInput = document.getElementById(
  "custom-condition",
) as HTMLInputElement;
const customDestInput = document.getElementById("custom-dest") as HTMLInputElement;
const customPriorityInput = document.getElementById(
  "custom-priority",
) as HTMLInputElement;
const customSubmitBtn = document.getElementById("custom-submit-btn") as HTMLButtonElement;
const customCancelBtn = document.getElementById("custom-cancel-btn") as HTMLButtonElement;
const allRulesBody = document.getElementById("all-rules-body") as HTMLTableSectionElement;

// Rule tester
const testUrlInput = document.getElementById("test-url") as HTMLInputElement;
const testReferrerInput = document.getElementById("test-referrer") as HTMLInputElement;
const testFilenameInput = document.getElementById("test-filename") as HTMLInputElement;
const testerResultEl = document.getElementById("tester-result") as HTMLDivElement;

// History tab
const historySearchInput = document.getElementById("history-search") as HTMLInputElement;
const historyRefreshBtn = document.getElementById(
  "history-refresh-btn",
) as HTMLButtonElement;
const historyBody = document.getElementById("history-body") as HTMLTableSectionElement;

function showToast(message: string): void {
  toastEl.textContent = message;
  toastEl.hidden = false;
  if (toastTimer !== undefined) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 2400);
}

function activateTab(tabName: string): void {
  for (const btn of navButtons) {
    btn.classList.toggle("is-active", btn.dataset.tab === tabName);
  }
  for (const panel of tabPanels) {
    panel.classList.toggle("is-active", panel.id === `tab-${tabName}`);
  }
  if (tabName === "history") {
    void refreshHistory();
  }
}

function updateFallbackPreview(): void {
  const safe = sanitizeDestinationPath(fallbackInput.value || "Others");
  fallbackPreview.textContent = `Preview: ${safe}/example.bin`;
}

function createCheckbox(
  checked: boolean,
  onChange: (next: boolean) => void,
): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  return input;
}

function createActionButton(
  label: string,
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = label;
  btn.addEventListener("click", onClick);
  return btn;
}

async function persistRules(nextRules: DownloadRule[], message: string): Promise<void> {
  currentSettings = await updateSettings({ rules: nextRules });
  renderAll();
  showToast(message);
}

async function toggleRuleEnabled(ruleId: string, enabled: boolean): Promise<void> {
  const nextRules = currentSettings.rules.map((rule) =>
    rule.id === ruleId ? { ...rule, enabled } : rule,
  );
  await persistRules(nextRules, enabled ? "Rule enabled" : "Rule disabled");
}

async function adjustRulePriority(ruleId: string, delta: number): Promise<void> {
  const nextRules = currentSettings.rules.map((rule) =>
    rule.id === ruleId ? { ...rule, priority: rule.priority + delta } : rule,
  );
  await persistRules(nextRules, "Priority updated");
}

async function deleteRule(ruleId: string): Promise<void> {
  const nextRules = currentSettings.rules.filter((rule) => rule.id !== ruleId);
  await persistRules(nextRules, "Rule deleted");
}

function startEditWebsiteRule(rule: DownloadRule): void {
  websiteRuleIdInput.value = rule.id;
  websiteNameInput.value = rule.name;
  websiteDomainInput.value = rule.condition;
  websiteKeywordInput.value = rule.urlKeyword ?? "";
  websiteDestInput.value = rule.destination;
  websitePriorityInput.value = String(rule.priority);
  websiteFormTitle.textContent = "Edit Website Rule";
  websiteSubmitBtn.textContent = "Save Changes";
  websiteCancelBtn.hidden = false;
  websiteNameInput.focus();
}

function resetWebsiteForm(): void {
  websiteRuleForm.reset();
  websiteRuleIdInput.value = "";
  websitePriorityInput.value = "200";
  websiteFormTitle.textContent = "Add Website Rule";
  websiteSubmitBtn.textContent = "Add Website Rule";
  websiteCancelBtn.hidden = true;
}

function startEditCustomRule(rule: DownloadRule): void {
  customRuleIdInput.value = rule.id;
  customNameInput.value = rule.name;
  customTypeSelect.value = rule.type;
  customConditionInput.value = rule.condition;
  customDestInput.value = rule.destination;
  customPriorityInput.value = String(rule.priority);
  customFormTitle.textContent = "Edit Custom Rule";
  customSubmitBtn.textContent = "Save Changes";
  customCancelBtn.hidden = false;
  activateTab("custom");
  customNameInput.focus();
}

function resetCustomForm(): void {
  customRuleForm.reset();
  customRuleIdInput.value = "";
  customPriorityInput.value = "300";
  customFormTitle.textContent = "Add Custom Rule";
  customSubmitBtn.textContent = "Add Custom Rule";
  customCancelBtn.hidden = true;
}

function renderWebsiteRules(): void {
  websiteRulesBody.replaceChildren();
  const domainRules = currentSettings.rules
    .filter((rule) => rule.type === "domain")
    .slice()
    .sort((a, b) => b.priority - a.priority);

  if (domainRules.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.className = "empty-cell";
    td.textContent = "No website rules configured yet.";
    tr.appendChild(td);
    websiteRulesBody.appendChild(tr);
    return;
  }

  for (const rule of domainRules) {
    const tr = document.createElement("tr");

    const enabledTd = document.createElement("td");
    enabledTd.appendChild(
      createCheckbox(rule.enabled, (next) => void toggleRuleEnabled(rule.id, next)),
    );

    const nameTd = document.createElement("td");
    nameTd.textContent = rule.name;

    const domainTd = document.createElement("td");
    const domainCode = document.createElement("code");
    domainCode.textContent = rule.condition;
    domainTd.appendChild(domainCode);

    const keywordTd = document.createElement("td");
    keywordTd.textContent = rule.urlKeyword || "—";

    const destTd = document.createElement("td");
    const destBadge = document.createElement("span");
    destBadge.className = "dest-badge";
    destBadge.textContent = `${rule.destination}/`;
    destTd.appendChild(destBadge);

    const priorityTd = document.createElement("td");
    priorityTd.textContent = String(rule.priority);

    const actionsTd = document.createElement("td");
    const actionsDiv = document.createElement("div");
    actionsDiv.className = "row-actions";
    actionsDiv.append(
      createActionButton("Edit", "btn btn-sm btn-ghost", () =>
        startEditWebsiteRule(rule),
      ),
      createActionButton("Delete", "btn btn-sm btn-danger", () => {
        void deleteRule(rule.id);
      }),
    );
    actionsTd.appendChild(actionsDiv);

    tr.append(enabledTd, nameTd, domainTd, keywordTd, destTd, priorityTd, actionsTd);
    websiteRulesBody.appendChild(tr);
  }
}

function renderFileTypeCategories(): void {
  filetypeCategoriesEl.replaceChildren();
  const grouped = new Map<string, string[]>();

  for (const [ext, dest] of Object.entries(currentSettings.fileTypeMappings)) {
    const list = grouped.get(dest) ?? [];
    list.push(ext);
    grouped.set(dest, list);
  }

  const sortedCategories = Array.from(grouped.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  if (sortedCategories.length === 0) {
    const empty = document.createElement("div");
    empty.className = "card empty-cell";
    empty.textContent = "No file-type mappings configured. Add one above.";
    filetypeCategoriesEl.appendChild(empty);
    return;
  }

  for (const [destination, exts] of sortedCategories) {
    const card = document.createElement("div");
    card.className = "category-card";

    const header = document.createElement("div");
    header.className = "category-header";

    const title = document.createElement("h4");
    title.className = "category-title";
    title.textContent = `${destination}/`;

    const renameBtn = createActionButton("Rename Folder", "btn btn-sm btn-ghost", () => {
      const nextName = window.prompt(
        `Change destination folder for (${exts.join(", ")})`,
        destination,
      );
      if (!nextName || !nextName.trim()) {
        return;
      }
      const safeDest = sanitizeDestinationPath(nextName, currentSettings.fallbackFolder);
      const nextMappings = { ...currentSettings.fileTypeMappings };
      for (const ext of exts) {
        nextMappings[ext] = safeDest;
      }
      void updateSettings({ fileTypeMappings: nextMappings }).then((updated) => {
        currentSettings = updated;
        renderAll();
        showToast(`Updated destination to ${safeDest}/`);
      });
    });

    header.append(title, renameBtn);

    const chips = document.createElement("div");
    chips.className = "chip-list";

    for (const ext of exts.slice().sort()) {
      const chip = document.createElement("span");
      chip.className = "ext-chip";

      const label = document.createElement("span");
      label.textContent = `.${ext}`;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "ext-remove";
      removeBtn.title = `Remove .${ext}`;
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => {
        const nextMappings = { ...currentSettings.fileTypeMappings };
        delete nextMappings[ext];
        void updateSettings({ fileTypeMappings: nextMappings }).then((updated) => {
          currentSettings = updated;
          renderAll();
          showToast(`Removed .${ext}`);
        });
      });

      chip.append(label, removeBtn);
      chips.appendChild(chip);
    }

    const addInlineForm = document.createElement("form");
    addInlineForm.className = "category-inline-form";

    const extInput = document.createElement("input");
    extInput.type = "text";
    extInput.placeholder = "Add ext (e.g. md)";

    const addBtn = document.createElement("button");
    addBtn.type = "submit";
    addBtn.className = "btn btn-sm btn-ghost";
    addBtn.textContent = "Add";

    addInlineForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const parts = extInput.value
        .split(/[,\s]+/)
        .map(normalizeExtension)
        .filter(Boolean);
      if (parts.length === 0) {
        return;
      }
      const nextMappings = { ...currentSettings.fileTypeMappings };
      for (const ext of parts) {
        nextMappings[ext] = destination;
      }
      void updateSettings({ fileTypeMappings: nextMappings }).then((updated) => {
        currentSettings = updated;
        renderAll();
        showToast(`Added ${parts.map((p) => `.${p}`).join(", ")} to ${destination}/`);
      });
    });

    addInlineForm.append(extInput, addBtn);
    card.append(header, chips, addInlineForm);
    filetypeCategoriesEl.appendChild(card);
  }
}

function renderAllRules(): void {
  allRulesBody.replaceChildren();
  const sorted = currentSettings.rules.slice().sort((a, b) => b.priority - a.priority);

  if (sorted.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.className = "empty-cell";
    td.textContent = "No rules configured yet.";
    tr.appendChild(td);
    allRulesBody.appendChild(tr);
    return;
  }

  for (const rule of sorted) {
    const tr = document.createElement("tr");

    const enabledTd = document.createElement("td");
    enabledTd.appendChild(
      createCheckbox(rule.enabled, (next) => void toggleRuleEnabled(rule.id, next)),
    );

    const priorityTd = document.createElement("td");
    const priorityWrap = document.createElement("div");
    priorityWrap.className = "priority-controls";
    const prioValue = document.createElement("strong");
    prioValue.textContent = String(rule.priority);
    priorityWrap.append(
      createActionButton("-", "btn btn-sm btn-ghost", () => {
        void adjustRulePriority(rule.id, -10);
      }),
      prioValue,
      createActionButton("+", "btn btn-sm btn-ghost", () => {
        void adjustRulePriority(rule.id, 10);
      }),
    );
    priorityTd.appendChild(priorityWrap);

    const nameTd = document.createElement("td");
    nameTd.textContent = rule.name;

    const typeTd = document.createElement("td");
    const typeBadge = document.createElement("span");
    typeBadge.className = "type-badge";
    typeBadge.textContent = rule.type;
    typeTd.appendChild(typeBadge);

    const condTd = document.createElement("td");
    const condCode = document.createElement("code");
    condCode.textContent = rule.urlKeyword
      ? `${rule.condition} (+ "${rule.urlKeyword}")`
      : rule.condition;
    condTd.appendChild(condCode);

    const destTd = document.createElement("td");
    const destBadge = document.createElement("span");
    destBadge.className = "dest-badge";
    destBadge.textContent = `${rule.destination}/`;
    destTd.appendChild(destBadge);

    const actionsTd = document.createElement("td");
    const actionsDiv = document.createElement("div");
    actionsDiv.className = "row-actions";
    actionsDiv.append(
      createActionButton("Edit", "btn btn-sm btn-ghost", () => {
        if (rule.type === "domain" && rule.urlKeyword) {
          activateTab("websites");
          startEditWebsiteRule(rule);
        } else {
          startEditCustomRule(rule);
        }
      }),
      createActionButton("Delete", "btn btn-sm btn-danger", () => {
        void deleteRule(rule.id);
      }),
    );
    actionsTd.appendChild(actionsDiv);

    tr.append(enabledTd, priorityTd, nameTd, typeTd, condTd, destTd, actionsTd);
    allRulesBody.appendChild(tr);
  }
}

function renderRuleTester(): void {
  const filename = testFilenameInput.value.trim() || "file.bin";
  const url = testUrlInput.value.trim();
  const referrer = testReferrerInput.value.trim();

  const result = classifyDownloadWithDetails(
    { filename, url, referrer },
    currentSettings,
  );
  const fullRelative = buildRelativeDownloadPath(
    result.destination,
    filename,
    currentSettings.fallbackFolder,
  );

  testerResultEl.replaceChildren();

  const pathLine = document.createElement("div");
  pathLine.append("Suggested relative path: ");
  const pathCode = document.createElement("code");
  pathCode.textContent = fullRelative;
  pathLine.appendChild(pathCode);

  const reasonLine = document.createElement("div");
  reasonLine.className = "field-hint";
  reasonLine.style.marginTop = "4px";

  if (!currentSettings.enabled) {
    reasonLine.textContent =
      "Extension is currently paused — Chrome default download behavior will be used.";
  } else if (result.matchedBy === "rule" && result.matchedRule) {
    reasonLine.textContent = `Matched rule "${result.matchedRule.name}" (${result.matchedRule.type}, priority ${result.matchedRule.priority}).`;
  } else if (result.matchedBy === "fileType" && result.matchedExtension) {
    reasonLine.textContent = `Matched file-type mapping for .${result.matchedExtension}.`;
  } else {
    const activeCount = getSortedEnabledRules(currentSettings.rules).length;
    reasonLine.textContent = `No matching rule among ${activeCount} active rules — routed to fallback folder.`;
  }

  testerResultEl.append(pathLine, reasonLine);
}

function renderHistoryRows(): void {
  historyBody.replaceChildren();
  const query = historySearchInput.value.trim().toLowerCase();
  const filtered = query
    ? historyCache.filter(
        (entry) =>
          entry.filename.toLowerCase().includes(query) ||
          entry.sourceSite.toLowerCase().includes(query) ||
          entry.folderDisplay.toLowerCase().includes(query),
      )
    : historyCache;

  if (filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 5;
    td.className = "empty-cell";
    td.textContent = query
      ? "No downloads match your filter."
      : "No Chrome download history found.";
    tr.appendChild(td);
    historyBody.appendChild(tr);
    return;
  }

  for (const entry of filtered) {
    const tr = document.createElement("tr");

    const fileTd = document.createElement("td");
    fileTd.textContent = entry.filename;
    fileTd.title = entry.fullPath || entry.filename;

    const siteTd = document.createElement("td");
    siteTd.textContent = entry.sourceSite;

    const folderTd = document.createElement("td");
    const folderBadge = document.createElement("span");
    folderBadge.className = "dest-badge";
    folderBadge.textContent = entry.folderDisplay;
    folderBadge.title = entry.fullPath;
    folderTd.appendChild(folderBadge);

    const statusTd = document.createElement("td");
    const statusPill = document.createElement("span");
    statusPill.className = `status-pill ${entry.status}`;
    statusPill.textContent = entry.statusLabel;
    statusTd.appendChild(statusPill);

    const dateTd = document.createElement("td");
    dateTd.textContent = formatDateTime(entry.startTime);

    tr.append(fileTd, siteTd, folderTd, statusTd, dateTd);
    historyBody.appendChild(tr);
  }
}

async function refreshHistory(): Promise<void> {
  try {
    historyCache = await fetchDownloadHistory(100);
    renderHistoryRows();
  } catch {
    historyBody.replaceChildren();
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 5;
    td.className = "empty-cell";
    td.textContent = "Unable to read Chrome download history.";
    tr.appendChild(td);
    historyBody.appendChild(tr);
  }
}

function renderAll(): void {
  globalEnabledToggle.checked = currentSettings.enabled;
  fallbackInput.value = currentSettings.fallbackFolder;
  updateFallbackPreview();
  renderWebsiteRules();
  renderFileTypeCategories();
  renderAllRules();
  renderRuleTester();
}

// Event Listeners
for (const btn of navButtons) {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    if (tab) {
      activateTab(tab);
    }
  });
}

globalEnabledToggle.addEventListener("change", () => {
  void updateSettings({ enabled: globalEnabledToggle.checked }).then((updated) => {
    currentSettings = updated;
    renderAll();
    showToast(updated.enabled ? "Auto-organization enabled" : "Auto-organization paused");
  });
});

openChromeDownloadsBtn.addEventListener("click", () => {
  void openChromeDownloadSettings();
});

fallbackInput.addEventListener("input", updateFallbackPreview);

fallbackForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const sanitized = sanitizeDestinationPath(fallbackInput.value, "Others");
  void updateSettings({ fallbackFolder: sanitized }).then((updated) => {
    currentSettings = updated;
    renderAll();
    showToast(`Fallback folder set to ${sanitized}/`);
  });
});

resetDefaultsBtn.addEventListener("click", () => {
  if (
    !window.confirm(
      "Reset all website rules, custom rules, file-type mappings, and fallback folder to defaults?",
    )
  ) {
    return;
  }
  void resetSettings().then((defaults) => {
    currentSettings = defaults;
    resetWebsiteForm();
    resetCustomForm();
    renderAll();
    showToast("Settings restored to defaults");
  });
});

websiteRuleForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const editId = websiteRuleIdInput.value.trim();
  const name = websiteNameInput.value.trim();
  const condition = websiteDomainInput.value.trim();
  const urlKeyword = websiteKeywordInput.value.trim();
  const destination = sanitizeDestinationPath(
    websiteDestInput.value,
    currentSettings.fallbackFolder,
  );
  const priority = Number.parseInt(websitePriorityInput.value, 10) || 200;

  if (!name || !condition) {
    return;
  }

  let nextRules: DownloadRule[];
  if (editId) {
    nextRules = currentSettings.rules.map((rule) =>
      rule.id === editId
        ? {
            ...rule,
            name,
            type: "domain",
            condition,
            ...(urlKeyword ? { urlKeyword } : { urlKeyword: undefined }),
            destination,
            priority,
          }
        : rule,
    );
  } else {
    const newRule: DownloadRule = {
      id: `rule-${crypto.randomUUID().slice(0, 8)}`,
      name,
      type: "domain",
      condition,
      ...(urlKeyword ? { urlKeyword } : {}),
      destination,
      priority,
      enabled: true,
    };
    nextRules = [...currentSettings.rules, newRule];
  }

  resetWebsiteForm();
  void persistRules(nextRules, editId ? "Website rule updated" : "Website rule added");
});

websiteCancelBtn.addEventListener("click", resetWebsiteForm);

filetypeAddForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const extensions = filetypeExtsInput.value
    .split(/[,\s]+/)
    .map(normalizeExtension)
    .filter(Boolean);
  const destination = sanitizeDestinationPath(
    filetypeDestInput.value,
    currentSettings.fallbackFolder,
  );

  if (extensions.length === 0) {
    return;
  }

  const nextMappings = { ...currentSettings.fileTypeMappings };
  for (const ext of extensions) {
    nextMappings[ext] = destination;
  }

  filetypeAddForm.reset();
  void saveSettings({ ...currentSettings, fileTypeMappings: nextMappings }).then(
    async () => {
      currentSettings = await loadSettings();
      renderAll();
      showToast(`Mapped ${extensions.map((e) => `.${e}`).join(", ")} to ${destination}/`);
    },
  );
});

customRuleForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const editId = customRuleIdInput.value.trim();
  const name = customNameInput.value.trim();
  const type = customTypeSelect.value as RuleType;
  const condition = customConditionInput.value.trim();
  const destination = sanitizeDestinationPath(
    customDestInput.value,
    currentSettings.fallbackFolder,
  );
  const priority = Number.parseInt(customPriorityInput.value, 10) || 300;

  if (!name || !condition) {
    return;
  }

  let nextRules: DownloadRule[];
  if (editId) {
    nextRules = currentSettings.rules.map((rule) =>
      rule.id === editId
        ? {
            ...rule,
            name,
            type,
            condition,
            destination,
            priority,
          }
        : rule,
    );
  } else {
    const newRule: DownloadRule = {
      id: `rule-${crypto.randomUUID().slice(0, 8)}`,
      name,
      type,
      condition,
      destination,
      priority,
      enabled: true,
    };
    nextRules = [...currentSettings.rules, newRule];
  }

  resetCustomForm();
  void persistRules(nextRules, editId ? "Custom rule updated" : "Custom rule added");
});

customCancelBtn.addEventListener("click", resetCustomForm);

testUrlInput.addEventListener("input", renderRuleTester);
testReferrerInput.addEventListener("input", renderRuleTester);
testFilenameInput.addEventListener("input", renderRuleTester);

historySearchInput.addEventListener("input", renderHistoryRows);
historyRefreshBtn.addEventListener("click", () => {
  void refreshHistory();
});

onSettingsChanged((updated) => {
  currentSettings = updated;
  renderAll();
});

async function init(): Promise<void> {
  currentSettings = await loadSettings();
  renderAll();

  const hashTab = window.location.hash.replace(/^#/, "");
  if (["general", "websites", "filetypes", "custom", "history"].includes(hashTab)) {
    activateTab(hashTab);
  }
}

void init();
