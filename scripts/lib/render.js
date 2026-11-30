'use strict';
// Priced estimate -> self-contained, progressively enhanced HTML.
const fs = require('fs');
const path = require('path');
const { parseUnit } = require('./units');
const TEMPLATE = fs.readFileSync(path.join(__dirname, '../../assets/template.html'), 'utf8');
const STYLE = TEMPLATE.match(/<style>[\s\S]*?<\/style>/)[0];
const FLEET_SCRIPT = fs.readFileSync(path.join(__dirname, '../../assets/fleet.js'), 'utf8');
const REGIONS = require('../../catalog/regions.json');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function money(n, cur) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}
function qtyFmt(n) {
  return Number(n).toLocaleString('en-US', { maximumSignificantDigits: 15 });
}
function longDate(d) { return new Date(d).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }); }
function linkify(s) {
  return esc(s).replace(/(https:\/\/learn\.microsoft\.com\/[^\s)&<]+)/g, '<a href="$1">$1</a>');
}

function displayQuantity(o, line) {
  const comp = (o.components || [])[line.componentIndex] || (o.components || []).find(c => c.lines.includes(line));
  if (comp) {
    const type = comp.spec.type;
    const count = comp.facts && comp.facts.count;
    if (['vm', 'public-ip', 'app-service'].includes(type) && ['hours', 'instance-hours'].includes(line.unit) && count > 0) {
      const resource = type === 'vm' ? (line.service === 'VM Licenses' ? 'VM licenses' : 'VMs') : type === 'public-ip' ? 'IP addresses' : 'instances';
      return { qty: count, unit: `${resource} x ${qtyFmt(line.qty / count)} hrs` };
    }
    if (type === 'meter' && comp.spec.hours > 0 && comp.spec.quantity > 0 && parseUnit(line.meter ? line.meter.unitOfMeasure : line.unit).kind === 'hour') {
      return { qty: comp.spec.quantity, unit: `instances x ${qtyFmt(comp.spec.hours)} hrs` };
    }
  }
  // Usage meters retain their actual quantities, never inferred resource counts.
  return { qty: line.qty, unit: line.unit };
}

function table(headers, rows, caption) {
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(caption || 'Monthly cost comparison')}"><table${caption ? ' class="itemization"' : ''}>${caption ? `<caption>${esc(caption)}</caption>` : ''}<thead><tr>${headers.map((h, i) => `<th scope="col"${i >= headers.length - 2 ? ' class="n"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('\n')}</tbody></table></div>`;
}

function itemization(o, est) {
  const rows = [];
  for (const g of o.groups) {
    rows.push(`<tr class="grp"><th colspan="5" scope="rowgroup">${esc(g.name)}</th></tr>`);
    for (const l of g.lines) {
      const d = displayQuantity(o, l);
      rows.push(`<tr><td><strong>${esc(l.service)}</strong><br>${esc(l.desc)}</td><td class="c">${qtyFmt(d.qty)}</td><td>${esc(d.unit)}</td><td class="n">${money(l.list, est.currency)}</td><td class="n">${money(l.your, est.currency)}</td></tr>`);
    }
    if (o.groups.length > 1) rows.push(`<tr class="sub"><td colspan="3">${esc(g.name)} subtotal</td><td class="n">${money(g.list, est.currency)}</td><td class="n">${money(g.your, est.currency)}</td></tr>`);
  }
  rows.push(`<tr class="tot"><td colspan="3">Monthly total</td><td class="n">${money(o.totalList, est.currency)}</td><td class="n">${money(o.totalYour, est.currency)}</td></tr>`);
  return table(['Service / description', 'Qty', 'Unit', 'List / month', 'Your price / month'], rows, o.purchasing || o.name);
}

