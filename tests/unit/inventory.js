'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..', '..');
fs.mkdirSync(path.join(root, '.cache'), { recursive: true });
const work = fs.mkdtempSync(path.join(root, '.cache', 'inventory-'));
const cache = path.join(work, 'prices');
fs.mkdirSync(cache);
process.env.AZP_CACHE_DIR = cache;
const { workbook, modelInventory } = require('../fixtures/inventory');
const { importInventory, attachInventory, inventoryErrors } = require('../../scripts/lib/inventory');
const { readback } = require('../../scripts/lib/readback');
const { priceSpec } = require('../../scripts/lib/estimate');
const { render } = require('../../scripts/lib/render');
const { validateSpec } = require('../../scripts/lib/schema');
const { checkMath, checkHtml } = require('../../scripts/lib/validate');
const clone = x => JSON.parse(JSON.stringify(x));
const config = { defaults: { region: 'eastus2', osDiskIndex: 1 }, sizes: { '2/8': 'Standard_D2as_v5', '4/16': 'Standard_D4as_v5' } };
let pass = 0;
function test(name, fn) { fn(); pass++; console.log('PASS ' + name); }
function seed(filter, rows) {
  const id = crypto.createHash('sha1').update('USD|' + filter).digest('hex');
  fs.writeFileSync(path.join(cache, id + '.json'), JSON.stringify(rows));
}
function prices(region = 'eastus2', multiplier = 1) {
  for (const sku of ['Standard_D2as_v5', 'Standard_D4as_v5', 'Standard_D2s_v5', 'Standard_D4s_v5']) {
    const factor = multiplier * (sku.includes('as_') ? 1 : 1.2);
    const row = { meterId: sku, serviceName: 'Virtual Machines', productName: `Virtual Machines ${sku.includes('as_') ? 'Dasv5' : 'Dsv5'} Series`, skuName: sku, meterName: sku, unitOfMeasure: '1 Hour', armRegionName: region, type: 'Consumption', retailPrice: 0.10123 * factor, tierMinimumUnits: 0, savingsPlan: [{ term: '1 Year', unitPrice: 0.065432 * factor }, { term: '3 Years', unitPrice: 0.04321 * factor }] };
    seed(`serviceName eq 'Virtual Machines' and armRegionName eq '${region}' and armSkuName eq '${sku}'`, [
      row, { ...row, meterId: sku + '-win', productName: row.productName + ' Windows', retailPrice: (0.10123 * factor) + (0.184 * multiplier) },
      { ...row, type: 'Reservation', reservationTerm: '1 Year', retailPrice: 600 * factor },
      { ...row, type: 'Reservation', reservationTerm: '3 Years', retailPrice: 1200 * factor }
    ]);
  }
  for (const [tier, rate] of [['E6', 5.43], ['E10', 9.87]]) seed(`serviceName eq 'Storage' and armRegionName eq '${region}' and productName eq 'Standard SSD Managed Disks' and skuName eq '${tier} LRS' and priceType eq 'Consumption'`, [{ meterId: tier, serviceName: 'Storage', productName: 'Standard SSD Managed Disks', skuName: `${tier} LRS`, meterName: `${tier} LRS Disk`, unitOfMeasure: '1/Month', armRegionName: region, retailPrice: rate * multiplier, tierMinimumUnits: 0 }]);
}
function spec(result) {
  return { title: 'Bulk test', region: 'eastus2', currency: 'USD', discountPct: 16, discountExcludes: ['licenses'], customerSaid: { region: 'East US 2', discount: '16% off except licenses', requirements: 'Price my inventory workbook' }, assumptions: result.assumptions, excluded: ['networking', 'backup', 'support'], bulkImports: [{ ...result.bulkImport, optionIndex: 0 }], options: [{ name: 'Fleet', components: result.components }] };
}

