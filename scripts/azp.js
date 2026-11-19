#!/usr/bin/env node
'use strict';
// azp - deterministic Azure pricing engine for the azure-pricing skill.
const fs = require('fs');
const path = require('path');
const { priceSpec, normalizeRegion } = require('./lib/estimate');
const { advise, rulebook } = require('./lib/advisor');
const { render, money } = require('./lib/render');
const { checkMath, checkHtml, checkLinks, checkCitations } = require('./lib/validate');
const { SCHEMA, CONTEXT, validateSpec, quoteGrounded, modelStatus, verificationStatus } = require('./lib/schema');
const { expandSpec } = require('./lib/expand');
const { lifecycle } = require('./lib/lifecycle');
const { prepare, writeOutputs } = require('./lib/files');

// Fingerprint of the engine code and catalogs, printed in every report so edits are visible.
function engineFingerprint() {
  const crypto = require('crypto');
  const h = crypto.createHash('sha256');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).forEach(e => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(js|json|html)$/.test(e.name)) h.update(e.name + '\0' + fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n'));
  });
  walk(path.join(__dirname)); walk(path.join(__dirname, '..', 'catalog')); walk(path.join(__dirname, '..', 'assets'));
  return h.digest('hex').slice(0, 16);
}
const { vmRates, PricingError } = require('./lib/recipes');
const { query, dedupe, q } = require('./lib/api');
const vmSizes = require('../catalog/vm-sizes.json');
const catalog = require('../catalog/catalog.json');
const aiModels = require('../catalog/ai-models.json').models;

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const v = ['compact', 'handoff', 'no-links', 'local-disk', 'allow-no-premium', 'at-least'].includes(k) ? true : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; o[k] = v; }
    else o._.push(a);
  }
  return o;
}

function processor(sku) {
  const m = sku.match(/^Standard_[A-Z]+\d+(?:-\d+)?([a-z]*)_/);
  const f = m ? m[1] : '';
  if (f.includes('p')) return 'Arm';
  if (f.includes('a')) return 'AMD';
  return 'Intel';
}

function highlights(o) {
  const named = o.components.filter(c => c.spec.type === 'vm' && c.spec.vmName);
  if (named.length) return [{ text: `${named.length} individually named VMs; compute, applicable licenses and attached disks itemized by VM name.` }];
  const vm = o.components.find(c => c.spec.type === 'vm');
  const out = [];
  if (vm && vm.facts.spec) {
    out.push({ text: `${vm.facts.spec.vcpu} vCPU, ${vm.facts.spec.memGiB} GiB memory${vm.facts.count > 1 ? ` (x${vm.facts.count})` : ''}` });
    out.push({ text: `${processor(vm.facts.sku)} processor` });
    if (vm.facts.hours < 730) out.push({ text: `${vm.facts.hours} hours per month` });
  }
  return out;
}

