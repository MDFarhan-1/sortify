import type { DownloadMetadata } from "../types/index";

/**
 * Extracts a normalized lowercase hostname from a URL string.
 * Supports `blob:https://...` URLs by unwrapping the `blob:` prefix.
 * Returns null for invalid or non-network URLs (e.g. `data:`, `about:`).
 */
export function extractHostname(rawUrl?: string): string | null {
  if (!rawUrl) {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  const candidate = trimmed.toLowerCase().startsWith("blob:")
    ? trimmed.slice(5)
    : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
    return host || null;
  } catch {
    return null;
  }
}

/**
 * Normalizes a user-entered domain condition (e.g. `https://www.github.com/path` or `*.github.com`)
 * into a clean lowercase domain string (`www.github.com` or `github.com`).
 */
export function normalizeDomainCondition(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) {
    return "";
  }

  if (trimmed.includes("://")) {
    const host = extractHostname(trimmed);
    if (host) {
      return host;
    }
  }

  return (
    trimmed
      .replace(/^\*\./, "")
      .replace(/^\.+|\.+$/g, "")
      .split("/")[0]
      ?.split(":")[0] ?? ""
  );
}

/**
 * Returns true if `hostname` equals `domain` or is a subdomain of `domain`.
 */
export function matchesDomainOrSubdomain(hostname: string, domain: string): boolean {
  const normalizedHost = hostname.toLowerCase().replace(/\.+$/, "");
  const normalizedDomain = normalizeDomainCondition(domain);
  if (!normalizedHost || !normalizedDomain) {
    return false;
  }

  return (
    normalizedHost === normalizedDomain || normalizedHost.endsWith(`.${normalizedDomain}`)
  );
}

/**
 * Collects non-empty source URL strings from download metadata in priority order:
 * referrer (page where user clicked download), original URL, and final redirected URL.
 */
export function getCandidateUrls(item: DownloadMetadata): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const raw of [item.referrer, item.url, item.finalUrl]) {
    const trimmed = raw?.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      urls.push(trimmed);
    }
  }

  return urls;
}

/**
 * Collects deduplicated candidate hostnames from referrer, url, and finalUrl.
 */
export function getCandidateHostnames(item: DownloadMetadata): string[] {
  const seen = new Set<string>();
  const hosts: string[] = [];

  for (const url of getCandidateUrls(item)) {
    const host = extractHostname(url);
    if (host && !seen.has(host)) {
      seen.add(host);
      hosts.push(host);
    }
  }

  return hosts;
}
