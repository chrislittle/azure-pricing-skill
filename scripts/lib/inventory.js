'use strict';
// Local workbook -> named VM requirements. No pricing, formula execution or network access.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const XLSX = require('../vendor/xlsx');
const sizes = require('../../catalog/vm-sizes.json');
const { lifecycle } = require('./lifecycle');
const { normalizeRegion } = require('./regions');

const key = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIASES = {
  vmName: ['VM', 'VM Name', 'Virtual Machine', 'Virtual Machine Name', 'Server', 'Server Name', 'Hostname', 'Host Name', 'Name'],
  vcpu: ['vCPU', 'vCPUs', 'CPUs', 'CPU Count', 'vCPU Count', 'Number of CPUs', 'Processor Count', 'Cores'],
  memGiB: ['Memory', 'Memory GiB', 'Memory GB', 'Memory MB', 'Memory MiB', 'RAM', 'RAM GB', 'RAM GiB', 'RAM MB', 'RAM MiB'],
  os: ['OS', 'Operating System', 'Guest OS', 'OS according to the VMware Tools', 'OS according to the configuration file'],
  diskSizesGiB: ['Disk Sizes GB', 'Disk Sizes GiB', 'Disk Sizes MB', 'Disk Sizes MiB'],
  totalDiskGiB: ['Total Disk GB', 'Total Disk GiB', 'Total Disk Capacity MiB', 'Storage GB', 'Storage GiB', 'Disk GB', 'Disk GiB'],
  diskCount: ['Disks', 'Disk Count', 'Number of Disks'],
  template: ['Template', 'Is Template'],
  powerState: ['Powerstate', 'Power State'],
  vmId: ['VM ID'],
  region: ['Target Azure Region', 'Azure Region', 'Destination Azure Region', 'Target Region', 'Destination Region']
};
const OS = new Set(['linux', 'windows', 'windows-ahb', 'rhel', 'rhel-byos', 'sles']);
const DISK = new Set(['standard-hdd', 'standard-ssd', 'premium-ssd', 'premium-v2']);
const TERMS = new Set(['payg', 'ri1y', 'ri3y', 'sp1y', 'sp3y']);
const own = (o, k) => Object.hasOwn(o, k);
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const profileKey = vm => `${vm.vcpu}/${vm.memGiB}`;

