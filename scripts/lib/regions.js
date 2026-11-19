'use strict';
const REGIONS = require('../../catalog/regions.json');
const { PricingError } = require('./recipes');

function normalizeRegion(value) {
  const key = String(value || '').toLowerCase().replace(/\s+/g, '');
  const hit = Object.entries(REGIONS).find(([code, name]) => code === key || name.toLowerCase().replace(/\s+/g, '') === key);
  if (!hit) throw new PricingError(`Unknown region "${value || ''}". Supply an Azure destination region such as eastus2 or centralus.`);
  return { code: hit[0], name: hit[1] };
}

module.exports = { normalizeRegion };
