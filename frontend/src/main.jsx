import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { ready } from "@/i18n";
import AppProviders from "./app/AppProviders";
import { DEFAULT_BRANDING } from "@/features/settings/utils/brandingDefaults";
import { applyBranding } from "@/features/settings/utils/branding";
import { leavePage } from "@/lib/reportCrash";

// After a new release the files of the old one may be gone: fetch the new page,
// once, so a page that really fails does not reload for ever.
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("somclass_reloaded"));
  if (!navigator.onLine || Date.now() - last < 60_000) return;
  event.preventDefault();
  sessionStorage.setItem("somclass_reloaded", Date.now());
  leavePage();
});

const storedTheme = localStorage.getItem("theme");
const initialTheme =
  storedTheme === "dark" ||
  (storedTheme === "system" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches)
    ? "dark"
    : "light";

applyBranding(
  {
    ...DEFAULT_BRANDING,
    colors: {
      light: { ...DEFAULT_BRANDING.colors.light },
      dark: { ...DEFAULT_BRANDING.colors.dark },
    },
  },
  initialTheme
);

ready.then(() =>
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <AppProviders />
    </StrictMode>
  )
);
