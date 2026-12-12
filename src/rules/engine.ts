import { extractFileExtension } from "../downloads/filename";
import type {
  ClassificationResult,
  DownloadMetadata,
  DownloadRule,
  ExtensionSettings,
} from "../types/index";
import { normalizeExtension, sanitizeDestinationPath } from "../utils/sanitize";
import { DEFAULT_FALLBACK_FOLDER } from "./defaults";
import { matchesRule } from "./matcher";

/**
 * Returns enabled rules sorted from highest priority to lowest.
 */
export function getSortedEnabledRules(rules: DownloadRule[]): DownloadRule[] {
  return rules
    .filter((rule) => rule.enabled)
    .slice()
    .sort((a, b) => b.priority - a.priority);
}

/**
 * Evaluates all rules and file-type mappings to determine the destination folder
 * along with metadata explaining which rule or mapping matched.
 */
export function classifyDownloadWithDetails(
  item: DownloadMetadata,
  settings: ExtensionSettings,
): ClassificationResult {
  const fallbackFolder = sanitizeDestinationPath(
    settings.fallbackFolder,
    DEFAULT_FALLBACK_FOLDER,
  );

  const enabledRules = getSortedEnabledRules(settings.rules);
  for (const rule of enabledRules) {
    if (matchesRule(item, rule)) {
      return {
        destination: sanitizeDestinationPath(rule.destination, fallbackFolder),
        matchedBy: "rule",
        matchedRule: rule,
      };
    }
  }

  const ext = extractFileExtension(item.filename, item.url);
  if (ext) {
    const mapped = findMappedFolder(ext, settings.fileTypeMappings);
    if (mapped) {
      return {
        destination: sanitizeDestinationPath(mapped, fallbackFolder),
        matchedBy: "fileType",
        matchedExtension: ext,
      };
    }
  }

  return {
    destination: fallbackFolder,
    matchedBy: "fallback",
  };
}

/**
 * Returns the relative destination folder for a download based on configured rules.
 */
export function classifyDownload(
  item: DownloadMetadata,
  settings: ExtensionSettings,
): string {
  return classifyDownloadWithDetails(item, settings).destination;
}

function findMappedFolder(
  ext: string,
  mappings: Record<string, string>,
): string | undefined {
  const direct = mappings[ext];
  if (direct !== undefined && direct.trim() !== "") {
    return direct;
  }

  for (const [key, value] of Object.entries(mappings)) {
    if (normalizeExtension(key) === ext && value.trim() !== "") {
      return value;
    }
  }

  return undefined;
}