(async () => {
  try {
    let result;
    test('XLSX preamble, reordered headers and binary-unit conversion preserve each named VM and disk', () => {
      result = importInventory(modelInventory(work, 'xlsx'), config);
      assert.equal(result.ok, true, result.errors.join('; '));
      assert.equal(result.bulkImport.headerRow, 3);
      assert.deepEqual(result.vms.map(v => [v.vmName, v.vcpu, v.memGiB, v.disksGiB]), [['web-01', 2, 8, [64]], ['app-02', 4, 16, [64, 128]]]);
      assert.equal(result.components.length, 5);
      assert.deepEqual(inventoryErrors(spec(result)), []);
    });
    test('CSV, TSV and non-VMware inputs use the same requirements, not fixed columns', () => {
      const csv = importInventory(modelInventory(work, 'csv'), config);
      assert.equal(csv.ok, true, csv.errors.join('; '));
      assert.deepEqual(csv.components, result.components);
      const tsv = path.join(work, 'inventory.tsv');
      fs.writeFileSync(tsv, 'Machine\tProcessors\tRAM\tDisk GiB\tOperating System\napi-01\t2\t8192\t64\tlinux\n');
      const r = importInventory(tsv, { mapping: { vmName: 'Machine', vcpu: 'Processors', memGiB: 'RAM' }, units: { memGiB: 'MiB' }, defaults: { region: 'eastus2', diskStrategy: 'split-total', osDiskGiB: 64 }, sizes: { '2/8': 'Standard_D2as_v5' } });
      assert.equal(r.ok, true, r.errors.join('; '));
      assert.equal(r.vms[0].vmName, 'api-01');
    });
    test('RVTools joins vDisk by VM ID and retains individual capacities', () => {
      const rvWork = path.join(work, 'rvtools'); fs.mkdirSync(rvWork);
      const r = importInventory(modelInventory(rvWork, 'rvtools'), config);
      assert.equal(r.ok, true, r.errors.join('; '));
      assert.deepEqual(r.components, result.components);
      assert.equal(r.vms[1].vmId, 'vm-2');
      const duplicateDevices = workbook(path.join(work, 'ids.xlsx'), {
        vInfo: [['VM', 'CPUs', 'Memory', 'OS', 'Total disk capacity MiB', 'VM ID'], ['same-label', 2, 8192, 'linux', 65536, 'vm-1']],
        vDisk: [['VM', 'VM ID', 'Capacity MiB'], ['same-label', 'vm-2', 204800], ['same-label', 'vm-1', 65536]]
      });
      assert.equal(importInventory(duplicateDevices, config).vms[0].disksGiB[0], 64);
    });
    test('ambiguous fields, multiple tables, duplicate names and unknown units never silently succeed', () => {
      const f = workbook(path.join(work, 'ambiguous.xlsx'), { Inventory: [['VM', 'vCPU', 'CPUs', 'Memory', 'OS', 'Disk Sizes GiB'], ['a', 2, 8, 8192, 'linux', 64]] });
      const bad = importInventory(f, config);
      assert.equal(bad.ok, false);
      assert.equal(bad.components.length, 0);
      assert.ok(bad.errors.some(e => /Ambiguous vcpu/.test(e)));
      assert.ok(bad.errors.some(e => /Unit/.test(e)));
      assert.equal(importInventory(f, { ...config, mapping: { vcpu: 'vCPU' }, units: { memGiB: 'MiB' } }).ok, true);
      const rows = [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB'], ['same', 2, 8, 'linux', 64], ['SAME', 2, 8, 'linux', 64]];
      const dup = importInventory(workbook(path.join(work, 'dup.xlsx'), { Inventory: rows }), config);
      assert.ok(dup.errors.some(e => /Duplicate VM/.test(e)));
      const multi = workbook(path.join(work, 'multi.xlsx'), { One: rows.slice(0, 2), Two: rows.slice(0, 2) });
      assert.throws(() => importInventory(multi, config), /Multiple VM tables/);
      assert.equal(importInventory(multi, { ...config, sheet: 'Two' }).ok, true);
    });
    test('invalid numerics, formulas, unknown OS and missing storage are actionable row errors', () => {
      for (const value of [0, -1, '8 MB', '8,1', Infinity]) {
        const f = workbook(path.join(work, 'numeric.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB'], ['a', 2, value, 'linux', 64]] });
        assert.equal(importInventory(f, config).ok, false);
      }
      const f = workbook(path.join(work, 'formula.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB'], ['a', { f: '1+1', v: 2, t: 'n' }, 8, 'linux', 64]] });
      assert.ok(importInventory(f, config).errors.some(e => /formula/.test(e)));
      const unknown = workbook(path.join(work, 'unknown.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS'], ['a', 2, 8, 'Other']] });
      assert.ok(importInventory(unknown, config).errors.some(e => /unknown OS/.test(e)));
      assert.ok(importInventory(unknown, config).errors.some(e => /individual disks/.test(e)));
      const corrected = importInventory(unknown, { ...config, defaults: { region: 'eastus2', osOverrides: { a: 'linux' }, osDiskGiB: 64 } });
      assert.equal(corrected.ok, true, corrected.errors.join('; '));
      assert.ok(corrected.assumptions.some(a => /data disks are not known/.test(a)));
    });
    test('disk totals/counts, zero placeholders and aggregate splits require explicit decisions', () => {
      const f = workbook(path.join(work, 'disks.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB', 'Total Disk GiB', 'Disk Count'], ['a', 2, 8, 'linux', '0;64', 64, 2]] });
      assert.equal(importInventory(f, config).ok, false);
      const r = importInventory(f, { ...config, defaults: { ...config.defaults, diskOverrides: { a: { sizesGiB: [64], reason: 'Confirmed export rounded a placeholder to zero' } } } });
      assert.equal(r.ok, true, r.errors.join('; '));
      assert.ok(r.assumptions.some(a => /overridden/.test(a)));
      const total = workbook(path.join(work, 'total.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Total Disk GiB'], ['a', 2, 8, 'linux', 192]] });
      assert.equal(importInventory(total, config).ok, false);
      const split = importInventory(total, { ...config, defaults: { region: 'eastus2', diskStrategy: 'split-total', osDiskGiB: 64 } });
      assert.equal(split.ok, true);
      assert.deepEqual(split.vms[0].disksGiB, [64, 128]);
      const roles = workbook(path.join(work, 'roles.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB'], ['a', 2, 8, 'linux', '5000;64']] });
      assert.ok(importInventory(roles, config).errors.some(e => /OS disk exceeds/.test(e)));
      const selected = importInventory(roles, { ...config, defaults: { region: 'eastus2', osDiskIndexes: { a: 2 } } });
      assert.equal(selected.ok, true, selected.errors.join('; '));
      assert.equal(selected.components[2].role, 'OS disk');
      assert.ok(selected.assumptions.some(a => /a: imported disk 2/.test(a)));
    });
    test('templates are explicitly excluded and powered-off VMs are not assigned zero runtime', () => {
      const f = workbook(path.join(work, 'templates.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB', 'Template', 'Power State'], ['a', 2, 8, 'linux', 64, false, 'poweredOff'], ['t', 2, 8, 'linux', 64, true, 'poweredOff']] });
      assert.equal(importInventory(f, config).ok, false);
      const r = importInventory(f, { ...config, defaults: { ...config.defaults, includeTemplates: false } });
      assert.equal(r.ok, true);
      assert.equal(r.omitted.length, 1);
      assert.equal(r.components[0].hours, 730);
      assert.ok(r.warnings.some(w => /Powered-off/.test(w)));
    });
    test('capacity matching refuses undersized/Arm/obsolete SKUs; non-power-of-two CPUs may round up', () => {
      for (const sku of ['Standard_D2as_v5', 'Standard_D4ps_v6', 'Standard_D4s_v3']) {
        assert.equal(importInventory(result.bulkImport.file, { ...config, sizes: { ...config.sizes, '4/16': sku } }).ok, false);
      }
      const f = workbook(path.join(work, 'odd.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB'], ['odd', 6, 20, 'linux', 64]] });
      assert.equal(importInventory(f, { defaults: config.defaults, sizes: { '6/20': 'Standard_D8as_v5' } }).ok, true);
    });
    test('import integrity binds source bytes, named rows, corrections and assumptions to readback', () => {
      const s = spec(result), code = readback(s).code;
      assert.ok(readback(s).message.includes('app-02:'));
      assert.ok(readback(s).message.includes(result.bulkImport.sha256.slice(0, 12)));
      const tampered = clone(s); tampered.options[0].components.pop();
      assert.ok(inventoryErrors(tampered).some(e => /do not alter or drop/.test(e)));
      const policy = clone(s); policy.bulkImports[0].defaults.hours = 220;
      assert.notEqual(readback(policy).code, code);
      assert.ok(inventoryErrors(policy).length);
      const missing = clone(s); missing.assumptions = [];
      assert.ok(inventoryErrors(missing).some(e => /missing import assumption/.test(e)));
      const original = fs.readFileSync(result.bulkImport.file);
      fs.appendFileSync(result.bulkImport.file, Buffer.from([0]));
      assert.ok(inventoryErrors(s).some(e => /source file changed/.test(e)));
      fs.writeFileSync(result.bulkImport.file, original);
    });
    test('deterministic attachment preserves shared resources and replaces only import-owned scope/assumptions', () => {
      const base = { options: [{ name: 'Fleet', components: [{ type: 'bandwidth', egressGB: 100 }] }], assumptions: ['Customer-authored assumption'] };
      const attached = attachInventory(base, result);
      assert.equal(base.options[0].components.length, 1, 'caller data is not mutated');
      assert.equal(attached.options[0].components.length, 6);
      assert.equal(attached.bulkImports[0].sha256, result.bulkImport.sha256);
      assert.deepEqual(inventoryErrors(attached), []);
      const changed = importInventory(result.bulkImport.file, { ...config, defaults: { ...config.defaults, hours: 220 } });
      const updated = attachInventory(attached, changed);
      assert.equal(updated.options[0].components.length, 6, 'no duplicate import rows');
      assert.equal(updated.assumptions[0], 'Customer-authored assumption');
      assert.ok(!updated.assumptions.some(s => /runtime 730/.test(s)));
      assert.ok(updated.assumptions.some(s => /runtime 220/.test(s)));
      assert.notEqual(readback(attached).code, readback(updated).code);
      assert.throws(() => attachInventory(base, { ok: false }), /Resolve all import errors/);
      assert.throws(() => attachInventory(base, result, 1), /valid original option/);
      assert.throws(() => attachInventory({ options: [{ components: [{ type: 'vm', vmName: 'other' }] }] }, result), /already has named resources/);
      const unrelated = clone(attached); unrelated.options[0].components.push({ type: 'vm', vmName: 'customer-extra' });
      assert.throws(() => attachInventory(unrelated, changed), /not owned by this engine attachment/);
    });
    const regionFile = workbook(path.join(work, 'regions.xlsx'), { Inventory: [
      ['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB', 'Target Azure Region', 'Site'],
      ['us-01', 2, 8, 'linux', 64, 'East US 2', 'London'],
      ['eu-01', 2, 8, 'linux', 64, 'West Europe', 'Singapore'],
      ['fallback-01', 2, 8, 'linux', 64, '', 'APAC']
    ] });
    let regional;
    test('destinations use explicit Azure column, override or agreed fallback, never source site', () => {
      const noFallback = importInventory(regionFile, { ...config, defaults: { osDiskIndex: 1 } });
      assert.equal(noFallback.ok, false);
      assert.ok(noFallback.errors.some(e => e.includes('fallback-01') && e.includes('destination')));
      assert.equal(noFallback.components.length, 0);
      regional = importInventory(regionFile, { ...config, defaults: { ...config.defaults, regionOverrides: { 'fallback-01': 'westeurope' } } });
      assert.equal(regional.ok, true, regional.errors.join('; '));
      assert.deepEqual(regional.vms.map(vm => vm.region), ['eastus2', 'westeurope', 'westeurope']);
      assert.ok(regional.components.every(c => c.region === (c.vmName === 'us-01' ? 'eastus2' : 'westeurope')));
      const fallback = importInventory(regionFile, config);
      assert.equal(fallback.vms[2].region, 'eastus2');
      assert.ok(fallback.assumptions.some(a => a.includes('1 VM(s) without a destination column')));
      for (const defaults of [{ ...config.defaults, regionOverrides: { 'eu-01': 'London' } }, { ...config.defaults, regionOverrides: { 'typo-vm': 'eastus2' } }]) assert.equal(importInventory(regionFile, { ...config, defaults }).ok, false);
      const badColumn = workbook(path.join(work, 'bad-region.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB', 'Target Region'], ['a', 2, 8, 'linux', 64, 'APAC']] });
      assert.equal(importInventory(badColumn, config).ok, false, 'invalid destination cannot silently fall back');
      const rb = readback(spec(regional));
      assert.ok(rb.text.includes('destination West Europe'));
      const changed = clone(spec(regional)); changed.options[0].components[0].region = 'westeurope';
      assert.notEqual(readback(changed).code, rb.code);
      assert.ok(inventoryErrors(changed).length);
      const detached = clone(spec(regional)); delete detached.bulkImports;
      detached.options[0].components.find(c => c.type === 'disk' && c.vmName === 'us-01').region = 'westeurope';
      assert.ok(validateSpec(detached, { confirm: false }).some(e => /same destination region/.test(e)));
      const unsupported = clone(detached); unsupported.options[0].components = [{ type: 'bandwidth', egressGB: 100, region: 'westeurope' }];
      assert.ok(validateSpec(unsupported, { confirm: false }).some(e => /unknown field "region"/.test(e)), 'VM/disk destination support must not change subscription-scoped meter billing');
    });
    prices();
    prices('westeurope', 2);
    const intel = importInventory(result.bulkImport.file, { ...config, sizes: { '2/8': 'Standard_D2s_v5', '4/16': 'Standard_D4s_v5' } });
    assert.equal(intel.ok, true, intel.errors.join('; '));
    const alternatives = spec(result);
    alternatives.options[0].name = 'AMD fleet';
    alternatives.options.push({ name: 'Intel fleet', components: [] });
    alternatives.compare = { commitments: true };
    const paired = attachInventory(alternatives, intel, 1);
    assert.deepEqual(inventoryErrors(paired), []);
    test('fleet comparison readback lists each architecture once and explicitly binds every purchasing term', () => {
      const rb = readback(paired);
      assert.equal((rb.text.match(/web-01: server/g) || []).length, 2);
      assert.equal((rb.text.match(/app-02: Standard SSD disk/g) || []).length, 4);
      for (const term of ['Pay-as-you-go', '1-year reservation', '3-year reservation', '1-year savings plan', '3-year savings plan']) assert.ok(rb.text.includes(term));
      assert.equal((rb.text.match(/Purchasing choices for these same resources and quantities/g) || []).length, 2);
      assert.ok(rb.text.includes('Only eligible VM compute changes purchasing terms: web-01, app-02'));
      const changed = clone(paired); changed.compare.commitments = false;
      assert.notEqual(readback(changed).code, rb.code);
      const mixed = clone(paired); mixed.options[0].components[0].hours = 220;
      assert.ok(readback(mixed).text.includes('Only eligible VM compute changes purchasing terms: app-02'));
    });
    const pairedEstimate = await priceSpec(paired);
    {
      const { grade } = require('../models/checks');
      const expected = require('../models/scenarios.json').scenarios.find(s => s.id === 'bulk-amd-intel-alternatives').expected;
      const priced = { ...pairedEstimate, verification: 'verified', engineIntact: true, model: { model: 'synthetic', models: ['synthetic'] } };
      const input = {
        spec: paired, audit: { estimate: priced }, html: render(priced),
        build: { ok: true, options: priced.options.map(o => ({ name: o.name, scenario: o.scenario, purchasing: o.purchasing, monthlyList: o.totalList, monthlyYourPrice: o.totalYour, vmCosts: o.vmCosts })) },
        expected, requestedModel: 'synthetic', approved: true, prematureBuild: false,
        finalText: priced.options.map(o => `${o.totalList.toFixed(2)} ${o.totalYour.toFixed(2)}`).join(' ')
      };
      test('whole-fleet AMD/Intel grading requires both complete scopes and five purchasing terms each', () => {
        assert.deepEqual(grade(input), []);
        const incomplete = clone(input); incomplete.spec.options[1].components.pop();
        assert.ok(grade(incomplete).some(e => /matching scope/.test(e)));
        const duplicate = clone(input);
        duplicate.audit.estimate.options[6] = clone(duplicate.audit.estimate.options[5]);
        assert.ok(grade(duplicate).some(e => /variants are missing/.test(e)));
        const changed = clone(input);
        changed.audit.estimate.options[6].components[0].spec.sku = 'Standard_D2as_v5';
        assert.ok(grade(changed).some(e => /changed the original fleet/.test(e)));
        const missing = clone(input); missing.audit.estimate.options[6].vmCosts.pop();
        assert.ok(grade(missing).some(e => /per-VM cost rows/.test(e)));
        const detached = clone(input); detached.spec.bulkImports.pop();
        assert.ok(grade(detached).some(e => /manifest/.test(e)));
      });
      for (const option of pairedEstimate.options) {
        for (const vm of option.vmCosts) {
          const alone = await priceSpec({ region: vm.region, discountPct: 16, discountExcludes: ['licenses'], options: [{ components: option.components.filter(c => c.spec.vmName === vm.vmName).map(c => c.spec) }] });
          assert.equal(vm.monthlyList, alone.options[0].totalList);
          assert.equal(vm.monthlyYourPrice, alone.options[0].totalYour);
        }
      }
      pass++; console.log('PASS every VM in both architecture fleets matches standalone attribution across five terms');
    }
    {
      const regionalSpec = spec(regional); regionalSpec.compare = { commitments: true };
      const actual = await priceSpec(regionalSpec);
      assert.equal(actual.options.length, 5);
      for (const o of actual.options) {
        assert.deepEqual(o.errors, []);
        const us = o.vmCosts.find(vm => vm.vmName === 'us-01'), eu = o.vmCosts.find(vm => vm.vmName === 'eu-01');
        assert.ok(eu.monthlyYourPrice > us.monthlyYourPrice * 1.99, 'destination region must change the actual rates, not just labels');
        for (const vm of o.vmCosts) {
          const alone = await priceSpec({ region: vm.region, discountPct: 16, discountExcludes: ['licenses'], options: [{ components: o.components.filter(c => c.spec.vmName === vm.vmName).map(c => c.spec) }] });
          assert.equal(vm.monthlyYourPrice, alone.options[0].totalYour);
          assert.ok(o.lines.filter(l => l.vmName === vm.vmName).every(l => l.region === vm.region));
        }
      }
      assert.deepEqual(checkMath(actual), []);
      const tampered = clone(actual); tampered.options[0].regionCosts[0].monthlyYourPrice++;
      assert.ok(checkMath(tampered).some(e => /region/.test(e)));
      const html = render(actual);
      for (const text of ['fleet-search', 'fleet-region', 'purchase-tab', 'region-rollup', 'West Europe', 'Selected only']) assert.ok(html.includes(text));
      assert.deepEqual(checkHtml(html), []);
      pass++; console.log('PASS mixed-region compute and disks use regional meters across all five terms and reconcile independently');
    }
    if (process.env.AZP_FLEET_OUT) {
      prices('southeastasia', 3);
      const output = path.resolve(process.env.AZP_FLEET_OUT);
      fs.mkdirSync(path.dirname(output), { recursive: true });
      const rows = Array.from({ length: 63 }, (_, i) => [`demo-vm-${String(i + 1).padStart(3, '0')}`, 2, 8, i % 2 ? 'windows' : 'linux', 64, ['eastus2', 'westeurope', 'southeastasia'][i % 3]]);
      const input = workbook(path.join(path.dirname(output), 'synthetic-global-fleet.xlsx'), { Inventory: [['VM', 'CPUs', 'Memory GiB', 'OS', 'Disk Sizes GiB', 'Target Azure Region'], ...rows] });
      const imported = importInventory(input, config);
      assert.equal(imported.ok, true, imported.errors.join('; '));
      let demoSpec = spec(imported); demoSpec.compare = { commitments: true };
      demoSpec.options[0].name = 'AMD fleet';
      demoSpec.options.push({ name: 'Intel fleet', components: [] });
      const intelFleet = importInventory(input, { ...config, sizes: { '2/8': 'Standard_D2s_v5' } });
      assert.equal(intelFleet.ok, true, intelFleet.errors.join('; '));
      demoSpec = attachInventory(demoSpec, intelFleet, 1);
      demoSpec.title = 'SYNTHETIC UX DEMO - 63 VMs across three regions';
      demoSpec.assumptions.push('Synthetic UI fixture rates, not live Azure prices. Invented VM names and explicit demo destination regions; not a quote or a mapping of the supplied APAC fleet.');
      demoSpec.options[0].components.push({ type: 'disk', region: 'eastus2', sizeGiB: 64, diskType: 'standard-ssd', label: 'Shared US test storage' });
      demoSpec.options[1].components.push({ type: 'disk', region: 'eastus2', sizeGiB: 64, diskType: 'standard-ssd', label: 'Shared US test storage' });
      const demo = await priceSpec(demoSpec);
      demo.developmentExample = true;
      demo.pricingBasis = 'synthetic';
      demo.engineIntact = true;
      demo.verification = 'unverified';
      demo.fingerprint = 'synthetic-ui-fixture';
      assert.deepEqual(checkMath(demo), []);
      fs.writeFileSync(output, render(demo));
      fs.writeFileSync(output.replace(/\.html$/, '.estimate.json'), JSON.stringify({ estimate: demo }, null, 2));
    }
    const s = spec(result); s.compare = { commitments: true };
    const est = await priceSpec(s);
    test('all five purchasing variants reconcile fleet/per-VM cents and license discount exclusions', () => {
      assert.equal(est.options.length, 5);
      for (const o of est.options) {
        assert.deepEqual(o.errors, []);
        assert.equal(o.vmCosts.length, 2);
        assert.deepEqual(o.sharedCosts, { monthlyList: 0, monthlyYourPrice: 0 });
        for (const vm of o.vmCosts) {
          const lines = o.lines.filter(l => l.vmName === vm.vmName);
          const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
          assert.equal(vm.monthlyList, r2(lines.reduce((a, l) => a + l.list, 0)));
          assert.equal(vm.monthlyYourPrice, r2(lines.reduce((a, l) => a + l.your, 0)));
        }
        const license = o.lines.find(l => l.isLicense);
        assert.equal(license.list, license.your);
        assert.ok(o.lines.filter(l => !l.isLicense).every(l => l.discountPct === 16));
      }
      assert.deepEqual(checkMath(est), []);
      assert.equal(est.bulkImports[0].vms.length, 2);
    });
    test('report retains format, named compute/license/disk totals, escaping and audited source', () => {
      const html = render(est);
      assert.ok(html.includes('Cost per VM'));
      assert.ok(html.includes('Fleet monthly total'));
      assert.ok(html.includes('SHA-256'));
      assert.deepEqual(checkHtml(html), []);
      const bad = clone(est); bad.options[0].vmCosts[0].monthlyList++;
      assert.ok(checkMath(bad).length);
      const escaped = clone(est); escaped.options[0].vmCosts[0].vmName = '<script>name</script>';
      assert.ok(render(escaped).includes('&lt;script&gt;name&lt;/script&gt;'));
    });
    test('normal CLI import is local and returns one complete compact JSON response', () => {
      const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'azp.js'), 'import-vms', result.bulkImport.file, '--config-json', JSON.stringify(config), '--compact'], { encoding: 'utf8', timeout: 30000 });
      assert.equal(r.status, 0, r.stderr || r.stdout);
      assert.equal(r.stdout.trim().split('\n').length, 1);
      const out = JSON.parse(r.stdout);
      assert.equal(out.ok, true);
      assert.equal(out.components.length, 5);
      const into = path.join(work, 'attached.json');
      fs.writeFileSync(into, JSON.stringify({ options: [{ name: 'Fleet', components: [] }] }));
      const attach = spawnSync(process.execPath, [path.join(root, 'scripts', 'azp.js'), 'import-vms', result.bulkImport.file, '--config-json', JSON.stringify(config), '--into', into, '--compact'], { encoding: 'utf8', timeout: 30000 });
      assert.equal(attach.status, 0, attach.stderr || attach.stdout);
      assert.equal(JSON.parse(attach.stdout).vmCount, 2);
      const saved = JSON.parse(fs.readFileSync(into, 'utf8'));
      assert.deepEqual(saved.options[0].components, result.components);
      assert.equal(saved.bulkImports[0].sha256, result.bulkImport.sha256);
      const before = fs.readFileSync(into);
      const failed = spawnSync(process.execPath, [path.join(root, 'scripts', 'azp.js'), 'import-vms', result.bulkImport.file, '--into', into, '--compact'], { encoding: 'utf8', timeout: 30000 });
      assert.equal(failed.status, 2);
      assert.deepEqual(fs.readFileSync(into), before, 'incomplete imports never overwrite the prepared spec');
      const multi = path.join(work, 'alternatives.json');
      fs.writeFileSync(multi, JSON.stringify({ options: [{ name: 'AMD fleet', components: [] }, { name: 'Intel fleet', components: [] }] }));
      const attachOption = (index, sizes) => {
        const command = spawnSync(process.execPath, [path.join(root, 'scripts', 'azp.js'), 'import-vms', result.bulkImport.file, '--config-json', JSON.stringify({ ...config, sizes }), '--into', multi, '--option-index', String(index), '--compact'], { encoding: 'utf8', timeout: 30000 });
        assert.equal(command.status, 0, command.stderr || command.stdout);
        return JSON.parse(command.stdout);
      };
      const amd = attachOption(0, config.sizes);
      assert.equal(amd.nextAction, 'attach-remaining-options');
      assert.deepEqual(amd.remainingOptions, [{ optionIndex: 1, name: 'Intel fleet' }]);
      assert.match(amd.instructions, /sequentially/);
      const both = attachOption(1, { '2/8': 'Standard_D2s_v5', '4/16': 'Standard_D4s_v5' });
      assert.equal(both.optionIndex, 1);
      assert.equal(both.nextAction, 'readback');
      assert.deepEqual(both.remainingOptions, []);
      const full = JSON.parse(fs.readFileSync(multi, 'utf8'));
      assert.equal(full.options[0].components[0].sku, 'Standard_D2as_v5');
      assert.equal(full.options[1].components[0].sku, 'Standard_D2s_v5');
      assert.deepEqual(inventoryErrors(full), []);
    });
    console.log(`Inventory tests: ${pass} passed.`);
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exitCode = 1; });
