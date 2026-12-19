import {
  COLOR_FIELDS,
  FONT_FAMILIES,
  FONT_SIZE_OPTIONS,
} from "./brandingDefaults";

const CSS_VAR_MAP = Object.fromEntries(
  COLOR_FIELDS.map((key) => [
    key,
    `--${key.replace(/([A-Z])/g, "-$1").toLowerCase()}`,
  ])
);

function applyDerivedTokens(root, colors) {
  const derived = {
    "--popover": colors.card ?? colors.background,
    "--popover-foreground": colors.cardForeground ?? colors.foreground,
    "--sidebar": colors.background,
    "--sidebar-foreground": colors.foreground,
    "--sidebar-primary": colors.primary,
    "--sidebar-primary-foreground": colors.primaryForeground,
    "--sidebar-accent": colors.muted,
    "--sidebar-accent-foreground": colors.foreground,
    "--sidebar-border": colors.border,
    "--sidebar-ring": colors.ring,
  };

  Object.entries(derived).forEach(([cssVar, value]) => {
    if (value) {
      root.style.setProperty(cssVar, value);
    }
  });
}

export function applyBranding(branding, theme = "light") {
  const root = document.documentElement;
  const mode = theme === "dark" ? "dark" : "light";
  const colors = branding.colors[mode];

  root.dataset.brandControlSize = branding.controlSize;
  root.style.setProperty("--radius", `${branding.radius}rem`);
  root.style.setProperty(
    "--font-sans",
    FONT_FAMILIES[branding.fontFamily] ?? FONT_FAMILIES.geist
  );
  root.style.fontSize =
    FONT_SIZE_OPTIONS[branding.fontSize] ?? FONT_SIZE_OPTIONS.sm;

  Object.entries(colors).forEach(([key, value]) => {
    const cssVar = CSS_VAR_MAP[key];
    if (cssVar && value) {
      root.style.setProperty(cssVar, value);
    }
  });

  applyDerivedTokens(root, colors);
}