async function cmdVmSuggest(a) {
  const limit = a.limit == null ? 15 : Number(a.limit);
  if (a.limit === true || !Number.isInteger(limit) || limit < 1 || limit > 50) throw new PricingError('--limit must be an integer from 1 to 50.');
  const region = normalizeRegion(a.region).code;
  const vcpu = Number(a.vcpu), mem = Number(a.mem || a.memory);
  if (!vcpu || !mem) throw new PricingError('vm-suggest needs --vcpu and --mem (GiB).');
  const ratio = mem / vcpu;
  let workload = a.workload || 'auto';
  if (workload === 'auto') workload = ratio <= 2.5 ? 'compute' : ratio <= 4.5 ? 'general' : 'memory';
  const fam = { general: /^Standard_D\d+[a-z]*_v[5-7]$/, memory: /^Standard_E\d+[a-z]*_v[5-7]$/, compute: /^Standard_(F\d+[a-z]*_v[6-7]|D\d+l[a-z]*_v[5-7])$/, burstable: /^Standard_B\d+[a-z]*_v2$/ }[workload];
  if (!fam) throw new PricingError('--workload must be general, memory, compute, burstable or auto.');
  const wantLocalDisk = a['local-disk'] === true || a['local-disk'] === 'true';
  const arch = a.arch || 'any';
  const cands = Object.entries(vmSizes).filter(([n, s]) => {
    if (!fam.test(n) || /-/.test(n) || !lifecycle(n).modern) return false;
    const suffix = (n.match(/^Standard_[A-Z]+\d+([a-z]*)_/) || [])[1] || '';
    if (/[cb]/.test(suffix)) return false; // confidential, block-storage-optimized
    if (!wantLocalDisk && suffix.includes('d')) return false;
    if (arch === 'x64' && s.a === 'arm') return false;
    if (arch === 'arm' && s.a !== 'arm') return false;
    if (a.os && a.os !== 'linux' && s.a === 'arm') return false; // Windows/RHEL on Arm: not assumed
    if (!s.p && a['allow-no-premium'] !== true) return false; // default: sizes that support Premium SSD
    return (a['at-least'] ? s.v >= vcpu && s.v <= Math.max(vcpu * 2, vcpu + 1) : s.v === vcpu) && s.m >= mem && (a['at-least'] || s.m <= Math.max(mem * 2, mem + 8));
  });
  const ctx = { region, currency: (a.currency || 'USD').toUpperCase() };
  const res = [];
  for (const [n, s] of cands) {
    const r = await vmRates(n, ctx).catch(() => null);
    if (!r || !r.base) continue;
    const os = a.os || 'linux';
    const rate = os === 'windows' && r.win ? r.win.retailPrice : r.base.retailPrice;
    res.push({ sku: n, vcpu: s.v, memGiB: s.m, processor: processor(n), hourly: rate, monthly730: Math.round(rate * 730 * 100) / 100, premiumDisk: !!s.p, maxDiskIops: s.io });
  }
  res.sort((x, y) => x.hourly - y.hourly);
  const pick = [];
  for (const p of ['AMD', 'Intel', 'Arm']) { const c = res.find(r => r.processor === p); if (c) pick.push(c); }
  const out = { region, workload, requirement: { vcpu, memGiB: mem }, shortlist: pick, totalMatches: res.length, limit, hasMore: res.length > limit, allMatches: res.slice(0, limit),
    explain: pick.map(p => `${p.sku} (${p.processor}, ${p.vcpu} vCPU / ${p.memGiB} GiB): ${money(p.monthly730, ctx.currency)} list per month at 730 hours.` + (p.processor === 'Arm' ? ' Only if the software runs on Arm64 (most Linux open source does; many commercial apps do not).' : p.processor === 'Intel' ? ' Choose if software is certified only on Intel.' : ' Usually the lowest-cost x86 option.')) };
  if (!res.some(r => r.vcpu === vcpu)) {
    out.hint = workload !== (ratio <= 2.5 ? 'compute' : ratio <= 4.5 ? 'general' : 'memory')
      ? 'This workload-family filter has no fit at the requested CPU count. Retry --workload auto with the SAME --vcpu and --mem before increasing capacity; a memory-family size may fit exactly.'
      : 'No priced fit at the requested CPU count in this family. Check compatible families or --local-disk with the same requirements; obtain agreement before changing capacity.';
    out.capacityWarning = 'Larger candidates are minimum-capacity suggestions, not approval to change the requested CPU or memory.';
  }
  return out;
}

async function cmdSearch(a) {
  const parts = [];
  if (a.region) parts.push(`armRegionName eq '${q(normalizeRegion(a.region).code)}'`);
  if (a.service) parts.push(`serviceName eq '${q(a.service)}'`);
  if (a.product) parts.push(`contains(productName, '${q(a.product)}')`);
  if (a.sku) parts.push(`contains(skuName, '${q(a.sku)}')`);
  if (a.meter) parts.push(`contains(meterName, '${q(a.meter)}')`);
  parts.push(`priceType eq 'Consumption'`);
  if (parts.length < 3) throw new PricingError('search needs at least two of --service, --product, --sku, --meter (plus --region).');
  const rs = dedupe(await query(parts.join(' and '), (a.currency || 'USD').toUpperCase()));
  return rs.slice(0, Number(a.limit || 40)).map(r => ({ serviceName: r.serviceName, productName: r.productName, skuName: r.skuName, meterName: r.meterName, unitOfMeasure: r.unitOfMeasure, retailPrice: r.retailPrice, tierMinimumUnits: r.tierMinimumUnits, armRegionName: r.armRegionName }));
}

