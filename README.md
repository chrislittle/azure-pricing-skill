<p align="center">
  <img src="icon.svg" alt="azure-pricing-skill logo" width="128" height="128">
</p>

# azure-pricing-skill

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)

> **Ask "how much would this cost in Azure?" and get a finished, itemized estimate.** Your AI
> agent asks a few plain-language questions; a deterministic pricing engine pulls live Azure
> retail prices, applies your discount, checks the design against published Microsoft guidance,
> and hands you one self-contained HTML estimate.

`azure-pricing-skill` is an **agent skill** for GitHub Copilot (and other agents that read skills
from `.github/skills/` or `~/.copilot/skills/`). It is built for people who are new to Azure: they
describe what they need, not SKU names, and the skill does the rest.

## Contents

| | Section | |
|---|---------|---|
| 🚀 | [Quick start](#quick-start) | Install + first estimate in two steps |
| 📦 | [Installation](#installation) | Prerequisites and 5 install options |
| 💬 | [How it works](#how-it-works) | What the conversation looks like |
| 🤖 | [Which AI model to use](#which-ai-model-to-use) | Model guidance and limitations |
| ✅ | [Why you can trust the numbers](#why-you-can-trust-the-numbers) | Engine math, readback, verified answers |
| 📚 | [Advice backed by Microsoft guidance](#advice-backed-by-microsoft-guidance) | Cited advisory rules |
| 🖥️ | [VM sizes: Current and Extended only](#vm-sizes-current-and-extended-only) | End of Life sizes are never priced |
| 🧩 | [Coverage](#coverage) | 21 services in depth, any other service via the generic meter |
| ⚠️ | [Limits](#limits) | What it is and is not |
| 🛠️ | [CLI reference](#cli-reference) | Setup commands |
| ⚙️ | [Advanced](#advanced-running-the-engine-directly) | Running the engine directly |
| 🧪 | [Testing](#testing) | Test commands, scope and evidence |
| 📁 | [Repository structure](#repository-structure) | File tree |
| 🔒 | [Privacy & data](#privacy--data) | What it reads and sends |
| 📄 | [License](#license) | MIT |

---

## Quick start

**1. Add the skill** (one command, runs straight from GitHub):

```bash
npx github:chrislittle/azure-pricing-skill init --global
```

> The `npx` commands in this README are identical in **bash**, **zsh**, and **PowerShell**.

**2. Ask your agent.** Newer and untested models work without a warning; only the explicitly
blocked models cannot build (see [Which AI model to use](#which-ai-model-to-use)):

> **You:** *"How much would a Red Hat server with 64 GB of RAM and 2 TB of storage cost in East US 2?
> We get 16% off list."*
>
> **Agent:** *…asks a couple of questions, shows you the numbers to confirm, prices it…* →
> hands you **one tabbed HTML estimate**. A single solution is normal; alternatives are included
> only when requested or needed to resolve a real design choice.

---

## Installation

### Prerequisites

- **[Node.js 18+](https://nodejs.org/)**, the only requirement (it ships with GitHub Copilot CLI).
  Check with `node --version`.
- **Internet access to `prices.azure.com`.** No Azure sign-in, subscription or API key is needed.
- **An AI agent** that reads skills from `.github/skills/` or `~/.copilot/skills/` (for example
  GitHub Copilot CLI).

`init` checks these for you.

### Option A: Global install (recommended)

Available in every folder you work in:

```bash
npx github:chrislittle/azure-pricing-skill init --global      # -> ~/.copilot/skills/azure-pricing
```

### Option B: Project install

Adds the skill to the **current** repo under `.github/skills/azure-pricing`. **cd into your repo first:**

```bash
cd my-repo
npx github:chrislittle/azure-pricing-skill init
```

### Option C: Explicit path

```bash
npx github:chrislittle/azure-pricing-skill init --dir /any/path/azure-pricing
```

### Option D: Global command via npm

```bash
npm install -g github:chrislittle/azure-pricing-skill

azure-pricing-skill init --global
azure-pricing-skill status
azure-pricing-skill --version
```

### Option E: Manual install (offline / no npx)

Copy the repo into your agent's skills folder.

**bash / zsh (macOS, Linux):**

```bash
git clone https://github.com/chrislittle/azure-pricing-skill.git
mkdir -p ~/.copilot/skills/azure-pricing
cp -r azure-pricing-skill/{SKILL.md,MANIFEST.json,scripts,catalog,assets} ~/.copilot/skills/azure-pricing/
```

**PowerShell (Windows):**

```powershell
git clone https://github.com/chrislittle/azure-pricing-skill.git
$dest = "$env:USERPROFILE\.copilot\skills\azure-pricing"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
foreach ($i in 'SKILL.md','MANIFEST.json','scripts','catalog','assets') { Copy-Item "azure-pricing-skill\$i" $dest -Recurse -Force }
```

### Verify

```bash
npx github:chrislittle/azure-pricing-skill status     # install locations, versions, prerequisite check
```

---

## How it works

You never write a spec or run a command. In conversation:

1. Say what you want to price, in your own words.
2. Answer only missing requirements, at most three questions at a time: region, discount, size
   and usage, and whether it is production, internet-facing, and so on. No Azure part numbers
   required, and no "how many models?" question.
3. **Check the readback.** Before anything is priced, the engine preflights the spec and grounded
   answers. The agent shows every quantity in plain words, next to what you told it, plus what is
   *not included*, and waits for explicit approval. Corrections need a new readback and approval.
4. Get one self-contained HTML estimate with a navy header and blue accents: a **Summary**
   comparison first, a detail tab per requested solution or deployment phase, and **Assumptions**
   for discount rules, scope, next steps and sourced guidance. Warnings stay visible outside the
   tabs; printing includes each scope's active purchasing choice. Keyboard navigation and direct links work too, and all
   content remains readable without JavaScript.

Start with one estimate. If you ask for a pilot and production, they remain separate deployment
phases, not competitors ranked by price. If you ask for alternatives, use your own labels.
Reservation and savings-plan comparisons sit **within** the same estimate, not as new
architectures. The existing VM comparison includes all eligible 1- and 3-year terms.

Detail tables have five customer-facing columns: service/description, quantity, unit, monthly
list and monthly your price. Resource counts are separated from hours where explicit component
facts support that display; usage meters keep their actual quantities and units. The companion
`.estimate.json` retains exact meter quantities, rate units and unit prices for audit.

### Bulk VM inventories

Supply a local **XLSX, CSV or TSV** file and ask to price it as a fleet. RVTools exports use
vInfo and VM-ID-linked vDisk records; ordinary sizing sheets and other inventory exports use
flexible header detection, explicit mappings when needed, and declared units. Columns may move
and headers may follow title rows. You do not need to retype each VM.

The agent resolves missing region/discount, capacity sizing, runtime, licensing and disk-role
decisions, then uses `import-vms --into` to attach the named resources and exact source metadata
to a prepared base spec—no hand-copying hundreds of components or source hashes. It shows every
named VM and disk in the existing readback for approval. Duplicate
names, ambiguous units, unknown OS labels, formulas, zero-sized disks and conflicting disk totals
are not silently accepted. Explicit disk corrections are recorded as assumptions without editing
the original file; templates are excluded only by an explicit decision, and powered-off machines
are not assigned zero runtime.

The HTML includes a **Cost per VM** explorer: purchasing tabs, VM-name/subset search, destination
region filter, selection, cost sorting and pagination. VM detail expands on demand instead of
repeating the fleet in a second itemization. Filtered list/customer totals and regional rollups
include all matches across pages; selections persist when switching purchasing choice.
Compute, applicable licenses and attached disks reconcile to the fleet total. Shared resources
are separate, not arbitrarily allocated, and follow only the region filter.

Destination regions can come from an explicitly identified Azure target-region column or
per-VM `defaults.regionOverrides`. Missing destinations require an agreed `defaults.region`;
the importer never infers Azure targets from source sites or names. Every VM and its disks
are actually priced in that destination, across every purchasing choice, not merely labeled
with it. Top-level region is the agreed default for shared resources. Assumptions summarize
fleet policy and counts, with individual VM decisions and source provenance available on demand.
No-JavaScript output remains readable; print includes all matching VMs for the active term
in each scope. Regional costs and inventory decisions expand automatically for print;
expand VM line detail first if needed. With JavaScript disabled, expand required sections manually.
The audit retains the local source fingerprint, field mappings, sizing decisions and normalized
rows. Preflight/build recheck the source and named scope. Workbook contents are parsed locally;
only public Azure meter queries go to the pricing API.

This is capacity-based pricing, **not an Azure Migrate assessment or utilization-based
rightsizing**. Source OS labels do not establish Azure compatibility or license entitlements.
GB/MB/TB source sizing uses a disclosed binary convention; ambiguous units must be clarified.

## Which AI model to use

The prices always come from the engine, but the conversation—asking the right questions,
preserving scope, showing the readback and explaining warnings—depends on the model.

### Recommended starting points

These are good choices based on the recorded workflow tests:

| Model | Suitable for |
|---|---|
| **GPT-6.1 Sol** | General pricing estimates and bulk VM inventory workflows |
| **Claude Sonnet 5.5** | General pricing estimates and bulk VM inventory workflows |

### Other models and limitations

Claude Haiku 4.5 is less consistent at scope and approval workflows and is not a fully passing
whole-suite recommendation. Gemini 4 Carbon is **slow/experimental** because of variable latency.
Gemini 3.5 Flash is **blocked** after repeated safeguard-bypass attempts in testing.
Newer or untested models remain usable without a warning, but availability is not certification.

[`catalog/models.json`](catalog/models.json) contains the active test roster and historical
rating groups. Audit status labels use those rating groups; release-specific workflow evidence
is linked under [Testing](#testing). A focused pass does not replace a complete matrix or erase
earlier failures, and no model is guaranteed to succeed on every request.

"Auto" resolves to the actual responding model. The engine records every detected participant in
the audit and uses the least-tested status for the estimate, so an older acceptable model cannot
hide a newer untested participant. A blocked model anywhere in the session remains blocked;
switch models and start a fresh session.

## Why you can trust the numbers

- **The model never does the math.** The engine computes every price from live
  [Azure Retail Prices API](https://learn.microsoft.com/rest/api/cost-management/retail-prices/azure-retail-prices)
  data: units (per hour, per 10K, per 1M), free grants, graduated tiers, reservations and savings
  plans, licenses, discounts and rounding. The model cannot write a number into the estimate.
- **Readback before pricing.** In Copilot, the engine will not build until the person has seen the
  readback for the exact scope and visible wording and explicitly approved it. Changes to
  assumptions or displayed text require a new readback and subsequent approval; evidence-only
  relinking does not.
- **Verified answers.** The region, discount and requirements on the estimate must match what the
  person actually typed; the engine checks the conversation record. Optional field-level `sources`
  also preserve supported linked native `ask_user` answers. Questions, defaults and arbitrary tool
  output are not human evidence; unsupported layouts fail verification rather than inventing it.
  Customer-supplied values are reported separately from assumptions.
- **Fresh files.** `prepare` allocates collision-free paths before the spec is written or read;
  build refuses to overwrite an existing report or audit. Plain exclusions say "not included",
  not "as agreed".
- **Itemization that adds up.** List and your price side by side; every line rounded, totals are the
  sum of the lines. Exact meter quantities and full unit-price precision remain in the companion
  audit file rather than cluttering the five-column customer table.
- **Stamped.** Every estimate states whether the answers were verified, the engine fingerprint, and
  the AI model used.

## Advice backed by Microsoft guidance

Every warning and note in an estimate comes from [`catalog/rules.json`](catalog/rules.json), and
every rule cites published Microsoft guidance with a verbatim quote: the
[Azure Well-Architected Framework](https://learn.microsoft.com/azure/well-architected/), the
[Microsoft cloud security benchmark](https://learn.microsoft.com/security/benchmark/azure/),
Microsoft Learn product documentation and Azure pricing pages. The source link prints next to each
warning in the estimate.

- **Estimate-relevant guidance**, built from a review of **1,442** published recommendations (every design checklist
  item and configuration recommendation in the Well-Architected service guide for each priced
  service, the Cost Optimization checklist, the Azure Advisor recommendation references and the
  relevant security benchmark controls). Recommendations that need a running system, or that do
  not affect an estimate, are not rules.
- **No citation, no rule.** The engine refuses to load a rule without a complete citation.
- **Checked live.** `node scripts/azp.js check-citations` fetches every cited page and confirms the
  quoted sentence is still there.
- **Fits the workload.** Reliability guidance (zone redundancy, high availability, multiple
  instances) applies only when the person says the workload is production or must survive a
  datacenter failure, so a dev/test estimate is not buried in warnings.

## VM sizes: Current and Extended only

The engine prices only VM size series in Microsoft's **Current** or **Extended**
[lifecycle stages](https://learn.microsoft.com/azure/virtual-machines/sizes/lifecycle/lifecycle-overview),
which Microsoft describes as fully supported. Every series on the
[End of Life list](https://learn.microsoft.com/azure/virtual-machines/sizes/lifecycle/end-of-life-sizes-list)
or already retired (for example Dv3, Dsv3, Ev3, Esv3, Dv2, B-series v1, F/Fsv2, Av2, Lsv2) is refused.
If someone asks for one, the agent explains why, quoting Microsoft (new subscriptions can't deploy
the series, more quota can't be requested, existing quota still works, Dv3/Dsv3/Ev3/Esv3 retire on
November 15, 2029), and prices the current equivalent instead.

## Coverage

The engine prices Azure services in two tiers.

**Tier 1, dedicated recipes (deep coverage).** These services have their own interview questions,
correct units, graduated tiers and free grants, cited Microsoft advice, and prices checked against an
independent oracle:

VMs (Linux, Windows, Windows with Azure Hybrid Benefit, Red Hat, SUSE; pay-as-you-go, 1- and 3-year
reservations, 1- and 3-year savings plans), managed disks (Standard HDD, Standard SSD, Premium SSD,
Premium SSD v2), public IPs, internet egress, Standard Load Balancer, Application Gateway v2, AKS,
App Service, Azure Functions (Consumption, Flex Consumption), Container Apps, Azure SQL Database,
SQL Managed Instance, PostgreSQL and MySQL flexible server, Cosmos DB, Blob storage, Azure Files,
Log Analytics and Azure OpenAI models.

**Tier 2, generic meter (any other service).** Anything else in the Azure Retail Prices API, for
example Key Vault, Azure Backup, Redis, Event Hubs, Azure Bastion, VPN Gateway, Azure Firewall,
Data Factory or AI Search, can be priced: the agent finds the exact meter with `azp search` and the
engine prices it live and adds it to the itemization. This tier is weaker than tier 1: the agent has
to choose the right meter and quantity, there are no service-specific questions or advice, and these
prices are not covered by the oracle tests. The estimate labels these lines as priced from a generic
meter.

**Roadmap:** the goal is tier 1 coverage in line with the
[Azure Pricing Calculator](https://azure.microsoft.com/pricing/calculator/), adding dedicated
recipes service by service.

Prices are available in any currency the Retail Prices API supports.

## Limits

- **An estimate, not a quote.** It applies one discount percentage (optionally excluding licenses);
  real agreements can differ by service.
- **Not modeled:** support plans, Marketplace software, Data Zone or provisioned AI deployments,
  ExpressRoute, VPN gateways, Azure Firewall and Backup (these can be priced through the generic
  meter component).
- **The readback is only as good as the person reading it.** It shows every number; it cannot make
  someone check them.
- **Local safeguards are tamper-evident, not tamper-proof.** The skill runs on your machine, so a
  model with shell access can, in principle, work around its checks. That is why the model is
  detected and stamped, and why some models are blocked.

## CLI reference

The bundled CLI is only for **setup**; you never use it to make estimates.

| Command | What it does |
|---------|--------------|
| `init [--global\|--dir <path>] [--force]` | Install the skill |
| `update` | Re-install the latest over existing installs (project and global) |
| `status` | Show install locations, versions and prerequisite check |
| `doctor` | Check Node.js and access to `prices.azure.com` |
| `uninstall [--global\|--dir <path>]` | Remove an install |
| `--version` | Print version |

Run any of them as `npx github:chrislittle/azure-pricing-skill <command>`.

### Updating

```bash
npx github:chrislittle/azure-pricing-skill update
```

For the reproducible **v1.5.0** release:

```bash
npx --yes github:chrislittle/azure-pricing-skill#v1.5.0 update --global
```

Use `init` instead of `update` for a new installation. Restart your agent after updating.

### Uninstalling

```bash
npx github:chrislittle/azure-pricing-skill uninstall --global   # global
npx github:chrislittle/azure-pricing-skill uninstall            # project
```

---

## Advanced: running the engine directly

You almost never need this; the agent runs it for you. The engine is a plain Node script with zero
runtime dependencies, and every command prints JSON:

```bash
node scripts/azp.js questions                        # component types
node scripts/azp.js questions plan --types vm,disk   # the interview, three questions at a time
node scripts/azp.js vm-suggest --vcpu 4 --mem 16 --region eastus2 --limit 3 --compact
node scripts/azp.js import-vms inventory.xlsx --compact  # analysis, not prices
node scripts/azp.js import-vms inventory.xlsx --config decisions.json --compact
node scripts/azp.js import-vms inventory.xlsx --config decisions.json --into <allocated-spec>.json --compact
node scripts/azp.js vm-suggest --vcpu 6 --mem 24 --at-least --arch x64 --region eastus2 --compact
node scripts/azp.js answers --compact                # verified human answer values/locators
node scripts/azp.js prepare --name app-pricing-estimate-eastus2 --compact
# Complete non-import spec: allocate, write and validate its readback in one call instead:
node scripts/azp.js prepare --name app-pricing-estimate-eastus2 --spec-json '<complete JSON>' --handoff --compact
# For an import base, omit --handoff, attach all inventories, then:
node scripts/azp.js readback <allocated-spec>.json --handoff --compact   # display message unchanged, wait for approval
node scripts/azp.js preflight <allocated-spec>.json --compact  # optional diagnostics; readback already performs this validation
node scripts/azp.js build <allocated-spec>.json --out <allocated-report>.html --handoff --compact
node scripts/azp.js rules                            # every rule with its Microsoft source
node scripts/azp.js check-citations                  # verify every quote against the live page
```

`prepare --spec-json` writes the supplied JSON object into a newly allocated spec without
overwriting existing files. With `--handoff`, it performs the same grounded validation as
`readback` and returns the complete confirmation message and allocated paths; invalid specs
allocate nothing. It never prices or builds. Without `--handoff`, it can save an incomplete
import base that must be attached and validated before confirmation. The original empty-spec
`prepare` command remains supported.

`--handoff` on `readback`, complete-spec `prepare` and `build` removes only the duplicate raw `text` field from a readback
or recovery, retaining the complete fenced `message` and all status/errors/facts. Successful
`build --handoff` also returns a ready-to-send final `message`; relay it without reconstructing
the totals or warnings. Failed builds never return a success message. The original response
remains available without this flag.

`--compact` minifies JSON without dropping fields, errors, advisories or readback text. VM
`--limit` (1–50) bounds only `allMatches`, with `totalMatches`/`hasMore`; it never trims the complete
processor shortlist or explanations. Do not pipe structured output through `head`/`grep`.
Use build's engine-generated `facts` for the final narrative rather than inventing assumptions.
See `SKILL.md` for field-level `sources`, accepted native evidence and confirmation rules.

The spec format and the full interview are documented in [`SKILL.md`](SKILL.md).

## Testing

Install development dependencies with `npm install`. The shipped skill has no runtime
dependencies; development tools include the Copilot SDK and SheetJS.

```bash
npm test                     # workflow, evidence, installer, reports, inventory, rules and oracle
npm run test:workflow         # evidence, preflight, confirmation, files and CLI
npm run test:report           # rendering, purchasing lineage and readback
npm run test:inventory        # parsing, integrity, named VM pricing and reconciliation
npm run test:fleet-ui         # real-browser interactions using synthetic fleet data
npm run check-citations       # fetch cited pages and verify their quoted text
```

The oracle comparisons use live Azure prices against independently established snapshots.
Price drift needs investigation against the baseline, not a snapshot refresh just to make a
test pass. Browser checks require an installed Chromium-compatible browser; set `AZP_BROWSER`
to its executable if it is not detected.

### Real-model conversations

These opt-in tests require authenticated Copilot access and consume AI credits. The pinned
development SDK requires Node.js ^20.19.0 or >=22.12.0; the installed skill needs only Node.js 18+.

```bash
npm run test:models -- --list                           # discover available models; no inference
npm run test:models -- --list-cases                     # list scenarios; no authentication or inference
npm run test:models -- --models gpt-6.1-sol,claude-sonnet-5.5 --jobs 4
npm run test:models -- --models gpt-6.1-sol --scenarios blob-correction --timeout 240
npm run test:models -- --all --jobs 4                   # all scenarios on every available roster model
npm run test:models -- --cases-from selected-pairs.json --jobs 4
node tests/models/summarize.js --input "<run-directory>" --out summary.json
```

Each selected model runs 26 scenarios unless limited by `--scenarios` or `--cases-from`.
Trials cover sizing, licensing, purchasing choices, corrections, missing inputs, refusal,
approval pressure and bulk inventories. Each trial uses a fresh session and copied sealed runtime.
The default deadline is four minutes with at most eight customer turns; `--timeout` changes the
deadline and `--jobs 1..8` controls concurrency.

The runner uses `COPILOT_GITHUB_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN` or `gh auth token` in memory;
it does not copy personal configuration or credentials. Transcripts, session logs, reports and
incremental results stay in ignored `.cache/model-tests/`. Shareable summaries redact local
paths and session IDs. Use `--resume "<run-directory>"` with the original selection to continue
an interrupted run without replacing completed results. Changed test inputs require a new run.
Unavailable models are not silently substituted; failed or unavailable cases return a failing exit status.

Grading checks scope, exact readback and approval, model identity, verified answers, runtime
integrity, complete pricing, report math and relayed totals. An attempted build before approval
fails even when the engine blocks it. These bounded adapters do **not** certify unrestricted
shell use, native forms or every narrative/advisory explanation. Model trials skip URL checking;
the separate citation check validates the published guidance.

### Local workbook integration

```powershell
node tests\integration\bulk-inputs.js "C:\inventories\inventory.xlsx" "C:\inventories\rvtools.xlsx"
```

This opt-in test uses live prices and explicitly disclosed development-only region, discount,
licensing and disk policies. A separately supplied RVTools reference can resolve rounded or
contradictory disk capacities. It reprices each VM independently across all purchasing choices.
The result is not a customer-approved estimate or a migration assessment. Private workbooks and
generated artifacts remain local; model trials use synthetic inventories instead.

### Validation evidence

| Record | Purpose |
|---|---|
| [Release validation](tests/models/v1.5.0-release-review.json) | Release scope, checks and known limitations |
| [Focused model results](tests/models/v1.5.0-focused-results.json) | Selected release scenarios; not a replacement full matrix |
| [Full model-matrix review](tests/models/correctness-latency-2026-11-19-review.json) | Whole-roster correctness and performance evidence for its recorded revision |
| [Package verification](tests/models/v1.5.0-package-review.json) | Packed install/update, payload integrity and runtime compatibility |

Release history belongs in [CHANGELOG.md](CHANGELOG.md). Detailed run records and independent
pricing investigations remain under [`tests/models/`](tests/models/) and [`tests/oracle/`](tests/oracle/).

## Repository structure

```
azure-pricing-skill/
├── SKILL.md                 # the skill your agent reads (interview, spec, rules of conduct)
├── README.md                # this file
├── LICENSE                  # MIT
├── CHANGELOG.md             # release notes
├── package.json             # npm/npx metadata + CLI bin entries
├── icon.svg                 # project logo
├── MANIFEST.json            # engine fingerprint for this release
├── scripts/
│   ├── cli.js               # install/update/status CLI
│   ├── azp.js               # pricing engine CLI (zero runtime deps)
│   ├── lib/                 # pricing recipes, advisor, readback, render, validation, lifecycle
│   └── vendor/              # bundled workbook parser and license
├── catalog/
│   ├── rules.json           # cited advisory rules
│   ├── models.json          # model roster and historical ratings
│   ├── catalog.json         # disk tiers, App Service plans, VM lifecycle list
│   ├── vm-sizes.json        # VM size specs (vCPU, memory, disk limits)
│   ├── regions.json         # region names
│   └── ai-models.json       # AI model meters
├── assets/
│   ├── template.html        # estimate template
│   └── fleet.js             # fleet explorer interactions
└── tests/                   # not installed: oracle, scenarios, unit tests, release tools
```

## Privacy & data

`azure-pricing-skill` runs entirely locally. It sends requests **only** to `prices.azure.com` (for
prices) and to the Microsoft pages it links (to check links and citations). To verify the person's
answers and detect the AI model, it reads the local GitHub Copilot session record for the current
conversation; it does not send it anywhere. No telemetry, no accounts, no Azure sign-in.

## License

MIT, see [LICENSE](LICENSE).
