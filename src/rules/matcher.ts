import { extractFileExtension, getSafeFilename } from "../downloads/filename";
import type { DownloadMetadata, DownloadRule } from "../types/index";
import { normalizeExtension } from "../utils/sanitize";
import {
  getCandidateHostnames,
  getCandidateUrls,
  matchesDomainOrSubdomain,
} from "../utils/url";

/**
 * Evaluates whether a single rule matches the given download metadata.
 */
export function matchesRule(item: DownloadMetadata, rule: DownloadRule): boolean {
  if (!rule.enabled) {
    return false;
  }

  const condition = rule.condition.trim();
  if (!condition) {
    return false;
  }

  switch (rule.type) {
    case "domain": {
      const hostnames = getCandidateHostnames(item);
      const domainMatched = hostnames.some((host) =>
        matchesDomainOrSubdomain(host, condition),
      );
      if (!domainMatched) {
        return false;
      }

      const keyword = rule.urlKeyword?.trim().toLowerCase();
      if (keyword) {
        const urls = getCandidateUrls(item);
        return urls.some((url) => url.toLowerCase().includes(keyword));
      }

      return true;
    }

    case "url": {
      const needle = condition.toLowerCase();
      const urls = getCandidateUrls(item);
      return urls.some((url) => url.toLowerCase().includes(needle));
    }

    case "filename": {
      const needle = condition.toLowerCase();
      const safeName = getSafeFilename(item.filename).toLowerCase();
      return safeName.includes(needle);
    }

    case "extension": {
      const fileExt = extractFileExtension(item.filename, item.url);
      if (!fileExt) {
        return false;
      }
      const allowedExts = condition
        .split(/[,\s]+/)
        .map((part) => normalizeExtension(part))
        .filter((part) => part.length > 0);
      return allowedExts.includes(fileExt);
    }

    default:
      return false;
  }
}
