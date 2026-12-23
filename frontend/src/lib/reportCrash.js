import { env } from "@/config/env";

let leaving = false;

/** The page reloads for a new release: what breaks until then is no crash. */
export function leavePage() {
  leaving = true;
  window.location.reload();
}

/** Tells the API that a page crashed, so we hear of it before a school calls. */
export function reportCrash(error) {
  if (leaving) return;
  fetch(`${env.apiUrl}/api/client-errors`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: error?.message, stack: error?.stack, path: window.location.pathname }),
    keepalive: true,
  }).catch(() => {});
}
