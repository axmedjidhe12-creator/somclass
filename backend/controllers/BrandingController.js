const express = require('express');
const BrandingSettings = require('../models/BrandingSettings');
const Client = require('../models/Client');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { DEFAULT_BRANDING, mergeWithDefaults, getBrandingForClient } = require('../utils/brandingHelpers');
const { audit, changes } = require('../utils/audit');
const { z, fields, parse } = require('../utils/validate');

const colors = z
  .partialRecord(z.enum(Object.keys(DEFAULT_BRANDING.colors.light)), z.string().trim().min(1).max(60))
  .optional();

// The choices are the ones in the frontend's brandingDefaults.js.
const brandingSchema = z.object({
  appName: fields.text(60),
  tagline: z.string().trim().max(120),
  fontFamily: z.string().max(20),
  fontSize: z.enum(['xs', 'sm', 'base', 'lg']),
  controlSize: z.enum(['sm', 'default', 'lg']),
  radius: z.number().min(0).max(2),
  colors: z.object({ light: colors, dark: colors }).optional(),
});

const publicRoute = express.Router();

// Visitors see SOMclass's own look; a school's comes with its session.
publicRoute.get('/', async (_req, res) => res.json(await getBrandingForClient(Client.PLATFORM_ID)));

const route = express.Router();

route.get('/', verifyRoles.anyUser, async (req, res) => res.json(await getBrandingForClient(req.tenant.clientId)));

route.put('/', verifyRoles(Roles.branding_saveRoles), async (req, res) => {
  const { clientId } = req.tenant;
  const branding = mergeWithDefaults(parse(brandingSchema, req.body));
  const before = await getBrandingForClient(clientId);

  const [row] = await BrandingSettings.findOrBuild({
    where: { record_client_id: clientId },
    defaults: { added_by: req.user.id },
  });
  // save(), not update(): on a new row update() would leave out the school.
  row.set({ settings_json: JSON.stringify(branding), updated_by: req.user.id });
  await row.save();

  // The colours are too long for the log; a change of them alone is noted.
  const summary = ({ colors: palette, ...rest }) => ({ ...rest, colors: JSON.stringify(palette) });
  const changed = changes(summary(before), summary(branding));
  if (changed) {
    [changed.oldValue, changed.newValue].forEach((value) => {
      if (value.colors) value.colors = value === changed.newValue ? 'changed' : null;
    });
    await audit(req, { action: 'settings.change', entity: 'branding', entityId: clientId, ...changed });
  }
  return res.json({ message: 'Successfully Updated', branding });
});

module.exports = route;
module.exports.publicRoute = publicRoute;
