# Smart Download Manager

A lightweight Chrome Manifest V3 extension that automatically organizes downloaded files into user-defined subfolders **before** Chrome starts downloading—no background desktop app, no native helper, and no post-download file moving.

## How It Works

1. Choose your root download directory once in **Chrome Settings → Downloads** (e.g., `D:\MyFiles`, `/home/user/Downloads`, or `/Users/user/Downloads`).
2. Configure website, custom, and file-type rules in Smart Download Manager.
3. When a download starts, `chrome.downloads.onDeterminingFilename` evaluates your rules and returns a sanitized relative path (such as `College/PDFs/lecture.pdf`) with `conflictAction: "uniquify"`.
4. Chrome saves the file directly into that destination subfolder.

## Development

```bash
npm install
npm test
npm run lint
npm run build
```

## Load Unpacked in Chrome

1. Run `npm run build` to generate the production bundle in `dist/`.
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `dist/` directory.
5. Open the extension popup → **Manage Rules & Settings** to configure your rules and test them in the Rule Tester.
