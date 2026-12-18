# Testing review, November 2026

[Home](Home) · [Architecture](Architecture)

Written against [d5aad1f44](https://github.com/transition-zero/tz-ps-conductor/commit/d5aad1f44) on 19 Nov 2026. The sections on the frontend, the desktop app, CI and releases were checked again against [4334c18e5](https://github.com/transition-zero/tz-ps-conductor/commit/4334c18e5) on 8 Dec 2026.

**In short**

- The backend collects 12,900 tests, with about 1.6 lines of test for each line of production code. The JavaScript trees add about 6,900 test call sites.
- The strongest parts are the contract suites that run on real engines and the tests that check the suite's own rules. The suite also tests failure modes, such as a killed solve, memory use and data narrowing.
- Between 24 Oct and 19 Nov 2026, 15 of 27 scheduled nightlies failed, in three streaks. The nightly is the routine run for Windows, macOS, the newer Pythons and the memory job.
- Mutation testing reports partial results: 18 of 20 packages in the latest run, with 5,120 surviving mutants. No run has finished for every package, and by design it blocks nothing.
- Pull-request and nightly testing publish no combined coverage figure and enforce no minimum.

[Testing philosophy](Testing-Philosophy) explains the principles. This page counts what exists and assesses it.

## Method

- **Backend test counts** are from `uv run --no-sync pytest --collect-only -q -p no:cacheprovider` in `backend/`, grouped by path. It collected 12,900 tests and ran none.
- **Backend file counts** are tracked files (`git ls-files`) named `test_*.py`. Helpers and `conftest.py` files are not counted.
- **JavaScript counts are call sites, not collected cases.** They are matches of `\b(it|test)\s*\(` in tracked `*.test.ts(x)` files (unit) and `*.spec.ts` files (journeys and desktop). `it.each` tables and Playwright projects expand them at run time.
- **Line counts** are `wc -l` over tracked files. Backend production lines include the generated models and parser. Frontend source lines are the non-test `.ts` and `.tsx` files under `frontend/src`, without the generated `routeTree.gen.ts`; journey lines are every file under `frontend/e2e/`.
- **JavaScript counts and lines** are from [4334c18e5](https://github.com/transition-zero/tz-ps-conductor/commit/4334c18e5) on 8 Dec 2026. Every other count is from d5aad1f44.
- **CI statistics** are from `gh run list` and `gh run view` on 19 Nov 2026. Each gives its date range.
- This review ran no test suite and no coverage run.

## Inventory

### Backend, by location

| Suite | Location | Files | Collected tests | What it covers |
|---|---|---|---|---|
| Old acceptance | `backend/tests/features/`, `backend/tests/steps/` | 104 features, 94 step modules | 1,942 (from 1,251 scenarios) | The HTTP API and the library, in-process |
| Four-layer acceptance | `backend/tests/acceptance/` | 8 features (a ninth, a protocol probe, is under `support/probes/`) | 117 (57 scenarios, plus tests of the DSL, drivers and support) | Snapshot weightings and weighted solves, on a real server |
| Contract | `backend/tests/contract/` | 7 | 44 | Status codes, routes, problem slugs, one memory bound |
| App-level pytest | `backend/tests/test_*.py` | 119, plus the old suite's entry point `test_features.py` | 2,196 | The library, durability, memory, workflows, notebooks, CI scripts |
| Library suites | `backend/libs/*/tests/` | 262 | 8,601 | Each workspace member alone |

Of the 2,196 app-level tests, 497 are the compile checks of `test_source_compiles.py` and 102 are notebook cases, of which 39 are skipped by default.

### Backend, by library

| Package | Source lines | Collected tests | Test lines | Test to source |
|---|---|---|---|---|
| `tz_ps_datawarehouse` | 27,721 | 5,021 | 37,065 | 1.34 |
| `tz_ps_workflow` | 7,564 | 803 | 11,175 | 1.48 |
| `tz_ps_models` | 8,068 | 663 | 6,399 | 0.79 |
| `tz_ps_expressions` | 4,112 | 448 | 1,917 | 0.47 |
| `tz_ps_pypsa` | 13,653 | 322 | 3,838 | 0.28 |
| `tz_ps_runner` | 2,826 | 264 | 4,871 | 1.72 |
| `tz_ps_solver_pypsa` | 2,548 | 235 | 4,533 | 1.78 |
| `tz_ps_calliope` | 3,403 | 159 | 1,681 | 0.49 |
| `tz_ps_durable_runner` | 1,619 | 115 | 3,363 | 2.08 |
| `tz_ps_http` | 8,124 | 83 | 1,505 | 0.19 |
| Eleven smaller members | 7,661 | 488 | 8,011 | 1.05 |
| `tz_ps_conductor` (`backend/src/`) | 10,442 | tested from `backend/tests/` | | |

- **Totals:** about 97,700 production lines and 158,100 test lines (84,400 in the libraries, 58,600 of Python and 15,100 of Gherkin in `backend/tests/`).
- **Generated code lowers two ratios:** `tz_ps_pypsa` is mostly generated models, and `tz_ps_expressions` includes its generated parser.
- **`tz_ps_http` is tested mainly from outside:** the acceptance suites exercise it, so its own ratio of 0.19 understates its cover.

### Backend markers and lists

| Item | Count |
|---|---|
| `calliope` tests | 468 |
| `slow` tests | 104 |
| `inspects_code` tests | 64 |
| `memory` tests | 58 |
| `mutation_kit` tests | 42 |
| `pypsa_coverage` notebooks (7 also `pypsa_weightings`) | 39 |
| `skip` and `skipif` sites | 71 |
| `sleep(` sites in test code, including child scripts | 72 |
| `backend/tests/postgresql_expected_failures.txt` | 66 entries, all strict |
| `backend/tests/acceptance/http_expected_failures.txt` | 0 entries |
| `backend/tests/function_verbs_allow_list.txt` | 262 entries, with the count pinned in the test |

The 66 PostgreSQL expected failures have three reasons: the PostgreSQL warehouse keeps no run values yet (55), it refuses a network rename, #1134 (10), and it reuses version ids for a network created again, #1412 (1).

### Frontends, SDK and desktop

| Suite | Framework | Files | Call sites | Test lines to source lines |
|---|---|---|---|---|
| `frontend` unit | Vitest, Testing Library, MSW, axe-core | 193 | 6,344 | 200,332 to 126,454 |
| `frontend` journeys | Playwright, one shared backend | 20 specs, no visual baselines | 87 | 6,251 |
| `frontend-sdk` | Vitest | 8 | 18 | 555 to 2,284 hand-written |
| `desktop` | Playwright Test, projects `node`, `app`, `update` | 19 specs | 433 | 12,517 to 7,617 |
| Accessibility | Lighthouse, light and dark | `frontend/scripts/a11y-audit.ts` | every page a crawl finds | |

### Coverage and mutation

- **Coverage on pull requests and the nightly.** `[tool.coverage.run]` in `backend/pyproject.toml` names 21 source packages. There is no `fail_under` and no upload. CI passes `--cov` on Linux, and each shard prints only its own part to its log.
- **Coverage weekly.** `mutation-tests.yml` runs the suite in four parts with test contexts, combines them and uploads the data as the `mutation-coverage` artefact. Its summary holds no coverage percentage.
- **Coverage in JavaScript.** No pnpm package has a coverage script or target.
- **Mutation.** `backend/mutation.toml` lists 21 packages, every one but `tz_ps_testing`. The design (`docs/specs/2026-10-27-mutation-testing-design.md`) lists "a score that fails a run" as a non-goal. The `report` job runs whenever the coverage job passed, so it publishes the packages that finished even when another failed.

Mutation results of the latest run (18 Nov 2026, manual dispatch, commit `2440c350c`), from its `mutation-results` artefact:

| | Count |
|---|---|
| Packages reported | 18 of 20. `tz_ps_datawarehouse` was cancelled and `tz_ps_expressions` failed |
| Mutants killed | 16,157 |
| Mutants that survived | 5,120 |
| Mutants no test reaches (`no_tests`) | 6,793, of which 2,708 are in `tz_ps_http` |
| Mutants not yet run | 8,369, mostly `tz_ps_conductor` (5,850) and `tz_ps_workflow` (2,367) |
| Timeouts | 517, of which 457 are in `tz_ps_workflow` |
| Packages with a complete kill matrix | 1 (`tz_ps_app`) |

Of the mutants that were tested and gave a verdict, 76% were killed. This review did not analyse the `no_tests` figure further. Most tests of `tz_ps_http` are in suites outside its own package.

## Which workflow runs what

This diagram shows each trigger, the workflow it starts and the suites that workflow runs.

```mermaid
flowchart LR
    PR["Pull request or push to main"]
    NIGHT["Nightly, 03:00 UTC"]
    WEEK["Wednesday, 00:00 UTC"]
    DAILY["Daily, 04:30 UTC"]

    PR --> LINT["lint.yml<br/>pre-commit, ruff, mypy, Biome, import-linter"]
    PR --> MAINT["maintainability.yml<br/>radon maintainability gate"]
    PR --> CI["ci.yml<br/>chooses the suites by path, then the tests check"]
    CI --> BE["backend.yml"]
    CI --> FEW["frontend.yml<br/>Vitest in 3 shards, typecheck, build"]
    CI --> SDKW["frontend-sdk.yml<br/>drift, lock-check, Vitest"]
    CI --> E2EW["e2e.yml<br/>frontend journeys"]
    CI --> DESK["desktop.yml<br/>node, app and update specs on up to 3 systems"]

    BE --> BT["backend-tests.yml<br/>Linux, floor Python"]
    BE --> DRIFT["backend-drift.yml<br/>registry, grammar and manifest drift, narrowing"]

    BT --> J1["libs suites, 2 shards"]
    BT --> J2["tests suites, 2 shards"]
    BT --> J3["bdd-git-sqlite, 4 shards"]
    BT --> J4["bdd-python"]
    BT --> J5["bdd-postgresql, 4 shards"]
    BT --> J6["calliope shard"]
    BT --> J7["pypsa-weightings notebooks"]

    NIGHT --> NR["nightly-release.yml"]
    NR --> BTN["backend-tests.yml<br/>Linux on every Python, Windows, macOS, plus memory"]
    NR --> DRIFT
    NR --> WHEEL["build-wheel.yml<br/>wheel smoke test"]
    NR --> DESK

    WEEK --> MUT["mutation-tests.yml<br/>kit tests, coverage, mutmut, kill matrix"]
    DAILY --> A11Y["a11y-audit.yml<br/>Lighthouse"]
```

- **One definition.** `backend-tests.yml` defines every backend test job once. `backend.yml`, `nightly-release.yml` and `release.yml` call it.
- **Pull requests run Linux on the floor Python.** A `windows` or `macos` label on a pull request from this repository adds that leg, on the floor Python. This review did not measure how often the labels are used. The dedicated `memory` job runs only when the calling workflow asks for it, and only `nightly-release.yml` and `release.yml` ask.
- **Suites by path.** `ci.yml` calls each suite whose `push: paths:` the pull request's changes match, and its `tests` job passes only if every needed suite passed. A suite's test jobs skip a draft pull request into a branch other than `main`. `lint.yml`, `secret-scan.yml` and `dco.yml` are unfiltered.
- **Desktop is the exception on platforms.** `desktop.yml` runs on Windows, Ubuntu and GitHub's `macos-15` for each pull request from this repository that touches `desktop/**`, and on Windows and Ubuntu for one from a fork.

[Architecture-Build-CI-and-Release](Architecture-Build-CI-and-Release) describes the workflows themselves.

### CI statistics

| Workflow | Sample and date range | Result |
|---|---|---|
| `backend.yml` | 100 runs, all on 19 Nov 2026 | 93 passed, 7 failed. The 41 full runs took a median of 19 minutes, at most 30 |
| `e2e.yml` | 50 runs, 19 Nov 2026 | 30 passed, 3 failed, 16 skipped, 1 cancelled. One of 9 pushes to `main` failed. Median 9 minutes |
| `frontend.yml` | 50 runs, 19 Nov 2026 | 31 passed, 4 failed, 15 skipped. Median 8 minutes |
| `desktop.yml` | 50 runs, 18 to 19 Nov 2026 | 35 passed, 5 failed, 10 skipped. Median 39 minutes |
| `nightly-release.yml`, scheduled | 27 runs, 24 Oct to 19 Nov 2026 | 12 passed, 15 failed. The first finding below breaks these down |
| `mutation-tests.yml` | 7 runs, 4 to 18 Nov 2026 | 0 passed whole, 4 failed, 3 cancelled. 4 of the 7 published a `mutation-results` artefact |
| `a11y-audit.yml`, scheduled | 35 runs, 15 Oct to 19 Nov 2026 | 31 passed, 4 failed |

This review did not classify the pull-request failures, so those rows say nothing about flakiness.

## Strengths

This review checked each of these in the code.

1. **Adapters are tested by contract on real engines.** One suite runs against the JSON, git and PostgreSQL warehouses, through sync and async forms, with a real embedded PostgreSQL on every pull request. The in-memory object store used as a fake passes the same `ObjectStoreContract` as the real one.
2. **The suite guards itself.** `test_shards.py` checks that the primary CI selectors, plus the mutation-kit selector, collect every test id once. Other jobs run some scenarios a second time, on PostgreSQL and through the Python driver. Tests check that the drift jobs have no `if:` condition. Expected failures are strict and checked for stale names. The verb allow-list has a pinned length. `check_layers.py` lints the acceptance layers.
3. **It tests failure modes that are usually left out.** A solve killed mid-run and recovered by a second runtime. Memory bounded for each value in a child process. A registry bump that would make stored networks unreadable. A file written by an older PyPSA. A desktop update from one packaged version to the next.
4. **Stored data has upgrade tests.** `backend/libs/tz_ps_datawarehouse/tests/` holds 21 migration test modules, and `backend/tests/fixtures/before_snapshot_weightings/` holds an older warehouse in all three formats. This review did not assess their depth.
5. **Journeys run against a real backend.** The `frontend` journeys drive the built app through `vite preview`, which proxies `/api` to a real `tz-ps-conductor serve` on a git warehouse.
6. **Numbers have an external oracle.** The notebook ports and `backend/ci_scripts/compute_template_references` compare solved values with PyPSA's own.
7. **Reported flakes get closed.** All six issues with "flaky" in the title are closed (#808, #935, #1430, #1724, #1734, #1759).

## Findings

The findings are in order of priority. This review checked each "Evidence" item. Each "Inference" is a judgement based on the evidence.

**On the order of the first two.** The nightly is first because it failed repeatedly on `main`, on the platforms the desktop app ships for. The same two jobs failed on four nights in a row. Mutation testing is Medium, not High, because it publishes results for most packages. That it blocks nothing is a recorded design decision, not a fault. What it lacks is a complete run and a use for its output.

### High

#### 1. The nightly goes red in streaks, and is the routine run on Windows, macOS and the newer Pythons

- **Evidence, the counts.** From 24 Oct to 19 Nov 2026 there were 27 scheduled runs: 12 passed and 15 failed. The first three (24 to 26 Oct) contained no backend test jobs, so 24 nights ran the test matrix and 15 of those failed. Since 6 Oct there were 45 scheduled runs and 30 passed. This review did not check whether the earlier nights ran the test matrix, so they are not evidence of test health.
- **Evidence, the streaks.** All 15 failures fall in three streaks: 30 Oct to 8 Nov (10 nights), 11 to 13 Nov (3) and 16 to 17 Nov (2). The last two nights passed.
- **Evidence, the failing jobs.**
  - 30 Oct to 2 Nov: the same two jobs failed each night, `tests-linux / test (3.14, tests)` and `tests-windows / test (3.13, tests)`.
  - 3 to 7 Nov: a different set each night, across the library shards on Windows and macOS and the acceptance jobs on Linux, Windows and macOS.
  - 12 to 17 Nov: `tests-macos / bdd-git-sqlite` twice, `tests-linux / memory` on both Pythons once, and a macOS and a Windows shard once.
  - Three failed nights (6, 8 and 11 Nov) had no failing backend test job: one failed in `desktop / package`, two only in `alert`.
  - Of the 12 nights with a failing backend test job, Windows failed on 9, Linux on 6 and macOS on 5.
- **Evidence, the reruns.** A manual run on `main` passed the same day on 3, 4, 6, 7, 12, 13, 16 and 17 Nov. Ten issues carry the `nightly-tests` label for November, nine of them titled "Nightly backend tests fail", and each was closed within about a day.
- **Not determined.** Whether each red night was a product regression, a flaky test or a runner fault. Whether each same-day green run followed a fix or was a rerun of the same commit. The four identical nights from 30 Oct point to a real failure rather than a flake, but this review did not read the logs.
- **Inference.** A backend regression on Windows, macOS or a newer Python is normally found the night after it merges. The `windows` and `macos` labels exist to find it earlier, but only when someone applies them.
- **Action.** For each streak, read the first failing job's log and compare the commit with that of the same-day run that passed. That separates flake from quick fix. Then act on the result: a cheap Windows shard on every pull request if most were regressions, or fixes to the tests if most were flakes. Make the `alert` job's failure distinct from a test failure.

### Medium

#### 2. Mutation testing reports results, but no run has finished and nothing uses them

- **Evidence.** All 7 runs between 4 and 18 Nov 2026 ended failed or cancelled. Four of them ran the `report` job and uploaded `mutation-results`. In the latest, 18 of 20 packages reported: 16,157 mutants killed, 5,120 survived, and one kill matrix is complete. `tz_ps_datawarehouse`, the largest package, was cancelled, and `tz_ps_expressions` failed. `workflow_dispatch` takes no inputs, so a manual run always starts every package. `backend/mutation.toml` names `mutation_equivalents.jsonl`, and no such file is tracked.
- **Inference.** The 5,120 survivors are the only recorded measure of whether tests discriminate, and nothing yet reads them. The design describes an agent that would read them, but lists that agent as a non-goal.
- **Action.** Add an optional package input to the workflow, validated against `mutation.toml`, keeping the coverage and combine stage. Use it to get `tz_ps_expressions` and `tz_ps_datawarehouse` through. Then pick one small package with a complete matrix and work its survivors, to learn what the output is worth before setting any policy.

#### 3. Pull-request and nightly testing give no combined coverage figure

- **Evidence.** There is no `fail_under` and no upload step in `backend-tests.yml`. `--cov` prints one shard's part to that job's log. The weekly mutation workflow does combine and upload backend coverage, but its summary reports no percentage. No JavaScript package has a coverage script.
- **Action.** Add a line for each package to the weekly report summary from the data it already combines. Decide on a ratchet afterwards.

#### 4. No conformance suite runs over every installed framework

- **Evidence.** This review found no suite that applies one set of checks to each framework that `Framework.list_frameworks()` returns. The framework features and each framework package's own tests name PyPSA or Calliope. [Adding a framework](Adding-a-Framework) lists the same gap.
- **Inference.** A contract that a new framework breaks is caught only by tests its author thinks to write.
- **Action.** Add a parametrised suite over `Framework.list_frameworks()` that checks, for each: `list_network_problems` does not raise, `build_component` round-trips, and `revision` is stable.

#### 5. Test results gate a merge through one required check

- **Evidence.** `ci.yml` calls every suite a pull request's changes need, and its `tests` job passes only if each needed suite passed. `.github/CLAUDE.md` names `tests` as the one required test check, and `ci.yml` says the `code owners` ruleset requires it on a pull request into `main`. The rulesets themselves were not read.
- **Action.** None.

#### 6. The acceptance migration is about 5% done

- **Evidence.** 57 scenarios are in the four-layer suite and 1,251 in the old one. The old suite runs through `TestClient`, so it does not test the deployed process. Its 94 step modules share one namespace, where a duplicate name silently overwrites another. `backend/tests/component/` does not exist.
- **Inference.** HTTP status and slug checks are likely duplicated across the old features, `backend/tests/contract/` and `tz_ps_http`'s own tests. The amount was not measured.
- **Action.** Set a stop point or a timebox for the conversion. Now, add a collection-time check that fails on a duplicate step wording or fixture name in `backend/tests/steps/`.

#### 7. The frontend journeys share one backend and have no visual baselines

- **Evidence.** 20 specs with 87 journey call sites (`frontend/e2e/`). One worker runs them against one backend on one warehouse in a fixed temporary folder, which the config's own comments call a shortcut (`frontend/playwright.config.ts`). CI retries a failed test once, without `failOnFlakyTests`. There are no visual baselines: `frontend/CLAUDE.md` puts side-by-side screenshots in the pull request in their place.
- **Action.** Set `failOnFlakyTests`, and give each worker its own server and warehouse so the journeys can run in parallel.

#### 8. Some contract tests skip a guarantee the rule says to assert

- **Evidence.** There are 14 `pytest.skip("this backend ...")` calls in `backend/libs/tz_ps_datawarehouse/tests/`: 6 in `test_run_values_contract.py`, 4 in `test_added_run_values_contract.py`, 3 in `conftest.py` and 1 in `test_warehouse_derived_values_change.py`. Eight skip a guarantee the backend does not keep: run values (6) and rename (2). The other six have a premise that needs a particular backend: three test the refusal on a backend that does keep run values, two need a document store, one needs series. The rule in `backend/CLAUDE.md` is written about `keeps_every_version`, which the suite does assert. Separately, 55 of the 66 PostgreSQL expected failures are one missing capability.
- **Inference.** A skip does not fail when the backend gains the capability. The strict expected-failure list does.
- **Action.** Replace the run-value and rename skips with assertions of the refusal. Track the 66 as a burn-down on the PostgreSQL work.

#### 9. No dedicated load or property-based suite was found

- **Evidence.** No benchmark or load-test files are tracked. Neither `hypothesis` nor `fast-check` is a dependency. Specific risks are covered: the memory bounds, `test_import_at_scale.py`, path encoding (`test_paths.py`), unreadable and malformed imports (`backend/tests/features/network_file_imports.feature`) and path redaction in problem documents (`backend/libs/tz_ps_http/tests/test_problem_detail.py`). This review did not survey other security tests.
- **Inference.** A latency regression would show only as a slower CI job. `frontend/CLAUDE.md` states that the repository will be public, which raises the value of hostile-input tests.
- **Action.** Measure the gaps in the existing negative tests first. Then add budgets that count operations (git calls or SQL statements) for the hot reads, and property tests for the expression parser and the path encoders.

### Low

#### 10. Fixed sleeps and timing

- **Evidence.** 72 `sleep(` sites, many of them child scripts holding a process open. Three steps in `steps/run_cancellations.py` and `steps/api_lifecycle.py` sleep a fixed time, against the waits rule. `desktop/tests/app.spec.ts` has two `waitForTimeout(500)` calls. Closed issues #1430 and #1952 were both failures under load.
- **Action.** Extend the waits rule to `libs/*/tests`. Replace the three steps and the two desktop timeouts with waits on a condition.

#### 11. Most PyPSA coverage notebooks run only on demand

- **Evidence.** 32 of 39 are skipped without `--pypsa-coverage`, and no schedule runs them. `docs/examples/pypsa/COVERAGE.md` records no run date, by rule.
- **Action.** Run them weekly on a schedule and open an issue on failure, as the nightly does.

#### 12. CI volume, and browser scope

- **Evidence.** 100 `backend.yml` runs in about ten and a half hours on 19 Nov 2026, each with about 15 jobs. `tz_ps_datawarehouse` is 39% of collected backend tests. By design, the journeys run only Chromium, at one viewport.
- **Action.** Review the slowest tests from `--durations=30`, which each job already prints. No action on browsers now.

## Recommended next steps

| Step | Finding | Priority | Size |
|---|---|---|---|
| Classify each nightly streak from its first failing log and the same-day green run | 1 | High | Small |
| Act on that: a Windows shard on pull requests, or fix the flaky tests | 1 | High | Medium |
| Add a package input to the mutation workflow, and get the two missing packages through | 2 | Medium | Small |
| Work the survivors of one package with a complete matrix | 2 | Medium | Medium |
| Add coverage for each package to the weekly summary | 3 | Medium | Small |
| Add a conformance suite over every installed framework | 4 | Medium | Medium |
| Fail collection on a duplicate step wording or fixture name | 6 | Medium | Small |
| Set `failOnFlakyTests` on the journeys, and give each worker its own server | 7 | Medium | Medium |
| Replace the run-value and rename skips with assertions | 8 | Medium | Small |
| Schedule the PyPSA coverage notebooks weekly | 11 | Low | Small |
| Remove the fixed sleeps the waits rule forbids | 10 | Low | Small |

## Known gaps and debt

- **`backend/mutation.toml`** names an equivalents register, `mutation_equivalents.jsonl`, that is not in the repository.
- **`.github/workflows/mutation-tests.yml`** takes no inputs, so one package cannot be run alone in CI.
- **`backend/tests/test_import_at_scale.py`** and `test_reads_the_file_itself.py` skip cases when a local fixture file is absent, so those cases never run in CI.
- **`frontend/playwright.config.ts`** marks two behaviours as shortcuts: the warehouse outlives the run, and a second concurrent run can wipe it.
- **Not verified:** the wiki walkthroughs, the depth of the migration tests, and which checks the organisation rulesets require.
