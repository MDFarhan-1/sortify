export type RuleType = "domain" | "url" | "filename" | "extension";

export interface DownloadRule {
  id: string;
  name: string;
  type: RuleType;
  condition: string;
  /** Optional URL keyword filter (used with domain rules per PRD 3.2). */
  urlKeyword?: string;
  destination: string;
  priority: number;
  enabled: boolean;
}

export interface ExtensionSettings {
  enabled: boolean;
  fallbackFolder: string;
  rules: DownloadRule[];
  fileTypeMappings: Record<string, string>;
}

/**
 * Minimal download metadata required by the rule engine.
 * Decoupled from `chrome.downloads.DownloadItem` so the engine stays pure and testable.
 */
export interface DownloadMetadata {
  filename: string;
  url: string;
  finalUrl?: string;
  referrer?: string;
  mime?: string;
}

export interface ClassificationResult {
  destination: string;
  matchedBy: "rule" | "fileType" | "fallback";
  matchedRule?: DownloadRule;
  matchedExtension?: string;
}
