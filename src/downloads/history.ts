import { extractHostname } from "../utils/url";

export interface DownloadHistoryEntry {
  id: number;
  filename: string;
  fullPath: string;
  folderDisplay: string;
  sourceSite: string;
  status: "completed" | "downloading" | "paused" | "interrupted";
  statusLabel: string;
  startTime: string;
}

/**
 * Extracts a concise folder label and leaf filename from Chrome's `DownloadItem.filename`.
 */
export function parseDownloadPath(fullPath: string): {
  filename: string;
  folderDisplay: string;
} {
  if (!fullPath.trim()) {
    return { filename: "Pending download", folderDisplay: "—" };
  }

  const normalized = fullPath.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/").filter((part) => part.length > 0);
  if (parts.length === 0) {
    return { filename: fullPath, folderDisplay: "—" };
  }

  const filename = parts[parts.length - 1] ?? fullPath;
  const dirParts = parts.slice(0, -1);

  if (dirParts.length === 0) {
    return { filename, folderDisplay: "Root" };
  }

  // Show up to the last 2 folder segments for readability; full path stays in tooltip.
  const folderDisplay =
    dirParts.length > 2 ? `.../${dirParts.slice(-2).join("/")}` : dirParts.join("/");

  return { filename, folderDisplay };
}

export function mapDownloadItemToHistory(
  item: chrome.downloads.DownloadItem,
): DownloadHistoryEntry {
  const { filename, folderDisplay } = parseDownloadPath(item.filename ?? "");
  const sourceSite =
    extractHostname(item.referrer) ??
    extractHostname(item.url) ??
    extractHostname(item.finalUrl) ??
    "Direct / Local";

  let status: DownloadHistoryEntry["status"] = "downloading";
  let statusLabel = "In Progress";

  if (item.state === "complete") {
    status = "completed";
    statusLabel = "Completed";
  } else if (item.state === "interrupted") {
    status = "interrupted";
    statusLabel = item.error ? `Failed (${item.error})` : "Interrupted";
  } else if (item.paused) {
    status = "paused";
    statusLabel = "Paused";
  }

  return {
    id: item.id,
    filename,
    fullPath: item.filename ?? "",
    folderDisplay,
    sourceSite,
    status,
    statusLabel,
    startTime: item.startTime,
  };
}

export async function fetchDownloadHistory(limit = 50): Promise<DownloadHistoryEntry[]> {
  const items = await chrome.downloads.search({
    limit,
    orderBy: ["-startTime"],
  });
  return items.map(mapDownloadItemToHistory);
}