function vmBreakdown(o, est, id) {
  if (!o.vmCosts?.length) return '';
  const cents = n => Math.round(n * 100);
  const rows = o.vmCosts.map(vm => {
    const comp = o.components.find(c => c.spec.type === 'vm' && c.spec.vmName === vm.vmName)?.spec || {};
    const region = vm.region || comp.region || est.region.code;
    const lines = o.lines.filter(l => l.vmName === vm.vmName);
    const details = lines.map(l => {
      const d = displayQuantity(o, l);
      return `<tr><td><strong>${esc(l.service)}</strong><br>${esc(l.desc)}</td><td>${qtyFmt(d.qty)} ${esc(d.unit)}</td><td class="n">${money(l.list, est.currency)}</td><td class="n">${money(l.your, est.currency)}</td></tr>`;
    });
    const detail = `<details><summary>Compute, licenses and disks</summary>${table(['Service / description', 'Quantity', 'List / month', 'Your price / month'], details, `${vm.vmName} - cost details`)}</details>`;
    return `<tbody class="vm-entry" data-name="${esc(vm.vmName)}" data-region="${esc(region)}" data-search="${esc([vm.vmName, region, REGIONS[region], comp.sku, comp.os].join(' ').toLowerCase())}" data-list="${cents(vm.monthlyList)}" data-your="${cents(vm.monthlyYourPrice)}"><tr><td class="interactive"><input type="checkbox" class="vm-select" aria-label="Select ${esc(vm.vmName)}"></td><td><strong>${esc(vm.vmName)}</strong>${detail}</td><td>${esc(REGIONS[region] || region)}</td><td>${esc(comp.sku || '')}<br><span class="muted">${esc(comp.os || '')}</span></td><td class="n">${money(vm.monthlyList, est.currency)}</td><td class="n">${money(vm.monthlyYourPrice, est.currency)}</td></tr></tbody>`;
  });
  const sharedLines = o.lines.filter(l => !l.vmName);
  const regions = [...new Set([...o.vmCosts.map(vm => vm.region || est.region.code), ...sharedLines.map(l => l.region || est.region.code)])].sort();
  const rollups = regions.map(region => {
    const vms = o.vmCosts.filter(vm => (vm.region || est.region.code) === region);
    const shared = sharedLines.filter(l => (l.region || est.region.code) === region);
    const sum = (items, field) => items.reduce((total, item) => total + cents(item[field]), 0);
    const list = sum(vms, 'monthlyList'), your = sum(vms, 'monthlyYourPrice');
    const sharedList = sum(shared, 'list'), sharedYour = sum(shared, 'your');
    return `<tr class="region-rollup" data-region="${esc(region)}" data-shared-list="${sharedList}" data-shared-your="${sharedYour}"><td>${esc(REGIONS[region] || region)}</td><td class="region-count">${vms.length}</td><td class="n region-vms">${money(your / 100, est.currency)}</td><td class="n region-shared">${money(sharedYour / 100, est.currency)}</td><td class="n region-list">${money((list + sharedList) / 100, est.currency)}</td><td class="n region-total">${money((your + sharedYour) / 100, est.currency)}</td></tr>`;
  });
  const sharedDetail = sharedLines.length ? `<details class="shared-detail"><summary>Shared resources - not allocated to individual VMs</summary>${itemization({ ...o, groups: [{ name: 'Shared resources', lines: sharedLines }], totalList: o.sharedCosts.monthlyList, totalYour: o.sharedCosts.monthlyYourPrice, purchasing: 'All shared resources (unfiltered)' }, est)}</details>` : '';
  return `<div class="fleet" data-currency="${esc(est.currency)}">
<h3>Cost per VM</h3><p>Explore this fleet by VM name, destination region or a selected subset. Expand a VM for its compute, licensing and disk charges.</p>
<div class="fleet-controls interactive">
<label for="${id}-search">Find VMs<input id="${id}-search" class="fleet-search" type="search" placeholder="VM name, size, OS; paste comma-separated names"></label>
<label for="${id}-region">Destination region<select id="${id}-region" class="fleet-region"><option value="">All regions</option>${regions.map(r => `<option value="${esc(r)}">${esc(REGIONS[r] || r)}</option>`).join('')}</select></label>
<label for="${id}-sort">Sort<select id="${id}-sort" class="fleet-sort"><option value="name">VM name A-Z</option><option value="region">Region, then name</option><option value="cost-desc">Your cost: high to low</option><option value="cost-asc">Your cost: low to high</option></select></label>
<div class="fleet-actions"><button type="button" class="select-matches">Select matching VMs</button><button type="button" class="clear-selection">Clear selection</button><label><input type="checkbox" class="selected-only"> Selected only</label><button type="button" class="reset-fleet">Reset all filters</button></div>
</div>
<div class="scope-cards" aria-live="polite">
<div><span class="scope-count">${o.vmCosts.length} matching VMs</span><strong class="scope-your">${money(o.vmCosts.reduce((n, vm) => n + cents(vm.monthlyYourPrice), 0) / 100, est.currency)}</strong><small class="scope-list">List ${money(o.vmCosts.reduce((n, vm) => n + cents(vm.monthlyList), 0) / 100, est.currency)} / month</small></div>
<div><span>Shared resources in region filter</span><strong class="scope-shared">${money(o.sharedCosts?.monthlyYourPrice || 0, est.currency)}</strong><small>Never included in a per-VM price</small></div>
<div class="interactive"><span>Selected VMs (all pages)</span><strong class="selection-your">${money(0, est.currency)}</strong><small class="selection-count">0 selected</small></div></div>
<details class="regional-summary"><summary>Regional cost breakdown (${regions.length} destination region${regions.length === 1 ? '' : 's'})</summary><p class="muted">VM columns follow the name, region and selection filters across all pages. Shared costs follow only the region filter; they are not allocated to a VM. Regional totals include those shared costs.</p>
${table(['Destination region', 'VMs', 'VMs / month', 'Shared / month', 'List total / month', 'Your total / month'], rollups, 'Regional monthly costs')}</details>
<div class="fleet-status" role="status">${o.vmCosts.length} VMs. All prices are monthly.</div>
<div class="table-wrap" tabindex="0" role="region" aria-label="Cost per VM"><table class="vm-table"><caption>Cost per VM - ${esc(o.purchasing || o.name)}</caption><thead><tr><th class="interactive" scope="col">Select</th><th scope="col">VM name / cost details</th><th scope="col">Destination region</th><th scope="col">Azure size / OS</th><th class="n" scope="col">List / month</th><th class="n" scope="col">Your price / month</th></tr></thead>${rows.join('\n')}</table></div>
<p class="no-matches" hidden>No VMs match these filters. Change the search or reset all filters.</p>
<div class="fleet-pagination interactive"><button type="button" class="previous-page">Previous</button><span class="page-status"></span><button type="button" class="next-page">Next</button><label>VMs per page <select class="page-size"><option value="25">25</option><option value="50">50</option><option value="100">100</option><option value="0">All</option></select></label></div>
<p class="note">Fleet monthly total (unfiltered): <strong>${money(o.totalYour, est.currency)}</strong>; list ${money(o.totalList, est.currency)}. Per-VM totals include compute, applicable licenses and attached disks. Printing includes every matching VM, not only the current page; regional costs and inventory decisions print automatically. Expand VM cost details before printing to include them.</p>
${sharedDetail}</div>`;
}