function numeric(value, label) {
  if (typeof value !== 'number' && typeof value !== 'string') throw new Error(`${label}: expected a number.`);
  const text = String(value).trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) throw new Error(`${label}: invalid numeric value "${text}".`);
  const n = Number(text.replace(/,/g, ''));
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label}: must be greater than zero.`);
  return n;
}

function factor(header, explicit, rvMemory = false) {
  const unit = explicit || (String(header).match(/\b(GiB|GB|MiB|MB|TiB|TB|KiB|KB)\b/i) || [])[1] || (rvMemory ? 'MiB' : '');
  const f = { gib: 1, gb: 1, mib: 1 / 1024, mb: 1 / 1024, tib: 1024, tb: 1024, kib: 1 / 1048576, kb: 1 / 1048576 }[key(unit)];
  if (!f) throw new Error(`Unit for "${header}" is unclear. Supply units (GiB, MiB or TiB); GB/MB/TB use the documented binary sizing convention.`);
  return f;
}

function detectOS(value) {
  const text = String(value ?? '').trim().toLowerCase();
  if (OS.has(text)) return text;
  if (/windows server/.test(text)) return 'windows';
  if (/red hat|redhat|\brhel\b/.test(text)) return 'rhel';
  if (/suse|\bsles\b/.test(text)) return 'sles';
  if (/linux|ubuntu|debian|centos|rocky|alma|photon/.test(text)) return 'linux';
  return null;
}

function columns(headers, mapping, errors) {
  const out = {};
  for (const field of Object.keys(mapping)) if (!own(ALIASES, field)) errors.push(`Unknown mapping field "${field}".`);
  for (const [field, aliases] of Object.entries(ALIASES)) {
    if (own(mapping, field)) {
      const target = mapping[field];
      if (target === null) continue;
      const hits = typeof target === 'number' ? (Number.isInteger(target) && target >= 1 && target <= headers.length ? [target - 1] : []) :
        headers.flatMap((h, i) => h === target ? [i] : []);
      if (hits.length !== 1) errors.push(`Mapping ${field} must identify one exact header or a 1-based column number.`);
      else out[field] = hits;
      continue;
    }
    const hits = headers.flatMap((h, i) => aliases.some(a => key(a) === key(h)) ? [i] : []);
    // RVTools publishes observed and configured OS separately; retain the configured fallback.
    const rvOS = field === 'os' && hits.length === 2 && hits.every(i => /^osaccordingtothe/.test(key(headers[i])));
    if (rvOS) out[field] = hits.sort((a, b) => /vmwaretools/.test(key(headers[a])) ? -1 : /vmwaretools/.test(key(headers[b])) ? 1 : 0);
    else if (hits.length > 1) { out[field] = hits; errors.push(`Ambiguous ${field}: ${hits.map(i => `"${headers[i]}"`).join(', ')}. Supply an explicit mapping.`); }
    else if (hits.length) out[field] = hits;
  }
  return out;
}

function tables(workbook, requested, headerRow, mapping) {
  if (requested && !workbook.SheetNames.includes(requested)) throw new Error(`Sheet "${requested}" not found. Available: ${workbook.SheetNames.join(', ')}.`);
  const candidates = [];
  for (const sheet of requested ? [requested] : workbook.SheetNames) {
    const ws = workbook.Sheets[sheet];
    if (!ws['!ref']) continue;
    const range = XLSX.utils.decode_range(ws['!ref']);
    if (range.e.r > 100000 || range.e.c > 1000) throw new Error(`Sheet "${sheet}" exceeds the import limit (100,000 rows / 1,001 columns).`);
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, blankrows: true, range: 0 });
    const starts = headerRow ? [headerRow - 1] : Array.from({ length: Math.min(rows.length, 25) }, (_, i) => i);
    for (const start of starts) {
      const headers = (rows[start] || []).map(v => String(v ?? '').trim());
      const errors = [], cols = columns(headers, mapping, errors);
      if (cols.vmName && cols.vcpu && cols.memGiB) candidates.push({ sheet, start, headers, rows, cols, errors, ws });
    }
  }
  // Other RVTools sheets describe devices or hosts; vInfo is the VM inventory.
  const rv = candidates.filter(t => t.sheet === 'vInfo');
  const selected = !requested && rv.length === 1 ? rv : candidates;
  if (selected.length !== 1) throw new Error(selected.length ? 'Multiple VM tables found. Specify sheet and headerRow.' : 'No unique VM table found. Map vmName, vcpu and memGiB; specify sheet/headerRow if needed.');
  return selected[0];
}

function rvDisks(workbook, vm, errors) {
  const ws = workbook.Sheets.vDisk;
  if (!ws) return null;
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  const headers = rows[0] || [];
  const find = name => headers.findIndex(h => key(h) === key(name));
  const nameCol = find('VM'), idCol = find('VM ID'), capCol = find('Capacity MiB');
  if (nameCol < 0 || capCol < 0) { errors.push('vDisk requires VM and Capacity MiB columns.'); return null; }
  const matched = rows.slice(1).filter(r => vm.vmId != null && idCol >= 0 ? String(r[idCol]) === vm.vmId : String(r[nameCol]) === vm.vmName);
  if (!matched.length) { errors.push(`${vm.vmName}: no matching vDisk records; disk scope is incomplete.`); return null; }
  for (const row of matched) {
    const index = rows.indexOf(row);
    const cell = ws[XLSX.utils.encode_cell({ r: index, c: capCol })];
    if (cell?.f || cell?.t === 'e') throw new Error('vDisk capacity contains a formula or cell error. Export evaluated values.');
  }
  return matched.map((r, i) => numeric(r[capCol], `${vm.vmName} disk ${i + 1}`) / 1024);
}

function importInventory(file, config = {}) {
  if (!file || !['.xlsx', '.csv', '.tsv'].includes(path.extname(file).toLowerCase())) throw new Error('import-vms requires a local .xlsx, .csv or .tsv file.');
  const absolute = path.resolve(file);
  if (fs.statSync(absolute).size > 32 * 1024 * 1024) throw new Error('Inventory exceeds the 32 MiB file limit.');
  const data = fs.readFileSync(absolute);
  const { sheet, headerRow, mapping = {}, units = {}, defaults = {}, sizes: chosen = {} } = config;
  for (const [label, value] of Object.entries({ mapping, units, defaults, sizes: chosen })) if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  if (headerRow != null && (!Number.isInteger(headerRow) || headerRow < 1)) throw new Error('headerRow must be a positive 1-based row number.');
  const workbook = XLSX.read(data, { type: 'buffer', raw: true, cellFormula: true, cellDates: false });
  const t = tables(workbook, sheet, headerRow, mapping);
  const errors = [...t.errors], warnings = [], assumptions = new Set(), vms = [], omitted = [];
  const allowedDefaults = ['hours', 'commitment', 'diskType', 'redundancy', 'osDiskIndex', 'osDiskIndexes', 'osDiskGiB', 'diskStrategy', 'os', 'osOverrides', 'diskOverrides', 'includeTemplates', 'region', 'regionOverrides'];
  for (const field of Object.keys(defaults)) if (!allowedDefaults.includes(field)) errors.push(`Unknown defaults field "${field}".`);
  for (const field of Object.keys(units)) if (!['memGiB', 'diskSizesGiB', 'totalDiskGiB'].includes(field)) errors.push(`Unknown unit field "${field}".`);
  if (defaults.os != null && !OS.has(defaults.os)) errors.push('defaults.os must be a supported engine OS.');
  if (defaults.osOverrides != null && (!defaults.osOverrides || typeof defaults.osOverrides !== 'object' || Array.isArray(defaults.osOverrides) || Object.values(defaults.osOverrides).some(os => !OS.has(os)))) errors.push('osOverrides must map VM names to supported engine OS values.');
  if (defaults.diskOverrides != null && (!defaults.diskOverrides || typeof defaults.diskOverrides !== 'object' || Array.isArray(defaults.diskOverrides))) errors.push('diskOverrides must map VM names to {sizesGiB, reason}.');
  if (defaults.osDiskIndexes != null && (!defaults.osDiskIndexes || typeof defaults.osDiskIndexes !== 'object' || Array.isArray(defaults.osDiskIndexes) || Object.values(defaults.osDiskIndexes).some(i => !Number.isInteger(i) || i < 1))) errors.push('osDiskIndexes must map VM names to positive 1-based disk positions.');
  if (defaults.includeTemplates != null && typeof defaults.includeTemplates !== 'boolean') errors.push('includeTemplates must be true or false.');
  if (defaults.regionOverrides != null && (!defaults.regionOverrides || typeof defaults.regionOverrides !== 'object' || Array.isArray(defaults.regionOverrides))) errors.push('regionOverrides must map VM names to Azure destination regions.');
  if (defaults.region != null) {
    try { normalizeRegion(defaults.region); } catch (e) { errors.push(`defaults.region: ${e.message}`); }
  }
  if (defaults.diskStrategy != null && defaults.diskStrategy !== 'split-total') errors.push('diskStrategy must be split-total.');
  const policy = { hours: defaults.hours ?? 730, commitment: defaults.commitment ?? 'payg', diskType: defaults.diskType ?? 'standard-ssd', redundancy: defaults.redundancy ?? 'LRS' };
  if (!Number.isFinite(policy.hours) || policy.hours <= 0 || policy.hours > 744) errors.push('hours must be a number greater than 0 and at most 744.');
  if (!TERMS.has(policy.commitment) || !DISK.has(policy.diskType) || !['LRS', 'ZRS'].includes(policy.redundancy)) errors.push('Invalid commitment, diskType or redundancy policy.');
  const get = (row, field) => (t.cols[field] || []).map(i => row[i]).find(v => v != null && v !== '') ?? null;
  const seen = new Set();
  for (let i = t.start + 1; i < t.rows.length; i++) {
    const row = t.rows[i];
    if (!row || row.every(v => v == null || v === '')) continue;
    const vm = { vmName: String(get(row, 'vmName') ?? '').trim(), row: i + 1, sourceOS: get(row, 'os'), powerState: get(row, 'powerState'),
      sourceValues: Object.fromEntries(Object.entries(t.cols).map(([field, indexes]) => [field, indexes.map(col => ({ column: col + 1, header: t.headers[col], value: row[col] ?? null }))])) };
    try {
      if (!vm.vmName) throw new Error('Missing VM name; nonempty rows are never silently skipped.');
      const template = get(row, 'template');
      if (template != null && !['true', 'false', 'yes', 'no', '0', '1'].includes(String(template).toLowerCase())) throw new Error('Unrecognized template flag.');
      if (['true', 'yes', '1'].includes(String(template).toLowerCase())) {
        if (defaults.includeTemplates === false) { omitted.push({ vmName: vm.vmName, row: vm.row, reason: 'template (explicitly excluded)' }); continue; }
        if (defaults.includeTemplates == null) throw new Error('Template found. Choose includeTemplates:true or false.');
      }
      if (seen.has(vm.vmName.toLowerCase())) throw new Error(`Duplicate VM name "${vm.vmName}". Map a unique name column; do not merge rows.`);
      seen.add(vm.vmName.toLowerCase());
      for (const indexes of Object.values(t.cols)) for (const col of indexes) {
        const cell = t.ws[XLSX.utils.encode_cell({ r: i, c: col })];
        if (cell?.f || cell?.t === 'e') throw new Error(`"${t.headers[col]}" contains a formula or cell error. Export evaluated values before importing.`);
      }
      const overrideRegion = own(defaults.regionOverrides || {}, vm.vmName);
      const sourceRegion = get(row, 'region');
      try {
        vm.region = normalizeRegion(overrideRegion ? defaults.regionOverrides[vm.vmName] : sourceRegion ?? defaults.region).code;
        vm.regionSource = overrideRegion ? 'per-VM decision' : sourceRegion != null ? 'destination column' : 'confirmed fleet default';
      } catch (e) { errors.push(`${t.sheet} row ${vm.row} (${vm.vmName}): ${e.message} Map a destination-region column, set regionOverrides, or obtain agreement on defaults.region; never infer it from VM name or source site.`); }
      vm.vcpu = numeric(get(row, 'vcpu'), 'vCPU');
      if (!Number.isSafeInteger(vm.vcpu)) throw new Error('vCPU must be a positive integer.');
      const memHeader = t.headers[t.cols.memGiB[0]];
      const rvMemory = t.sheet === 'vInfo' && key(memHeader) === 'memory' && t.headers.some(h => key(h) === 'totaldiskcapacitymib');
      vm.memGiB = numeric(get(row, 'memGiB'), 'Memory') * factor(memHeader, units.memGiB, rvMemory);
      vm.os = own(defaults.osOverrides || {}, vm.vmName) ? defaults.osOverrides[vm.vmName] : detectOS(vm.sourceOS) || defaults.os;
      if (!OS.has(vm.os)) errors.push(`${t.sheet} row ${vm.row} (${vm.vmName}): unknown OS "${vm.sourceOS ?? ''}". Supply os or a per-VM osOverrides decision.`);
      if (defaults.osOverrides && own(defaults.osOverrides, vm.vmName) || !detectOS(vm.sourceOS) && defaults.os) assumptions.add(`${vm.vmName}: OS pricing policy ${vm.os}; source OS "${vm.sourceOS ?? 'missing'}". OS/application migration compatibility is not validated.`);
      const id = get(row, 'vmId');
      if (id != null) vm.vmId = String(id);
      const diskList = get(row, 'diskSizesGiB');
      const override = own(defaults.diskOverrides || {}, vm.vmName) ? defaults.diskOverrides[vm.vmName] : null;
      if (override) {
        if (!Array.isArray(override.sizesGiB) || !override.sizesGiB.length || typeof override.reason !== 'string' || !override.reason.trim()) throw new Error('Disk overrides require nonempty sizesGiB and a reason to confirm.');
        vm.disksGiB = override.sizesGiB.map((v, j) => numeric(v, `Corrected disk ${j + 1}`));
        assumptions.add(`${vm.vmName}: disk capacities overridden to [${vm.disksGiB.join(', ')}] GiB: ${override.reason}. Source disk values are not used for pricing.`);
      } else if (diskList != null) {
        const parts = typeof diskList === 'number' ? [diskList] : String(diskList).split(/[;,|\n]+/).map(s => s.trim());
        vm.disksGiB = parts.map((v, j) => numeric(v, `Disk ${j + 1}`) * factor(t.headers[t.cols.diskSizesGiB[0]], units.diskSizesGiB));
      } else if (t.sheet === 'vInfo' && workbook.Sheets.vDisk) vm.disksGiB = rvDisks(workbook, vm, errors);
      const total = get(row, 'totalDiskGiB');
      if (total != null) vm.totalDiskGiB = numeric(total, 'Total disk') * factor(t.headers[t.cols.totalDiskGiB[0]], units.totalDiskGiB);
      if (!override && vm.disksGiB && vm.totalDiskGiB != null && Math.abs(vm.disksGiB.reduce((a, b) => a + b, 0) - vm.totalDiskGiB) > Math.max(0.05, vm.disksGiB.length * 0.05)) throw new Error('Disk sizes do not reconcile with total disk capacity. Supply a confirmed diskOverrides correction.');
      const count = get(row, 'diskCount');
      if (!override && count != null && (!Number.isSafeInteger(numeric(count, 'Disk count')) || vm.disksGiB && Number(count) !== vm.disksGiB.length)) throw new Error('Disk count does not match individual disks.');
      if (!vm.disksGiB) {
        if (defaults.diskStrategy === 'split-total' && vm.totalDiskGiB != null) {
          const osGiB = numeric(defaults.osDiskGiB, 'osDiskGiB');
          if (osGiB > vm.totalDiskGiB) throw new Error('Proposed OS disk exceeds total capacity.');
          vm.disksGiB = [osGiB, ...(vm.totalDiskGiB > osGiB ? [vm.totalDiskGiB - osGiB] : [])];
          assumptions.add(`${vm.vmName}: aggregate ${vm.totalDiskGiB} GiB modeled as ${osGiB} GiB OS disk plus remaining capacity on one data disk; original disk boundaries are unknown.`);
          vm.osDiskIndex = 1;
        } else if (vm.totalDiskGiB == null && defaults.osDiskGiB != null) {
          vm.disksGiB = [numeric(defaults.osDiskGiB, 'osDiskGiB')];
          vm.osDiskIndex = 1;
          assumptions.add(`${vm.vmName}: only an assumed ${defaults.osDiskGiB} GiB OS disk; data disks are not known or priced.`);
        } else errors.push(`${vm.vmName}: individual disks are missing. Supply disk sizes or explicitly choose split-total with osDiskGiB.`);
      }
      if (vm.disksGiB && vm.osDiskIndex == null) {
        const individual = own(defaults.osDiskIndexes || {}, vm.vmName);
        const index = individual ? defaults.osDiskIndexes[vm.vmName] : defaults.osDiskIndex;
        if (!Number.isInteger(index) || index < 1 || index > vm.disksGiB.length) errors.push(`${vm.vmName}: choose a valid 1-based osDiskIndex; disk order does not establish the OS role.`);
        else { vm.osDiskIndex = index; assumptions.add(individual ? `${vm.vmName}: imported disk ${index} is treated as the OS disk; confirm this individual role.` : `Imported disk ${index} is treated as the OS disk; confirm this role for all affected VMs.`); }
      }
    } catch (e) { errors.push(`${t.sheet} row ${vm.row}${vm.vmName ? ` (${vm.vmName})` : ''}: ${e.message}`); }
    vms.push(vm);
  }
  if (!vms.length) errors.push('No VM rows selected.');
  for (const field of ['osOverrides', 'diskOverrides', 'osDiskIndexes', 'regionOverrides']) for (const name of Object.keys(defaults[field] || {})) if (!vms.some(vm => vm.vmName === name)) errors.push(`${field}: unknown VM "${name}".`);
  if (omitted.length) warnings.push(`${omitted.length} template row(s) explicitly excluded; recorded in the import audit.`);
  if (vms.some(v => v.powerState && !/poweredon|running|on/i.test(String(v.powerState)))) warnings.push('Powered-off VMs remain included. Power state is not a monthly runtime; confirm hours separately.');
  if (vms.some(v => /windows (?:10|11)|32-bit|other|freebsd/i.test(String(v.sourceOS)))) warnings.push('Some guest operating systems need separate Azure migration/licensing validation. This is capacity pricing, not a migration assessment.');
  assumptions.add('Workbook GB/MB/TB sizing labels use binary units (GiB/MiB/TiB); no utilization-based rightsizing.');
  assumptions.add(`Imported VM runtime ${policy.hours} hours/month; ${policy.commitment}; disks ${policy.diskType} ${policy.redundancy}, billed for the full month. Source power state is not used as runtime.`);
  for (const region of new Set(vms.map(vm => vm.region).filter(Boolean))) assumptions.add(`Destination ${normalizeRegion(region).name}: ${vms.filter(vm => vm.region === region).length} VM(s); compute, licenses and attached disks priced in ${region}.`);
  const fallbackCount = vms.filter(vm => vm.regionSource === 'confirmed fleet default').length;
  if (fallbackCount) assumptions.add(`${fallbackCount} VM(s) without a destination column use the explicitly selected fleet default ${normalizeRegion(defaults.region).name}. Source site and VM names do not establish an Azure destination.`);
  const profiles = [...new Set(vms.filter(v => v.vcpu && v.memGiB).map(profileKey))].map(id => {
    const vm = vms.find(v => profileKey(v) === id);
    return { id, vcpu: vm.vcpu, memGiB: vm.memGiB, count: vms.filter(v => profileKey(v) === id).length };
  });
  for (const id of Object.keys(chosen)) if (!profiles.some(p => p.id === id)) warnings.push(`Unused sizes profile "${id}" does not apply to the selected inventory.`);
  const components = [];
  for (const vm of vms) {
    const sku = chosen[profileKey(vm)], size = sizes[sku];
    if (!sku) { errors.push(`${vm.vmName}: select a Current/Extended x64 VM size for profile ${profileKey(vm)} using vm-suggest.`); continue; }
    if (!size || !lifecycle(sku).modern || size.a !== 'x64' || size.v < vm.vcpu || size.m < vm.memGiB) { errors.push(`${vm.vmName}: ${sku} is not a supported x64 capacity fit for ${profileKey(vm)}.`); continue; }
    if (!vm.os || !vm.disksGiB || !vm.osDiskIndex || !vm.region) continue;
    if (vm.disksGiB.length - 1 > size.d) { errors.push(`${vm.vmName}: ${sku} supports ${size.d} data disks; select a size supporting ${vm.disksGiB.length - 1}.`); continue; }
    if (policy.diskType === 'premium-v2') { errors.push(`${vm.vmName}: Premium SSD v2 cannot be an OS disk. Use a supported OS disk type.`); continue; }
    if (vm.disksGiB[vm.osDiskIndex - 1] > 4095) { errors.push(`${vm.vmName}: OS disk exceeds Azure's 4,095 GiB OS disk limit; correct the OS role or disk sizes.`); continue; }
    components.push({ type: 'vm', vmName: vm.vmName, region: vm.region, label: vm.vmName, sku, os: vm.os, count: 1, hours: policy.hours, commitment: policy.commitment });
    vm.disksGiB.forEach((sizeGiB, index) => components.push({ type: 'disk', vmName: vm.vmName, region: vm.region, label: vm.vmName, diskType: policy.diskType, redundancy: policy.redundancy, count: 1, sizeGiB, role: index + 1 === vm.osDiskIndex ? 'OS disk' : `Data disk ${index + 1}` }));
  }
  const bulkImport = { file: absolute, sha256: hash(data), sheet: t.sheet, headerRow: t.start + 1, mapping, units, defaults, sizes: chosen };
  return { ok: !errors.length, stage: 'import', bulkImport, fields: Object.fromEntries(Object.entries(t.cols).map(([f, indexes]) => [f, indexes.map(i => t.headers[i])])), vms, profiles, omitted, assumptions: [...assumptions], warnings, errors, components: errors.length ? [] : components,
    instructions: 'Resolve every error using user decisions, mappings and vm-suggest. Run prepare with a base spec containing customerSaid.region, customerSaid.discount and customerSaid.requirements quoted from the person, and an option containing components:[], then rerun import-vms with these decisions and --into <allocated spec>. The engine attaches every named component, assumption and the exact source manifest; NEVER retype components, names, paths or SHA-256 into a bulk spec. Do not paste workbook values into customerSaid: quote the request to price this file. Repair only invalid fields in the attached spec; preserve bulkImports, named components and import assumptions. Then readback --handoff -> show message unchanged -> wait for explicit approval -> build --handoff. Repeated requirements are not approval. The source file and named components are rechecked before pricing.' };
}

