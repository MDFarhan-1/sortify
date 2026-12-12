import { handleDeterminingFilename } from "../downloads/handler";
import { initializeDefaultSettings } from "../storage/settings";

chrome.runtime.onInstalled.addListener(() => {
  void initializeDefaultSettings();
});

chrome.downloads.onDeterminingFilename.addListener(handleDeterminingFilename);