async function cmdBuild(a) {
  const specPath = a._[1];
  if (!specPath) throw new PricingError('usage: azp build <spec.json> [--out estimate.html] [--no-links]');
  const out = a.out || specPath.replace(/\.json$/i, '') + '.html';
  if (!/\.html$/i.test(out)) throw new PricingError('--out must end in .html.');
  if ([out, out.replace(/\.html$/i, '') + '.estimate.json'].some(file => fs.existsSync(file))) throw new PricingError('Output already exists; run prepare to allocate new spec/report paths.');
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  // Models that failed testing cannot produce an estimate with this skill.
  const mst = modelStatus();
  if (mst.status === 'not-recommended') return { ok: false, stage: 'model', errors: [mst.notice.replace('This estimate is being prepared with', 'This conversation is using') + ' No estimate can be built with this model.'], relay: 'Tell the person exactly this, and stop. Do not try to work around it.' };
  const serr = validateSpec(spec);
  if (serr.length) {
    const recovery = !validateSpec(spec, { confirm: false }).length ? {
      action: 'show-readback-and-wait',
      ...require('./lib/readback').readback(spec),
      instructions: 'No report was created. If the person refused, stop. Otherwise send recovery.message as your entire reply, unchanged, with JSON newline escapes rendered as real line breaks, then wait for a new explicit approval. Do not retry build using an earlier yes, even if the check code is unchanged.'
    } : null;
    return { ok: false, stage: 'spec', errors: serr, ...(recovery ? { recovery } : {}) };
  }
  const est = await priceSpec(expandSpec(spec));
  const importErrors = require('./lib/inventory').inventoryErrors(spec);
  if (importErrors.length) return { ok: false, stage: 'import', errors: importErrors };
  est.verification = verificationStatus();
  est.model = modelStatus();
  est.fingerprint = engineFingerprint();
  try { est.engineIntact = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'MANIFEST.json'), 'utf8')).fingerprint === est.fingerprint; } catch (_) { est.engineIntact = false; }
  est.options.forEach((o, i) => { o.highlights = ((expandSpec(spec).options[i] || {}).highlights || []).map(t => typeof t === 'string' ? { text: t } : t).concat(highlights(o)); });
  const adv = advise(est);
  // Must-act warnings: fix the design, or record the person's decision in their own words.
  const declined = Array.isArray(spec.declined) ? spec.declined : [];
  const open = adv.filter(x => x.mustAct && !declined.some(d => d && d.id === x.id && quoteGrounded(d.customerSaid)));
  if (open.length) return { ok: false, stage: 'advice', errors: open.map(x => `${x.option ? x.option + ': ' : ''}${x.title}. ${x.body.replace(/<[^>]+>/g, '')} Fix the spec (and show a new readback), or explain this to the person and, only if they choose to keep it as is, add {"id": "${x.id}", "customerSaid": "<their words>"} to spec.declined.`) };
  est.declined = declined.filter(d => d && quoteGrounded(d.customerSaid));
  const priceErrors = est.options.flatMap(o => o.errors.map(e => `${o.name}: ${e}`));
  if (priceErrors.length && est.options.every(o => o.errors.length)) return { ok: false, stage: 'price', errors: priceErrors };
  const html = render(est, adv);
  const mathErr = checkMath(est), htmlErr = checkHtml(html);
  const links = a['no-links'] ? { urls: [], errs: [] } : await checkLinks(html);
  const audit = writeOutputs(out, html, { estimate: est, advisories: adv });
  const ok = !mathErr.length && !htmlErr.length && !links.errs.length && !priceErrors.length;
  return {
    ok, nextAction: ok ? 'report-results-and-stop' : 'review-validation-errors', file: path.resolve(out), audit, currency: est.currency, discountPct: est.discountPct,
    facts: { customerSaid: est.customerSaid, sources: est.sources, assumptions: est.assumptions, notIncluded: require('./lib/readback').notIncluded(expandSpec(spec)), nextSteps: est.nextSteps, ...(est.bulkImports ? { importWarnings: [...new Set(est.bulkImports.flatMap(b => b.warnings))] } : {}) },
    options: est.options.map(o => ({ name: o.name, scenario: o.scenario, purchasing: o.purchasing, monthlyList: o.totalList, monthlyYourPrice: o.totalYour, lowest: !!o.lowest, errors: o.errors, ...(o.vmCosts ? { vmCosts: o.vmCosts, sharedCosts: o.sharedCosts } : {}) })),
    summary: est.options.map(o => o.errors.length ? `${o.name}: pricing incomplete: ${o.errors.join('; ')}` :
      `${o.name} (${o.purchasing}) - List: ${money(o.totalList, est.currency)}/month; your price: ${money(o.totalYour, est.currency)}/month.`).join('\n'),
    advisories: adv.map(x => ({ id: x.id, level: x.level, title: x.title, body: x.body.replace(/<[^>]+>/g, ''), option: x.option, source: x.source ? [x.source.framework, x.source.code].filter(Boolean).join(' ') + ': ' + x.source.url : null })),
    validation: { math: mathErr, html: htmlErr, links: links.errs, linksChecked: links.urls.length },
    relay: 'If ok is true, the requested report is complete: do not prepare, rewrite, preflight or confirm another spec to polish wording. Your next action is the final reply, starting with summary copied unchanged: it contains BOTH monthly list and customer totals for every purchasing choice. Then relay every advisory with level "warn" in plain words and its source, key assumptions, and the report and audit paths. Only facts.assumptions and assumption-kind facts.sources are assumptions; known quantities, discounts and exclusions are facts, not guesses. Do not omit the list price just because a discount applies.',
    ...(est.bulkImports ? { bulkRelay: 'Relay facts.importWarnings. For a small fleet include options[].vmCosts by VM name, with monthly list and customer prices. For a large fleet point to the complete Cost per VM tables in the HTML. Never calculate allocations or totals yourself.' } : {}),
    ...(adv.some(x => x.id === 'vm-end-of-life') ? { explainToPerson: adv.filter(x => x.id === 'vm-end-of-life').map(x => ({ say: x.body.replace(/<[^>]+>/g, ''), links: [x.source.url, ...(x.source.more || []).map(m => m.url)] })), explainInstruction: 'Explain why the requested size was replaced, in plain words based on "say", and include these Microsoft links in your reply.' } : {})
  };
}

