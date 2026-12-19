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
      primary: "oklch(0.205 0 0)",
      primaryForeground: "oklch(0.985 0 0)",
      secondary: "oklch(0.97 0 0)",
      secondaryForeground: "oklch(0.205 0 0)",
      accent: "oklch(0.97 0 0)",
      accentForeground: "oklch(0.205 0 0)",
      background: "oklch(1 0 0)",
      foreground: "oklch(0.145 0 0)",
      muted: "oklch(0.97 0 0)",
      mutedForeground: "oklch(0.556 0 0)",
      destructive: "oklch(0.577 0.245 27.325)",
      border: "oklch(0.922 0 0)",
      input: "oklch(0.922 0 0)",
      ring: "oklch(0.708 0 0)",
      card: "oklch(1 0 0)",
      cardForeground: "oklch(0.145 0 0)",
    },
    dark: {
      primary: "oklch(0.922 0 0)",
      primaryForeground: "oklch(0.205 0 0)",
      secondary: "oklch(0.269 0 0)",
      secondaryForeground: "oklch(0.985 0 0)",
      accent: "oklch(0.269 0 0)",
      accentForeground: "oklch(0.985 0 0)",
      background: "oklch(0.145 0 0)",
      foreground: "oklch(0.985 0 0)",
      muted: "oklch(0.269 0 0)",
      mutedForeground: "oklch(0.708 0 0)",
      destructive: "oklch(0.704 0.191 22.216)",
      border: "oklch(1 0 0 / 10%)",
      input: "oklch(1 0 0 / 15%)",
      ring: "oklch(0.556 0 0)",
      card: "oklch(0.205 0 0)",
      cardForeground: "oklch(0.985 0 0)",
    },
  },
};
