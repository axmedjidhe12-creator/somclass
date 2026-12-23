import i18n from "i18next";
import { initReactI18next } from "react-i18next";

export const LANGUAGES = [
  { code: "so", label: "Soomaali", short: "SO" },
  { code: "en", label: "English", short: "EN" },
];

// Each language is its own file: a phone downloads the one it shows
const FILES = { so: () => import("./so"), en: () => import("./en") };
const NAMESPACES = ["translation", "roleNames", "permissionGroups", "permissions", "audit", "auditFields", "auditValues"];
const files = {
  type: "backend",
  init() {},
  read(language, namespace, done) {
    FILES[language]().then(({ default: words }) => done(null, words[namespace]), (error) => done(error, true));
  },
};

const STORAGE_KEY = "somclass_language";
const stored = localStorage.getItem(STORAGE_KEY);

/** Resolves when the first words are there. */
export const ready = i18n.use(files).use(initReactI18next).init({
  supportedLngs: LANGUAGES.map(({ code }) => code),
  ns: NAMESPACES,
  lng: LANGUAGES.some(({ code }) => code === stored) ? stored : "so",
  // Both have the same keys (npm run lint checks it), so none falls back
  fallbackLng: false,
  interpolation: { escapeValue: false }, // React already escapes
});

const apply = (language) => {
  document.documentElement.lang = language;
  localStorage.setItem(STORAGE_KEY, language);
};
apply(LANGUAGES.some(({ code }) => code === stored) ? stored : "so");
i18n.on("languageChanged", apply);

/** Names that come from the API as keys with dots in them. */
const lookup = (ns) => (key, fallback = key) =>
  i18n.t(key, { ns, keySeparator: false, nsSeparator: false, defaultValue: fallback });

export const permissionLabel = lookup("permissions");
export const permissionGroupLabel = lookup("permissionGroups");
export const auditLabel = lookup("audit");
export const auditFieldLabel = lookup("auditFields");
export const auditValueLabel = lookup("auditValues");
/** Built-in roles are translated; a school's own roles keep their name. */
export const roleLabel = (key, name) => (key ? lookup("roleNames")(key, name) : name);

/** What went wrong, in the user's language, from a failed API call. */
export function errorMessage(error) {
  if (error?.status === "FETCH_ERROR" || error?.status === "TIMEOUT_ERROR") return i18n.t("errors.NETWORK");
  const { code, message } = error?.data ?? {};
  return i18n.t(`errors.${code}`, { defaultValue: message || i18n.t("errors.UNKNOWN") });
}

export default i18n;
