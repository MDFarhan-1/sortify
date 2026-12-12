const WINDOWS_RESERVED_NAMES = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
// eslint-disable-next-line no-control-regex
const INVALID_FS_CHARS = /[<>:"/\\|?*\x00-\x1f\x7f]/g;

/**
 * Sanitizes a single path segment (folder name or filename) for Windows, macOS, and Linux.
 * Returns an empty string if the segment is empty or represents `.` / `..`.
 */
export function sanitizePathSegment(segment: string): string {
  let cleaned = segment.trim();
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "";
  }

  cleaned = cleaned
    .replace(INVALID_FS_CHARS, "_")
    .replace(/[\s.]+$/g, "")
    .trim();

  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "";
  }

  const dotIndex = cleaned.indexOf(".");
  const baseName = dotIndex === -1 ? cleaned : cleaned.slice(0, dotIndex);
  if (WINDOWS_RESERVED_NAMES.test(baseName)) {
    cleaned = `_${cleaned}`;
  }

  return cleaned;
}

/**
 * Sanitizes a destination folder path into a safe relative POSIX-style path
 * (e.g. `College/Assignments`). Prevents path traversal and absolute paths.
 */
export function sanitizeDestinationPath(rawPath: string, fallback = "Others"): string {
  const withoutDrive = rawPath.trim().replace(/^[a-zA-Z]:[\\/]*/, "");
  const segments = withoutDrive
    .replace(/\\/g, "/")
    .split("/")
    .map((segment) => sanitizePathSegment(segment))
    .filter((segment) => segment.length > 0);

  if (segments.length > 0) {
    return segments.join("/");
  }

  if (fallback && fallback !== rawPath) {
    const safeFallback = sanitizeDestinationPath(fallback, "");
    if (safeFallback) {
      return safeFallback;
    }
  }

  return "Others";
}

/**
 * Normalizes a file extension string (strips leading dots, spaces, lowercases).
 */
export function normalizeExtension(ext: string): string {
  return ext.trim().replace(/^\.+/, "").toLowerCase();
}