function advisory(a) {
  // Advisory bodies are trusted engine-authored markup, not customer input.
  const src = a.source;
  const cite = src ? `<span class="src">Source: <a href="${esc(src.url)}">${esc([src.framework, src.code, src.title].filter(Boolean).join(' - '))}</a>${(src.more || []).map(m => `; <a href="${esc(m.url)}">${esc(m.title)}</a>`).join('')}</span>` : '';
  return `<div class="box${a.level === 'warn' ? ' warn' : ''}"><b>${esc(a.title)}${a.option ? ` - ${esc(a.option)}` : ''}</b>${String(a.body ?? '')}${cite}</div>`;
}

// No customer-controlled text is embedded in this script.
const NAVIGATION = `<script>
(function () {
  var tabs = Array.from(document.querySelectorAll('.tab'));
  var panes = Array.from(document.querySelectorAll('.pane'));
  var nav = document.querySelector('.tabs');
  nav.setAttribute('role', 'tablist');
  tabs.forEach(function (tab) {
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'p-' + tab.dataset.tab);
    tab.addEventListener('click', function (event) {
      event.preventDefault();
      show(tab.dataset.tab, true);
    });
    tab.addEventListener('keydown', function (event) {
      var index = tabs.indexOf(tab), next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next != null) {
        event.preventDefault();
        tabs[next].focus();
        show(tabs[next].dataset.tab, true);
      }
    });
  });
  panes.forEach(function (pane) { pane.setAttribute('role', 'tabpanel'); });
  function show(id, update) {
    if (!tabs.some(function (tab) { return tab.dataset.tab === id; })) id = 'summary';
    tabs.forEach(function (tab) {
      var on = tab.dataset.tab === id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    panes.forEach(function (pane) { pane.classList.toggle('on', pane.id === 'p-' + id); });
    document.getElementById('view').scrollTop = 0;
    if (update && location.hash !== '#p-' + id) history.pushState(null, '', '#p-' + id);
  }
  function fromHash() { show(location.hash.slice(1).replace(/^p-/, '')); }
  window.addEventListener('hashchange', fromHash);
  window.addEventListener('popstate', fromHash);
  fromHash();
  document.documentElement.classList.add('js');
})();
</script>`;

