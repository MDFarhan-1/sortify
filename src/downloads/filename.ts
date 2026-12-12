import {
  normalizeExtension,
  sanitizeDestinationPath,
  sanitizePathSegment,
} from "../utils/sanitize";

/**
 * Extracts a safe basename from Chrome's suggested download filename.
 * Guarantees a non-empty, cross-platform safe filename.
 */
export function getSafeFilename(rawFilename: string): string {
  const normalized = rawFilename.trim().replace(/\\/g, "/");
  const parts = normalized.split("/").filter((part) => part.length > 0);
  const candidate = parts.length > 0 ? (parts[parts.length - 1] ?? "") : "";

  const safe = sanitizePathSegment(candidate);
  return safe || "download";
}

/**
 * Extracts the lowercase file extension (without dot) from a filename,
 * falling back to the URL pathname when the filename lacks an extension.
 */
export function extractFileExtension(filename: string, url?: string): string {
  const fromFilename = extractExtensionFromPath(getSafeFilename(filename));
  if (fromFilename) {
    return fromFilename;
  }

  if (url) {
    try {
      const candidate = url.toLowerCase().startsWith("blob:") ? url.slice(5) : url;
      const parsed = new URL(candidate);
      return extractExtensionFromPath(parsed.pathname);
    } catch {
      return "";
    }
  }

  return "";
}

function extractExtensionFromPath(pathStr: string): string {
  const leaf = pathStr.split("/").pop() ?? "";
  const lastDot = leaf.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === leaf.length - 1) {
    return "";
  }
  return normalizeExtension(leaf.slice(lastDot + 1));
}

/**
 * Builds the sanitized relative path passed to `chrome.downloads.onDeterminingFilename`.
 */
export function buildRelativeDownloadPath(
  destinationFolder: string,
  rawFilename: string,
  fallbackFolder = "Others",
): string {
  const safeFolder = sanitizeDestinationPath(destinationFolder, fallbackFolder);
  const safeFile = getSafeFilename(rawFilename);
  return `${safeFolder}/${safeFile}`;
}
