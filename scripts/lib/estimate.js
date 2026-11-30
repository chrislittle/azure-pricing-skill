'use strict';
// Spec -> priced estimate. Deterministic math: round each line, then sum.
const { PRICERS, PricingError } = require('./recipes');
const { round2 } = require('./units');
const { normalizeRegion } = require('./regions');

const LICENSE_SERVICES = new Set(['VM Licenses']);

function discountFor(line, spec) {
  const pct = Number(spec.discountPct || 0);
  if (!pct) return 0;
  const excl = (spec.discountExcludes || []).map(s => s.toLowerCase());
  const license = line.isLicense ?? (LICENSE_SERVICES.has(line.service) || /license/i.test(line.desc));
  if (excl.includes('licenses') && license) return 0;
  return pct / 100;
}

async function priceSpec(spec) {
  spec = require('./expand').expandSpec(spec);
  const region = normalizeRegion(spec.region);
  const currency = (spec.currency || 'USD').toUpperCase();
  const ctx = { region: region.code, currency };
  const inventories = (spec.bulkImports || []).map(record => {
    const { components, instructions, ...inventory } = require('./inventory').importInventory(record.file, record);
    return { ...record, ...inventory };
  });
  if (!Array.isArray(spec.options) || !spec.options.length) throw new PricingError('spec.options must contain at least one option.');
  const options = [];
  for (const [i, opt] of spec.options.entries()) {
    const ledger = {};
    const out = { name: opt.name || `Option ${i + 1}`, scenario: opt.scenario, purchasing: opt.purchasing, context: opt.context || {}, label: opt.label || '', summary: opt.summary || '', whenToChoose: opt.whenToChoose || '', special: !!opt.special, lines: [], notes: [], components: [], errors: [] };
    for (const comp of opt.components || []) {
      const fn = PRICERS[comp.type];
      if (!fn) { out.errors.push(`Unknown component type "${comp.type}". Known: ${Object.keys(PRICERS).join(', ')}.`); continue; }
      try {
        const destination = normalizeRegion(comp.region || region.code);
        if (comp.region && !['vm', 'disk'].includes(comp.type)) throw new PricingError('Per-component destination regions are supported for VM and disk resources only.');
        const octx = { ...ctx, region: destination.code, ledger };
        if (comp.type === 'disk' && comp.vmName) {
          const vm = opt.components.find(c => c.type === 'vm' && c.vmName === comp.vmName);
          if (!vm || normalizeRegion(vm.region || region.code).code !== destination.code) throw new PricingError('A named VM and its attached disks must use the same destination region.');
        }
        const r = await fn(comp, octx);
        for (const l of r.lines) {
          l.list = round2(l.list);
          const d = discountFor(l, spec);
          l.discountPct = d * 100;
          l.your = round2(l.list * (1 - d));
          l.componentIndex = out.components.length;
          l.region = destination.code;
          if (comp.vmName) l.vmName = comp.vmName;
          if (comp.label) l.group = comp.label;
        }
        out.lines.push(...r.lines);
        out.notes.push(...r.notes);
        out.components.push({ spec: comp, facts: r.facts, lines: r.lines });
      } catch (e) {
        if (e instanceof PricingError) out.errors.push(`${comp.vmName ? `${comp.vmName} / ` : ''}${comp.type}: ${e.message}` + (e.candidates.length ? ` Candidates: ${JSON.stringify(e.candidates)}` : ''));
        else throw e;
      }
    }
    // Group subtotals, then total = sum of rounded lines.
    const groups = [];
    for (const l of out.lines) {
      let g = groups.find(x => x.name === l.group);
      if (!g) { g = { name: l.group, lines: [], list: 0, your: 0 }; groups.push(g); }
      g.lines.push(l);
    }
    for (const g of groups) { g.list = round2(g.lines.reduce((s, l) => s + l.list, 0)); g.your = round2(g.lines.reduce((s, l) => s + l.your, 0)); }
    out.groups = groups;
    out.totalList = round2(out.lines.reduce((s, l) => s + l.list, 0));
    out.totalYour = round2(out.lines.reduce((s, l) => s + l.your, 0));
    if (opt.components.some(c => c.vmName)) {
      out.vmCosts = out.errors.length ? [] : [...new Set(opt.components.filter(c => c.type === 'vm' && c.vmName).map(c => c.vmName))].map(vmName => {
        const lines = out.lines.filter(l => l.vmName === vmName);
        const vm = opt.components.find(c => c.type === 'vm' && c.vmName === vmName);
        return { vmName, region: normalizeRegion(vm.region || region.code).code, monthlyList: round2(lines.reduce((s, l) => s + l.list, 0)), monthlyYourPrice: round2(lines.reduce((s, l) => s + l.your, 0)) };
      });
      const shared = out.lines.filter(l => !l.vmName);
      out.sharedCosts = { monthlyList: round2(shared.reduce((s, l) => s + l.list, 0)), monthlyYourPrice: round2(shared.reduce((s, l) => s + l.your, 0)) };
      if (out.errors.length) { out.vmCosts = []; out.sharedCosts = null; }
    }
    out.notes = [...new Set(out.notes)];
    out.regionCosts = out.errors.length ? [] : [...new Set(out.lines.map(l => l.region))].map(region => {
      const lines = out.lines.filter(l => l.region === region);
      return { region, monthlyList: round2(lines.reduce((s, l) => s + l.list, 0)), monthlyYourPrice: round2(lines.reduce((s, l) => s + l.your, 0)) };
    });
    options.push(out);
  }
  // Different options may be deployment phases, not comparable architectures.
  // Only rank purchasing variants of the same original estimate.
  for (const id of new Set(options.map(o => o.scenario.id))) {
    const priced = options.filter(o => o.scenario.id === id && !o.errors.length);
    if (priced.length > 1) priced.reduce((a, b) => b.totalYour < a.totalYour ? b : a).lowest = true;
  }
  return {
    title: spec.title || 'Azure pricing estimate', customer: spec.customer || '', region, currency,
    regions: [...new Set(options.flatMap(o => o.regionCosts.map(r => r.region)))].map(normalizeRegion),
    customerSaid: spec.customerSaid || {},
    discountPct: Number(spec.discountPct || 0), discountExcludes: spec.discountExcludes || [],
    capturedAt: new Date().toISOString(), context: spec.context || {}, replacedSizes: spec.replacedSizes || [],
    sources: require('./provenance').sourceFacts(spec),
    assumptions: spec.assumptions || [], nextSteps: spec.nextSteps || [], excluded: spec.excluded || [],
    ...(spec.bulkImports ? { bulkImports: inventories } : {}),
    options
  };
}

module.exports = { priceSpec, normalizeRegion };
