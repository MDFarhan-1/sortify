import { classifyDownload } from "../rules/engine";
import { loadSettings } from "../storage/settings";
import type { DownloadMetadata, ExtensionSettings } from "../types/index";
import { buildRelativeDownloadPath } from "./filename";

/**
 * Converts a Chrome `DownloadItem` into the pure `DownloadMetadata` shape.
 */
export function toDownloadMetadata(
  item: chrome.downloads.DownloadItem,
): DownloadMetadata {
  return {
    filename: item.filename ?? "",
    url: item.url ?? "",
    finalUrl: item.finalUrl,
    referrer: item.referrer,
    mime: item.mime,
  };
}

/**
 * Computes Chrome's filename suggestion for a download given the active settings.
 * Returns `undefined` when automatic organization is disabled.
 */
export function determineDownloadSuggestion(
  item: DownloadMetadata,
  settings: ExtensionSettings,
): chrome.downloads.DownloadFilenameSuggestion | undefined {
  if (!settings.enabled) {
    return undefined;
  }

  const folder = classifyDownload(item, settings);
  const relativePath = buildRelativeDownloadPath(
    folder,
    item.filename,
    settings.fallbackFolder,
  );

  return {
    filename: relativePath,
    conflictAction: "uniquify",
  };
}

/**
 * Chrome `onDeterminingFilename` listener.
 * Returns `true` synchronously so `suggest` can be invoked asynchronously
 * after reading settings from `chrome.storage.local`.
 */
export function handleDeterminingFilename(
  item: chrome.downloads.DownloadItem,
  suggest: (suggestion?: chrome.downloads.DownloadFilenameSuggestion) => void,
): boolean {
  let called = false;
  const safeSuggest = (suggestion?: chrome.downloads.DownloadFilenameSuggestion) => {
    if (called) {
      return;
    }
    called = true;
    suggest(suggestion);
  };

  void (async () => {
    try {
      const settings = await loadSettings();
      const suggestion = determineDownloadSuggestion(toDownloadMetadata(item), settings);
      safeSuggest(suggestion);
    } catch (error) {
      console.error("[Smart Download Manager] Failed to classify download:", error);
      safeSuggest();
    }
  })();

  return true;
}
