import { describe, expect, it } from "vitest";
import { matchesRule } from "../src/rules/matcher";
import type { DownloadMetadata, DownloadRule } from "../src/types/index";

function makeRule(overrides: Partial<DownloadRule>): DownloadRule {
  return {
    id: "r1",
    name: "Test Rule",
    type: "domain",
    condition: "example.com",
    destination: "Work",
    priority: 100,
    enabled: true,
    ...overrides,
  };
}

describe("matchesRule", () => {
  it("matches exact domain and subdomains without matching unrelated suffixes", () => {
    const rule = makeRule({ type: "domain", condition: "github.com" });

    expect(
      matchesRule({ filename: "repo.zip", url: "https://github.com/org/repo.zip" }, rule),
    ).toBe(true);

    expect(
      matchesRule(
        { filename: "gist.txt", url: "https://gist.github.com/user/gist.txt" },
        rule,
      ),
    ).toBe(true);

    expect(
      matchesRule({ filename: "fake.zip", url: "https://notgithub.com/fake.zip" }, rule),
    ).toBe(false);
  });

  it("matches domain rules using referrer when file is hosted on a CDN", () => {
    const rule = makeRule({ type: "domain", condition: "github.com" });
    const item: DownloadMetadata = {
      filename: "release.tar.gz",
      url: "https://objects.githubusercontent.com/github-production-release-asset/123",
      referrer: "https://github.com/owner/repo/releases/tag/v1.0.0",
    };

    expect(matchesRule(item, rule)).toBe(true);
  });

  it("handles blob: URLs cleanly", () => {
    const rule = makeRule({ type: "domain", condition: "drive.google.com" });
    const item: DownloadMetadata = {
      filename: "export.pdf",
      url: "blob:https://drive.google.com/3f8a9f8c-1234",
    };

    expect(matchesRule(item, rule)).toBe(true);
  });

  it("supports domain rules with optional URL keyword matching", () => {
    const rule = makeRule({
      type: "domain",
      condition: "university.edu",
      urlKeyword: "assignment",
      destination: "College/Assignments",
    });

    expect(
      matchesRule(
        {
          filename: "hw1.pdf",
          url: "https://portal.university.edu/courses/assignment-1.pdf",
        },
        rule,
      ),
    ).toBe(true);

    expect(
      matchesRule(
        {
          filename: "syllabus.pdf",
          url: "https://portal.university.edu/courses/syllabus.pdf",
        },
        rule,
      ),
    ).toBe(false);
  });

  it("matches URL keyword rules case-insensitively across url and referrer", () => {
    const rule = makeRule({
      type: "url",
      condition: "assignment",
      destination: "College/Assignments",
    });

    expect(
      matchesRule(
        {
          filename: "doc.pdf",
          url: "https://cdn.example.com/files/doc.pdf",
          referrer: "https://university.edu/Course/Assignment/1",
        },
        rule,
      ),
    ).toBe(true);
  });

  it("matches filename keyword rules case-insensitively", () => {
    const rule = makeRule({
      type: "filename",
      condition: "resume",
      destination: "Documents/Resumes",
    });

    expect(
      matchesRule(
        { filename: "John_Doe_Resume_Final.pdf", url: "https://example.com/dl" },
        rule,
      ),
    ).toBe(true);

    expect(
      matchesRule({ filename: "invoice.pdf", url: "https://example.com/dl" }, rule),
    ).toBe(false);
  });

  it("matches extension rules with or without leading dot and comma lists", () => {
    const singleRule = makeRule({
      type: "extension",
      condition: ".csv",
      destination: "Work/Data",
    });
    const listRule = makeRule({
      type: "extension",
      condition: "csv, tsv",
      destination: "Work/Data",
    });

    const item: DownloadMetadata = {
      filename: "metrics.CSV",
      url: "https://example.com/export",
    };

    expect(matchesRule(item, singleRule)).toBe(true);
    expect(matchesRule(item, listRule)).toBe(true);
  });

  it("never matches disabled rules", () => {
    const rule = makeRule({
      type: "domain",
      condition: "github.com",
      enabled: false,
    });

    expect(
      matchesRule(
        { filename: "app.zip", url: "https://github.com/org/repo/app.zip" },
        rule,
      ),
    ).toBe(false);
  });
});
