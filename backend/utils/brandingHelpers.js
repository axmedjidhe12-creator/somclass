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
      primary: '#a5a6f6',
      primaryForeground: '#1f2544',
      secondary: '#e9e6ff',
      secondaryForeground: '#3b3f6b',
      accent: '#efedfe',
      accentForeground: '#2b3050',
      background: '#f7f7fe',
      foreground: '#2b3050',
      muted: '#f0f0fa',
      mutedForeground: '#62678a',
      destructive: '#c9354b',
      border: '#e4e5f2',
      input: '#d5d7ea',
      ring: '#a5a6f6',
      card: '#ffffff',
      cardForeground: '#2b3050',
      sidebar: '#343b58',
      sidebarForeground: '#ffffff',
    },
    dark: {
      primary: '#a5a6f6',
      primaryForeground: '#1a1e36',
      secondary: '#343a5c',
      secondaryForeground: '#e4e3ff',
      accent: '#2e3350',
      accentForeground: '#ecedfa',
      background: '#171a2b',
      foreground: '#ecedfa',
      muted: '#2a2f49',
      mutedForeground: '#a9aecb',
      destructive: '#ff8a98',
      border: '#343a58',
      input: '#454c70',
      ring: '#a5a6f6',
      card: '#20243a',
      cardForeground: '#ecedfa',
      sidebar: '#2b3150',
      sidebarForeground: '#ffffff',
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
