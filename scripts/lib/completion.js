'use strict';
const { money } = require('./render');

function completionMessage(result) {
  const assumptions = [...new Set([
    ...(result.facts.assumptions || []),
    ...(result.facts.sources || []).filter(s => s.kind === 'assumption').map(s => `${s.field}: ${s.reason}`)
  ])];
  const warnings = result.advisories.filter(a => a.level === 'warn').map(a =>
    `- ${a.option ? `${a.option}: ` : ''}${a.title}. ${a.body}${a.source ? ` Source: ${a.source}` : ''}`);
  const vmCosts = result.options.flatMap(o => {
    if (!o.vmCosts?.length) return [];
    if (o.vmCosts.length > 10) return [`${o.name} (${o.purchasing}): individual VM costs are in the report's Cost per VM explorer.`];
    return [
      `${o.name} (${o.purchasing}) - individual VM monthly costs:`,
      ...o.vmCosts.map(vm => `- ${vm.vmName}: list ${money(vm.monthlyList, result.currency)}; your price ${money(vm.monthlyYourPrice, result.currency)}.`),
      ...(o.sharedCosts && (o.sharedCosts.monthlyList || o.sharedCosts.monthlyYourPrice) ?
        [`- Shared resources (not allocated to VMs): list ${money(o.sharedCosts.monthlyList, result.currency)}; your price ${money(o.sharedCosts.monthlyYourPrice, result.currency)}.`] : [])
    ];
  });
  return [
    result.summary,
    'This is an estimate, not a quote.',
    ...(warnings.length ? ['Warnings:\n' + warnings.join('\n')] : []),
    ...(result.explainToPerson || []).map(e => `${e.say}\n${e.links.join('\n')}`),
    ...(assumptions.length ? ['Assumptions to check:\n' + assumptions.map(a => `- ${a}`).join('\n')] : []),
    ...(result.facts.importWarnings?.length ? ['Import warnings:\n' + result.facts.importWarnings.map(w => `- ${w}`).join('\n')] : []),
    ...(vmCosts.length ? [vmCosts.join('\n')] : []),
    `HTML report: ${result.file}\nAudit: ${result.audit}`
  ].join('\n\n');
}

module.exports = { completionMessage };
