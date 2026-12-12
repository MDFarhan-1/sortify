import type { DownloadRule, ExtensionSettings } from "../types/index";

export const DEFAULT_FALLBACK_FOLDER = "Others";

export const DEFAULT_FILE_TYPE_MAPPINGS: Record<string, string> = {
  // Documents
  pdf: "Documents",
  doc: "Documents",
  docx: "Documents",
  txt: "Documents",
  rtf: "Documents",
  odt: "Documents",
  xls: "Documents",
  xlsx: "Documents",
  ppt: "Documents",
  pptx: "Documents",

  // Archives
  zip: "Archives",
  rar: "Archives",
  "7z": "Archives",
  tar: "Archives",
  gz: "Archives",
  bz2: "Archives",

  // Images
  png: "Images",
  jpg: "Images",
  jpeg: "Images",
  gif: "Images",
  webp: "Images",
  svg: "Images",
  ico: "Images",

  // Videos
  mp4: "Videos",
  mkv: "Videos",
  mov: "Videos",
  avi: "Videos",
  webm: "Videos",

  // Installers
  exe: "Installers",
  msi: "Installers",
  deb: "Installers",
  rpm: "Installers",
  dmg: "Installers",
  pkg: "Installers",
  appimage: "Installers",

  // Code
  js: "Code",
  ts: "Code",
  jsx: "Code",
  tsx: "Code",
  py: "Code",
  cpp: "Code",
  c: "Code",
  h: "Code",
  hpp: "Code",
  java: "Code",
  go: "Code",
  rs: "Code",
  html: "Code",
  css: "Code",
  json: "Code",
};

export const DEFAULT_RULES: DownloadRule[] = [
  {
    id: "default-github",
    name: "GitHub Downloads",
    type: "domain",
    condition: "github.com",
    destination: "GitHub",
    priority: 200,
    enabled: true,
  },
  {
    id: "default-gdrive",
    name: "Google Drive",
    type: "domain",
    condition: "drive.google.com",
    destination: "Google Drive",
    priority: 200,
    enabled: true,
  },
];

export function createDefaultSettings(): ExtensionSettings {
  return {
    enabled: true,
    fallbackFolder: DEFAULT_FALLBACK_FOLDER,
    rules: DEFAULT_RULES.map((rule) => ({ ...rule })),
    fileTypeMappings: { ...DEFAULT_FILE_TYPE_MAPPINGS },
  };
}