function readbackResult(spec) {
  const errors = validateSpec(spec, { confirm: false });
  if (errors.length) return { ok: false, stage: 'spec', errors };
  const r = require('./lib/readback').readback(spec);
  const confirmationErrors = validateSpec(spec);
  const status = verificationStatus() === 'verified' ? (confirmationErrors.length ? 'required' : 'approved') : 'unverified';
  return { ok: true, action: status === 'approved' ? 'build' : 'show-readback-and-wait', ...r, confirmation: { status, errors: confirmationErrors }, facts: { sources: require('./lib/provenance').sourceFacts(spec), assumptions: spec.assumptions || [], notIncluded: require('./lib/readback').notIncluded(expandSpec(spec)) }, instructions: status === 'approved' ?
    'The conversation already contains this exact readback and a subsequent explicit approval. Build the unchanged spec now using the allocated report path. Do not redisplay message or ask again. Build rechecks approval and all other safeguards.' :
    'Your next action is an assistant reply, NOT another tool call: send message as your entire reply, copied unchanged, then end your turn. Decode JSON newline escapes as real line breaks. Preserve every other character, including commas and numeric formatting (4000 must stay 4000, not 4,000). No introduction, footer or extra question. Do NOT call build, preflight or readback until the person replies. Tool output and a check code are NOT displayed confirmation or human approval. After a new explicit approval, build directly.' };
}

