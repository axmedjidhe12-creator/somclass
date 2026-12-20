const BrandingSettings = require('../models/BrandingSettings');
const UserUpload = require('../models/UserUpload');
const { resolveMediaUrl } = require('./r2Storage');

const DEFAULT_BRANDING = {
  appName: 'SOMclass',
  tagline: 'School Management System',
  fontFamily: 'geist',
  fontSize: 'sm',
  controlSize: 'default',
  radius: 0.625,
  colors: {
    light: {
      primary: 'oklch(0.205 0 0)',
      primaryForeground: 'oklch(0.985 0 0)',
      secondary: 'oklch(0.97 0 0)',
      secondaryForeground: 'oklch(0.205 0 0)',
      accent: 'oklch(0.97 0 0)',
      accentForeground: 'oklch(0.205 0 0)',
      background: 'oklch(1 0 0)',
      foreground: 'oklch(0.145 0 0)',
      muted: 'oklch(0.97 0 0)',
      mutedForeground: 'oklch(0.556 0 0)',
      destructive: 'oklch(0.577 0.245 27.325)',
      border: 'oklch(0.922 0 0)',
      input: 'oklch(0.922 0 0)',
      ring: 'oklch(0.708 0 0)',
      card: 'oklch(1 0 0)',
      cardForeground: 'oklch(0.145 0 0)',
    },
    dark: {
      primary: 'oklch(0.922 0 0)',
      primaryForeground: 'oklch(0.205 0 0)',
      secondary: 'oklch(0.269 0 0)',
      secondaryForeground: 'oklch(0.985 0 0)',
      accent: 'oklch(0.269 0 0)',
      accentForeground: 'oklch(0.985 0 0)',
      background: 'oklch(0.145 0 0)',
      foreground: 'oklch(0.985 0 0)',
      muted: 'oklch(0.269 0 0)',
      mutedForeground: 'oklch(0.708 0 0)',
      destructive: 'oklch(0.704 0.191 22.216)',
      border: 'oklch(1 0 0 / 10%)',
      input: 'oklch(1 0 0 / 15%)',
      ring: 'oklch(0.556 0 0)',
      card: 'oklch(0.205 0 0)',
      cardForeground: 'oklch(0.985 0 0)',
    },
  },
};

function mergeWithDefaults(settings) {
  if (!settings || typeof settings !== 'object') {
    return {
      ...DEFAULT_BRANDING,
      colors: {
        light: { ...DEFAULT_BRANDING.colors.light },
        dark: { ...DEFAULT_BRANDING.colors.dark },
      },
    };
  }

  return {
    ...DEFAULT_BRANDING,
    ...settings,
    colors: {
      light: {
        ...DEFAULT_BRANDING.colors.light,
        ...(settings.colors?.light ?? {}),
      },
      dark: {
        ...DEFAULT_BRANDING.colors.dark,
        ...(settings.colors?.dark ?? {}),
      },
    },
  };
}

async function getBrandingForClient(clientId) {
  const row = await BrandingSettings.findOne({
    where: { record_client_id: clientId },
  });

  if (!row?.settings_json) {
    return mergeWithDefaults(null);
  }

  try {
    return mergeWithDefaults(JSON.parse(row.settings_json));
  } catch {
    return mergeWithDefaults(null);
  }
}

/** Address of the school's logo, or null. */
async function logoUrl(school, req) {
  const logo = school.logo_id && (await UserUpload.findByPk(school.logo_id));
  return resolveMediaUrl(logo?.filepath, req);
}

const LETTERHEAD = ['full_name', 'motto', 'phone', 'email', 'address', 'currency', 'language'];

/** What stands at the top of everything a school prints. */
const letterhead = async (school, req) => ({
  ...Object.fromEntries(LETTERHEAD.map((field) => [field, school[field]])),
  logo_url: await logoUrl(school, req),
});

module.exports = {
  DEFAULT_BRANDING,
  mergeWithDefaults,
  getBrandingForClient,
  logoUrl,
  letterhead,
};
