export const FONT_FAMILIES = {
  geist: '"Geist Variable", sans-serif',
  inter: '"Inter", system-ui, sans-serif',
  system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
};

export const FONT_SIZE_OPTIONS = {
  xs: "0.75rem",
  sm: "0.875rem",
  base: "1rem",
  lg: "1.125rem",
};

export const CONTROL_SIZE_OPTIONS = ["sm", "default", "lg"];

// key: label in i18n, branding.size
export const RADIUS_OPTIONS = [
  { key: "none", value: 0 },
  { key: "sm", value: 0.375 },
  { key: "md", value: 0.5 },
  { key: "default", value: 0.625 },
  { key: "lg", value: 0.75 },
  { key: "xl", value: 1 },
];

// Labels in i18n, branding.color
export const COLOR_FIELDS = [
  "primary",
  "primaryForeground",
  "secondary",
  "secondaryForeground",
  "accent",
  "accentForeground",
  "background",
  "foreground",
  "muted",
  "mutedForeground",
  "destructive",
  "border",
  "input",
  "ring",
  "card",
  "cardForeground",
  "sidebar",
  "sidebarForeground",
];

export const DEFAULT_BRANDING = {
  appName: "SOMclass",
  tagline: "School Management System",
  fontFamily: "geist",
  fontSize: "sm",
  controlSize: "default",
  radius: 0.625,
  colors: {
    light: {
      primary: "#a5a6f6",
      primaryForeground: "#1f2544",
      secondary: "#e9e6ff",
      secondaryForeground: "#3b3f6b",
      accent: "#efedfe",
      accentForeground: "#2b3050",
      background: "#f7f7fe",
      foreground: "#2b3050",
      muted: "#f0f0fa",
      mutedForeground: "#62678a",
      destructive: "#c9354b",
      border: "#e4e5f2",
      input: "#d5d7ea",
      ring: "#a5a6f6",
      card: "#ffffff",
      cardForeground: "#2b3050",
      sidebar: "#343b58",
      sidebarForeground: "#ffffff",
    },
    dark: {
      primary: "#a5a6f6",
      primaryForeground: "#1a1e36",
      secondary: "#343a5c",
      secondaryForeground: "#e4e3ff",
      accent: "#2e3350",
      accentForeground: "#ecedfa",
      background: "#171a2b",
      foreground: "#ecedfa",
      muted: "#2a2f49",
      mutedForeground: "#a9aecb",
      destructive: "#ff8a98",
      border: "#343a58",
      input: "#454c70",
      ring: "#a5a6f6",
      card: "#20243a",
      cardForeground: "#ecedfa",
      sidebar: "#2b3150",
      sidebarForeground: "#ffffff",
    },
  },
};