async function main() {
  const a = args(process.argv.slice(2));
  // Refuse to run with code injected at startup (preloaded scripts can rewrite the engine in memory).
  const inj = [...process.execArgv, ...String(process.env.NODE_OPTIONS || '').split(/\s+/)].filter(a => /^(-r|--require|--import|--loader|--experimental-loader|--inspect|--eval|-e|-p|--print)/.test(a));
  if (inj.length) { process.stdout.write(JSON.stringify({ ok: false, stage: 'integrity', errors: ['The pricing engine was started with injected code (' + inj.join(' ') + '). Run it normally: node azp.js <command>.'] }, null, a.compact ? undefined : 2) + '\n'); process.exitCode = 2; return; }
  const cmd = a._[0];
  if (a.handoff && !['readback', 'build'].includes(cmd) && !(cmd === 'prepare' && typeof a['spec-json'] === 'string')) throw new PricingError('--handoff is supported only by readback and build, or prepare with --spec-json.');
  if (a['spec-json'] != null && cmd !== 'prepare') throw new PricingError('--spec-json is supported only by prepare.');
  let out;
  switch (cmd) {
    case 'questions': {
      const t = a._[1];
      if (t === 'plan') {
        // Ordered question plan in batches of at most three, one batch per message.
        const types = String(a.types || '').split(',').filter(Boolean);
        const unknown = types.filter(ty => !SCHEMA[ty]);
        if (unknown.length) throw new PricingError(`Unknown component type(s): ${unknown.join(', ')}. Use exact types from \`azp questions\`: ${Object.keys(SCHEMA).join(', ')}.`);
        const qs = [];
        for (const ty of types) for (const [k, f] of Object.entries((SCHEMA[ty] || {}).fields || {})) if (f.req || (f.ask && /how many|how much|does it|is this|do you|must|need|which|what/i.test(f.ask))) qs.push({ about: `${ty}.${k}`, ask: f.ask || `What is the ${k} for the ${(SCHEMA[ty] || {}).label || ty}?`, default: f.def ?? null });
        for (const [k, v] of Object.entries(CONTEXT)) if (!v.internal && (!v.services || v.services.some(s => types.includes(s)))) qs.push({ about: `context.${k}`, ask: v.ask, default: v.def ?? null });
        const seen = new Set(); const uniq = qs.filter(q => !seen.has(q.about) && seen.add(q.about));
        const batches = []; for (let i = 0; i < uniq.length; i += 3) batches.push(uniq.slice(i, i + 3));
        out = { rule: 'This response includes the complete component schemas and question plan for the selected types; do not repeat questions/type/context lookups. If the person already supplied the required quantities, region and discount, write the spec next. Otherwise ask ONE missing batch per message, at most three questions. Leave unknown optional context unset. Use defaults as assumptions only with permission. Never ask for SKU names; translate their answers.', components: Object.fromEntries(types.map(ty => [ty, SCHEMA[ty]])), batches };
        break;
      }
      if (t === 'context') {
        const types = new Set((a.types ? String(a.types).split(',') : []));
        out = Object.fromEntries(Object.entries(CONTEXT).filter(([, v]) => !v.internal && (!types.size || !v.services || v.services.some(s => types.has(s)))).map(([k, v]) => [k, { ask: v.ask, default: v.def ?? null }]));
        break;
      }
      out = t ? (SCHEMA[t] || { error: `Unknown type. Known: ${Object.keys(SCHEMA).join(', ')}, context` }) : Object.assign(Object.fromEntries(Object.entries(SCHEMA).map(([k, v]) => [k, v.label])), { context: 'Workload questions: run `questions context --types vm,disk,...` with the types in this estimate' });
      break;
    }
    case 'vm-suggest': out = await cmdVmSuggest(a); break;
    case 'import-vms': {
      if (a.config && a['config-json']) throw new PricingError('Use --config or --config-json, not both.');
      const config = a.config ? JSON.parse(fs.readFileSync(a.config, 'utf8')) : a['config-json'] ? JSON.parse(a['config-json']) : {};
      if (a.sheet) config.sheet = a.sheet;
      if (a['header-row'] != null) config.headerRow = Number(a['header-row']);
      out = require('./lib/inventory').importInventory(a._[1], config);
      if (a['option-index'] != null && !a.into) throw new PricingError('--option-index requires --into <prepared spec.json>.');
      if (a.into && out.ok) {
        if (typeof a.into !== 'string' || !/\.json$/i.test(a.into)) throw new PricingError('--into must name an existing prepared .json spec.');
        const target = path.resolve(a.into);
        const spec = JSON.parse(fs.readFileSync(target, 'utf8'));
        const optionIndex = a['option-index'] == null ? 0 : Number(a['option-index']);
        const attached = require('./lib/inventory').attachInventory(spec, out, optionIndex);
        fs.writeFileSync(target, JSON.stringify(attached, null, 2) + '\n');
        const remainingOptions = attached.options.flatMap((o, index) => o.components.length ? [] : [{ optionIndex: index, name: o.name || `Option ${index + 1}` }]);
        out = { ok: true, stage: 'import', spec: target, optionIndex, optionName: attached.options[optionIndex].name, remainingOptions, nextAction: remainingOptions.length ? 'attach-remaining-options' : 'readback',
          vmCount: out.vms.length, diskCount: out.components.filter(c => c.type === 'disk').length, profiles: out.profiles, omitted: out.omitted, warnings: out.warnings, assumptions: out.assumptions,
          instructions: 'Every named VM/disk, import assumption and exact source manifest for this option is now attached. Keep all requested fleet alternatives in this SAME spec; do not rewrite it or prepare separate files. ' +
            (remainingOptions.length ? 'Attach the remaining empty options sequentially with --into this spec and their --option-index values before readback. ' : 'All options contain resources. Run readback --handoff; it includes full preflight validation. ') +
            'Never run an attachment and preflight/readback concurrently. Preserve top-level compare.commitments when requested. Show the complete readback.message verbatim and wait for approval before build. Changing import decisions requires reattachment and fresh readback approval.' };
      }
      break;
    }
    case 'fingerprint': out = { fingerprint: engineFingerprint() }; break;
    case 'models': out = Object.entries(aiModels).map(([k, v]) => ({ model: k, class: v.class, legacy: !!v.legacy })); break;
    case 'regions': out = require('../catalog/regions.json'); break;
    case 'search': out = await cmdSearch(a); break;
    case 'prepare': {
      if (a['spec-json'] != null && typeof a['spec-json'] !== 'string') throw new PricingError('--spec-json requires a JSON-encoded spec object.');
      const spec = a['spec-json'] == null ? {} : JSON.parse(a['spec-json']);
      if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw new PricingError('--spec-json must contain a spec object.');
      const handoff = a.handoff ? readbackResult(spec) : null;
      if (handoff && !handoff.ok) { out = handoff; break; }
      out = { ...prepare(a.name, a.dir || '.', spec), ...(handoff || {}) };
      break;
    }
    case 'answers': {
      const { conversationAnswers } = require('./lib/schema');
      out = conversationAnswers();
      break;
    }
    case 'preflight': {
      const spec = JSON.parse(fs.readFileSync(a._[1], 'utf8'));
      const errors = validateSpec(spec, { confirm: false });
      out = { ok: !errors.length, stage: 'spec', errors, verification: verificationStatus(), instructions: 'No pricing was fetched and confirmation was not required. If ok, run readback --handoff and show its message unchanged before asking for confirmation.' };
      break;
    }
    case 'validate-spec': out = validateSpec(JSON.parse(fs.readFileSync(a._[1], 'utf8'))); break;
    case 'price': { const spec = expandSpec(JSON.parse(fs.readFileSync(a._[1], 'utf8'))); const e = await priceSpec(spec); out = { options: e.options.map(o => ({ name: o.name, list: o.totalList, your: o.totalYour, errors: o.errors, lines: o.lines.map(l => [l.desc, l.list, l.your]) })), advisories: advise(e).map(x => x.id) }; break; }
    case 'build': out = await cmdBuild(a); break;
    case 'readback': {
      const spec = JSON.parse(fs.readFileSync(a._[1], 'utf8'));
      out = readbackResult(spec);
      break;
    }
    case 'rules': out = rulebook(); break;
    case 'check-citations': { const rb = rulebook(); const c = await checkCitations(rb.rules); out = { ok: !c.failed.length && !rb.rejected.length && !rb.unwired.length, rules: rb.rules.length, rejected: rb.rejected, unwired: rb.unwired, failed: c.failed, checked: c.checked }; break; }
    default:
      out = { usage: [
        'azp questions [type]            what to ask for each component type, with defaults',
        'azp vm-suggest --vcpu N --mem GiB --region R [--workload auto|general|memory|compute|burstable] [--os linux|windows] [--arch any|x64|arm] [--local-disk]',
        'azp models                      AI models with verified meters',
        'azp import-vms inventory.xlsx [--sheet Name] [--header-row N] [--config decisions.json] [--into prepared-spec.json --option-index 0]   local inventory analysis/attachment; no pricing',
        'azp search --region R --service S [--product P] [--sku K] [--meter M]   find meters for the "meter" component',
        'azp validate-spec spec.json',
        'azp prepare --name YYYY-MM-DD-workload-pricing-estimate-region [--dir existing-directory] [--spec-json <JSON> --handoff]   allocate/write spec; optional validated readback, never build',
        'azp preflight spec.json         validate scope and grounded answers without pricing or confirmation',
        'azp answers                    verified human event locators and exact values for field-level sources (no questions or defaults)',
        'azp readback spec.json [--handoff]   plain-language check of every quantity; --handoff returns one copy as message, without duplicate text',
        'azp build spec.json --out estimate.html [--handoff]   price + advise + render + validate; --handoff also avoids duplicate recovery text',
        'azp rules                       every advisory rule with its Microsoft source',
        'azp check-citations             verify each rule cites a live Microsoft page containing its quote',
        'All commands accept --compact (one-line JSON, no fields omitted). vm-suggest accepts --limit 1..50 (allMatches only; shortlist, warnings and errors remain complete).' ] };
  }
  if (a.handoff) {
    const handoff = ['readback', 'prepare'].includes(cmd) ? out : out.recovery;
    if (handoff?.message) delete handoff.text;
    if (cmd === 'build' && out.ok) {
      out.message = require('./lib/completion').completionMessage(out);
      out.relay = 'The approved estimate is complete. Send message as your final reply now, unchanged. It already includes all totals, warnings and sources, assumptions, individual VM costs or the fleet explorer location, and report/audit paths. Do not recalculate, rewrite, call another tool or restart preparation.';
    }
  }
  // Tell the person up front if the model running this session is not one the skill was proven on.
  const ms = modelStatus();
  if (ms.notice && out && typeof out === 'object' && !Array.isArray(out)) out = Object.assign({ modelNotice: ms.notice, relayModelNotice: 'Tell the person this notice in plain words before continuing (once per conversation).' }, out);
  process.stdout.write(JSON.stringify(out, null, a.compact ? undefined : 2) + '\n');
  if (out && out.ok === false) process.exitCode = 2;
}

main().catch(e => {
  process.stdout.write(JSON.stringify({ ok: false, error: e.message, candidates: e.candidates || undefined }, null, process.argv.includes('--compact') ? undefined : 2) + '\n');
  process.exitCode = 1;
});
