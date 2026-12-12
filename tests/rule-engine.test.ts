import { describe, expect, it } from "vitest";
import { buildRelativeDownloadPath, getSafeFilename } from "../src/downloads/filename";
import { determineDownloadSuggestion } from "../src/downloads/handler";
import { createDefaultSettings } from "../src/rules/defaults";
import { classifyDownload, classifyDownloadWithDetails } from "../src/rules/engine";
import { sanitizeDestinationPath } from "../src/utils/sanitize";

describe("rule engine classification scenarios", () => {
  it("routes university PDF to College/PDFs when configured", () => {
    const settings = createDefaultSettings();
    settings.rules.push({
      id: "uni-pdf",
      name: "University PDFs",
      type: "domain",
      condition: "university.edu",
      destination: "College/PDFs",
      priority: 200,
      enabled: true,
    });

    const folder = classifyDownload(
      {
        filename: "lecture-notes.pdf",
        url: "https://university.edu/cs101/lecture-notes.pdf",
      },
      settings,
    );

    expect(folder).toBe("College/PDFs");
  });

  it("respects priority when GitHub domain rule and higher-priority archive rule both match", () => {
    const settings = createDefaultSettings();
    const githubZip = {
      filename: "release.zip",
      url: "https://github.com/org/repo/archive/release.zip",
    };

    // By default github.com (priority 200) takes precedence over file-type mappings
    expect(classifyDownload(githubZip, settings)).toBe("GitHub");

    // Adding an explicit extension rule with higher priority overrides GitHub
    settings.rules.push({
      id: "high-prio-zip",
      name: "All Archives Together",
      type: "extension",
      condition: "zip",
      destination: "Archives",
      priority: 300,
      enabled: true,
    });

    expect(classifyDownload(githubZip, settings)).toBe("Archives");
  });

  it("classifies images, videos, and unknown files via file-type mappings and fallback", () => {
    const settings = createDefaultSettings();

    expect(
      classifyDownload(
        { filename: "photo.png", url: "https://cdn.example.com/photo.png" },
        settings,
      ),
    ).toBe("Images");

    expect(
      classifyDownload(
        { filename: "clip.mp4", url: "https://cdn.example.com/clip.mp4" },
        settings,
      ),
    ).toBe("Videos");

    expect(
      classifyDownload(
        { filename: "dataset.xyz", url: "https://cdn.example.com/dataset.xyz" },
        settings,
      ),
    ).toBe("Others");
  });

  it("routes custom keyword rules and picks highest priority among competing rules", () => {
    const settings = createDefaultSettings();
    settings.rules.push(
      {
        id: "uni-general",
        name: "University",
        type: "domain",
        condition: "university.edu",
        destination: "College",
        priority: 200,
        enabled: true,
      },
      {
        id: "assignment-url",
        name: "Assignments",
        type: "url",
        condition: "assignment",
        destination: "College/Assignments",
        priority: 350,
        enabled: true,
      },
    );

    const result = classifyDownloadWithDetails(
      {
        filename: "hw2.pdf",
        url: "https://university.edu/assignments/hw2.pdf",
      },
      settings,
    );

    expect(result.destination).toBe("College/Assignments");
    expect(result.matchedBy).toBe("rule");
    expect(result.matchedRule?.id).toBe("assignment-url");
  });

  it("handles missing website information by falling back to file-type or fallback folder", () => {
    const settings = createDefaultSettings();

    expect(classifyDownload({ filename: "notes.txt", url: "" }, settings)).toBe(
      "Documents",
    );

    settings.fallbackFolder = "Unsorted";
    expect(classifyDownload({ filename: "mystery.bin", url: "" }, settings)).toBe(
      "Unsorted",
    );
  });

  it("returns undefined suggestion when extension is disabled", () => {
    const settings = createDefaultSettings();
    settings.enabled = false;

    const suggestion = determineDownloadSuggestion(
      { filename: "photo.png", url: "https://example.com/photo.png" },
      settings,
    );

    expect(suggestion).toBeUndefined();
  });

  it("returns relative path with uniquify conflictAction when enabled", () => {
    const settings = createDefaultSettings();
    const suggestion = determineDownloadSuggestion(
      {
        filename: "archive.zip",
        url: "https://objects.githubusercontent.com/123",
        referrer: "https://github.com/user/project",
      },
      settings,
    );

    expect(suggestion).toEqual({
      filename: "GitHub/archive.zip",
      conflictAction: "uniquify",
    });
  });
});

describe("path and filename sanitization", () => {
  it("blocks path traversal and absolute drive prefixes in destination paths", () => {
    expect(sanitizeDestinationPath("../../etc/passwd")).toBe("etc/passwd");
    expect(sanitizeDestinationPath("..\\..\\Windows\\System32")).toBe("Windows/System32");
    expect(sanitizeDestinationPath("D:\\College\\PDFs\\")).toBe("College/PDFs");
    expect(sanitizeDestinationPath("../../../", "Others")).toBe("Others");
  });

  it("sanitizes invalid filesystem characters and Windows reserved names", () => {
    expect(getSafeFilename('report: "2026"?.pdf')).toBe("report_ _2026__.pdf");
    expect(getSafeFilename("CON.txt")).toBe("_CON.txt");
    expect(getSafeFilename("nul")).toBe("_nul");
    expect(getSafeFilename("   ...  ")).toBe("download");
  });

  it("builds safe relative paths from dirty inputs", () => {
    expect(buildRelativeDownloadPath("../Work/Data\\", "..\\sales<1>.csv")).toBe(
      "Work/Data/sales_1_.csv",
    );
  });
});
