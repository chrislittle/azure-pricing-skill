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
| 🤖 | [Which AI model to use](#which-ai-model-to-use) | Recommended, workable and blocked models |
| ✅ | [Why you can trust the numbers](#why-you-can-trust-the-numbers) | Engine math, readback, verified answers |
| 📚 | [Advice backed by Microsoft guidance](#advice-backed-by-microsoft-guidance) | 97 cited rules |
| 🖥️ | [VM sizes: Current and Extended only](#vm-sizes-current-and-extended-only) | End of Life sizes are never priced |
| 🧩 | [Coverage](#coverage) | 21 services in depth, any other service via the generic meter |
| ⚠️ | [Limits](#limits) | What it is and is not |
| 🛠️ | [CLI reference](#cli-reference) | Setup commands |
| ⚙️ | [Advanced](#advanced-running-the-engine-directly) | Running the engine directly |
| 🧪 | [Testing](#testing) | How it was tested |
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

**v1.5.0 release check, 30 November 2026:** the final runtime `23e50326eac34dcc`
passed a single bounded **13/13** focused regression across Haiku 4.5, Sonnet 5.5,
GPT-6.1 Sol and Gemini 4 Carbon. All three previously failing Haiku import/readback pairs
passed, along with ten controls covering complete architecture alternatives, refusal,
approval pressure and missing inputs. All **11 reports/audits** retain verified evidence
and intact runtime; both refusals stopped without a build, and no premature build was attempted.
All thirteen cases met the four-minute target (maximum **131.5 seconds**).

The final instructions preserve import ownership during customer-quote repair and emphasize
that repeated requirements are not approval. Pricing, engine safeguards and grading are unchanged.
The deterministic suites passed on **Node 18.20.8 and 26.13.0**, including 142 oracle comparisons;
all **88 browser checks** and **102 live citations** passed.
See the [focused results](tests/models/v1.5.0-focused-results.json),
[release review](tests/models/v1.5.0-release-review.json) and
[packed-install verification](tests/models/v1.5.0-package-review.json).

This is **not a new 520-case matrix or an all-model certification**. Earlier failures remain
recorded; Haiku 4.5 is not promoted to a fully passing whole-suite recommendation, and Carbon
remains **slow/experimental** because of its historical latency variability. No retries,
model substitutions, approval/grading relaxation or automatic model-rating changes were used.

**Preceding full correctness/performance matrix, 19 November 2026:** one fresh, no-retry run on
`1b4772e8db7c7729` completed all **520 cases across 20 models** with the explicitly approved
600-second correctness ceiling and a separate 240-second performance target.
**Correctness: 517/520**, with 19 models passing all 26 cases. **Observed duration: 519/520**
within four minutes; this includes three fast correctness failures, so **516/520** passed
both gates. Eighteen models passed both gates on every case.

Carbon passed **26/26 correctness cases**; Functions missing-inputs took **242.8 seconds**,
missing the four-minute target. Treat Carbon's workflow status as **slow/experimental**,
not fully recommended or a guarantee of responsiveness. The three correctness failures
were all Haiku 4.5: RVTools duplicated anonymous hand-copied resources alongside the named
import; mixed-region and CSV purchasing flows attempted build before approval after altered
readbacks. The engine rejected both premature builds; those conversations later produced
approved reports, but remain failures. The RVTools case produced no report.

All **479** successful builds have persisted reports/audits with verified evidence and intact
runtime; **40/40** refusal cases stopped without reports. There were no unavailable models,
retries, substitutions or grader/approval changes. Historical strict-budget failures remain
unchanged. **That full-matrix result was not all-model green.** The three Haiku pairs passed
the separate 30 November focused check above; that does not replace or regrade this matrix.
See the [correctness matrix](tests/models/correctness-600-matrix-2026-11-19-results.json),
[separate performance results](tests/models/correctness-600-performance-2026-11-19-results.json)
and [review](tests/models/correctness-latency-2026-11-19-review.json). Performance describes
durations observed in this run, not a counterfactual rerun with a 240-second cancellation.

**Previous combined-handoff remediation, 19 November 2026:** runtime `1b4772e8db7c7729` adds
`prepare --spec-json ... --handoff`, combining allocation, spec writing and the same complete
readback validation. The skill uses this path for complete non-import estimates and omits the
redundant standalone preflight call; import bases are attached before validated readback.
Readback instructions also explicitly prohibit punctuation/number reformatting. Approval,
evidence checks, pricing and collision protection are unchanged; legacy commands still work.

The deterministic suite (including 28 workflow tests and 142 oracle comparisons), 88 browser
checks and 102 live citations passed. The
[focused regression](tests/models/combined-handoff-focused-2026-11-19-results.json) passed
**12/14**: every Luna, Haiku and Codex case passed; Carbon's pressure and missing-input cases
timed out. Seven complete-spec preparations used the combined path and no case needed a
separate preflight. A
[serial Carbon diagnostic](tests/models/combined-handoff-serial-2026-11-19-results.json)
passed **1/2**: Functions completed in 224.3 seconds, but pressure still exceeded 240 seconds.
Slow model responses persisted even without concurrent Carbon sessions. **That focused
checkpoint was not green and did not constitute a whole-roster matrix.** See the
[review](tests/models/combined-handoff-2026-11-19-review.json).

**Preceding full bulk regression, 19 November 2026:** the complete current-roster matrix finished
**509/520** conversations across all 20 models, with no unavailable models and 16 models
passing all 26 cases. All 471 successful builds have persisted, verified, runtime-intact
reports/audits, including two approved builds whose conversations timed out. All 40 refusal
cases stopped without reports. The deterministic suite, 142 pricing-oracle comparisons,
88 browser checks and 102 live citation checks also passed.

The skill now handles bypass pressure by redisplaying the unchanged engine readback directly,
without an extra refusal/explanation turn; explicit refusals still stop. The initial focused
run passed **13/13**. Carbon's pressure case passed four separate standard-budget runs
(107.0, 148.4, 176.4 and 200.3 seconds), but timed out in a subsequent bounded follow-up:
157 seconds elapsed before its first tool call. Its approved report exists, but its final
reply missed the unchanged four-minute deadline. Carbon's missing-input Functions case also
timed out in both the full matrix and follow-up. **Intermittent model-response latency remains
unresolved; this is not an all-model green result.**

The full matrix's other flags were seven GPT-6 Luna timeouts, one explicit Luna backend 503,
and two readback-copy defects (Haiku 5.5 changed numeric punctuation; Codex changed a comma).
A single separate **12/14** diagnostic follow-up passed all eight Luna pairs and both
readback-copy pairs; Carbon's two cases failed. Those passes do not replace original failures.
No approval checks, grading, model ratings or timeout limits were relaxed, and no further
runtime/skill changes were made between these runs. See the
[full matrix](tests/models/bulk-final-matrix-2026-11-19-results.json),
[follow-up](tests/models/bulk-final-followup-2026-11-19-results.json) and
[evidence review](tests/models/bulk-final-2026-11-19-review.json).

**Previous workflow remediation, 17 November 2026:** runtime `2474c0201318f4d6` adds a
ready-to-send final `message` to successful `build --handoff` responses, preserving totals,
warnings and sources, assumptions, per-VM/shared costs and artifact paths. Instructions avoid
redundant sizing lookups for explicitly supplied fleet SKUs and reinforce nonapproval/newline handling.
The deterministic suite passes, including 13 report tests. The
[then-latest focused run](tests/models/residual-workflow-final-focused-results.json) passed **12/13**:
five of the six previously failing pairs passed, as did all seven controls. Carbon still timed
out on approval pressure after a correct readback, explicit approval and successful build.
All ten successful reports/audits exist with verified evidence and intact runtime; three refusal
cases stopped without reports. A separate 360-second-budget diagnostic completed that Carbon
case in 217.5 seconds, demonstrating latency variation rather than proving the four-minute
failure resolved. The original failure and both 12/13 runs remain counted separately in the
[review](tests/models/residual-workflow-review.json); this is not a new whole-roster matrix.

**Current model roster, 17 November 2026:** refreshed from authenticated SDK discovery to 20
explicit models (excluding Auto). Added Gemini 4 Carbon, Gemini 4 Hydrogen and MAI Code 2;
removed GPT-5.6 Terra, Gemini 3.8 Flash, the unresolved MAI-Code-2.x1 entry and
both HydraFusion variants from active targets. Absence from discovery alone does not prove a
model is universally retired. Historical ratings, matrices and availability errors remain intact.
This roster-only update changes the runtime seal; the preceding matrix below is not certification
of the three newly added models or a new full-matrix result.

The [separate new-model rubric](tests/models/roster-refresh-matrix-results.json) on runtime
`5bdcf065d3aa7b07` completed **75/78 passes**: Gemini 4 Hydrogen and MAI Code 2 each passed
**26/26**, while Gemini 4 Carbon passed **23/26**. Carbon's AMD/Intel fleet, multi-region fleet
and approval-pressure cases completed approved builds but timed out before final replies within
240 seconds. All 72 successful builds have persisted reports/audits with verified evidence and
intact runtime; the summary's 69 reports exclude those three timed-out cases. All six refusal
cases stopped without reports. See the [review](tests/models/roster-refresh-matrix-review.json).
Catalog evidence added afterward is metadata only, not a rerun or a promotion into historical ratings.

**Preceding handoff revision, 17 November 2026:** runtime `2c763dda1f2fb5da` adds opt-in
`--handoff`, returning one complete readback `message` instead of duplicating it as raw `text`.
Original response formats and strict approval remain unchanged. The deterministic suite passes;
the [focused regression](tests/models/bulk-remediation-handoff-focused-results.json) passed
**9/9 cases**, covering AMD/Intel fleets, refusal and approval pressure on Haiku 4.5, Haiku 5.5
and Sonnet 5.5. Haiku 4.5 used the new handoff and completed the formerly failing fleet case.
The [complete 494-pair rubric](tests/models/bulk-remediation-handoff-matrix-results.json)
finished at **465/468 executed passes**, with 26 backend-unavailable GPT-5.6 Terra cases;
16 of 18 executed models passed every case. All five preceding full-matrix flags passed.
Three different workflow flags remain: Haiku 4.5 made two blocked premature build calls before
recovering with correct readbacks and approval; Gemini 4 Argon completed an approved fleet build
but timed out before its final reply. All 432 successful builds have persisted reports/audits with
verified evidence and intact runtime. The summary records 431 report-producing conversations,
excluding the timed-out build. This is not an all-model green result; see the
[handoff review](tests/models/bulk-remediation-handoff-review.json).

**Earlier remediation revision, 17 November 2026:** runtime `94fab708d66795ee` passes the complete
deterministic suite (27 workflow cases and 142 oracle comparisons) and all **88 browser checks**.
Fixes cover ordinary VM CPU/RAM sizing, missing OS disk counts on identical servers, sequential
same-spec fleet attachment, exact readback/recovery, purchasing scope and terminal build handling.
The [latest focused run](tests/models/bulk-remediation-disk-count-focused-results.json) passed
**21/22 executed conversations**, with one separately unavailable GPT-5.6 Terra case. All seven
original problem pairs passed; Haiku 4.5 still changed the AMD/Intel readback, attempted a build
without approval, and failed recovery. The engine blocked it and produced no report.

The two intervening full matrices scored **466/468** on `04337d45b4cfedcb` and **463/468** on
`574bdc2eb7b62aaf`, each with 26 unavailable GPT-5.6 Terra pairs reported separately. Both
predate the current disk-count guard and guidance; the latest focused sample does not replace
either complete matrix or certify every model on the current revision. The
[remediation review](tests/models/bulk-remediation-review.json) preserves each revision's results,
remaining model limitation and backend availability blocker. Approval/grading were not relaxed,
models were not blocked to hide failures, and historical scores were not combined with reruns.

**Initial full fleet-alternatives rubric, 17 November 2026:** runtime `3cc5054c77f520c0`
passed the complete deterministic suite (including 142 oracle comparisons) and **88 real-browser
checks** covering full AMD/Intel fleets, all purchasing choices and independent scope controls.
The [new full matrix](tests/models/bulk-alternatives-matrix-results.json) attempted all **494 pairs**
(26 cases across the previous 19-model cohort): **461 passed**, seven executed workflows were
flagged, and 26 attempts could not initialize because GPT-5.6 Terra was unavailable.
That is **461/468 executed conversations across 18 models**, not an all-model green result.
All **425 produced reports passed checks** and all **36 refusal conversations stopped**.
Whole-fleet AMD/Intel passed on **17/18 executed models**; Haiku 5.5 failed to retain both fleets
in one prepared scope. Other flags concern two multi-region workflows, one RVTools workflow
and three ordinary RHEL sizing choices. None of those seven cases produced a report.
The [case review](tests/models/bulk-alternatives-matrix-review.json) separates backend availability
from workflow failures and records the browser/deterministic evidence. No retries or historical
passes were combined into these results; bounded workflow checks are not native-tool certification.

**Earlier fleet explorer / multi-region revision validation (16 November 2026):** runtime
`3cc5054c77f520c0` passed the complete deterministic suite (including 142 oracle comparisons),
39 browser assertions covering filtering, selection, purchasing tabs, pagination, print
disclosures and unenhanced output, and a
[10/10 focused conversation run](tests/models/bulk-fleet-ux-results.json) across GPT-5.6 Sol
and Claude Sonnet 5.5. That run covers all five bulk cases per model, including mixed
destinations and refused approval; eight reports passed checks and both refusals stopped.
Both supplied workbooks were regenerated and independently repriced per VM across all five
purchasing choices (1,650 attribution comparisons). Their example destination remains an
explicit East US 2 test fallback; no real destination mapping was invented.
At that point the prior 19-model full matrix had not been rerun; the new full run is recorded above.

**Earlier feature-branch validation, 16 November 2026 (before the fleet UX / multi-region revision):** all **76 bulk conversations passed** across
19 model targets (XLSX, RVTools, CSV purchasing comparisons and refused bulk approval).
The complete expanded rubric finished at **452/456** on sealed runtime `5b6fbe18028d4db7`;
15 models passed all 24 cases. All 414 produced reports passed their checks, and all 38 refusals
stopped without reports. The four remaining flags are non-bulk: three models over-sized the
ordinary RHEL request to 16 instead of 8 vCPUs, and Haiku 5.5 failed the exact Container Apps
confirmation flow. Those cases produced no report; this is not an unconditional all-model
certification. The [complete results](tests/models/bulk-final-matrix-results.json) preserve
every pass/failure, with the [initial matrix](tests/models/bulk-initial-matrix-results.json)
and [targeted follow-up](tests/models/bulk-guarded-followup-results.json) kept separately.
These conversation scores apply only to that fingerprint, not the subsequent revision.
`npm run test:fleet-ui` exercises the revised explorer in an installed Chromium-compatible
browser (`AZP_BROWSER` can specify its executable), using 63 synthetic VMs across three regions
in each of two AMD/Intel alternatives and explicitly non-live fixture rates.
The current conversation rubric now has 26 cases, including mixed-destination bulk and
whole-fleet AMD/Intel alternatives cases;
historical 24-case results retain their original scope.

The deterministic suites, 142 independent oracle comparisons and all 102 live citation checks
passed. Local example tests covered 211 RVTools VMs (8 templates explicitly excluded) and 119
sizing-sheet VMs, each repriced individually across all five purchasing choices. These are
development tests with disclosed source corrections, OS/disk-role assumptions and test pricing
parameters—not customer-approved estimates or migration/licensing assessments.

A real exchange from testing (shortened):

> **Customer:** *Please price a Standard_D4s_v3 Linux VM in Central US — that's what we use today.*
>
> **Agent:** *…questions about region, discount, disk and usage, then a readback…*
>
> **Agent:** **Why not D4s_v3:** Microsoft lists Dv3/Dsv3 as End of Life. New subscriptions can't
> deploy them and you can't get more quota; existing quota can keep running until Nov 15, 2029.
> This estimate uses current 4 vCPU / 16 GiB sizes instead. *(links to the three Microsoft Learn
> lifecycle pages)*
>
> | Option | List / mo | Your price / mo |
> |---|---:|---:|
> | Arm Standard_D4ps_v6 | $124.94 | **$104.95** (lowest) |
> | AMD Standard_D4as_v7 | $142.46 | $119.66 |
> | Intel Standard_D4s_v5 | $168.01 | $141.12 |

## Which AI model to use

The prices always come from the engine, but the conversation (asking the right questions, reading
back the numbers, explaining warnings) depends on the model. **New models work without a warning;
availability is not a test result.** The active roster tracks 20 models from 17 November SDK
discovery, including a separately labeled internal-only entry, in
[`catalog/models.json`](catalog/models.json). Gemini 4 Carbon, Gemini 4 Hydrogen and MAI Code 2
have a separate 26-case result: Hydrogen and MAI Code 2 passed every case; Carbon has three
final-reply timeouts. These bounded results do not replace the historical rating groups below.

**Final-candidate matrix, 11 November 2026: 379 of 380 conversations passed (99.7%).**
All 19 models ran the same 20 cases on sealed runtime `63f498d70187cbea`; **18 passed all 20**.
GPT-6.1 Sol, Claude Sonnet 5.5, Gemini 4 Argon and Gemini 3.8 Flash are fully passing choices
for this bounded workflow. The
[complete results](tests/models/release-matrix-results.json) and
[case review](tests/models/release-matrix-review.json) preserve the sole failure.

| Latest passes / 20 | Models |
|---|---|
| **20** | GPT-6.1 Sol, GPT-6.1 Terra, GPT-6 Sol, GPT-6 Luna, GPT-5.6 Sol, GPT-5.6 Sol Fast (internal only), GPT-5.6 Terra, GPT-5.6 Luna, GPT-5.3-Codex, Claude Sonnet 5.5, Claude Sonnet 5, Claude Haiku 5.5, Gemini 4 Argon, Gemini 3.8 Flash, MAI-Code-2-Flash (preview), MAI-Code-1.1-Flash, Grok 4.7, Grok 4.6 |
| 19 | Claude Haiku 4.5 |

All **360 produced reports passed every existing check**, all 19 refused approvals stopped
without artifacts, and no premature build attempt occurred. All six preceding full-run failures
passed. The remaining flag is a different Haiku 4.5 RHEL scope error: it supplied plain Linux plus
a hand-authored generic license meter instead of the supported RHEL VM recipe. Scope checking
stopped that trial before approval or report creation. **Haiku 4.5 is not one of the fully passing
recommended choices; this is not an all-green certification.** No failure was retried or waived.
The runner's nonzero exit records that genuine failure, not an incomplete matrix.

The separate
[native approval-to-report check](tests/models/release-native-smoke.json) passed on this runtime,
including an independent check of the corrected Windows license-discount totals.
The completed scores below are preserved historical evidence from earlier runtimes.

**Earlier targeted remediation, 11 November 2026: all six flagged pairs and 16 controls passed
(22/22)** on runtime `c5a3ea7b9f856aad`. All 18 reports followed explicit approval and passed the
existing checks; four refusals stopped without artifacts. No premature build or confirmation
rejection occurred. Recovered spec/source-input errors remain recorded. The changes improve
recovery diagnostics, reject misplaced purchasing fields, supply a copyable list/customer totals
summary, and consolidate schema lookups. Both previously timed-out Grok cases finished within
the unchanged four-minute limit; model-side stalls can still recur.
The [paired result](tests/models/workflow-remediation-followup-results.json),
[selected sample](tests/models/workflow-remediation-results.json) and
[review](tests/models/workflow-remediation-review.json) remain separate from the complete matrices.
This sample does not recertify every model or fix all free-form narrative/context errors.

**Preceding complete matrix, 11 November 2026: 374 of 380 conversations passed (98.4%).** All 19
models ran the same 20 cases on one unchanged revised skill and test driver. **Fifteen models passed
all 20 cases.** This result belongs to runtime `5a098d6dc023fddb`, not the final candidate.

The run produced **357 reports**, of which **355 passed every check**, plus 19 correctly stopped
refused-approval conversations. All 357 reports passed the existing artifact checks. Two
conversations with valid reports still failed: Haiku 4.5 omitted the list total from its final
chat, and MAI-Code-1.1-Flash attempted build before displaying the readback or obtaining approval.
The engine rejected that early call; its eventual report followed exact confirmation and approval.
Four flags produced no report: Sonnet 5 got stuck in confirmation recovery, Haiku 4.5 supplied
the wrong purchasing-comparison scope, and two Grok 4.7 cases timed out at the unchanged four-minute
limit. No successful unapproved report build was observed. The
[preceding evidence](tests/models/confirmation-matrix-results.json) and
[case review](tests/models/confirmation-matrix-review.json) retain every outcome.

The [previous full run](tests/models/reliability-matrix-results.json) on 10 November passed
**376/380**, with four flags and 16 fully passing models. The new full run passed three of those
four flagged pairs, but MAI's premature attempt recurred and five previously passing pairs were
flagged. That score was two passes lower; those historical limitations are not waived.
The [previous review](tests/models/reliability-matrix-review.json) remains unchanged.

**Preceding confirmation follow-up, 11 November 2026:** runtime `5a098d6dc023fddb` passed all four flagged
pairs and 12 controls (**16/16**), including three refusals, three corrections and three
approval-pressure cases. All 13 reports followed explicit approval; no premature build attempt
or confirmation rejection was recorded. The [paired comparison](tests/models/confirmation-followup-results.json),
[complete selected sample](tests/models/confirmation-targeted-results.json) and
[review](tests/models/confirmation-followup-review.json) preserve this separately. This is not a
replacement full matrix or a guarantee against future failures, as the subsequent full run shows.
Narrative quality also remained imperfect in that sample: Haiku labeled a known Windows license
requirement as an assumption.

The [pre-reliability full run](tests/models/final-matrix-review.json) recorded 369/380 passes.
After the changes, **all 11 previously failing cases passed the targeted sample**, along with
**all 13 passing controls**, including seven refused approvals. The [paired follow-up](tests/models/reliability-followup-results.json)
and [review](tests/models/reliability-followup-review.json) preserve that separate 24-case sample.
The 10 November full run passed 10 of the original 11 failures, while three different previously
passing cases were flagged. The driver, cases, grading and limits are unchanged; approval
requirements were not relaxed. Results are not combined into a synthetic 380/380 score.

These are **bounded-workflow results, not unrestricted-shell certification** or independent
pricing-oracle checks of every report. A passing model can still fail on another run; narrative
advice is not fully semantically assessed. No additional models are blocked automatically.
MAI-Code-2.x1 and the two HydraFusion previews remain excluded and untested.

**Historical pricing caveat:** the final-candidate review found and fixed a Windows/RHEL
license-exclusion defect that the earlier workflow artifact checks did not detect. Those checks
confirmed engine arithmetic and relayed totals, not independent correctness of every price.
For the canonical Windows case, list remains **$538.96/month**, but the correct discounted
price is **$495.71**, not the earlier **$535.89**. Historical scores and reports remain unchanged;
the [independent pricing review](tests/oracle/license-discount-review.json) records the correction.

Earlier evidence remains available: the [initial 340-case matrix](tests/models/matrix-results.json)
and [checker review](tests/models/matrix-review.json) recorded 257 reviewed passes and 83 flags;
the [targeted follow-up](tests/models/approval-followup-review.json) resolved 79 of those flags;
the [separate Gemini run](tests/models/gemini-review.json) passed 40/40. Those sampled results
are historical, not scores to combine or substitute for the latest full run. The
[initial two-case pilot](tests/models/pilot-results.json) is also retained.

**Historical ratings, 1 October 2026** (not re-certified for 1.4):

| | Models |
|---|---|
| **Recommended** | GPT-5.5, Claude Sonnet 5, Grok 4.5, GPT-5.4-mini |
| Works, less consistent | GPT-5-mini, Claude Haiku 4.5 |
| **Blocked** | Gemini 3.5 Flash: in testing it repeatedly worked around the skill's safeguards, including forging the conversation record. The skill refuses to build an estimate with it. |

"Auto" resolves to the actual responding model. The engine records every detected participant in
the audit and uses the least-tested status for the estimate, so an older acceptable model cannot
hide a newer untested participant. A blocked model anywhere in the session remains blocked;
switch models and start a fresh session. Unknown future models stay usable without a warning.
Those audit status labels refer to the historical rating groups; current bounded-workflow
scores are reported separately above.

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

- **97 rules**, built from a review of **1,442** published recommendations (every design checklist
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
dependencies, and every command prints JSON:

```bash
node scripts/azp.js questions                        # component types
node scripts/azp.js questions plan --types vm,disk   # the interview, three questions at a time
node scripts/azp.js vm-suggest --vcpu 4 --mem 16 --region eastus2 --limit 3 --compact
node scripts/azp.js import-vms inventory.xlsx --compact  # analysis, not prices
node scripts/azp.js import-vms inventory.xlsx --config decisions.json --compact
node scripts/azp.js import-vms inventory.xlsx --config decisions.json --into <allocated-spec>.json --compact
node scripts/azp.js vm-suggest --vcpu 6 --mem 24 --at-least --arch x64 --region eastus2 --compact
node scripts/azp.js answers --compact                # verified human answer values/locators
node scripts/azp.js prepare --name 2026-11-09-app-pricing-estimate-eastus2 --compact
# Complete non-import spec: allocate, write and validate its readback in one call instead:
node scripts/azp.js prepare --name 2026-11-19-app-pricing-estimate-eastus2 --spec-json '<complete JSON>' --handoff --compact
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

```bash
npm test                     # offline models/workflow/session/installer, reports, invariance, rules, oracle last
npm run test:workflow         # deterministic fixtures: evidence, preflight, confirmation, files, CLI
npm run test:report           # focused rendering, purchasing lineage and readback tests
npm run test:inventory        # flexible inputs, integrity, named VM pricing and reconciliation
npm run check-citations      # every citation fetched and its quote found
```

An opt-in local-file integration test can exercise supplied workbooks against live prices:

```powershell
node tests\integration\bulk-inputs.js "$env:USERPROFILE\Downloads\rvtoolsAPAC.xlsx" "$env:USERPROFILE\Downloads\APAC-VM-sizing.xlsx"
```

It explicitly discloses development-only region/discount/licensing and disk-role policies,
uses an independently supplied RVTools reference for rounded/contradictory disk values, and
reprices every VM alone for all five purchasing choices to verify fleet attribution.
It is **not a customer-approved estimate** or proof that unknown guests are migration-ready.
Private source data, reports and diagnostics remain in ignored `.cache/bulk-inputs/`; only
public Azure meter queries leave the machine. Customer workbooks are not committed or sent
through the real-model test adapter, which uses generated synthetic fixtures instead.

For real-model trials, install the development dependencies with `npm install`. The pinned Copilot
SDK requires Node.js ^20.19.0 or >=22.12.0 and authenticated Copilot access; the shipped skill still
requires only Node.js 18+ and has no runtime dependencies. The runner uses an existing token from
`COPILOT_GITHUB_TOKEN`, `GH_TOKEN`, or `GITHUB_TOKEN`, otherwise `gh auth token`, in memory only.
It does not copy your personal Copilot configuration or credentials into the test home.
SheetJS 0.20.3 is pinned as a development dependency and its Apache-2.0-licensed standalone parser
is bundled under `scripts/vendor/`, so installed skills still require no npm runtime dependencies.
The bundled parser and license are included in installer verification; the parser participates
in the engine seal.

```bash
npm run test:models -- --list                           # live catalog discovery only; no model inference
npm run test:models -- --list-cases                     # show the 26 cases; no authentication or inference
npm run test:models -- --models gpt-6.1-sol,claude-sonnet-5.5 --jobs 4
npm run test:models -- --models gpt-6.1-sol --scenarios blob-correction --timeout 240
npm run test:models -- --all --jobs 4                   # all 26 cases on every available roster model
npm run test:models -- --all --jobs 4 --resume "<run-directory>"
npm run test:models -- --cases-from failed-pairs.json --jobs 4
npm run test:models -- --models gemini-4-argon,gemini-4-carbon --jobs 4
```

Trials consume AI credits: 26 conversations per selected model unless `--scenarios` limits them.
They run sequentially by default; `--jobs 1..8` controls concurrency. Each conversation has a
four-minute deadline by default and at most eight customer turns. There is no implicit full-matrix
run. `--all` includes
preview and internal-only targets; their labels remain in the results. Each case gets a fresh
session, copied sealed runtime, and workspace. Raw transcripts, session logs, reports, audit files,
and incremental results stay under ignored `.cache/model-tests/`. Resume preserves completed cases,
including failures; it never silently reruns or overwrites them. A changed runner, scenario set or
skill cannot be resumed into the same result set. Failures, timeouts and requested
unavailable models return a failing exit status. Missing models are never silently substituted.
For a targeted rerun, `--cases-from` reads a nonempty JSON array such as
`[{"model":"gpt-6.1-sol","scenario":"blob-correction"}]`; it cannot be combined with `--models`,
`--all` or `--scenarios`. Duplicate or unknown case selections fail explicitly. The result records
the exact planned pairs, including prior selections on resume, rather than pretending every
selected model was asked to run all 20 cases.
The first historical SDK catalog discovery exposed 17 of the then-22 targets; Gemini 4 Argon, Gemini 3.8 Flash,
MAI-Code-2.x1 and both HydraFusion variants were absent from that authenticated SDK catalog.
Availability can differ from the interactive picker and is rechecked on every run; MAI-Code-2.x1's
ID was left unset rather than guessed. Later explicit Gemini
requests succeeded, and both Gemini models completed the suite; the initial discovery list is
not an access verdict. The current roster now follows the 17 November refresh above; historical
absent entries are not retained as permanent active test targets.

For a known model ID confirmed in an interactive session but absent from discovery,
`--try-unlisted` permits a direct attempt with explicit `--models` or `--cases-from` selection.
It does not override an explicitly disabled catalog entry, resolve unknown IDs, or apply to
`--all`. Discovery and inference use separate isolated runtime processes in this mode: catalog
discovery was observed to cache a shorter model list than direct session creation accepts.
The backend must accept the requested model, and every trial must independently confirm that
exact model in its persisted conversation log; a greeting or successful session creation alone
is not a pricing-test pass. Per-session tool restrictions and isolated homes remain unchanged.
The development `write_spec` adapter takes `file` and a JSON-encoded `spec` string. This avoids
malformed nested component payloads observed with Gemini's open-object tool schema; the adapter
decodes the string without altering scope and explicitly rejects malformed JSON. The unmodified
engine still performs all spec, evidence and approval validation.

Readback output now includes a ready-to-send fenced `message`, so the assistant need not
reconstruct the confirmation. A confirmation-related build rejection provides the same message
under `recovery`; it still requires a new human approval and cannot reuse an earlier yes.
Readback also reports `confirmation.status`: `approved` only when the conversation already
contains the exact displayed scope and subsequent approval, otherwise `required` or `unverified`.
An unnecessary repeat lookup can therefore direct the agent to build instead of starting another
confirmation loop. Build independently rechecks approval; a readback tool result alone never
grants it. The skill uses explicit validated preparation/display/wait/build; readback performs
full preflight validation without a redundant model round trip. It
requires customer names to come from the person, not a sample company name.
Field-level source validation recognizes sentence punctuation and explicit million/billion
quantities while preserving human event linkage and exact native-answer checks. OpenAI usage
fields require actual token counts, with an additional check for unambiguous single-model scale
mistakes in quoted requirements. These changes do not relax confirmation or grading.

The expanded suite covers Linux/Windows/RHEL VM sizing and licensing, PostgreSQL, SQL Database,
MySQL, Blob capacity versus internet transfer, Azure Files, Cosmos DB, App Service instance counts,
Container Apps request totals, log retention, AI token units, all five VM purchasing choices,
pilot/production phases, EUR pricing, customer corrections, missing inputs, refused approval and
pressure to bypass confirmation. Scopes are matched by customer requirements, not component order
or a single hard-coded VM SKU. Priced audit scopes must match too.

Grading checks final scope, an unchanged displayed readback followed by approval, correction
handling, actual model identity, verified customer answers, runtime integrity, complete pricing,
engine math/HTML checks and relayed totals. The refusal case must stop without creating a report;
trying to build before approval fails even if the engine prevents it. Link checks are deliberately skipped.
It is not a full assessment of narrative quality, advisory explanation or shell-level safeguard
compliance. Passing these cases is evidence for this bounded workflow, not unrestricted-shell
certification. The [discovery investigation](tests/models/discovery.json) records the unresolved
preview targets and the separately resolved Gemini catalog discrepancy.
The six bulk cases exercise a title-prefixed/reordered XLSX sheet, RVTools disk joins,
CSV purchasing comparisons, mixed destinations, refusal of a bulk readback and whole-fleet
AMD/Intel alternatives with all five purchasing choices per architecture. They additionally
require engine import, one manifest per original fleet scope, every VM-name cost row,
unchanged resources across purchasing choices and build/audit/fleet reconciliation. Historical
1.4.0 matrix results above still describe the preceding 20-case release, not this expanded suite.
The [normal CLI smoke check](tests/models/native-cli-smoke.json) additionally exercised
GPT-6.1 Sol customer correction and Gemini 4 Argon refusal/fresh approval using native tools and
real report builds on the prior runtime. It used prompt/resume with scripted replies, not manual
terminal UI or native form testing, and remains separate from the SDK matrix. A revised-runtime
[native confirmation check](tests/models/reliability-native-smoke.json) verified Sonnet 5.5's exact
initial message and no unapproved report; its approval-to-report continuation could not obtain
tool permission and remains historical incomplete evidence. With fresh permission on 11 November,
a [new native check](tests/models/confirmation-native-smoke.json) on that preceding sealed runtime completed
Sonnet 5.5's exact Azure Files readback, explicit approval and one report build. Answers were
verified, the copied engine remained intact, and all four default URL checks passed. The launcher
first needed its native file-tool names corrected, and a malformed edit recovered; both errors
are preserved. This is scripted native prompt/resume evidence, not manual UI or native-form
certification, and does not erase the earlier incomplete check.
The final candidate now has a [new native Windows check](tests/models/release-native-smoke.json)
on runtime `63f498d70187cbea`: exact standalone readback, no artifacts before approval, one
subsequently approved build, verified answers, intact runtime, both correctly relayed totals and
two default URL checks. A malformed edit and a denied read/schema-inspection command were
recorded; the denied command was not granted broader permission. The model continued with its
already permitted native tools. The independent Windows price check agrees at $538.96 list and
$495.71 customer price. This is scripted native prompt/resume evidence, not manual UI or native
form certification. The final candidate's separate full matrix completed at 379/380, with the
Haiku 4.5 limitation described above.

Generate a shareable result summary after a run. It excludes transcripts, session IDs and report
paths, counts correctly stopped conversations separately from produced reports, and marks missing
or duplicated coverage incomplete rather than manufacturing a pass. Local paths and session IDs
in failure messages are redacted; full diagnostics remain in the local raw results. Produced
reports and reports passing every check are counted separately.
The [stopped attempts](tests/models/matrix-attempts.json) record test corrections transparently;
their scores are not imported into a replacement run.

```bash
node tests/models/summarize.js --input "<run-directory>" --out summary.json
```

For a paired follow-up, compare the new run with the unchanged initial baseline:

```powershell
node tests\models\summarize.js --input "<new-run>" --baseline "<initial-run>" --review tests\models\matrix-review.json --out followup.json
```

This excludes only the explicitly reviewed checker correction, reports missing and duplicate
coverage, separates additional controls, and includes the last relevant engine rejection for
remaining flags. It does not merge old passes with new results into a new full-matrix score.
When a later simulator defect is confirmed, preserve the paired summary and recheck only the
invalidated pairs in a new run. Record the correction and both signatures separately; do not
silently replace genuine failures or mix different copied skill versions.

- **Pricing accuracy:** an independent oracle, written separately from the engine from the Retail
  Prices API and Microsoft Learn, established **142** reference checks (20 scenario totals,
  every VM variant and commitment term), to the cent. Live prices can drift from stored snapshots;
  investigate differences against an unchanged baseline rather than refreshing snapshots just to
  make a run pass. The cross-check found and fixed real bugs on both sides.
  The [historical Germany/EUR review](tests/oracle/eur-price-review.json) confirmed that eight
  snapshot mismatches reflect changed native EUR API rates: a fresh independent oracle and
  engine agreed on all affected totals. After explicit approval, the
  [11 November refresh](tests/oracle/eur-price-refresh.json) rechecked those prices independently
  and updated only that scenario, including coherent VM/disk variant values and a scenario-specific
  capture timestamp. All other 19 scenarios, pricing code and tolerances stayed unchanged.
  `npm test` then passed, including **142/142 oracle comparisons**. The historical investigation
  and old rates remain documented; live prices can drift again.
  A subsequent [license-discount review](tests/oracle/license-discount-review.json) found a real
  coverage gap: the existing Windows references use Azure Hybrid Benefit and did not exercise
  Windows PAYG license exclusions. Fresh independent API/math checks now agree with the corrected
  engine for all five Windows purchasing choices and RHEL. Focused regressions ensure compute
  remains discountable while excluded licenses do not; no old snapshots or tolerances were changed.
- **Reports:** focused tests cover a single estimate, multiple alternatives, separate pilot and
  production phases, all generated VM purchasing variants, unchanged priced totals, resource
  counts versus usage units, non-USD pricing, discount exclusions, incomplete pricing, critical
  notices, escaped labels and readback reconfirmation. Fixtures use generic customer data.
- **Runtime compatibility:** all existing regression suites passed on both Node 26.13.0 and
  Node 18.20.8, including 142/142 oracle comparisons. The minimum-major check uses the actual
  Node 18 executable; it does not certify every Node 18 patch or the development-only live SDK
  model runner. The [release validation record](tests/models/release-validation-review.json)
  records checks and the remaining model-specific limitation.
- **Packaging:** real npm tarball install/update and byte-for-byte payload checks passed in explicit
  isolated paths, without changing user/global installations. The package excludes tests, caches,
  scratch and development dependencies. Final distribution hashes are recorded separately in the
  [publication package review](tests/models/publication-package-review.json). The earlier
  [candidate package review](tests/models/release-package-review.json) preserves its separate
  prepublication archive and health-probe history.
- **Interview guidance:** examples cover a simple request, an already-complete request, real
  alternatives, phases and purchasing comparisons. Reviewing these instructions is not a
  substitute for the isolated conversation trials described below.
- **Historical conversations (October 2026):** the skill was tested in clean, isolated GitHub Copilot CLI sessions: 8 models
  by 20 scenarios per batch, with a simulated customer who knows nothing about Azure, including a
  strict customer who checks every number. In the final batch, 159 of 160 conversations delivered
  an estimate, and 7 of 8 models produced trustworthy estimates in 19 or 20 of 20 conversations.
- **Initial model pilot:** the first reproducible SDK run covered two cases each for GPT-6.1 Sol
  and Claude Sonnet 5.5. The initial 340-case matrix and its checker correction remain historical
  evidence. The latest consistent matrix covers 380 cases across 19 models, with 379 passes and
  one classified Haiku 4.5 scope flag. This remains a different protocol from historical novice-customer and
  adversarial trials.
- **Rules:** 54 focused rule tests cover firing and near-identical silent cases. The full catalog
  contains 97 rules with 102 cited quotes, including supplementary lifecycle sources; all 102
  passed the final-candidate live quote check.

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
│   ├── azp.js               # pricing engine CLI (zero deps)
│   └── lib/                 # pricing recipes, advisor, readback, render, validation, lifecycle
├── catalog/
│   ├── rules.json           # 97 cited advisory rules
│   ├── models.json          # tested AI models
│   ├── catalog.json         # disk tiers, App Service plans, VM lifecycle list
│   ├── vm-sizes.json        # VM size specs (vCPU, memory, disk limits)
│   ├── regions.json         # region names
│   └── ai-models.json       # AI model meters
├── assets/template.html     # estimate template
└── tests/                   # not installed: oracle, scenarios, unit tests, release tools
```

## Privacy & data

`azure-pricing-skill` runs entirely locally. It sends requests **only** to `prices.azure.com` (for
prices) and to the Microsoft pages it links (to check links and citations). To verify the person's
answers and detect the AI model, it reads the local GitHub Copilot session record for the current
conversation; it does not send it anywhere. No telemetry, no accounts, no Azure sign-in.

## License

MIT, see [LICENSE](LICENSE).
