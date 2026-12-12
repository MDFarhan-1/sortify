import {
  createDefaultSettings,
  DEFAULT_FALLBACK_FOLDER,
  DEFAULT_FILE_TYPE_MAPPINGS,
  DEFAULT_RULES,
} from "../rules/defaults";
import type { DownloadRule, ExtensionSettings, RuleType } from "../types/index";
import { normalizeExtension, sanitizeDestinationPath } from "../utils/sanitize";

const VALID_RULE_TYPES = new Set<RuleType>(["domain", "url", "filename", "extension"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeRule(raw: unknown): DownloadRule | null {
  if (!isRecord(raw)) {
    return null;
  }

  const type = raw.type;
  if (typeof type !== "string" || !VALID_RULE_TYPES.has(type as RuleType)) {
    return null;
  }

  const id =
    typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : crypto.randomUUID();
  const name =
    typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Untitled Rule";
  const condition = typeof raw.condition === "string" ? raw.condition.trim() : "";
  const destination =
    typeof raw.destination === "string"
      ? sanitizeDestinationPath(raw.destination, DEFAULT_FALLBACK_FOLDER)
      : DEFAULT_FALLBACK_FOLDER;
  const priority =
    typeof raw.priority === "number" && Number.isFinite(raw.priority)
      ? raw.priority
      : 100;
  const enabled = typeof raw.enabled === "boolean" ? raw.enabled : true;
  const urlKeyword =
    typeof raw.urlKeyword === "string" && raw.urlKeyword.trim()
      ? raw.urlKeyword.trim()
      : undefined;

  return {
    id,
    name,
    type: type as RuleType,
    condition,
    ...(urlKeyword ? { urlKeyword } : {}),
    destination,
    priority,
    enabled,
  };
}

function normalizeMappings(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) {
    return { ...DEFAULT_FILE_TYPE_MAPPINGS };
  }

  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    const ext = normalizeExtension(key);
    if (ext && typeof value === "string" && value.trim()) {
      result[ext] = sanitizeDestinationPath(value, DEFAULT_FALLBACK_FOLDER);
    }
  }
  return result;
}

export function normalizeSettings(raw: Record<string, unknown>): ExtensionSettings {
  const enabled = typeof raw.enabled === "boolean" ? raw.enabled : true;
  const fallbackFolder =
    typeof raw.fallbackFolder === "string" && raw.fallbackFolder.trim()
      ? sanitizeDestinationPath(raw.fallbackFolder, DEFAULT_FALLBACK_FOLDER)
      : DEFAULT_FALLBACK_FOLDER;

  const rules = Array.isArray(raw.rules)
    ? raw.rules
        .map((entry) => normalizeRule(entry))
        .filter((entry): entry is DownloadRule => entry !== null)
    : DEFAULT_RULES.map((rule) => ({ ...rule }));

  const fileTypeMappings =
    raw.fileTypeMappings !== undefined
      ? normalizeMappings(raw.fileTypeMappings)
      : { ...DEFAULT_FILE_TYPE_MAPPINGS };

  return {
    enabled,
    fallbackFolder,
    rules,
    fileTypeMappings,
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const raw = await chrome.storage.local.get([
    "enabled",
    "fallbackFolder",
    "rules",
    "fileTypeMappings",
  ]);
  return normalizeSettings(raw);
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  const normalized = normalizeSettings(settings as unknown as Record<string, unknown>);
  await chrome.storage.local.set({
    enabled: normalized.enabled,
    fallbackFolder: normalized.fallbackFolder,
    rules: normalized.rules,
    fileTypeMappings: normalized.fileTypeMappings,
  });
}

export async function updateSettings(
  partial: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const current = await loadSettings();
  const next: ExtensionSettings = {
    ...current,
    ...partial,
  };
  await saveSettings(next);
  return loadSettings();
}

export async function resetSettings(): Promise<ExtensionSettings> {
  const defaults = createDefaultSettings();
  await saveSettings(defaults);
  return defaults;
}

export async function initializeDefaultSettings(): Promise<void> {
  const existing = await chrome.storage.local.get([
    "enabled",
    "fallbackFolder",
    "rules",
    "fileTypeMappings",
  ]);
  const defaults = createDefaultSettings();
  const toWrite: Record<string, unknown> = {};

  if (typeof existing.enabled !== "boolean") {
    toWrite.enabled = defaults.enabled;
  }
  if (typeof existing.fallbackFolder !== "string" || !existing.fallbackFolder.trim()) {
    toWrite.fallbackFolder = defaults.fallbackFolder;
  }
  if (!Array.isArray(existing.rules)) {
    toWrite.rules = defaults.rules;
  }
  if (!isRecord(existing.fileTypeMappings)) {
    toWrite.fileTypeMappings = defaults.fileTypeMappings;
  }

  if (Object.keys(toWrite).length > 0) {
    await chrome.storage.local.set(toWrite);
  }
}

export function onSettingsChanged(
  callback: (settings: ExtensionSettings) => void,
): () => void {
  const listener = (
    _changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName === "local") {
      void loadSettings().then(callback);
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
