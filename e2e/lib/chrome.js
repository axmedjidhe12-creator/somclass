import { existsSync } from "node:fs";

const KNOWN = {
  win32: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"],
  darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
  linux: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
};

/** The Chrome program: CHROME_PATH, or where it is usually installed. */
export function chrome() {
  const found = [process.env.CHROME_PATH, ...(KNOWN[process.platform] ?? [])].find((path) => path && existsSync(path));
  if (!found) throw new Error("Chrome was not found: set CHROME_PATH to the Chrome or Chromium program.");
  return found;
}