function attachInventory(spec, result, optionIndex = 0) {
  if (!result.ok) throw new Error('Resolve all import errors before attaching an inventory.');
  if (!spec || typeof spec !== 'object' || Array.isArray(spec) || !Array.isArray(spec.options) || !Number.isInteger(optionIndex) || optionIndex < 0 || !spec.options[optionIndex] || !Array.isArray(spec.options[optionIndex].components)) throw new Error('Write a base spec with an existing option and components array; option-index must be a valid original option index.');
  if (spec.assumptions != null && (!Array.isArray(spec.assumptions) || spec.assumptions.some(s => typeof s !== 'string'))) throw new Error('Base spec assumptions must be an array of strings.');
  if (spec.bulkImports != null && !Array.isArray(spec.bulkImports)) throw new Error('Base spec bulkImports must be an array.');
  const records = spec.bulkImports || [];
  if (records.some(r => !r || typeof r !== 'object')) throw new Error('Existing import records must be objects.');
  const previous = records.filter(r => r.optionIndex === optionIndex);
  if (previous.length > 1) throw new Error('Multiple imports refer to this original option.');
  const components = spec.options[optionIndex].components;
  if (components.some(c => !c || typeof c !== 'object')) throw new Error('Existing components must be objects.');
  if (!previous.length && components.some(c => c.vmName != null)) throw new Error('This option already has named resources not owned by an import. Use a separate empty original option.');
  const owned = previous[0]?.importAssumptions || [];
  if (!Array.isArray(owned) || owned.some(s => typeof s !== 'string')) throw new Error('Existing importAssumptions must be an array of strings.');
  const names = previous[0]?.importVMNames;
  if (previous.length && (!Array.isArray(names) || names.some(s => typeof s !== 'string') || components.some(c => c.vmName != null && !names.includes(c.vmName)))) throw new Error('Cannot replace named resources not owned by this engine attachment. Use a separate prepared base option.');
  const out = JSON.parse(JSON.stringify(spec));
  out.options[optionIndex].components = [...components.filter(c => c.vmName == null), ...result.components];
  out.assumptions = [...new Set([...(spec.assumptions || []).filter(s => !owned.includes(s)), ...result.assumptions])];
  out.bulkImports = [...records.filter(r => r.optionIndex !== optionIndex), { ...result.bulkImport, optionIndex, importAssumptions: result.assumptions, importVMNames: result.vms.map(vm => vm.vmName) }];
  return out;
}

