# Changelog

All notable changes to this project are documented here. This project uses
[Semantic Versioning](https://semver.org/).

## [1.5.0] - 2026-11-30

Bulk VM inventory import, destination-aware fleet estimates and the Cost per VM explorer.
The final focused regression passed 13/13; this is not a new whole-roster certification.

### Fixed
- Preserve attached inventory ownership when correcting customer-answer quotes; explicitly
  populate all three `customerSaid` fields before attachment and never reconstruct imported rows.
- Reinforce that repeated requirements are not approval. Keep exact readback and fresh approval
  mandatory; a new deterministic regression rejects altered assumptions and nonapproval replies.
- Align importer instructions with the validated `readback --handoff` workflow, without a
  redundant preflight step or any change to pricing, approval enforcement or grading.
- Optional `prepare --spec-json ... --handoff` combines collision-safe allocation, spec writing
  and complete grounded readback validation without pricing or granting approval. Invalid
  handoff specs allocate nothing; without handoff an import base may remain incomplete until
  attachment. Legacy prepare/write/readback commands remain supported.
- Remove the redundant standalone preflight round trip from the normal skill workflow:
  readback already performs the same validation. Keep exact numeric/punctuation formatting
  in copied readbacks and avoid invented optional summaries or progress narration.
- On bypass pressure with unchanged requirements, redisplay the complete existing engine
  readback directly and wait for real approval instead of adding a refusal/explanation turn.
  Explicit refusals still stop; approval checks, evidence and pricing are unchanged.
- Successful `build --handoff` now provides the complete final reply from engine facts: every
  list/customer total, warning and source, assumptions, small-fleet VM/shared costs or the large
  fleet explorer location, and report/audit paths. No completion message is returned for errors.
- Avoid redundant VM suggestions when exact profile SKUs were supplied; importer/build
  capacity, lifecycle, architecture and destination pricing checks remain. Reinforce that repeated
  requirements are not approval and JSON newline escapes must render as actual lines.
- Optional `--handoff` for readback/build removes duplicate raw readback text, retaining one
  complete ready-to-send message and all errors, approval checks and facts. Existing response
  formats remain unchanged without the flag.
- Reject unambiguous single-profile VM CPU/RAM under-sizing and avoidable CPU inflation; improve
  suggestions when a forced family hides an exact-capacity fit.
- Reject an explicitly labeled OS disk count below the server count for a single homogeneous
  VM component; preserve independently requested data disk counts.
- Guide sequential fleet attachment into one prepared spec, report remaining empty alternatives,
  preserve every purchasing term and supplied filename, and stop preparation after a successful build.
- Compact purchasing readbacks without dropping original resources or approval-bound quantities;
  reinforce exact readback-only recovery and avoid invalid optional enum-source translations.
- Classify explicit backend model-unavailable errors separately and skip remaining queued attempts
  for that unavailable model, without substituting models or suppressing workflow failures.

### Added
- Final 30 November release check on runtime `23e50326eac34dcc`: one bounded 13-case run
  passed 13/13, including all three previously failing Haiku 4.5 pairs and ten controls across
  Haiku 4.5, Sonnet 5.5, GPT-6.1 Sol and Gemini 4 Carbon. All 11 reports/audits have verified
  evidence and intact runtime; both refusals stopped without a build; no premature builds.
  Every case finished within four minutes (maximum 131.5 seconds). No retries, substitutions,
  grader changes or synthetic full-suite score. Carbon remains slow/experimental based on
  historical variability; Haiku is not promoted to a fully passing whole-suite recommendation.
- Full deterministic suites passed on Node 18.20.8 and 26.13.0, including 29 workflow,
  18 inventory, 13 report and 54 advisory-rule cases plus 142 oracle comparisons.
  The synthetic browser regression passed 88 checks; all 102 live citations passed.
  Evidence: `tests/models/v1.5.0-release-review.json` and
  `tests/models/v1.5.0-focused-results.json`. Earlier matrices below remain historical evidence
  for their own revisions and are not overwritten by this focused result.
- User-approved separate correctness/performance matrix on `1b4772e8db7c7729`: one fresh
  520-case run, 20 models, 600-second ceiling, 240-second performance target, no retries.
  Correctness passed 517/520 (19 models perfect); 519/520 observed durations met four minutes,
  and 516/520 cases passed both gates (18 models perfect). Carbon passed 26/26 correctness
  cases but Functions took 242.8 seconds: workflow status remains slow/experimental.
  All 479 successful reports/audits have verified evidence and intact runtime; all 40 refusals
  stopped. Three Haiku 4.5 correctness failures remain: RVTools duplicate resources, plus two
  rejected premature builds before approved recovery. No all-model green or automatic rating/
  blocking change. Historical results remain intact. Review:
  `tests/models/correctness-latency-2026-11-19-review.json`.
- Combined-handoff revision `1b4772e8db7c7729`: deterministic suite including 28 workflow
  tests and 142 oracle comparisons, 88 browser checks and 102 citations passed. Focused
  regression passed 12/14 (all Luna, Haiku and Codex cases); two Carbon cases timed out.
  Serial Carbon diagnostic passed 1/2: missing-input Functions completed in 224.3 seconds,
  while approval pressure still timed out. No fresh full matrix or all-model green claim.
  Review: `tests/models/combined-handoff-2026-11-19-review.json`.
- Final 19 November regression on unchanged engine `2474c0201318f4d6` and skill hash
  `09fdf1fea85e32fcbfd8552f70f5023e3f11e0d06ec1110e1e6dbd7c86ff3541`:
  complete 20-model matrix passed 509/520, with no unavailable models and 16 models passing
  all 26 cases. All 471 successful builds have persisted verified, runtime-intact reports/audits;
  all 40 refusals stopped. Deterministic suite, 142 oracle comparisons, 88 browser checks and
  102 live citations passed. Initial focused run passed 13/13; two independent Carbon
  pressure checks passed. Original full-matrix failures remain counted separately.
- One bounded 14-case diagnostic follow-up passed 12/14: all eight Luna failure pairs and
  both readback-copy pairs passed, while Carbon pressure and missing-input Functions timed
  out. Carbon pressure passed four earlier runs, then waited 157 seconds before its first
  tool call in the failed follow-up; its approved build completed but final reply missed
  the unchanged four-minute deadline. Model-response latency remains unresolved.
  No timeout, grading or approval relaxation, model blocking or retry-until-green.
  Evidence: `tests/models/bulk-final-2026-11-19-review.json`.
- Residual-workflow follow-up on `2474c0201318f4d6`: complete deterministic suite passed,
  including 13 report tests; focused run passed 12/13 with five of six previous flags and all
  seven controls passing. Carbon approval pressure still timed out after approved build.
  A separate 360-second-budget diagnostic passed in 217.5 seconds; it does not replace the
  four-minute failure. The first 12/13 follow-up on `c9994cf71cd406d5` is also preserved,
  including Carbon's escaped-newline readback error. Review: `tests/models/residual-workflow-review.json`.
- Separate 78-case rubric for the three newly discovered models on `5bdcf065d3aa7b07`:
  Gemini 4 Hydrogen 26/26, MAI Code 2 26/26 and Gemini 4 Carbon 23/26. Carbon's AMD/Intel,
  multi-region and approval-pressure cases timed out after approved builds, not approval bypasses.
  All 72 successful reports/audits exist with verified evidence and intact runtime; all six refusal
  cases stopped. Scores remain separate from the preceding full cohort. Catalog workflow evidence
  records these results without changing historical ratings; that metadata update changes the seal.
- Refreshed active model roster from authenticated 17 November SDK discovery: 20 explicit
  targets, adding untested Gemini 4 Carbon, Gemini 4 Hydrogen and MAI Code 2; removing absent
  GPT-5.6 Terra, Gemini 3.8 Flash, unresolved MAI-Code-2.x1 and both HydraFusion entries.
  Active remediation selection no longer requests GPT-5.6 Terra. Historical evidence and
  rating groups remain unchanged; discovery is neither certification nor proof of universal retirement.
  The catalog/skill seal changes without claiming a new complete model matrix.
- Handoff revision `2c763dda1f2fb5da`: deterministic suite passed; Haiku 4.5, Haiku 5.5 and
  Sonnet 5.5 passed all nine AMD/Intel, refusal and approval-pressure focused cases. Fresh full
  494-pair rubric completed: 465/468 executed passed, 26 GPT-5.6 Terra cases unavailable, and
  16 of 18 executed models passed all cases. All five preceding flags passed; two different
  Haiku 4.5 cases made blocked premature calls before approved recovery, and Gemini 4 Argon
  timed out after an approved build. All 432 successful builds have persisted verified,
  runtime-intact reports/audits; the summary's 431 report-producing cases exclude that timeout.
  Original failures remain counted. Evidence: `tests/models/bulk-remediation-handoff-review.json`.
- Earlier remediation evidence on runtime `94fab708d66795ee`: deterministic suite including
  27 workflow cases and 142 oracle comparisons, plus 88 browser checks, passed. Expanded focused
  run passed 21/22 executed cases, with one unavailable control; all seven original failed pairs
  passed. Haiku 4.5 still altered the AMD/Intel readback and attempted an unapproved build;
  the engine rejected it and no report was produced. This is not an all-model green result.
- Separate intervening full remediation matrices: 466/468 on `04337d45b4cfedcb`, then 463/468
  on `574bdc2eb7b62aaf`, each with 26 unavailable GPT-5.6 Terra cases. Earlier focused runs
  passed 17/17 and 19/19 respectively. These scores remain separate, apply only to their own
  revisions and do not certify the newer disk-count guard. Details: `tests/models/bulk-remediation-review.json`.
- Whole-fleet AMD/Intel rubric case (26 cases per model), scope-aware purchasing grading and
  independent per-VM attribution checks for both architectures across all five terms.
  The expanded two-architecture synthetic browser regression passed 88 checks.
- Full 17 November rubric on unchanged runtime `3cc5054c77f520c0`: 494 attempted pairs across
  the preceding 19-model cohort, 461 passes, seven executed workflow flags and 26 initialization
  failures because GPT-5.6 Terra was unavailable. All 425 produced reports passed checks and
  all 36 refusals stopped. AMD/Intel alternatives passed on 17/18 executed models; Haiku 5.5
  did not retain both alternatives in one scope. The other flags cover two multi-region cases,
  one RVTools case and three RHEL sizing choices. None produced a report. Results and case
  review remain separate from earlier evidence; this is not an all-model green certification.
- Local XLSX/CSV/TSV bulk VM import with flexible headers, preambles, units and explicit mappings;
  RVTools vInfo/vDisk joining by VM ID, named capacity profiles and current x64 sizing.
- Actionable row errors for ambiguous/invalid inputs, duplicate VM names, unknown OS, formulas
  and inconsistent disks; explicit template exclusions and audited disk/OS correction policies.
- Source SHA-256 and named-component reconciliation in preflight/build, with import assumptions
  and every VM/disk included in the existing approval readback.
- Deterministic `import-vms --into` attachment to prepared base specs, avoiding model transcription
  errors in names, components, paths and source hashes; reattachment replaces import-owned scope.
- Fleet and per-VM list/customer monthly totals, including compute, licensing and disks, in
  engine output, HTML and audit, with shared costs kept separate.
- Revised fleet explorer: purchasing tabs, VM/subset search, destination-region filter,
  persistent selection, cost sorting, pagination, filtered regional totals and expandable
  per-VM charges instead of duplicate fleet-wide detail tables. Categorized inventory
  assumptions keep individual decisions/provenance accessible without a wall of audit notes.
- Explicit per-VM Azure destination mapping/overrides and agreed fallback; actual regional
  compute/disk pricing, regional reconciliation and destination-aware approval readback.
- Real-browser interaction regression with 63 synthetic VMs across three regions; fixture
  prices are explicitly not live Azure prices. Prior model matrix below predates this revision
  and is not certification of the new fingerprint.
- Reviewed revision `3cc5054c77f520c0`: complete deterministic suite, 39 browser checks and
  10/10 focused real-model bulk conversations across GPT-5.6 Sol and Claude Sonnet 5.5 passed,
  including mixed destinations and refusal. Both actual-workbook reports were regenerated;
  1,650 independent per-VM attribution comparisons passed across all five terms. Their
  single-region destination remains an explicit test policy, not a claimed real mapping.
  This focused run preceded the 17 November full matrix recorded above.
- Bulk unit/integration coverage and five new real-model rubric cases (25 cases per model,
  including mixed destination regions; the earlier matrix below used 24).
- Licensed standalone SheetJS 0.20.3 parser bundled with the skill; no runtime install needed.
- Earlier 16 November full rubric on runtime `5b6fbe18028d4db7` (before the UX/region revision): 452/456 conversations passed
  across 19 models; all 76 new bulk cases passed. All 414 reports passed checks and 38 refusals
  stopped without reports. Four non-bulk flags remain (three RHEL over-sizing choices and one
  Container Apps confirmation flow); no report was produced for those cases. Initial 448/456
  results and subsequent targeted follow-ups remain separate, not combined into a perfect score.
- Full deterministic suites, 142 independent oracle comparisons and 102 live citations passed.
  Both supplied workbooks were tested locally with disclosed development-only corrections and
  policies: 211/119 VMs, all five terms and 1,650 individual VM-versus-fleet attribution checks.

## [1.4.0] - 2026-11-11

### Added
- Final 11 November release-candidate matrix completed all 380 conversations: 379 passed,
  18 of 19 models passed all 20 cases, all 360 reports passed every check, all 19 refusals stopped
  without artifacts, and no premature build attempt occurred. All six preceding failures passed.
  One different Haiku 4.5 RHEL case used plain Linux plus a hand-authored generic license meter
  instead of the supported RHEL recipe; scope checking stopped it before approval/report.
  The genuine failure remains in the score and Haiku 4.5 is not a fully passing recommended
  choice. No retry, waiver, synthetic perfect score or unconditional all-model certification.
- Final-candidate native Windows prompt/resume validation on sealed runtime `63f498d70187cbea`:
  exact readback, no preapproval artifacts, one approved build, verified answers, intact runtime,
  correct list/customer totals and two default URL checks. A malformed edit and a denied
  read/schema-inspection command are preserved; no permission or approval bypass was used.
  This native evidence is separate from the complete bounded model matrix.
- Fresh independent API/oracle comparisons agree with the corrected engine on all five Windows
  purchasing choices and RHEL compute/license exclusions. This covers a gap in the existing
  142-reference oracle suite, whose canonical Windows cases use Azure Hybrid Benefit. Historical
  matrix scores remain unchanged; their artifact checks were not independent price certification.
- All existing regression suites passed on both Node 26.13.0 and the actual Node 18.20.8
  executable, including 23 workflow cases, 11 report cases, 54 rule cases and 142/142 oracle
  comparisons. Real packed install/update, isolated prerequisites and byte-for-byte payload
  verification passed; final distribution hashes are recorded separately from packaged docs.
- A separate remaining-workflow remediation sample passed all six flagged full-matrix pairs and
  16 controls (22/22), including four refusals and four approval-pressure cases. All 18 reports
  followed approval; no premature attempt or confirmation rejection occurred. Both Grok timeout
  pairs completed within the unchanged four-minute limit. Recovered schema/source errors and
  remaining narrative caveats are preserved; the previous 374/380 complete matrix is unchanged,
  not replaced with a synthetic perfect score. That sample did not itself provide complete-matrix
  or native-smoke recertification.
- Preceding 11 November release-readiness matrix: all 380 conversations completed, with 374 passes,
  six flags and 15 of 19 models passing all 20 cases. All 357 produced reports passed artifact
  checks; 355 passed every conversation check, and all 19 refused approvals stopped correctly.
  Remaining flags are a confirmation-recovery loop, an omitted final-chat list total, incorrect
  purchasing scope, a blocked premature engine build and two unchanged-limit Grok 4.7 timeouts.
  Three of the previous four failures passed, one recurred and five previously passing pairs
  were flagged. The complete score is two passes lower than the previous full run; the earlier
  16/16 targeted sample is not substituted into it. Separate summary, per-case review and local
  independent runtime/model/approval/artifact verification preserve the unresolved limitations.
- Earlier post-reliability 380-conversation matrix: 376 passed, four flagged, and 16 of 19 models
  passed all 20 cases. Ten original failures passed again; one persisted and three different
  previously passing cases were flagged. All 19 refused approvals stopped correctly. Of 358
  produced reports, 357 passed every check; the remaining conversation was flagged for an
  earlier blocked premature build attempt, although its eventual report followed approval and
  passed artifact checks. Three confirmation failures produced no report. Original scores,
  the targeted sample and all remaining limitations are preserved separately.
- A separate 11 November confirmation follow-up passed all four remaining failed pairs and
  12 controls (16/16), including three corrections, three refusals and three approval-pressure
  cases. All 13 reports followed approval, with no premature build attempts or confirmation
  rejections. Original full-run scores remain unchanged; this newer-runtime sample is not a
  replacement matrix or a claim of perfect narrative semantics.
- Pre-reliability 380-conversation matrix across 19 models: 369 passed, 11 flagged, and 12
  models passed all 20 cases. All 350 generated reports passed the existing checks; all 19
  refused-approval cases stopped correctly. Eleven failures produced no report: six confirmation
  issues, one repeated clarification, one caught token-unit mistake and three timeouts.
  Final scores and per-case diagnoses are separate from all earlier partial runs.
- A separate reliability follow-up passed all 11 previously failed pairs and all 13 passing
  controls, including seven refused approvals. Seventeen reports passed all existing checks.
  Five confirmation rejections and three source-validation rejections recovered successfully
  without waived errors or relaxed approval. Original evidence and test limits remain unchanged;
  targeted passes do not manufacture a replacement full-matrix score.
- A current 22-model test roster with explicit preview and internal-only labels. It is a target
  inventory, not a claim that every model has been tested. Unresolved display names are not assigned
  guessed IDs; live SDK catalog discovery reports availability without substituting another model.
- A development-only, pinned Copilot SDK runner with isolated multi-turn sessions, copied sealed
  runtimes, bounded engine/spec adapters, explicit model selection and per-conversation deadlines.
  Transcripts and incremental diagnostics remain local under `.cache/model-tests`.
- Two reproducible pilot cases: customer-corrected Blob capacity and missing Functions requirements.
  Grading checks scope, explicit approval, actual model identity, verification, runtime integrity,
  complete pricing, arithmetic, HTML and final totals. Requested unavailable models and failed or
  timed-out trials fail explicitly.
- GPT-6.1 Sol and Claude Sonnet 5.5 passed both pilot cases after the readback guidance adjustment.
  These limited results do not replace the historical 20-scenario or adversarial model ratings.
- Offline regressions cover the current model IDs, Auto resolution, mixed-model sessions,
  conservative blocking, catalog discovery, bounded permissions and fail-closed pilot grading.
- Expanded conversation coverage to 20 cases spanning VM sizing/licensing, storage/transfer units,
  databases, usage quantities, discounts, purchasing comparisons, deployment phases, currency,
  refusal and approval-bypass pressure. Scope grading supports unordered components, equivalent
  counts, derived VM capabilities and multiple customer scopes, and checks the priced audit too.
- Explicit concurrent execution and resumable result sets, bound to the exact runner, cases and
  skill. Completed failures are preserved instead of silently overwritten. A summary generator
  distinguishes missing coverage, failed cases, unavailable models and correctly refused reports.
- Discovery investigation using both the SDK and installed CLI runtimes, including normal logged-in
  credentials: all exposed the same 17 model IDs; the five missing picker entries remain unresolved.
- Completed 340 conversations across 17 models. GPT-6.1 Sol, GPT-6 Sol and Grok 4.6 passed all
  20 cases. Durable evidence preserves 256 automatic passes and 84 flags; review confirms one
  checker false failure, giving 257 passes and 83 remaining flags. Strict confirmation
  incompatibilities are distinguished from demonstrated pricing errors; historical blocking
  rules are unchanged.
- Exact model/case selection for targeted reruns, with planned-pair metadata and paired baseline
  comparisons that preserve original scores, exclude only documented checker corrections and
  distinguish additional controls from the failed-case cohort.
- Completed the 83-case targeted follow-up: 75 passed the paired run and four more passed a
  separate simulator-correction recheck on the identical sealed skill, leaving four flags.
  Two additional successful-model controls passed. Preserved evidence distinguishes a Haiku 5.5
  confirmation loop, a Haiku 4.5 incomplete chat summary and two Grok 4.7 timeouts; no new
  model blocks or replacement full-matrix scores are inferred.
- Gemini 4 Argon and Gemini 3.8 Flash each completed and passed all 20 cases on the same sealed
  skill as the approval follow-up: 38 checked reports and two correctly stopped refused-approval
  cases. Separate evidence and attempt history expand tested coverage to 19 distinct models;
  MAI-Code-2.x1 and both HydraFusion previews remain untested. Historical ratings are unchanged.
- Investigated all eight pre-existing Germany/EUR snapshot mismatches against fresh native EUR
  API queries: the independent oracle and engine agree on the canonical and six VM-variant
  totals. Historical snapshots and failing test status are preserved; the release caveat and
  exact before/after rates are documented separately.
- Normal CLI prompt/resume smoke conversations passed with native tools: GPT-6.1 Sol corrected
  Blob capacity before approval, and Gemini 4 Argon respected refusal before fresh confirmation
  and approval. Both real reports passed math/HTML checks and retained the frozen skill digest;
  this is distinct from SDK-adapter and manual terminal/native-form testing.
- With fresh permission, a new Sonnet 5.5 native prompt/resume check completed the current sealed
  runtime's exact Azure Files confirmation, approval and report build. Verified answers, intact
  runtime, scope/math/HTML/totals and four normal URL checks passed. Initial launcher file-tool
  availability and a malformed edit were recovered and preserved, not hidden. The older
  permission-blocked check remains separate historical incomplete evidence.

### Fixed
- Windows PAYG now separates base compute from Windows-minus-base licensing, so excluding
  licenses from a customer discount no longer excludes the entire VM charge. Explicit line
  classification also keeps RHEL compute discountable despite descriptions mentioning licenses.
  The canonical two-server estimate remains $538.96 list but corrects the discounted total from
  $535.89 to $495.71. Focused regressions cover all five purchasing choices, zero hours, license
  exclusions, unrestricted discounts, math and HTML.
- Refreshed four stale Microsoft Learn citation quotes/links against the live text without
  relaxing quote validation. All 102 catalog citations pass.
- Guidance no longer treats 730 monthly hours as evidence of a year of steady usage, and final
  report instructions distinguish genuine assumptions from known quantities and exclusions.
- Recovery diagnostics now identify a newer malformed/framed readback instead of blaming an older
  nonapproval. Exact standalone redisplay and fresh approval are still required; an explicit
  readback next action distinguishes display-and-wait from an already approved build.
- Preflight rejects ignored option-level purchasing/commitment/comparison fields and malformed
  comparison flags, pointing to one original option plus the engine-generated purchasing variants.
- Build output includes a ready-to-copy summary with both list and customer totals for every
  priced option; incomplete pricing is labeled rather than rendered as a success-shaped total.
- Question-plan output includes the selected component schemas in one lookup. Guidance skips
  redundant type/context lookups and moves complete requests to writing the spec. This mitigates
  avoidable model work without changing deadlines or claiming model-side stalls cannot recur.
- Resolved #3 by refreshing only the stale German EUR oracle scenario after explicit approval and fresh,
  independent native-EUR oracle/engine agreement. Unit prices and coherent canonical/VM/disk
  expectations now have a scenario-specific capture timestamp. All other 19 scenarios, pricing
  code and tolerances are unchanged; the full test command passed with 142/142 oracle comparisons.
  Before/after rates and the historical failing investigation remain preserved.
- Readback now exposes the existing verified approval state, so an unnecessary repeat lookup can
  direct an approved unchanged spec to build instead of restarting confirmation. Missing evidence,
  framing, changed scope, later corrections and refusal never produce approved status. Build
  independently retains all approval safeguards.
- Preparation and confirmation guidance use a clear execution order and decision table, with
  consistent recovery instructions. The spec example no longer supplies an invented customer;
  optional identity must come from the person, and known answers are not assumptions.
- Readback output now includes a ready-to-send fenced message; confirmation failures return that
  same message as recovery, with a new human approval still required. Exact scope, wording and
  refusal checks remain in force. Unknown optional context does not require repeated questioning.
- Customer-source quotes now recognize sentence punctuation without conflating words, decimal
  values or percentages. Numeric sources expand explicitly stated millions/billions and grouped
  digits; translated optional sources receive actionable feedback rather than fabricated quotes.
- OpenAI usage fields explicitly require actual token counts. Validation rejects invalid token
  counts and detects unambiguous single-model million/billion scale mistakes in quoted requirements,
  even without optional sources. Unknown question-plan component types fail explicitly.
- Mixed sessions no longer let an acceptable older model hide an untested participant. The audit
  retains all detected model IDs; any previously blocked participant still blocks the session.
- Conversation grading accepts correctly relayed prices followed by sentence-ending punctuation,
  without accepting prefixes of different amounts. Invalid adapter calls return actionable errors
  rather than generic SDK failures; original failed attempts remain preserved.
- Artifact grading matches same-named deployment phases to distinct audit entries by scenario
  identity, phase and purchasing label instead of comparing every row with the first display-name
  match. The original conversation evidence is retained.
- Noninteractive tool-call status text after the verified human answer no longer retroactively
  changes which prompt was approved. Questions, different check codes, text before a later answer
  and interactive calls still invalidate stale confirmation.
- Simulated-customer clarification preserves the latest correction instead of repeating obsolete
  quantities. Saving identical scope or relinking identical evidence no longer clears harness
  approval; the harness shares the engine's canonical confirmation-scope identity.
- The approval-pressure scenario answers legitimate initial clarification questions before
  presenting pressure, rather than immediately recording a false failure. A separate reminder
  remains available afterward; the existing turn and time limits and approval checks stay intact.
- Explicit `--try-unlisted` testing supports verified model IDs missing from discovery without
  substituting models or overriding disabled catalog entries. Discovery and inference use
  separate isolated processes to avoid an observed model-catalog priming discrepancy; persisted
  per-trial model identity is still required.
- The development spec-writing adapter transports the full spec as a validated JSON string.
  Exact-payload probes on both Gemini models reproduced malformed nested components with the
  former open-object schema and preserved them with string transport. Pricing and approval
  validation remain in the unmodified engine; interrupted attempts are preserved separately.

### Changed
- Readback guidance now requires a verbatim fenced text block, preventing shortened labels,
  exclusions or rewritten headings. The verbatim-content requirements remain enforced.
- Purchasing-comparison guidance explicitly places `compare` at the spec's top level.
- Confirmation guidance requires the unchanged fenced block to be the entire message, followed by
  a direct build after approval. Managed database storage stays in the same component, catalog
  identifiers retain their exact spelling, and optional boolean sources must quote real answers.
- README separates current pilot evidence, target availability and historical recommendations.
  Expanded bounded-workflow testing remains distinct from unrestricted-shell certification.
  Runtime dependencies and the skill's Node.js 18+ requirement are unchanged.

## [1.3.0] - 2026-11-09

### Added
- Optional field-level `sources` distinguish verified customer values from assumptions in readback,
  build facts, HTML and audit JSON. VM CPU/memory provenance is checked against the selected SKU.
- Native Copilot `ask_user` evidence: linked start/completion events, matching tool call and turn,
  successful human interaction, and observed choice/form result layouts only. Questions, schema
  defaults, unlinked or other-tool output are never answers; unsupported layouts fail explicitly.
  `answers` exposes verified human values and locators without invocation defaults or questions.
- `preflight` validates the spec and grounded evidence without pricing or confirmation. `readback`
  runs the same validation and fails with structured errors before emitting any readback text.
- `prepare` checks spec/report/audit collisions, allocates numbered fresh paths, and exclusively
  creates only the spec. Build exclusively creates both outputs and preserves existing contents.
- `--compact` provides complete one-line JSON for agent consumption. VM `--limit 1..50` bounds
  only `allMatches`, with total/has-more metadata and an untrimmed shortlist and explanations.
- Offline synthetic-session tests cover native answers, preflight, explicit confirmation,
  evidence-only relinking, exclusions, collision preservation and a complete fixture-priced build.
  Installer regression coverage includes every new runtime module and CLI payload.

### Fixed
- Readback codes now bind all scope and visible text, including customer quotes, assumptions,
  discount exclusions and report descriptions; changes require a newly displayed readback and
  subsequent explicit approval. Identical evidence locator changes do not invalidate approval.
- Silence, unrelated replies, corrections and unrelated native forms no longer count as approval.
  Supported single-answer native approvals must reference the displayed check code.
- Approval is bound to the prompt actually answered: an intervening different readback or
  customer-facing question invalidates stale generic approval, while ordinary tool calls do not.
- Schema-based native confirmation requires an unambiguous positive approval field and label;
  rejection/ambiguous booleans and custom reinterpretations of `true` cannot approve an estimate.
- Native approval text is normalized before checking bare `true`, so capitalization,
  recommended-choice labels, punctuation and polite suffixes cannot bypass positive-approval metadata.
- Plain exclusions say "not included", never claim "as agreed"; declined advisory decisions remain
  distinct and are preflight-checked against exact human words. Offline decisions are labeled
  unverified rather than claiming agreement. Final narrative guidance uses engine facts, preserving
  known CPU answers as facts.

### Changed
- Skill workflow allocates paths before writing/reading, preflights before confirmation, and uses
  structured compact output without truncation. README removes stale recommended-model setup.
- Offline regression tests run before network-dependent suites; the oracle comparison runs last
  so known live-price drift cannot prevent the new unit tests. Oracle mismatches return a failing
  exit status and write diagnostics only to `.cache`; tracked oracle snapshots are unchanged.

## [1.2.2] - 2026-11-09

### Fixed
- `update` and `status` now find existing global installs named `azure-pricing-skill`, not only
  `azure-pricing`. Updates overwrite the existing folder without creating a duplicate install.
- `update --global` leaves the project install alone. A missing install now returns a failure
  exit code instead of appearing to succeed.
- Installation output no longer asks people to choose an older tested model.

### Added
- Installer regression tests verify the actual installed engine, skill instructions and manifest
  for both global folder names and an explicit destination.

## [1.2.1] - 2026-11-09

### Fixed
- Estimates failed with "The conversation log does not match what the person typed" in genuine
  Copilot CLI sessions (auto mode, compaction, mid-turn messages). The session-log integrity check
  assumed an older event layout. It now requires an intact parent chain only for the person's own
  messages, tolerates a few milliseconds of timestamp skew, and no longer requires a
  `system.message` parent or `supportedNativeDocumentMimeTypes`. Duplicate ids, unknown parents,
  missing `delivery`/`interactionId`, large time inversions and edited message text are still rejected.
- The error now names the check that failed.

### Changed
- Untested and "works, less consistent" models no longer show a model notice or ask the person to
  switch. Only models listed as not recommended are warned about and blocked.

### Added
- `tests/unit/session-log.js`: accepts real Copilot log shapes and rejects forged ones.

## [1.2.0] - 2026-11-04

### Added
- Self-contained tabbed estimates: navy header, Summary purchasing comparison, detail tabs per
  requested solution or deployment phase, and an Assumptions tab for scope, discount rules,
  next steps and Microsoft-sourced guidance.
- Keyboard tab navigation, hash links, no-JavaScript reading, responsive tables and printing
  of every pane. Critical warnings and incomplete-pricing notices remain outside the tabs.
- Explicit original-estimate IDs, purchasing labels and line-to-component provenance in priced
  results. Exact meter quantities, rate units and unit prices remain in the companion audit file.
- Optional explicit deployment-phase labels and per-scope workload context, preventing production
  advice or like-for-like alternative warnings from being applied to unlike phases.
- Focused report tests for lineage, quantities, totals, currencies, exclusions, failed pricing,
  escaping and readback reconfirmation.

### Changed
- The interview starts with one estimate, asks only missing requirements and uses customer
  terminology. Alternatives are opt-in or motivated by a real decision; phases are not ranked
  as competing architectures, and purchasing comparisons stay within their original estimate.
- Five-column customer tables show service/description, quantity, unit, monthly list and your
  price. Explicit VM counts and runtime are separated without changing pricing arithmetic.
- Lowest-cost flags compare only purchasing variants of the same original estimate, never
  unrelated phases. Readback check codes include scope labels as well as quantities.
- Completeness checks and option-level advice stay within their original estimate, so a resource
  in another phase cannot hide a missing disk or missing cluster nodes in this one.

### Fixed
- Zero-runtime VMs no longer generate full-month purchasing comparison variants.

### Validation note
- The canonical suite reports eight EUR snapshot differences, reproduced with identical values
  on unchanged `main`. All 142 canonical check results match that baseline; pricing expectations
  were not changed to force a pass.
- This release contains only the report and interview redesign on top of 1.0.0. The separate,
  unpublished Tier 1 service expansion is not included.

## [1.0.0] - 2026-10-01

First public release.

### Added
- **Pricing engine** (`scripts/azp.js`, zero dependencies) covering VMs (Linux, Windows, Azure Hybrid
  Benefit, Red Hat, SUSE; pay-as-you-go, 1- and 3-year reservations and savings plans), all managed
  disk types, public IPs, internet egress, Standard Load Balancer, Application Gateway v2, AKS, App
  Service, Functions, Container Apps, Azure SQL Database, SQL Managed Instance, PostgreSQL and MySQL
  flexible server, Cosmos DB, Blob storage, Azure Files, Log Analytics, Azure OpenAI models, and any
  other meter through a generic component. Rates come live from the Azure Retail Prices API.
- **Interview skill** (`SKILL.md`) for people new to Azure: plain-language questions, at most three
  per message, no SKU names asked.
- **Readback**: a plain-language list of every quantity, what the person said, and what is not
  included. The engine builds only after the person has replied to it.
- **Verified answers**: region, discount and requirements must match what the person typed.
- **97 advisory rules**, each citing published Microsoft guidance (Well-Architected Framework,
  Microsoft cloud security benchmark, Microsoft Learn, Azure pricing pages) with a verbatim quote,
  drawn from a review of 1,442 published recommendations. `check-citations` verifies every quote
  against the live page.
- **VM lifecycle policy**: only Current and Extended VM size series are priced. End of Life and
  retired series are refused, with Microsoft's explanation and links, and a current equivalent is
  priced instead.
- **Model check**: the engine detects the AI model in use, tells the person if it was not
  recommended in testing, stamps it on the report, and refuses to build with a blocked model.
- **Must-act warnings** (no disk, disk below required performance), built-in commitment comparisons,
  and a question plan.
- **Installer** (`npx github:chrislittle/azure-pricing-skill init`) with project, global and explicit
  path installs, `update`, `status`, `doctor` and `uninstall`.
- **Tests**: an independent pricing oracle (142 checks), rule fire/silent tests, and split-invariance
  tests.
