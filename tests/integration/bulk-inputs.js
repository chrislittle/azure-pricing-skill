'use strict';
// Opt-in local customer-file test. Files/results stay local; only Azure meter queries leave.
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const { importInventory, inventoryErrors } = require('../../scripts/lib/inventory');
const { priceSpec } = require('../../scripts/lib/estimate');
const { vmRates } = require('../../scripts/lib/recipes');
const { advise } = require('../../scripts/lib/advisor');
const { render } = require('../../scripts/lib/render');
const { checkMath, checkHtml } = require('../../scripts/lib/validate');
const sizes = require('../../catalog/vm-sizes.json');
const { lifecycle } = require('../../scripts/lib/lifecycle');

async function main() {
  const files = process.argv.slice(2);
  if (!files.length) throw new Error('Usage: node tests\\integration\\bulk-inputs.js <local workbook> [<local RVTools reference> ...]. Uses live prices and test-only, disclosed capacity/licensing policies; not a customer estimate.');
  const root = path.resolve(__dirname, '..', '..'), ctx = { region: 'eastus2', currency: 'USD' };
  const work = path.join(root, '.cache', 'bulk-inputs', new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(work, { recursive: true });
  process.env.AZP_CACHE_DIR = path.join(work, 'prices');
  const initial = files.map(file => importInventory(file, { defaults: { region: ctx.region, includeTemplates: false, osDiskIndex: 1 } }));
  const reference = initial.find(r => r.bulkImport.sheet === 'vInfo');
  const selected = new Map(), summaries = [];
  for (const analysis of initial) {
    const defaults = { region: ctx.region, includeTemplates: false, osDiskIndex: 1, osDiskIndexes: {}, osOverrides: {}, diskOverrides: {} };
    for (const vm of analysis.vms) {
      // Unknown labels are explicitly priced as base compute only in this development test.
      if (!vm.os) defaults.osOverrides[vm.vmName] = 'linux';
      const diskIssue = analysis.errors.some(e => e.includes(`(${vm.vmName})`) && /Disk|disk/.test(e));
      if (diskIssue) {
        const known = reference?.vms.find(r => r.vmName === vm.vmName && r.vcpu === vm.vcpu && r.disksGiB);
        if (!known) throw new Error(`${path.basename(analysis.bulkImport.file)} row ${vm.row}: cannot correct disk values without a matching RVTools reference.`);
        defaults.diskOverrides[vm.vmName] = { sizesGiB: known.disksGiB, reason: 'Development test: exact per-disk capacities from the separately supplied VM-ID-linked RVTools reference, not the rounded sizing export' };
      }
      const disks = defaults.diskOverrides[vm.vmName]?.sizesGiB || vm.disksGiB;
      if (disks?.[0] > 4095) {
        const index = disks.findIndex(size => size <= 4095);
        if (index < 0) defaults.diskOverrides[vm.vmName] = { sizesGiB: [128, ...disks], reason: 'Development test: all source disks exceed the Azure OS disk limit; retain them as data disks and explicitly add an assumed 128 GiB OS disk' };
        else defaults.osDiskIndexes[vm.vmName] = index + 1;
      }
    }
    const choice = {};
    for (const profile of analysis.profiles) {
      const maxDisks = Math.max(...analysis.vms.filter(v => `${v.vcpu}/${v.memGiB}` === profile.id).map(v => (defaults.diskOverrides[v.vmName]?.sizesGiB || v.disksGiB || []).length - 1));
      const cacheKey = `${profile.id}/${maxDisks}`;
      if (!selected.has(cacheKey)) {
        const candidates = Object.entries(sizes).filter(([sku, s]) => /^Standard_[DE]\d+(?:as|s)_v[5-7]$/.test(sku) && lifecycle(sku).modern && s.a === 'x64' && s.v >= profile.vcpu && s.m >= profile.memGiB && s.d >= maxDisks)
          .sort(([a, x], [b, y]) => x.v - y.v || x.m - y.m || Number(!a.endsWith('_v5')) - Number(!b.endsWith('_v5')) || a.localeCompare(b));
        for (const [sku] of candidates) {
          const rates = await vmRates(sku, ctx);
          if (rates.base && rates.win && ['1 Year', '3 Years'].every(term => rates.reservations.some(r => r.reservationTerm === term) && rates.base.savingsPlan?.some(r => r.term === term))) { selected.set(cacheKey, sku); break; }
        }
        if (!selected.has(cacheKey)) throw new Error(`No live-priced x64 fit with all purchasing terms for profile ${profile.id}.`);
      }
      choice[profile.id] = selected.get(cacheKey);
    }
    const imported = importInventory(analysis.bulkImport.file, { defaults, sizes: choice });
    assert.equal(imported.ok, true, imported.errors.join('; '));
    const spec = {
      title: `DEVELOPMENT TEST - ${path.basename(imported.bulkImport.file)}`,
      region: ctx.region, currency: ctx.currency, discountPct: 16, discountExcludes: ['licenses'],
      compare: { commitments: true }, context: { production: false, zoneResilience: false, internetFacing: false },
      assumptions: [...imported.assumptions, 'Development test only: East US 2, USD, 16% eligible discount, no existing license entitlement; unrecognized OS labels priced as base Linux compute only, not migration-ready or licensed guest environments. Any OS disk position changed for the Azure capacity limit is a test policy, not a verified source boot-disk role.'],
      excluded: ['networking', 'backup', 'support', 'unknown guest OS licenses and migration compatibility'],
      bulkImports: [{ ...imported.bulkImport, optionIndex: 0 }], options: [{ name: 'Fleet test', components: imported.components }]
    };
    assert.deepEqual(inventoryErrors(spec), []);
    const est = await priceSpec(spec);
    assert.equal(est.options.length, 5);
    assert.ok(est.options.every(o => !o.errors.length), est.options.flatMap(o => o.errors).join('; '));
    assert.deepEqual(checkMath(est), []);
    for (const o of est.options) {
      assert.equal(o.vmCosts.length, imported.vms.length);
      // Reprice each VM alone, independently of fleet subtotal grouping.
      for (const vm of o.vmCosts) {
        const alone = await priceSpec({ region: ctx.region, currency: ctx.currency, discountPct: 16, discountExcludes: ['licenses'], options: [{ name: 'Single VM check', components: o.components.filter(c => c.spec.vmName === vm.vmName).map(c => c.spec) }] });
        assert.equal(vm.monthlyList, alone.options[0].totalList);
        assert.equal(vm.monthlyYourPrice, alone.options[0].totalYour);
      }
    }
    est.verification = 'unverified';
    est.developmentExample = true;
    const fingerprint = spawnSync(process.execPath, [path.join(root, 'scripts', 'azp.js'), 'fingerprint', '--compact'], { encoding: 'utf8' });
    assert.equal(fingerprint.status, 0);
    est.fingerprint = JSON.parse(fingerprint.stdout).fingerprint;
    est.engineIntact = est.fingerprint === require('../../MANIFEST.json').fingerprint;
    assert.equal(est.engineIntact, true, 'Seal the candidate with npm run seal before the local-file integration test.');
    const advisories = advise(est), html = render(est, advisories);
    assert.deepEqual(checkHtml(html), []);
    const basename = path.basename(imported.bulkImport.file, path.extname(imported.bulkImport.file));
    fs.writeFileSync(path.join(work, basename + '.html'), html);
    fs.writeFileSync(path.join(work, basename + '.estimate.json'), JSON.stringify({ estimate: est, advisories }, null, 2));
    summaries.push({ file: path.basename(imported.bulkImport.file), vms: imported.vms.length, excludedTemplates: imported.omitted.length, profiles: imported.profiles.length, correctedDiskRows: Object.keys(defaults.diskOverrides).length, baseComputeOnlyOSRows: Object.keys(defaults.osOverrides).length, purchasingVariants: 5, independentlyRepricedVMs: imported.vms.length * 5, math: 'passed', html: 'passed', sourceIntegrity: 'passed', fingerprint: est.fingerprint });
  }
  fs.writeFileSync(path.join(work, 'results.json'), JSON.stringify({ note: 'Local development test, not customer-approved prices; source and test-only correction/licensing policies preserved in local audits.', summaries }, null, 2));
  console.log(JSON.stringify({ ok: true, summaries, artifacts: work }, null, 2));
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