function inventoryErrors(spec) {
  if (spec.bulkImports == null) return [];
  if (!Array.isArray(spec.bulkImports) || !spec.bulkImports.length) return ['bulkImports must be a nonempty array.'];
  const errors = [], indices = new Set();
  for (const [i, record] of spec.bulkImports.entries()) {
    const prefix = `bulkImports[${i}]`;
    if (!record || typeof record !== 'object' || !Number.isInteger(record.optionIndex) || record.optionIndex < 0 || !spec.options?.[record.optionIndex] || indices.has(record.optionIndex)) { errors.push(`${prefix}: use one import per existing original optionIndex.`); continue; }
    indices.add(record.optionIndex);
    try {
      const result = importInventory(record.file, record);
      if (record.sha256 !== result.bulkImport.sha256) errors.push(`${prefix}: source file changed since import; reimport and obtain a new readback approval.`);
      if (!result.ok) errors.push(...result.errors.map(e => `${prefix}: ${e}`));
      const actual = spec.options[record.optionIndex].components.filter(c => c.vmName != null);
      const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])])) : value;
      if (JSON.stringify(stable(actual)) !== JSON.stringify(stable(result.components))) errors.push(`${prefix}: named components do not match the file and import decisions. Reimport; do not alter or drop VM rows.`);
      for (const text of result.assumptions) if (!(spec.assumptions || []).includes(text)) errors.push(`${prefix}: missing import assumption "${text}".`);
    } catch (e) { errors.push(`${prefix}: ${e.message}`); }
  }
  return errors;
}

module.exports = { importInventory, attachInventory, inventoryErrors, profileKey };
