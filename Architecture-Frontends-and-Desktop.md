# The frontend and the desktop app

[Home](Home) · [Architecture](Architecture)

Written against [d5aad1f44](https://github.com/transition-zero/tz-ps-conductor/commit/d5aad1f44) on 19 Nov 2026. The sections on the frontend, the desktop app, CI and releases were checked again against [4334c18e5](https://github.com/transition-zero/tz-ps-conductor/commit/4334c18e5) on 8 Dec 2026.

**In short.** Conductor has one React single-page app and one Electron shell. `frontend/` is the app: the wheel, the Docker image and the desktop app all serve its build from the same origin as the API. It calls the API only through `frontend-sdk/`, a client generated from the OpenAPI contract. `desktop/` is an Electron shell that carries its own Python. It starts the same `tz-ps-conductor serve` as a child process and shows the web app in a window. It updates itself from GitHub releases on one of four channels.

## The three packages and how they relate

This diagram shows which package depends on which, and what each shipped artefact is built from.

```mermaid
flowchart LR
  CT["contracts/openapi and contracts/grammar"] --> SDK["frontend-sdk<br/>@tz-ps-conductor/sdk"]
  SDK -->|"file dependency"| FE["frontend<br/>the React app, port 5173"]
  FE -->|"make bundle"| ST["tz_ps_app/static"]
  ST --> WH["wheel and Docker image"]
  ST --> PL["desktop payload"]
  DT["desktop<br/>Electron shell"] -->|"spawns and shows"| PL
```

Each directory has its own `CLAUDE.md` with its rules, its own `Makefile`, and its own `pnpm-lock.yaml`. There is no pnpm workspace across them: the app holds a copy of the SDK that only its own pnpm updates.

| Package | Node | Stack | Shipped |
| --- | --- | --- | --- |
| `frontend/` | `>=24` | React 19, Vite 8, TypeScript 7, TanStack Router, Query and Form, Lingui, shadcn on Base UI, Tailwind 4, Zustand, AG Grid Community, TanStack Charts, MapLibre, Tiptap, Biome | Yes |
| `frontend-sdk/` | `>=24` | Orval, antlr-ng, TypeScript source with no build | Inside the app |
| `desktop/` | `>=22.18 <23` or `>=23.6` | Electron 45, electron-builder 26, electron-updater 6, Playwright | Yes |

## The SDK

`frontend-sdk/` is the package `@tz-ps-conductor/sdk`. Orval generates `src/generated/` from `contracts/openapi/core-api.yaml`: a typed client, TanStack Query hooks and query-option builders, MSW handlers and faker factories, in one folder per API tag. antlr-ng generates the expression parser in `src/expressions/generated/` from `contracts/grammar/`. [HTTP API and contracts](Architecture-HTTP-API-and-Contracts) describes how the contract is produced and checked. This page covers only how the app uses it.

What an app developer needs to know:

- **Never hand-write a request or restate a contract type.** Change the contract, run `make -C frontend-sdk api`, and use the generated hook. `make -C frontend-sdk grammar` does the same for the expression grammar. Both end with `make refresh`, which updates the app's copy and clears Vite's pre-bundle. A running dev server needs a restart.
- **The package ships TypeScript source.** The app's Vite and `tsc` compile it, so it must type-check under the app's `tsconfig`. Its one environment read is `import.meta.env.VITE_API_BASE_URL`, default `/api`.
- **It is installed as `file:../frontend-sdk`, never `link:`.** With a symlink, `@tanstack/react-query` resolves from the SDK's own `node_modules`. The app then holds two copies, and every hook fails with "No QueryClient set". `src/sdk.test.ts` checks for one copy.
- **The hand-written code is small:** `src/client.ts` and `src/expressions/` (checking, completion, highlighting and the function reference for expressions, with no React).
- **Mocks stay out of the build.** The `*.msw.ts` and `*.faker.ts` files are imported only by tests. `make -C frontend mocks-check` greps the production build for them.

`customFetch` in [`frontend-sdk/src/client.ts`](https://github.com/transition-zero/tz-ps-conductor/blob/main/frontend-sdk/src/client.ts) carries every request the generated code makes. The one other path to the API is a file download. The browser follows a link built with the SDK's `apiUrl`, so it writes a large file to disk as the file arrives. The export tray in `frontend/src/features/networks/export-tray-row.tsx` does this through `downloadFile` (`frontend/src/lib/save-file.ts`). `customFetch` prefixes the base URL, returns a `Blob` for a successful non-JSON answer such as a CSV, and throws `ApiError(status, body)` for any non-2xx answer. The body is the server's problem document, and Orval types a hook's error as `ApiError` of the operation's error schema. For most operations that is the problem document, `Error` in the generated model, which `src/lib/errors.ts` imports as `Problem`.

## `frontend/`: the app

The design team's design decides what the modeller sees and does, exactly as it renders. If the design does not draw a state, decide it on the epic, never in the build (`frontend/CLAUDE.md`, "The design").

### Layers

`frontend/biome.json` holds the import rule as `noRestrictedImports` overrides for each layer, so `make lint` fails on a violation. A new directory under `src/` is not a layer until it has an override.

| Layer | Holds | May not import |
| --- | --- | --- |
| `src/ui` | shadcn CLI output, restyled to the tokens, and the icons in `src/ui/icons.tsx` | TanStack Query, the SDK, `src/lib` other than `utils.ts`, `src/components`, `src/features`, `src/routes` |
| `src/components` | Components composed from `src/ui`, flat, except the nested `chart/` and `data-grid/` | TanStack Query, the SDK, `src/lib` other than `utils.ts`, `src/features`, `src/routes` |
| `src/hooks` | Domain-free React hooks | TanStack Query, the SDK, `src/lib` other than `utils.ts`, `src/ui`, `src/components`, `src/features`, `src/routes` |
| `src/lib` | Helpers such as the query client, the error readers and CSV | `src/features`, `src/routes` |
| `src/features` | Everything that knows a network, a run or a component | `src/routes` |
| `src/routes` | Routing and wiring only | |

Outside tests, nothing imports `src/test`, the SDK's mocks, `msw` or faker. `src/lib/utils.ts` imports nothing from `src/`, and `src/features/expressions` imports neither `constraints` nor `statistics`, which share it.

The overrides match `@/` paths only, so the `no-relative-imports` plugin bans `../` inside `src/`.

Three third-party libraries are each confined to one place, and the rest of the app uses that place:

| Library | Where | Used as |
| --- | --- | --- |
| AG Grid Community | `src/components/data-grid/` | `DataGrid<TRow>`. `registerGridModules()` registers its modules once; a module goes in `modules.ts` and its text in `locale-text.ts` |
| TanStack Charts | `src/components/chart/renderer-tanstack.tsx` and `renderer-tanstack-definitions.ts`, enforced by `no-charts-library` | The chart system in `src/components/chart/`; its spec is `docs/specs/2026-11-26-chart-system-design.md` |
| Lucide | `src/ui/icons.tsx`, enforced by `no-lucide` | The app's icons |

The grid keeps its own cell range, clipboard and paste (`cell-range.ts`, `clipboard.ts`, `paste.ts`), and its edition is set in `edition.ts`.

### Routes

Routing is file-based under `src/routes`, and `vite dev` and `vite build` generate `src/routeTree.gen.ts`. Every page sits under the pathless `_shell.tsx`, in `src/routes/_shell/`.

| URL | Page |
| --- | --- |
| `/` | Home: recent projects, networks and runs |
| `/projects` | Projects |
| `/networks` | Networks |
| `/projects/$project` | A project |
| `/projects/$project/networks/$name` | A network's Overview |
| `…/map`, `…/components[/$type]`, `…/components/$type/series`, `…/statistics`, `…/visualisation[/$dashboard[/cards/$card]]`, `…/versions`, `…/solve` | The network's other tabs, one URL segment each; `versions` is History |
| `…/versions/$version/<tab>` | The same tabs, except Solve and History, on an earlier version |
| Any other URL | `_shell/$`, which reaches the not-found page |

Names are unique only within a project, so no URL names a network without its project. `VITE_BASE_PATH` is Vite's `base`, and is stripped before a route sees `location`.

### How a page gets its data

This diagram follows one page from its route to the API and back, including the error path.

```mermaid
flowchart LR
  R["Route beforeLoad and loader"] -->|"queryAgainIfCancelled with staleTime static"| QC["QueryClient<br/>staleTime 30 s, no retry on 4xx"]
  R --> P["Feature page"]
  P -->|"useQuery with the same options"| QC
  P --> UI["src/ui and src/components"]
  P -->|"generated mutation hook"| GEN["SDK generated code"]
  QC --> GEN
  GEN --> CF["customFetch"]
  CF -->|"fetch under /api"| API["Backend"]
  CF -->|"non-2xx"| ERR["ApiError with the problem document"]
  ERR --> LE["isApiNotFound, problemOf in src/lib/errors.ts"]
  P --> IDB["Draft in IndexedDB"]
```

- **A route and its component read through one query-options call,** so both use the same query key. A route hook reads through `queryAgainIfCancelled(queryClient, { ...options, staleTime: "static" })` from `@/lib/query-client`. `beforeLoad` reads what the page cannot render without, and the rest loads in `loader`, with a `pendingComponent` drawn while it does.
- **A write invalidates what it changed where it lands,** with the SDK's `get…QueryKey`.
- **A desktop-bridge call goes through TanStack Query,** under a `["desktop", <group>]` key, with `skipToken` when `window.desktop` is absent.
- **Edits are a draft.** A network's unsaved edits are kept in IndexedDB (`src/features/drafts/store.ts`). A write on a network runs through `holdHandover`, `holdNetwork` or `holdProject` from `src/features/drafts/draft-lock.ts`, which uses the browser's Web Locks. A surface that edits a network reads `useDraftAccess` and offers no edit in a reader.
- **Shared overlays are mounted once.** An overlay opened from more than one place is mounted in `_shell.tsx` and opened through a Zustand store in its feature, as `use-make-copy.ts` does. Server data stays in TanStack Query.
- **Calls are same-origin.** In development Vite proxies `/api` to `VITE_API_PROXY_TARGET` (default `http://localhost:8080`); otherwise `tz_ps_app` serves the build and the API from one process.

### Problem documents

The server refuses a request with a problem document: a `type` that is the relative reference `/problems/<slug>`, a `detail` sentence, and on some problems, such as `validation-failed`, an `errors` list whose items have a `location` and a `message`. `src/lib/errors.ts` reads the `ApiError`: `isApiNotFound` for a 404, `isClientError` for any 4xx, and `problemOf` for the body. A route hook turns a 404 into the page's not-found with `if (isApiNotFound(error)) throw notFound(); throw error;`, and `_shell`'s one `notFoundComponent` draws it.

### Capabilities

The app learns what the server can do from `GET /api/capabilities`, never from the shape of another response. [HTTP API and contracts](Architecture-HTTP-API-and-Contracts) describes the capability model. The features read it through the SDK's generated query options. A reader such as `keepsNetworkHistory` in `src/features/shell/keeps-history.ts` counts a pending or failed read as available.

### Where each feature lives

All paths are under `frontend/src/features`.

| Area | Directory |
| --- | --- |
| Shell frame, top bar, breadcrumbs, network tabs, activity tray, window file drop | `shell/` |
| Home | `home/` |
| Projects | `projects/` |
| Networks: list, create, copy, delete, time axis, Overview cards, import and export | `networks/` |
| Component grid and column views | `components/` |
| Component form panel and inspector | `component-panel/`, `inspector/` |
| Series editing | `series/` |
| Drafts: storage, the lock between tabs, save, discard, rebase | `drafts/` |
| History and version comparison | `history/` |
| Map | `map/` |
| Custom constraints and the expression editor | `constraints/`, `expressions/` |
| Statistics | `statistics/` |
| Visualisation dashboards and cards | `visualisation/` |
| Solve tab, run controls and run notifications | `solve/`, `runs/` |
| Command palette and search | `palette/` |
| Form helpers | `forms/` |
| Welcome dialog, product tips (Userpilot) | `welcome/`, `product-tips/` |
| The chart view that `mcp-chart.html` loads, built by the second `vite build` | `mcp-chart/` |

### Design system and copy

Components are added with `pnpm dlx shadcn@latest add <component>` and land flat in `src/ui/`. The first epic to need a shadcn primitive adds it, restyled to the tokens. The primitives are Base UI, the icons Lucide and the typeface Figtree. The app has light and dark themes. `src/styles.css` holds shadcn's variables plus a token only for a themed value or one used across features. An arbitrary Tailwind value is allowed only inside `src/ui`. A button takes the nearest of four sizes (`xs`, `sm`, `default`, `lg`), not the design's pixel height.

**Text goes through Lingui.** The spec is `docs/specs/2026-11-06-frontend-next-i18n-design.md`.

- Write `` t`Run solve` `` from `useLingui()` in `@lingui/react/macro`. The English text is the message's id, so there are no keys. If you edit the English text, its translations no longer match it.
- Numbers and dates go through `i18n.number()` and `i18n.date()`.
- The only locale is `en-GB`, in `src/locales/en-GB/messages.po`, loaded by `src/i18n.ts`.
- Run `make -C frontend extract` after changing a string. `make lint` runs `lingui check sync`, so a stale catalogue fails.
- The app shows text the backend writes, such as a problem's `detail`, as received, with no translation.

**Rules are lint.** A rule that Biome, `tsc` or a test can enforce lives in `biome.json` or as a GritQL plugin in `lint/`, with a case in `scripts/biome-lint.test.ts`. An exception needs a person's approval.

| Plugin | Rule |
| --- | --- |
| `no-relative-imports` | No `../` inside `src/`, since the layer bans match `@/` paths only |
| `lingui-attributes` | No literal text in `aria-label`, `title`, `placeholder`, `alt` and similar attributes |
| `logical-classes` | No physical Tailwind classes (`ml-`, `pr-`, `left-`) outside `src/ui` |
| `no-intl` | No `Intl` at run time |
| `no-lucide` | Lucide is imported only by `src/ui/icons.tsx` |
| `no-charts-library` | `@tanstack/charts` and D3 are imported only by the chart renderer |
| `no-cn-package` | `cn` comes from `@/lib/utils` |
| `no-devtools` | TanStack devtools only in `src/devtools.tsx` |
| `no-bare-render` | Tests never use Testing Library's bare `render` |
| `no-wait-timeout` | No test wait passes its own timeout |
| `act-async` | An awaited `act` takes an async callback, and no test imports `act` from `react` |
| `hook-file-name` | An exported hook lives in `use-<name>.ts(x)` |
| `no-use-client` | No `"use client"` or `"use server"` directive |

Built-in Biome rules add `noJsxLiterals`, kebab-case file names, no arbitrary Tailwind values or raw colours, and a ban on the `fetch` and `XMLHttpRequest` globals.

**The devtools are opt-in.** Set `VITE_TANSTACK_DEVTOOLS=true` in `.env.local`; `src/devtools.tsx` renders them only in development. The app does not use `@tanstack/devtools-vite`, because its dev server takes unauthenticated install commands.

**A visual change is shown against the design.** A pull request that changes what the app looks like shows the design and the build side by side, light and dark, at 1440x900, before it leaves draft. These screenshots replace Playwright visual baselines.

The designs are `docs/specs/2026-11-06-frontend-next-foundation-design.md` and the later app shell, `home`, `projects-overview`, `network-overview` and chart system specs, and the rules are in `frontend/CLAUDE.md`.

The test suites are described on [Testing philosophy](Testing-Philosophy) and [Testing review](Testing-Review).

## `desktop/`: the Electron shell

The desktop app is the same backend and the same web app in a window, with its own Python, so the modeller installs neither `uv` nor Python. The designs are `docs/specs/2026-10-19-desktop-app-design.md` and `2026-10-28-desktop-settings-design.md`. [`desktop/README.md`](https://github.com/transition-zero/tz-ps-conductor/blob/main/desktop/README.md) is the user-facing reference.

### Modules

| File in `desktop/src` | Role |
| --- | --- |
| `main.ts` | Electron wiring: the window, the menu, the single-instance lock, status pages, the updater, quitting |
| `supervisor.ts` | `BackendSupervisor`: starts the backend, waits for it, restarts it, stops it |
| `settings.ts` | Builds the backend's command and environment, finds the bundled Python, reads the login shell's PATH on macOS |
| `config-document.ts`, `settings-apply.ts`, `settings-window/` | The Settings window, which edits the backend's config document |
| `updates.ts`, `update-providers.ts`, `release-channels.ts`, `signed-build.ts` | The update controller, the feed provider, version ordering, and whether a release signed this build |
| `quitting.ts` | `QuitSequence`: what a quit does with a downloaded update and the backend |
| `status-page.ts` | The status pages, as `data:` URLs that load before the backend serves anything |
| `gurobi.ts`, `mcp.ts` | The Gurobi solver install under `userData/solvers`, and whether the backend serves MCP |
| `welcome.ts`, `notifications.ts`, `product-tips.ts` | `window.desktop.welcome`, `.notifications` and `.productTips`, which the web app reads |
| `desktop-log.ts` | Log helpers, and the logger the updater writes through |
| `user-data.ts` | `USER_DATA_FOLDER`, the name of Electron's `userData` folder |
| `preferences.ts`, `port-memory.ts`, `path-cache.ts` | Small files in the `userData` folder |
| `preload.cts` | Exposes `window.desktop` to the web app |

`supervisor.ts`, `settings.ts`, `updates.ts`, `gurobi.ts` and `desktop-log.ts` import nothing from Electron, so their tests run in plain Node. `main.ts` passes in what they need. Keep it that way.

### The supervisor and the backend's contract

`findBackendProgram` chooses what to run: the program `TZ_PS_CONDUCTOR_DESKTOP_BACKEND` names, else the bundled Python as `python -I -B -m tz_ps_app`, else `tz-ps-conductor` on the PATH. The arguments are always `serve --no-open --stop-on-stdin-close`.

The backend reads one config document and refuses `--port` or `--root` beside one. So when a config exists, the app reads it at each launch, sets the port in it, and passes the whole document as JSON in `TZ_PS_CONDUCTOR_CONFIG`. With no config it passes `--port`. The port is remembered in `userData/backend.json`, because the web app's browser storage belongs to its origin, port included.

The supervisor depends on a contract that `backend/libs/tz_ps_app/src/tz_ps_app/__main__.py` keeps, set out in full on [HTTP API and contracts](Architecture-HTTP-API-and-Contracts). In summary:

- One stdout line `{"event": "listening", "url": …}` says the backend is serving. The supervisor remembers the port and loads the URL in the window. A `startup-failed` event carries the reason shown when start-up fails.
- Exit 2 (config or flags refused) and exit 4 (another Conductor holds the storage root) are refusals: the app reports them and does not restart, since the same start would fail again.
- Exit 3 after a bind error on stderr means the remembered port is taken, and the supervisor starts once more on any free port.
- Any other exit is a crash, whether or not the backend was listening. During a trial start from Settings, any exit before listening is a refusal instead, and the supervisor does not restart it. The supervisor restarts after 1, 2, 4, 8 then 16 seconds and then gives up. After 60 seconds of uptime, the count resets.

To stop the backend the supervisor closes its standard input and waits up to 15 seconds before killing it. A backend that does not report listening within 180 seconds is killed.

This diagram shows a start, a crash and a quit.

```mermaid
sequenceDiagram
  participant M as Electron main
  participant S as BackendSupervisor
  participant B as tz-ps-conductor serve
  participant W as Window
  M->>W: show the Starting Conductor status page
  M->>S: start
  S->>B: spawn serve on the remembered port, or any
  B-->>S: stdout line with the listening event and URL
  S->>M: ready with URL and pid
  M->>W: load the URL
  Note over S,B: running
  B-->>S: unexpected exit
  S->>M: crashed, with the delay before the restart
  M->>W: show the Restarting status page
  S->>B: spawn again after the delay
  Note over M: the modeller quits
  M->>B: if an update was downloaded, ask whether a run is queued or running
  M->>S: close
  S->>B: close standard input
  B-->>S: clean exit
  M->>M: install a downloaded update if no run was in progress, then quit
```

The main process prints `Backend <pid> listening at <url>` when the backend is ready. The app's Playwright tests read the pid from that line, so its wording is part of a contract too.

### Settings

**File → Settings** (the app menu on macOS) opens a window that edits a fixed set of keys in the backend's config document, among them the storage folder, the memory limits for solves, and the log level. `SettingsController` checks the change and restarts the backend with a trial start (`startTrial`). If the backend refuses the change, the controller reports the refusal and keeps a backend running. The update channel and the product tips choice are the app's own preferences, in `userData/preferences.json`, not in the Conductor config.

### Packaging

`make -C desktop package` builds the installer for the current OS. electron-builder cannot cross-build, so each OS builds its own.

- **The payload.** `scripts/payload.ts` downloads a pinned python-build-standalone CPython 3.13 (URL and SHA-256 per platform) and builds the release wheel with it. It installs the locked third-party packages with `--require-hashes`, then the wheel. It then replaces HiGHS with pinned TZ-HiGHS wheels, installs DuckDB's postgres extension, writes `THIRD_PARTY_NOTICES.txt` and compiles bytecode. It needs the frontend bundled into the backend first (the root `make bundle`). The result goes beside the app as `extraResources`.
- **Left out.** Calliope, as in the wheel, and git: the app uses the git the modeller has installed, and without one each network keeps a single version.
- **Targets** (`electron-builder.yml`). A one-click per-user NSIS installer for Windows x64, an AppImage for Linux x64, and a DMG and a zip for Apple silicon on macOS 14 or later. A person installs the DMG. The updater downloads the zip.
- **Signing** (`.github/actions/desktop-build/action.yml`). When the release workflows run from `main`, `desktop.yml` signs the Windows app and installer with Azure Artifact Signing, with the publisher `TransitionZero`. On the self-hosted Mac it signs the macOS app with a Developer ID certificate, with the hardened runtime, and has Apple notarise it. Both jobs run in the `release` environment, which holds the signing secrets and admits only `main`. A signed build stamps `signed: true` into the packaged `package.json`. The AppImage is never signed. Any other build signs the Mac bundle ad hoc.
- **Version.** `desktop/package.json` stays at `0.0.0`. The release workflows stamp the real version at packaging. Never commit a version.

### Updates and channels

The update feed is the repository's GitHub releases. The release workflows that fill it are on [Build, CI and release](Architecture-Build-CI-and-Release).

| Channel | Takes | Tag form |
| --- | --- | --- |
| Stable (default) | Releases | `vX.Y.Z` |
| Release Candidate | Its pre-releases and releases | `vX.Y.Z-rc.N` |
| Beta | Its pre-releases and releases | `vX.Y.Z-beta.N` |
| Nightly | Its pre-releases and releases | `vX.Y.Z-nightly.YYYYMMDD` |

- A channel never takes another label's pre-releases. For one `X.Y.Z` the order is nightly, beta, rc, then the release (`release-channels.ts`), the same order PEP 440 gives the wheel's versions.
- The app checks at start and every 4 hours. A pre-release build starts on its own channel.
- The feed is public, and the app reads it with no token. `PublicChannelProvider` (`update-providers.ts`) lists the repository's releases, picks the newest on the app's channel, and points electron-updater at that label's metadata file.
- `createUpdater` in `main.ts` chooses electron-updater's updater: `NsisUpdater` for a packaged Windows app, `AppImageUpdater` for an AppImage, and `MacUpdater` for a Mac build that `isSignedBuild` finds signed. Each downloads the update in the background. `autoInstallOnAppQuit` is off: on quit the app installs only if the backend has no run queued or running.
- A signed Mac build updates in place. A copy outside Applications that it cannot write to, such as one run from the disk image, cannot replace itself, so the app offers to move it to Applications first (`cannotInstallInPlace` in `updates.ts`). The app remembers a version that macOS refuses to install, and does not offer it again.
- A Mac build that a release did not sign cannot install an update. It reads the release list from GitHub's API, and links to the page of the newest release on its channel that carries a `.dmg`. A Linux build that is not an AppImage, or a Windows app run from source, cannot update itself and says so.
- **Help → Releases Page** opens the releases.
- The preload exposes the update controller as `window.desktop.updates`, with the `DesktopUpdates` interface of `desktop/src/updates.ts`. The web app does not read it. It reads `window.desktop.productTips`, `.welcome` and `.notifications`, each typed in a `desktop-bridge.ts` in its feature (`product-tips/`, `welcome/`, `runs/`). Change the desktop module and its bridge together.

### Traps

From `desktop/CLAUDE.md`, `desktop/Makefile` and `desktop/electron-builder.yml`:

- `make -C desktop smoke` tests one of two things. By default it runs the app from source against the workspace backend, which needs the frontend bundled (`make bundle`) and `backend/.venv` synced with every package. Without `tz-ps-app` and its `tz-ps-conductor` script the smoke tests skip, and fail under `CI`. Run `uv sync --all-packages --all-extras` in `backend/` first. With `DESKTOP_APP_EXECUTABLE` set it tests that packaged app instead.
- `productName` is in both `package.json` and `electron-builder.yml`. Change both together.
- Never change `USER_DATA_FOLDER` in `user-data.ts`: every user would lose their preferences, port and browser storage.
- Never change the NSIS `guid` in `electron-builder.yml`: the installer finds an installed app by it.
- Call `dialog` and `shell` methods on their objects, as `dialog.showMessageBox(…)`, never through a destructured copy, or the tests cannot replace them.
- On macOS the backend gets the login shell's PATH. A test that needs a PATH without git sets `SHELL` to a stand-in that prints that PATH, as `app.spec.ts` does.
- The main process logs through `main.ts`'s `log` and `logError`, and the updater through `updaterLogger`, to `desktop.log`. Never log a token, a password or the updater's proxy path.
- Every package is pinned exactly, and `electron-updater` is the only runtime dependency. Ask before adding another.

## Known gaps and debt

- **Only a release build is signed.** The AppImage is never signed, and a Mac build that a release did not sign cannot update in place.
- **The Linux executable keeps the product's former name.** `electron-builder.yml` names it `tz-ps-composer-desktop`.
- **A docstring names a file that does not exist.** `DesktopUpdates` in `desktop/src/updates.ts` says the frontend mirrors it in `features/updates/desktop-bridge.ts`; the frontend has no such file.
- **Some screens still assume PyPSA.** [Adding a framework](Adding-a-Framework#frontend-impact) lists them.
