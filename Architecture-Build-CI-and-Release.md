# Build, CI and release

[Home](Home) · [Architecture](Architecture)

Written against [d5aad1f44](https://github.com/transition-zero/tz-ps-conductor/commit/d5aad1f44) on 19 Nov 2026. The sections on the frontend, the desktop app, CI and releases were checked again against [4334c18e5](https://github.com/transition-zero/tz-ps-conductor/commit/4334c18e5) on 8 Dec 2026.

**In short.** Every task is a `make` target. The root `Makefile` holds the targets that span the subprojects, and each subproject has its own `Makefile`. A change must pass `make check` at the root. One pre-commit configuration covers the whole repository. Its git hooks run from the main checkout's `backend/.venv`, and that causes the traps in [The pre-commit and worktree traps](#the-pre-commit-and-worktree-traps). A pull request's test suites run through `ci.yml`, which chooses them from the changed paths and ends in one required check, `tests`. Everything that ships is built from one wheel, `tz-ps-conductor`. It is installed on a laptop, into the Docker image and into the desktop app's bundled Python. Releases are GitHub releases, made by a nightly workflow and by a manual one for release candidates, betas and stable releases.

## Set-up from a clean clone

### Prerequisites

| Tool | Why |
| --- | --- |
| Git, GNU Make, bash, curl | Every task is a `make` target over bash scripts. The secret-scan hook fetches its binary with curl. On Windows use Git Bash with a separately installed `make`, or WSL |
| [uv](https://docs.astral.sh/uv/) | Manages the backend's Python (3.13, from `backend/.python-version`), virtual environment and dependencies |
| Node 24 or later, pnpm 12 | `frontend/` and `frontend-sdk/` declare `engines.node >=24`; `desktop/` accepts `>=22.18 <23` or `>=23.6` |
| Docker | Optional: the image, and `make docker-postgresql` |
| Java | Only for `make -C backend grammar` and `grammar-check` |

### Install and run

```bash
git clone https://github.com/transition-zero/tz-ps-conductor.git
cd tz-ps-conductor
make install    # every subproject, and the git hooks
make dev        # backend :8080, frontend :5173; stays in the foreground
make check      # the gate a change must pass
```

- `make install` runs `uv sync --all-packages --all-extras` in `backend/`, installs the pre-commit hooks, then runs `pnpm install` in `frontend-sdk/`, `frontend/` and `desktop/`. Run all of it even if you work on only one subproject, because the backend step installs the hooks.
- `make dev` starts two servers. Open http://localhost:5173. The frontend proxies `/api` to the backend. Port 8080 serves the API only, not the app. `make servers-stop` stops the servers of `make dev` and `make docker-postgresql`.
- The dev backend runs from its own environment, `backend/.venv-serve`. It stores its data under `.context/tz_ps_conductor` in the checkout instead of `~/tz-ps-conductor`, so two checkouts or worktrees never share a warehouse (`backend/scripts/serve.sh`).
- `make dev CALLIOPE=1` adds the Calliope framework.
- After a change to `contracts/openapi`, run `make -C frontend-sdk api`. After a change to `contracts/grammar`, run `make -C frontend-sdk grammar`. See [HTTP API and contracts](Architecture-HTTP-API-and-Contracts).
- To run the app as it ships, run `make bundle`. It copies the built frontend into `backend/libs/tz_ps_app/src/tz_ps_app/static`. `tz-ps-conductor serve` then serves the app and the API from one process.

### The pre-commit and worktree traps

There is one set of git hooks for the repository: `pre-commit`, and `prepare-commit-msg`, which adds the `Signed-off-by` trailer. Every worktree runs them from the **main checkout's** `backend/.venv`. Three things follow.

1. **A partial sync of `backend/.venv` breaks commits.** uv's sync is exact, so a sync there with `--no-dev`, `--only-group` or `--package <member>` removes the `dev` group, and `pre-commit` with it. Every commit in every worktree then fails with "No module named pre_commit". To put it back, run `make -C backend install` in the main checkout. `make dev` and `make -C backend serve` run such a sync, but in `backend/.venv-serve`, so they leave `backend/.venv` alone (`backend/scripts/serve.sh`).
2. **Do not run `make install` in a worktree.** It repoints the hooks at that worktree's venv, and removing the worktree can then block commits in every checkout. In a worktree, run `uv sync --all-packages --all-extras` in `backend/`, then `make -C <dir> install` for `frontend-sdk`, `frontend` and `desktop`. A Claude Code session runs `scripts/install_git_hooks.sh` at start, which installs missing hooks from the main checkout only.
3. **Check that a commit landed.** A hook that reformats a file writes its fix to the working tree and aborts the commit. A later `git push` then reports success for the previous head. After committing, `git status --short` must be empty and `git log --oneline -1` must be your commit.

The Biome hooks run through `pnpm exec`, so they need `pnpm install` in their package first.

## Make targets

The root `Makefile` holds only targets that span subprojects and delegates to them.

| Root target | Does |
| --- | --- |
| `install` | Every subproject's install, and the hook |
| `dev` | The backend and the frontend dev servers; Ctrl-C stops both |
| `servers-stop` | Stops the servers of `dev` and `docker-postgresql` on ports 8080, 3000 and 5173 |
| `lint` | Every pre-commit hook over all files except the Biome hooks, then each pnpm package's own lint |
| `test` | Every subproject's unit tests |
| `check` | `lint`, `test`, the SDK's `drift`, `lock-check` and `typecheck`, the frontend's `typecheck`, `build` and `mocks-check`, and the desktop's `typecheck` and `build` |
| `bundle` | Builds `frontend/` and copies it into `tz_ps_app/static` |
| `e2e` | `make -C frontend e2e`: builds the frontend, then runs its Playwright journeys against `vite preview` and a real backend |
| `docker-postgresql`, `docker-postgresql-stop` | The PostgreSQL image against a PostgreSQL 18 container |
| `seed-with-the-last-release` | A storage root that the last published release filled, to open with this checkout's code |

| Subproject | Targets worth knowing |
| --- | --- |
| `backend/` | `install`, `serve`, `lint`, `lint-imports`, `test`, `test-bdd`, `test-bdd-postgresql`, `coverage`, `maintainability`, `mutation-check`; generators with a `-check` twin: `registry`, `calliope-registry`, `models`, `grammar`, `release-manifest`, `template-references`; `release VERSION=…`, `release-smoke` |
| `frontend/` | `dev`, `build`, `preview`, `lint`, `lint-fix`, `extract`, `typecheck`, `test`, `test-watch`, `routes`, `check`, `mocks-check`, `e2e`, `a11y-audit` |
| `frontend-sdk/` | `api`, `grammar`, `refresh`, `drift`, `lock-check`, `lint`, `typecheck`, `test`, `check` |
| `desktop/` | `build`, `start`, `payload`, `package`, `lint`, `lint-fix`, `typecheck`, `test` (plain Node), `smoke` (through Electron, against a real backend), `check` |

## Pre-commit hooks

All hooks are in the root [`.pre-commit-config.yaml`](https://github.com/transition-zero/tz-ps-conductor/blob/main/.pre-commit-config.yaml).

| Hook | Runs on | Does |
| --- | --- | --- |
| `sign-off` | The commit message (`prepare-commit-msg`) | `scripts/sign_off_commit_message.sh`: adds the `Signed-off-by` trailer that `dco.yml` requires |
| `trailing-whitespace`, `end-of-file-fixer`, `check-yaml`, `check-toml`, `check-merge-conflict`, `check-added-large-files` | All files | Hygiene |
| `check-action-pins` | Workflow files | `ci_scripts/check_action_pins.sh`: every action is pinned to a commit SHA |
| `trufflehog` | Staged files | `ci_scripts/trufflehog.sh`: secret scan with a pinned TruffleHog, fetched to a user cache on first use |
| `backend-ruff-check`, `backend-ruff-format`, `backend-mypy` | `backend/**/*.py` | Lint with fixes, format, type-check |
| `mypy-notebooks`, `nbstripout` | Notebooks in `backend/` and `docs/` | Type-check the listed notebooks, strip outputs |
| `backend-import-linter` | Backend Python and `pyproject.toml` | The package-boundary contracts |
| `backend-acceptance-layers` | Acceptance features and DSL | `tests/acceptance/check_layers.py` |
| `frontend-biome`, `frontend-sdk-biome`, `desktop-biome` | Each pnpm package | `biome check --write` |

Treat a real credential that a scan flags as compromised. Rotate or revoke it, then remove it. To suppress a false positive, add it to `.trufflehogignore`. The header of that file says how.

## Continuous integration

### Rules every workflow follows

These rules are written in [`.github/CLAUDE.md`](https://github.com/transition-zero/tz-ps-conductor/blob/main/.github/CLAUDE.md), and the workflow files follow them.

- **The workflow that runs a subproject's suite on `main` has a `push: paths:` filter,** with that subproject's Markdown negated, so a docs-only change runs none of them. `backend/ci_scripts/ci_changes.py` reads the same lists to choose a pull request's suites.
- **A test suite reaches a pull request only through `ci.yml`.** A suite workflow has `workflow_call`, never `pull_request`. `ci.yml`'s `tests` job is the one required test check. Beside it, only the unfiltered `lint.yml`, `secret-scan.yml` and `dco.yml` can be required.
- **A suite, and every workflow it calls, asks for at most `contents: read`.** A job that needs more permissions on `main` goes in a separate workflow that runs only on a push and calls the suite. For example, `backend-main.yml` calls `backend.yml` on a push to `main`. A pull-request job that needs more, such as the maintainability report, gets its own `pull_request` workflow outside `tests`.
- **`pull_request` has no `branches:` filter.** A stack merges rung by rung into the branch below, so a filter on `main` would test the bottom rung alone. `push` runs on `main` only.
- **The draft guard.** A draft pull request onto a feature branch skips the guarded jobs, which are the test matrices and most checks. A draft onto `main` runs them, and so does any pull request that is ready for review. `ready_for_review` is in `types:` so that marking a draft ready starts CI.
- **A pull request runs the PostgreSQL scenarios, the Calliope tests and each drift check only when it changes what they test.** `backend/ci_scripts/ci_areas.py` holds the paths, and a `postgresql` or `calliope` label opts a pull request in. A push to `main` runs everything, and a failure there opens the `main-tests` issue.
- **No workflow names a Python version.** `backend/ci_scripts/python_versions.py` reads it from `requires-python`.
- **Every action is pinned to a commit SHA**, checked by `lint-actions.yml` and the pre-commit hook.

### What a pull request runs

This diagram shows the workflows that a pull request starts. It also shows the suites that `ci.yml` calls for each set of changed paths. A push to `main` starts the same suites through their own `push` triggers.

```mermaid
flowchart TB
  PR["pull request"] --> LINT["lint.yml<br/>make lint"]
  PR --> SEC["secret-scan.yml<br/>TruffleHog"]
  PR --> DCO["dco.yml<br/>a sign-off on every commit"]
  PR -->|"workflow files"| PINS["lint-actions.yml"]
  PR -->|"backend"| MA["maintainability.yml<br/>report as a comment"]
  PR --> CI["ci.yml<br/>chooses the suites from the changed paths"]
  CI -->|"backend, contracts, docs/examples, scripts and more"| BE["backend.yml"]
  BE --> BT["backend-tests.yml<br/>reusable test jobs"]
  BE --> DR["backend-drift.yml<br/>drift and narrowing checks"]
  CI -->|"frontend, frontend-sdk, contracts"| FE["frontend.yml"]
  CI -->|"frontend-sdk, contracts, the app's lockfile"| SDK["frontend-sdk.yml"]
  CI -->|"backend, frontend, frontend-sdk, contracts"| E2E["e2e.yml"]
  CI -->|"desktop"| DK["desktop.yml"]
  CI --> GATE["tests<br/>the one required test check"]
  CRON["schedules"] --> NR["nightly-release.yml<br/>03.00 UTC daily"]
  CRON --> A11Y["a11y-audit.yml<br/>04.30 UTC daily"]
  CRON --> MUT["mutation-tests.yml<br/>Wednesdays"]
```

### The workflows

| Workflow | Starts on | Runs |
| --- | --- | --- |
| `lint.yml` | Every pull request and push to `main` | Installs the backend and the three pnpm packages, then the root `make lint`: every pre-commit hook, Biome for each package, and the Lingui catalogue check |
| `secret-scan.yml` | Every pull request and push to `main` | TruffleHog over the change |
| `dco.yml` | Every pull request | Checks that every commit carries a `Signed-off-by` trailer |
| `lint-actions.yml` | Workflow files | The SHA-pin check |
| `ci.yml` | Every pull request | The `changes` job lists the files that the pull request changes, and `ci_changes.py` matches them against each suite's `push: paths:`. `ci.yml` calls each suite that is needed. `tests` passes only if every needed suite passed |
| `backend-main.yml` | Push to `main` on the backend's paths | `backend.yml`, then opens, updates or closes the `main-tests` issue and posts a failure, or the first pass after one, to Slack |
| `backend.yml` | Called by `ci.yml` and `backend-main.yml` | The backend tests on Linux with the oldest supported Python, through `backend-tests.yml`; the drift checks through `backend-drift.yml`; on a push, the maintainability report |
| `backend-tests.yml` | Called by `backend.yml`, `nightly-release.yml` and `release.yml` | The unit suites (`libs` and `tests`, two shards each); the acceptance scenarios on git and SQLite (four shards), on PostgreSQL (four shards, Linux) and through the Python API (Linux); the Calliope tests in a job of their own, on one leg only; the `pypsa_weightings` notebooks (Linux); the `memory` tests only when the caller asks |
| `backend-drift.yml` | Called by `backend.yml`, `nightly-release.yml` and `release.yml` | The PyPSA and Calliope registry drift and narrowing checks, the release-manifest check, and the grammar drift check |
| `backend-reads-the-last-release-data.yml` | Called by `nightly-release.yml` and `release.yml` | Fills a storage root with the last published release, then reads it with this build |
| `maintainability.yml` | Pull requests from this repository that touch `backend/` | The maintainability report as a sticky comment |
| `frontend.yml` | Called by `ci.yml`; push to `main` on `frontend/`, `frontend-sdk/`, `contracts/` | Typecheck, build, `mocks-check`, a diff of the committed route tree, and Vitest in three shards |
| `frontend-sdk.yml` | Called by `ci.yml`; push to `main` on `frontend-sdk/`, `contracts/`, `frontend/pnpm-lock.yaml` | `make drift` (regenerate the client and parser and compare), `lock-check`, typecheck, lint, test |
| `e2e.yml` | Called by `ci.yml`; push to `main` on `backend/`, `frontend/`, `frontend-sdk/`, `contracts/` | `make e2e` in `frontend/`: Playwright against `vite preview` and a real backend |
| `desktop.yml` | Called by `ci.yml` and the release workflows; push to `main` on `desktop/` | Through `.github/actions/desktop-build`: the Node tests, the payload, the installer and a check that the update metadata is for the version's channel. Then, on Windows and Linux, a smoke test of the packaged app. On a push or pull-request build only, a test that updates the app in place to a next version from a local feed. A release call from `main` signs the Windows app and signs and notarises the macOS app |
| `build-wheel.yml` | Called by the release workflows | Bundles the frontend, checks the release manifest, builds the wheel and sdist, smoke-tests the wheel in a fresh virtualenv |
| `release.yml`, `nightly-release.yml`, `deploy-pages.yml` | See [Releases](#releases) | |
| `a11y-audit.yml` | Daily | Lighthouse's accessibility audit of the served app, light and dark; opens, updates or closes the issue labelled `a11y-audit` |
| `mutation-tests.yml` | Weekly | mutmut on each backend package through `backend/ci_scripts/mutation_kit`; a report, never a failure for surviving mutants |
| `sienna-runtime.yml` | Manual | A placeholder so the trigger exists on `main` |

The suites themselves are described on [Testing philosophy](Testing-Philosophy) and [Testing review](Testing-Review).

**Platforms.** A pull request tests the backend on Linux with the oldest supported Python only. Windows, macOS and the newer Python run in the nightly, where they gate the nightly release. A pull request from this repository labelled `windows` or `macos` adds that leg, on GitHub's `macos-15` for macOS. `desktop.yml` builds a pull request from this repository on Windows, Ubuntu 22.04 and `macos-15`, and one from a fork on Windows and Ubuntu only. The self-hosted Mac builds the desktop app on a push to `main`, and signs and notarises a release. Its runner group admits only named workflows that run from `main`, and two named workflows that run from a `nightly` branch.

### What gates a merge

The `code owners` ruleset requires the checks `lint`, `trufflehog`, `dco` and `tests`, one approving review and a code-owner review on a pull request into `main`. An organisation ruleset also requires every review thread to be resolved, and blocks force-pushes to `main`. The root `CLAUDE.md` adds these conventions, which no ruleset enforces:

- A rung of a stack needs at least one CodeRabbit review before it merges.
- A stack merges bottom-up.
- To bring `main` into a pull request under review, merge it. Do not rebase.
- Push a pull request once all its open comments are answered, not after each fix.

Dependabot (`.github/dependabot.yml`) watches GitHub Actions, the root `Dockerfile`, `backend/`, `frontend/`, `frontend-sdk/` and `desktop/`.

## What ships

### One wheel

The backend is a uv workspace of many packages, but one distribution is published: `tz-ps-conductor`. `backend/ci_scripts/generate_release_manifest.py` combines the third-party dependencies, entry points, scripts and packages from every shipped member's `pyproject.toml` into one generated file, `backend/release/pyproject.toml`, which is committed. The test helpers and the three Calliope packages are left out, and `postgresql` is the one extra the wheel offers. `make -C backend release-manifest-check` fails when the committed manifest is stale.

`make -C backend release VERSION=X.Y.Z` stages a copy with the version stamped in and runs `uv build`. The frontend is inside the wheel only if the root `make bundle` ran first.

This diagram shows how the one wheel reaches each way of deploying Conductor.

```mermaid
flowchart TB
  FE["frontend build"] -->|"make bundle"| ST["tz_ps_app/static"]
  WS["backend workspace members"] -->|"release manifest"| WH["tz-ps-conductor wheel"]
  ST --> WH
  WH --> L["Laptop<br/>uv tool install, then tz-ps-conductor serve<br/>git and SQLite under ~/tz-ps-conductor"]
  WH --> DG["Docker image, DATABASE=git<br/>git warehouse under /data"]
  WH --> DP["Docker image, DATABASE=postgresql<br/>external PostgreSQL, files under /data"]
  WH --> PY["Desktop payload<br/>standalone Python 3.13 beside the Electron app"]
```

### The Docker image

The root [`Dockerfile`](https://github.com/transition-zero/tz-ps-conductor/blob/main/Dockerfile) has three stages, each on a digest-pinned base.

1. **`frontend`**: Node and pnpm; copies `contracts`, `frontend-sdk` and `frontend`; runs `make bundle`.
2. **`wheel`**: uv with Python 3.13; `uv sync --locked`, the manifest check, then `make -C backend release` with the build argument `VERSION` (default `0.0.0+local`).
3. **Runtime**: a slim Python 3.13 image that installs the wheel alone and runs as the unprivileged user `10001:10001`, with `/data` as its volume, port 8080 for the app and API, and port 8081 for the MCP server.

The build argument `DATABASE` chooses the warehouse's database. The image installs support for that database only.

| `DATABASE` | Image holds | Config | Starts with |
| --- | --- | --- | --- |
| `git` (default) | git, with `/data` marked a safe directory | `deploy/config.git.json`: `warehouse_kind` `GIT` | Nothing more; mount storage at `/data` |
| `postgresql` | The wheel's `postgresql` extra and DuckDB's `postgres` extension; no git | `deploy/config.postgresql.json`: `warehouse_kind` `POSTGRESQL`, no database named | A replacement config naming `storage.warehouse_settings.url`, and `PGPASSWORD` |

Any other value stops the build. Both configs keep storage under `/data`, listen on `0.0.0.0:8080`, and log to the console and to `/data/logs`. `TZ_PS_CONDUCTOR_CONFIG` points at the config. To replace it, mount another file or pass JSON in that variable.

`deploy/entrypoint.sh` checks two things before it starts the server:

- `TZ_PS_CONDUCTOR_MODE` is `app` (the default, `tz-ps-conductor serve --no-open`) or `api` (`tz-ps-http`, the API alone).
- `/data` is writable.

If `/data/config.json` exists, it copies that file's `mcp.enabled` into the image's config. It then `exec`s the server so it is PID 1 and receives the container's SIGTERM. The storage back ends are on [Storage](Storage-‐-Warehouses-&-Stores).

`make docker-postgresql` tries the PostgreSQL image locally: `scripts/docker-postgresql.sh` starts a `postgres:18` container, builds the image and serves it on port 8080.

### The desktop payload

The desktop app carries a standalone Python with the same wheel installed. `desktop/scripts/payload.ts` builds it, and `desktop.yml` builds one installer per OS. The shell itself is on [Frontends and the desktop app](Architecture-Frontends-and-Desktop).

## Releases

A release is a GitHub release of this repository. It carries the wheel, the sdist, and for each OS the installer and electron-updater's metadata file. The Windows and macOS installers also have a blockmap, and macOS also has the zip that the updater downloads, with its blockmap. The Linux AppImage holds its blockmap inside it. The desktop app reads that metadata from the release, so the release is the update feed.

This diagram shows the nightly workflow and the manual release workflow, and the update channel each kind of release feeds.

```mermaid
flowchart TB
  subgraph Nightly["nightly-release.yml, daily from main"]
    N1["Plan the version, skip if main has not moved"] --> N2["Drift checks, and backend tests on Linux, Windows and macOS"]
    N2 -->|"all pass"| N3["build-wheel.yml"]
    N2 -->|"a failure, or the Mac offline"| N9["Open or update the nightly-tests issue, release nothing"]
    N3 --> N4["desktop.yml"]
    N4 --> N5["Publish the nightly pre-release"]
    N5 --> N6["Post to Slack, keep the newest 7"]
  end
  subgraph Manual["release.yml, started by hand from main"]
    R1["Plan the version from the tags"] --> RT["Drift checks, backend tests on Linux, Windows and macOS, the read of the last release's data, and the frontend suites"]
    RT -->|"all pass"| R2["build-wheel.yml"]
    R2 --> R3["desktop.yml"]
    R3 --> R4{"prerelease input"}
    R4 -->|"rc or beta"| R5["Publish a pre-release"]
    R4 -->|"none"| R6["Publish the release, marked Latest"]
    R6 --> R7["Delete that version's rc and beta releases"]
    R6 --> R8["deploy-pages.yml"]
  end
  N5 --> CN["Nightly channel"]
  R5 --> CP["Release Candidate or Beta channel"]
  R6 --> CS["Stable channel"]
```

| Kind | Started by | Tag | Wheel version | Metadata files |
| --- | --- | --- | --- | --- |
| Nightly | Schedule, 03:00 UTC, from `main` | `vX.Y.(Z+1)-nightly.YYYYMMDD` | `X.Y.(Z+1).devYYYYMMDD` | `nightly*.yml`, and copies named `latest*.yml` for older apps |
| Release candidate | `release.yml` with `prerelease=rc`, from `main` only | `vX.Y.Z-rc.N` | `X.Y.ZrcN` | `rc*.yml` |
| Beta | `release.yml` with `prerelease=beta`, from `main` only | `vX.Y.Z-beta.N` | `X.Y.ZbN` | `beta*.yml` |
| Stable | `release.yml`, from `main` only | `vX.Y.Z` | `X.Y.Z` | `latest*.yml` |

How the versions are planned:

- `release.yml` takes `bump` (`major`, `minor` or `patch`). `backend/ci_scripts/release_plan.py` bumps the newest release tag. It numbers a pre-release on from the last pre-release with the same label on that version. For example, after `v1.2.3`, `bump=minor prerelease=rc` gives `v1.3.0-rc.1`, then `v1.3.0-rc.2`, and a later `bump=minor` with no pre-release gives `v1.3.0`.
- A nightly follows the newest release by one patch. Its tag and its wheel version sort after `X.Y.Z` and before `X.Y.(Z+1)`.

What both workflows guarantee:

- **No tag without the builds.** The job that creates the tag and the release depends on the wheel and on the desktop builds chosen for that run, so a failed build leaves no tag. Pruning, the Pages deploy and the Slack post run after publishing.
- **Signed builds.** Both workflows call `desktop.yml` with `sign` set when they run from `main`, so every published release has a signed Windows app and a signed and notarised macOS app. The signing jobs run in the `release` environment, which admits only `main`.
- **The Mac is checked first.** A signing call checks the self-hosted Mac first: `desktop.yml`'s `mac-runner` job waits up to a minute for it and fails when it is offline, so nothing is released. The nightly checks the Mac at the start, in parallel with planning, and runs its macOS tests only if the Mac is online.
- **Tests before the build.** `release.yml` runs these test legs before it builds anything:
  - the drift checks;
  - the backend tests on Linux with every supported Python, and on Windows and `macos-15` with the oldest, each with the `memory` tests;
  - the read of a storage root that the last published release filled;
  - the frontend, frontend SDK and end-to-end suites.

  A failed or skipped leg releases nothing. A dry run runs the same legs.
- **One at a time.** Each workflow has a concurrency group, since two runs would compute the same version from the same tags.
- **A dry run.** `dry_run=true` builds and smoke-tests everything from any branch and publishes nothing. The desktop artefacts are kept for 14 days, and the wheel and sdist for the repository default of 90 days. A dry run from `main` also signs and notarises, so signing can be tested before a release.
- **Pruning.** A stable release deletes its own release candidates and betas with their tags, and the nightly keeps the newest seven nightlies.

The nightly is also the cross-platform test gate. It runs every drift check. It runs the backend tests on Linux with every supported Python, including the Calliope tests. It also runs them on Windows and GitHub's `macos-15` with the oldest supported Python. Every leg runs the `memory` tests. A failure, or the self-hosted Mac being offline, releases nothing that night and opens or updates the issue labelled `nightly-tests`, which the next passing night closes. One more leg reads a storage root that the last published release filled. It reports to the issue and to Slack, but the release does not wait for it.

`deploy-pages.yml` builds `frontend/` for GitHub Pages after a stable release. It deploys only when the repository variable `PAGES_API_BASE_URL` is set.

```bash
gh workflow run release.yml --ref main -f bump=minor -f prerelease=rc
gh workflow run release.yml --ref <branch> -f bump=patch -f dry_run=true
gh workflow run nightly-release.yml --ref <branch> -f dry_run=true
```

## Automation around the repository

### Claude Code

| Piece | Where | Does |
| --- | --- | --- |
| Session-start hook | `.claude/settings.json` | Runs `scripts/install_git_hooks.sh`, which installs the missing git hooks from the main checkout |
| Post-edit hook | `.claude/settings.json` | After an edit to a backend Python file, runs `ruff format`, `ruff check --fix` and `mypy` on it |
| `api-design-review` agent | `.claude/agents/` | Reviews the public API a change leaves behind |

### CodeRabbit

`.coderabbit.yaml` leaves generated files out of review. It also turns off two things:

- the docstring checks, which ask for the opposite of the repository's comment rules;
- CodeRabbit's own Biome, which cannot load the nested config.

The plan allows one review an hour, and CodeRabbit reviews every push. So each pull request gets one review cycle. Once its findings are answered, post `@coderabbitai pause` on it.

### Designs and examples

- **Specs.** A design goes to `docs/specs/YYYY-MM-DD-<topic>-design.md` and is committed with the work it describes, so a reviewer reads both in one pull request. Implementation plans stay out of git. A feature larger than one pull request is an epic, and no sub-issues are created until the owner approves it.
- **Examples.** `docs/examples/` holds notebooks for PyPSA (40 folders), Calliope, a workflow and an unsupported framework. Pre-commit type-checks and strips them, and `backend/tests/test_examples_notebooks.py` runs them.

## Known gaps and debt

- **`README.md` gives the wrong Node version.** It says Node 22.18 and "CI uses 22". `frontend/` and `frontend-sdk/` need 24, and their workflows use 24.
- **`README.md` understates what `make check` runs.** It says lint, tests, typecheck and build. `make check` also runs the SDK's `drift` and `lock-check` and the frontend's `mocks-check`.
- **Releases depend on one self-hosted Mac.** If it is offline the nightly releases nothing, and `desktop.yml` needs the `RUNNER_STATUS_TOKEN` secret to check it.
- **The Linux executable keeps the product's former name,** `tz-ps-composer-desktop` in `desktop/electron-builder.yml`.