function render(est, advisories = []) {
  const cur = est.currency, disc = est.discountPct > 0;
  const synthetic = est.pricingBasis === 'synthetic';
  const priced = est.options.filter(o => !o.errors.length);
  if (!priced.length) throw new Error('No option could be priced: ' + est.options.map(o => o.errors.join('; ')).join(' | '));
  const scenarios = [];
  for (const [i, o] of est.options.entries()) {
    const id = o.scenario ? o.scenario.id : `legacy-${i}`;
    let s = scenarios.find(s => s.id === id);
    if (!s) { s = { id, name: o.scenario ? o.scenario.name : o.name, tab: `estimate-${scenarios.length + 1}`, options: [] }; scenarios.push(s); }
    s.options.push(o);
  }
  const date = longDate(est.capturedAt);
  const failed = est.options.filter(o => o.errors.length);
  const notices = [];
  if (est.verification !== 'verified') notices.push(est.developmentExample
    ? '<div class="box warn"><b>Development example - not a customer-approved estimate</b>Destination regions, discounts and any source corrections are test decisions. No customer approval or migration/license validation is implied. Review Inventory decisions in Assumptions before using these figures.</div>'
    : '<div class="box warn"><b>Inputs not verified</b>The region, discount and requirements could not be checked against what the customer said. Confirm them before relying on these figures.</div>');
  if (!est.engineIntact) notices.push('<div class="box warn"><b>Pricing engine modified</b>The pricing engine does not match the released version. Figures may not be reliable. Re-run with an unmodified copy of the skill.</div>');
  if (est.model && est.model.notice && est.model.status !== 'acceptable') notices.push(`<div class="box warn"><b>${est.model.status === 'not-recommended' ? 'Prepared with a model that is not recommended' : 'Prepared with an untested model'}</b>${esc(est.model.notice)}</div>`);
  if (failed.length) notices.push(`<div class="box warn"><b>Not priced - incomplete estimate</b>${failed.map(o => `${esc(o.name)}: ${esc(o.errors.join('; '))}`).join('<br>')}<br>Partial costs are not shown as complete totals.</div>`);
  const importWarnings = [...new Set((est.bulkImports || []).flatMap(b => b.warnings))];
  if (importWarnings.length) notices.push(`<div class="box warn"><b>Inventory scope warnings</b>${importWarnings.map(esc).join('<br>')}</div>`);
  const importDecisions = (est.bulkImports || []).filter(b => Object.keys(b.defaults.osOverrides || {}).length || Object.keys(b.defaults.diskOverrides || {}).length);
  if (importDecisions.length) notices.push(`<div class="box warn"><b>Inventory decisions affecting price</b>${importDecisions.map(b => `${esc(path.basename(b.file))}: ${Object.keys(b.defaults.osOverrides || {}).length} OS pricing decisions; ${Object.keys(b.defaults.diskOverrides || {}).length} disk-capacity corrections.`).join('<br>')} See individual VM decisions in Assumptions. Unknown guest licenses and migration compatibility are not established by this estimate.</div>`);
  notices.push(...advisories.filter(a => a.level === 'warn').map(advisory));

  const purchasingOptions = [...new Set(est.options.map(o => o.purchasing || o.name))];
  const summaryRows = scenarios.map(s => `<tr><td><a href="#p-${s.tab}">${esc(s.name)}</a></td>${purchasingOptions.map(label => {
    const o = s.options.find(o => (o.purchasing || o.name) === label);
    if (!o) return '<td>Not compared</td>';
    if (o.errors.length) return '<td>Not priced</td>';
    return `<td class="n"><strong>${money(o.totalYour, cur)}</strong>${disc ? `<br><span class="muted">List ${money(o.totalList, cur)}</span>` : ''}</td>`;
  }).join('')}</tr>`);
  const disclaimer = `<p class="note"><strong>${synthetic ? 'Synthetic demonstration - not live Azure prices or a quote.' : 'This is a pricing estimate, not a quote.'}</strong> ${synthetic ? 'Costs use invented fixture rates solely to demonstrate the report interactions.' : `Monthly costs use published Azure rates retrieved on ${esc(date)} in ${esc(cur)}.`} ${disc ? `Your price applies a ${esc(est.discountPct)} percent discount to eligible lines.` : 'No discount has been applied; your price equals list.'} Actual billing varies with usage, availability and rate changes.</p>`;
  const summary = `<h2>Summary</h2>${disclaimer}<p>${disc ? 'Your price per month, with list price underneath.' : 'Monthly list prices; no discount applied.'}</p>${table(['Estimate / phase', ...purchasingOptions], summaryRows)}<p class="muted">Each row is a separate estimate, not an amount to add together. Deployment phases are separate scopes, not ranked alternatives. Purchasing comparisons within a phase keep the same resources; commitments change only eligible VM compute. All costs are monthly, including amortized commitments. "Not compared" means that purchasing variant was not generated for that scope.</p>`;
  const panes = [{ id: 'summary', label: 'Summary', body: summary }];
  for (const s of scenarios) {
    const bodies = s.options.map((o, index) => {
      const id = `${s.tab}-purchase-${index + 1}`;
      if (o.errors.length) return `<div class="purchase-panel" id="${id}" aria-labelledby="tab-${id}"><h3>${esc(o.purchasing || o.name)}</h3><div class="box warn"><b>Not priced</b>${o.errors.map(esc).join('<br>')}</div></div>`;
      const highlights = (o.highlights || []).map(h => `<li>${esc(h.text)}</li>`).join('');
      const drivers = o.groups.map(g => `<tr><td>${esc(g.name)}</td><td class="n">${money(g.list, cur)}</td><td class="n">${money(g.your, cur)}</td></tr>`);
      return `<div class="purchase-panel" id="${id}" aria-labelledby="tab-${id}"><h3>${esc(o.purchasing || o.name)}${o.special ? ' - special case' : ''}</h3>
${o.scenario && o.scenario.phase ? `<p class="muted">Deployment phase: ${esc(o.scenario.phase)}</p>` : ''}
<div class="price">${money(o.totalYour, cur)} <small>per month${disc ? `; list ${money(o.totalList, cur)}` : '; list price'}</small></div>
${o.label ? `<p>${esc(o.label)}</p>` : ''}${o.summary || o.whenToChoose ? `<p>${esc(o.summary || o.whenToChoose)}</p>` : ''}${highlights ? `<ul class="tight">${highlights}</ul>` : ''}
${o.vmCosts?.length ? vmBreakdown(o, est, id) : `${itemization(o, est)}<h3>What drives the cost</h3>${table(['Component', 'List / month', 'Your price / month'], drivers)}`}
${o.notes.length ? `<details class="calculation-notes"><summary>Pricing methodology and meter notes (${o.notes.length})</summary><ul class="tight muted">${o.notes.map(n => `<li>${linkify(n)}</li>`).join('')}</ul></details>` : ''}</div>`;
    });
    const menu = `<nav class="purchase-tabs" aria-label="Purchasing choice for ${esc(s.name)}">${s.options.map((o, index) => {
      const label = o.purchasing || o.name;
      const short = label.replace(' (eligible VMs)', '');
      return `<button type="button" class="purchase-tab" id="tab-${s.tab}-purchase-${index + 1}" aria-controls="${s.tab}-purchase-${index + 1}" aria-label="${esc(label)}">${esc(short)}</button>`;
    }).join('')}</nav>`;
    panes.push({ id: s.tab, label: s.name, body: `<div class="scenario"><h2>${esc(s.name)}</h2>${menu}<p class="muted">Purchasing choices are alternatives, not costs to add together. Filters and VM selections stay in place when switching choices. All amounts are monthly.</p>${bodies.join('\n')}</div>` });
  }

  const hours = [...new Set(priced.flatMap(o => o.components.filter(c => c.facts && c.facts.hours != null).map(c => c.facts.hours)))];
  const said = est.customerSaid || {};
  const assumptions = [
    ...[['Region', said.region], ['Discount', said.discount], ['Requirements', said.requirements]].filter(([, v]) => v).map(([k, v]) => `${k}, in your words: "${v}".`),
    hours.length ? `Compute runtime per month: ${hours.join(', ')} hours as specified. Storage bills for the full month; commitments can bill continuously even when runtime is shorter.` : 'Monthly quantities as stated in each line.',
    `${synthetic ? 'Synthetic fixture rates, not live Azure prices' : `Rates retrieved live from the Azure Retail Prices API on ${date} in ${cur}`}. Each line is rounded to cents; totals sum the rounded lines. Exact meter quantities, rate units and unit prices are retained in the companion .estimate.json audit file.`,
    ...(est.assumptions || []).filter(a => !(est.bulkImports || []).some(b => b.importAssumptions?.includes(a) || b.assumptions?.includes(a))),
    ...((est.excluded || []).length ? [`Not included: ${est.excluded.join(', ')}.`] : []),
    ...(est.declined || []).map(d => `${est.verification === 'verified' ? 'You chose to keep this as priced despite our advice' : 'Decision recorded (not verified)'} (${d.id}): "${d.customerSaid}".`)
  ];
  const discounts = [...new Set(priced.flatMap(o => o.lines.map(l => `${l.service}: ${l.discountPct || 0}% off list.`)))];
  const assumptionBody = `<h2>Assumptions &amp; guidance</h2><h3>Discount rules applied</h3><p>${disc ? `Requested discount: ${esc(est.discountPct)} percent.${est.discountExcludes.length ? ` Exclusions: ${esc(est.discountExcludes.join(', '))}.` : ''}` : 'No discount requested.'}</p><ul class="tight">${discounts.map(d => `<li>${esc(d)}</li>`).join('')}</ul>
${(est.sources || []).some(s => s.kind === 'customer') ? `<h3>Customer-supplied facts</h3><ul class="tight">${est.sources.filter(s => s.kind === 'customer').map(s => `<li>${esc(s.field)}: ${esc(s.value)} — "${esc(s.customerSaid)}"</li>`).join('')}</ul>` : ''}
${(est.sources || []).some(s => s.kind === 'assumption') ? `<h3>Field-level assumptions</h3><ul class="tight">${est.sources.filter(s => s.kind === 'assumption').map(s => `<li>${esc(s.field)}: ${esc(s.value)} — ${esc(s.reason)}</li>`).join('')}</ul>` : ''}
<h3>Scope and assumptions</h3><ul class="tight">${assumptions.map(a => `<li>${linkify(a)}</li>`).join('')}</ul>
${(est.bulkImports || []).map(b => {
    const exceptions = b.vms.filter(vm => b.defaults.osOverrides?.[vm.vmName] || b.defaults.diskOverrides?.[vm.vmName] || b.defaults.osDiskIndexes?.[vm.vmName] || b.defaults.regionOverrides?.[vm.vmName]);
    const decisions = b.assumptions || b.importAssumptions || [];
    return `<h3>Inventory decisions - ${esc(path.basename(b.file))}</h3><p>${b.vms.length} VMs included; ${b.omitted.length} rows explicitly excluded. ${exceptions.length} VMs have individual OS, disk or destination decisions. This is capacity-based pricing, not a migration or license-entitlement assessment.</p>
<ul class="tight">${decisions.filter(a => /^(Imported VM runtime|Workbook GB|Destination |\d+ VM\(s\) without|Imported disk )/.test(a)).map(a => `<li>${esc(a)}</li>`).join('')}</ul>
${exceptions.length ? `<details class="inventory-decisions"><summary>Review individual VM decisions (${exceptions.length} VMs)</summary>${table(['VM name', 'Decision used for pricing'], exceptions.map(vm => {
      const d = b.defaults, notes = [];
      if (d.osOverrides?.[vm.vmName]) notes.push(`OS pricing: ${d.osOverrides[vm.vmName]}; source label: ${vm.sourceOS || 'missing'}. Guest compatibility and entitlements require separate validation.`);
      if (d.diskOverrides?.[vm.vmName]) notes.push(`Disk capacities: ${d.diskOverrides[vm.vmName].sizesGiB.join(', ')} GiB. ${d.diskOverrides[vm.vmName].reason}`);
      if (d.osDiskIndexes?.[vm.vmName]) notes.push(`OS disk: source disk ${d.osDiskIndexes[vm.vmName]}.`);
      if (d.regionOverrides?.[vm.vmName]) notes.push(`Destination: ${REGIONS[vm.region] || vm.region}.`);
      return `<tr><td>${esc(vm.vmName)}</td><td>${notes.map(esc).join('<br>')}</td></tr>`;
    }), 'Individual inventory decisions')}</details>` : ''}
<details class="inventory-provenance"><summary>Source provenance and complete import assumptions</summary><p>${esc(b.file)}; sheet ${esc(b.sheet)}; header row ${b.headerRow}; SHA-256 ${esc(b.sha256)}.</p><ul class="tight">${decisions.map(a => `<li>${linkify(a)}</li>`).join('')}</ul><p>Source values, mappings, exclusions and full pricing decisions are retained in the companion audit file.</p></details>`;
  }).join('')}
${est.nextSteps.length ? `<h3>Next steps</h3><ol class="next">${est.nextSteps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
${advisories.length ? `<h3>Microsoft-sourced guidance</h3>${advisories.map(advisory).join('\n')}` : ''}`;
  panes.push({ id: 'assumptions', label: 'Assumptions', body: assumptionBody });
  const regionLabel = est.regions?.length ? est.regions.map(r => r.name).join(', ') : est.region.name;
  const footer = `<footer class="foot"><p>Generated by a deterministic pricing engine. Destination regions: ${esc(regionLabel)}; default/shared region <code>${esc(est.region.code)}</code>, currency ${esc(cur)}; ${synthetic ? 'synthetic fixture rates, not live Azure prices' : `rates retrieved ${esc(date)}`}. Meter selection, unit conversions, tiers, discounts and totals are computed, not written by hand.</p>
<p>Customer answers: <strong>${est.verification === 'verified' ? 'verified against the conversation' : 'NOT VERIFIED'}</strong> &middot; Engine <code>${esc(est.fingerprint || '')}</code> ${est.engineIntact ? '(sealed)' : '<strong>MODIFIED</strong>'}${est.model && est.model.model ? ` &middot; AI model <code>${esc(est.model.model)}</code> (${esc(est.model.status)})` : ''}</p></footer>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Azure Pricing Estimate - ${esc(est.title)} - ${esc(regionLabel)}</title>
${STYLE}</head><body>
<header class="top"><h1>${esc(est.title)}</h1><div class="meta">${est.customer ? `<div>Prepared for <span>${esc(est.customer)}</span></div>` : ''}<div>Destination regions <span>${esc(regionLabel)}</span></div><div>Currency <span>${esc(cur)}</span></div><div>Prepared <span>${esc(date)}</span></div></div>
<nav class="tabs" aria-label="Estimate sections">${panes.map(p => `<a class="tab" id="tab-${p.id}" href="#p-${p.id}" data-tab="${p.id}">${esc(p.label)}</a>`).join('')}</nav></header>
<main id="view"><div class="notices" aria-label="Important notices">${notices.join('\n')}<noscript><p class="note">Interactive filters require JavaScript. All purchasing choices and VMs are shown below. Before printing, expand regional costs, individual inventory decisions, provenance and any required VM details.</p></noscript></div>
${panes.map(p => `<section class="pane" id="p-${p.id}" aria-labelledby="tab-${p.id}" tabindex="0">${p.body}</section>`).join('\n')}
${footer}</main>${NAVIGATION}<script>${FLEET_SCRIPT}</script></body></html>
`;
}

module.exports = { render, money };
