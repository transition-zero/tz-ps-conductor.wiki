[Home](Home)

**In short.** 

- Conductor keeps power system networks and solves them with an energy modelling framework. 
- The default warehouse is versioned. It keeps every version of each network.
- It is one Python process that serves a JSON API and a React app.
- The same process can serve MCP to an AI client on the same computer. MCP is off until the config turns it on.
- It keeps its data in a warehouse of one of these kinds:
  - git
  - plain files
  - PostgreSQL
- It runs each solve in a child process under a durable workflow. 
- Frameworks, solvers, file formats and kinds of warehouse are plug-ins found by entry point, so the core names none of them.

This page gives an overview. Each section links to the page that explains that part.

This guide uses the words of [`GLOSSARY.md`](https://github.com/transition-zero/tz-ps-conductor/blob/main/GLOSSARY.md):
- A *modeller* builds a *network* of *components* in a *project*. A *framework* defines the component types. 
- A *solver* solves the network for that framework. Each *run* writes its results as a new *version* of the network.

## The pages

| Page | Read it when you want to know |
| --- | --- |
| [Backend core](Backend-Core) | <ul><li>Which package does what.</li><li>Which package may import which.</li><li>How a plug-in is found.</li></ul> |
| [The domain model](The-Domain-Model) | <ul><li>What a network is made of in memory.</li><li>How a value is held.</li><li>What a framework declares.</li></ul> |
| [The Python API](The-Python-API) | <ul><li>What `Project`, `Network` and `ComponentHandle` each do.</li><li>How a notebook builds and edits a network.</li></ul> |
| [The composition root and configuration](Composition-Root-&-Configuration) | <ul><li>Where a dependency is built, and who may ask for it.</li><li>The order a server starts and stops in.</li><li>What the config document sets.</li></ul> |
| [The expression language](Expression-Language-‐-How-Its-Built) | <ul><li>How one grammar gives two parsers.</li><li>Who checks, compiles and evaluates an expression.</li></ul> |
| [Storage](Storage-‐-Warehouses-&-Stores) | <ul><li>How a network version is kept on disk or in PostgreSQL.</li><li>What a handover is.</li><li>Why no number becomes a Python object on a write.</li></ul> |
| [Execution](Execution-‐-Runs-&-Durable-Jobs) | <ul><li>What happens between pressing Run and reading results.</li><li>How a run survives a restart.</li></ul> |
| [Network file imports and exports](Network-File-Imports-&-Exports) | <ul><li>How a file format is registered.</li><li>How an import and an export run.</li></ul> |
| [The workflow engine](The-Workflow-Engine) | <ul><li>How a workflow is built, stored and run.</li><li>Which steps are recorded and which run again.</li></ul> |
| [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts) | <ul><li>How a route is shaped.</li><li>How an error becomes a problem document.</li><li>How the OpenAPI contract, the SDK and the expression grammar stay in step.</li></ul> |
| [The frontend and the desktop app](Architecture-Frontends-and-Desktop) | <ul><li>How the React app is laid out.</li><li>How the Electron shell runs the backend.</li></ul> |
| [Build, CI and release](Architecture-Build-CI-and-Release) | <ul><li>How to set up a checkout.</li><li>What CI runs.</li><li>How a wheel, an image and an installer are made.</li></ul> |
| [Adding a framework](Adding-a-Framework) | <ul><li>What a framework is made of.</li><li>The steps to add one.</li></ul> |
| [Testing philosophy](Testing-Philosophy) | <ul><li>Which kind of test a change needs.</li><li>The rules the suites hold.</li></ul> |
| [Testing review](Testing-Review) | <ul><li>What the suites cover today, with numbers.</li><li>Where they are thin.</li></ul> |


## Who uses it, and through what

There are four ways in, and all four reach the same Python API. Three go through the server,
which owns the storage root. A notebook calls the API directly.

```mermaid
flowchart TD
    modeller(["Modeller"])
    subgraph served["Through the server"]
        direction LR
        browser["Browser<br/>the React app"]
        desktop["Desktop app<br/>starts serve as a child"]
        client["AI client<br/>MCP at /api/mcp"]
        serve["tz-ps-conductor serve<br/>API and app on one port"]
        browser --> serve
        desktop --> serve
        client --> serve
    end
    subgraph direct["Direct"]
        notebook["Notebook or script<br/>import tz_ps_conductor"]
    end
    api["tz_ps_conductor<br/>Project and Network: the one Python API"]
    data[("Storage root or database")]
    modeller --> served
    modeller --> direct
    serve -- "holds the root lock" --> api
    notebook -- "takes no lock" --> api
    api --> data
```

- **The browser app** is the React app in `frontend/`. The published wheel carries its built
  files, and `tz-ps-conductor serve` serves them beside the API from one port
  (`http://127.0.0.1:8080/` by default).
- **The desktop app** (`desktop/`) is an Electron shell. It starts the same `serve` command as
  a child process, waits for the line that says it is listening, and shows the same React app.
- **An AI client** speaks MCP to the same server at `/api/mcp`. The MCP server is
  `tz_ps_http.mcp`. Its tools call the same Python API as the REST routes. It is served
  only when `mcp.enabled` is true, and only to a loopback host. `tz-ps-conductor mcp` is a
  proxy for a client that starts its MCP servers as a command. See
  [`docs/mcp/quickstart.md`](https://github.com/transition-zero/tz-ps-conductor/blob/main/docs/mcp/quickstart.md).
- **A notebook** imports `tz_ps_conductor` and calls `Project` and `Network` directly. It opens
  the same storage but takes no lock on it.

What happens after a run is submitted (the durable runtime, the solve process and the object
store) is on [Execution](Execution-‐-Runs-&-Durable-Jobs) and [Storage](Storage-‐-Warehouses-&-Stores).

There is no authentication. The server binds to `127.0.0.1` unless the config says otherwise.
MCP has no sign-in either, so it refuses a `Host` that is not a loopback name.

## The parts of the repository

| Folder | Holds | Stack |
| --- | --- | --- |
| `backend/` | The Python service: the application package `tz_ps_conductor` under `src/` and 22 workspace libraries under `libs/`. | Python 3.13 to 3.14, uv, hatchling, FastAPI, pydantic, DuckDB, DBOS |
| `contracts/` | What the backend and the frontends agree on: the OpenAPI document and the expression grammar with its shared tables and cases. | OpenAPI YAML, ANTLR 4 |
| `frontend-sdk/` | The API client generated from the OpenAPI document, and the TypeScript expression parser generated from the grammar. | Orval, antlr-ng |
| `frontend/` | The React app. | React 19, Vite, TanStack Router, Query and Form, Tailwind CSS, AG Grid |
| `desktop/` | The Electron shell and its packaging. | Electron, electron-builder |
| `deploy/`, `Dockerfile` | The image: one config file for each database, and the entry point. | Docker |
| `docs/` | `specs/`, the dated design documents committed with the work they describe; `examples/`, the notebooks; `mcp/`, the guide to connecting an AI client; `reviews/`, dated review notes. | Markdown, Jupyter |
| `.github/` | The CI workflows. | GitHub Actions |

## The main ideas

Most of these are rules that a test or a lint enforces. Ideas 8 and 10 are conventions.

1. **The core names no framework.** 
   - A framework is three packages (a description, its file formats and its solver) that register themselves under entry-point groups. 
   - Import-linter forbids the conductor, the runner and the HTTP layer to import any of them, so Conductor runs with whichever are installed. 
   - See [Adding a framework](Adding-a-Framework).
2. **Packages are layered, and the layers are checked.** 
   - `tz_ps_models` is the bottom layer. Each package may import only the packages in the layers below it. 
   - `[tool.importlinter]` in `backend/pyproject.toml` defines the layers, and a test fails when a new package is missing from it.
   - See [Backend core](Backend-Core).
3. **One composition root.**
   - `backend/src/tz_ps_conductor/dependencies.py` reads the config and builds everything shared.
   - Code below it takes what it needs as arguments and reads no config.
   - See [The composition root and configuration](Composition-Root-&-Configuration).
4. **Every save is a version.**
   - On the default warehouse a version is a git commit.
   - A run writes its results as a new version whose parent is the inputs it solved.
   - A warehouse that keeps one version only says so through a capability.
   - See [Storage](Storage-‐-Warehouses-&-Stores).
5. **Work that must finish is a durable workflow.**
   - A solve, an import, an export and a workflow run are each checkpointed step by step.
   - A restart continues them or fails them cleanly.
   - See [Execution](Execution-‐-Runs-&-Durable-Jobs).
6. **A solve runs in its own process, on a copy.**
   - The numbers go to the solver and come back through a *handover*: a JSON document and the series as parquet in the object store.
   - On the way back, the run values (measures and constraint results) are a second parquet object.
   - A year of hourly results is about 110 million numbers, so on that path none may become a Python object.
   - Memory tests check that each path stays within a fixed memory cost for each value.
   - See [Execution](Execution-‐-Runs-&-Durable-Jobs) and [Storage](Storage-‐-Warehouses-&-Stores#the-handover).
7. **The API is contract first.**
   - `contracts/openapi/core-api.yaml` is written by hand, and a test compares it with the routes in both directions.
   - The TypeScript client is generated from it.
   - An error is a problem document whose `type` slug the client matches on.
   - See [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts).
8. **The app asks what the server can do.**
   - The frontend reads `GET /api/capabilities` and the framework description routes.
   - It does not infer a feature from the shape of another response.
   - Most of the UI is built from the framework description, but some places still assume PyPSA.
   - See [Adding a framework](Adding-a-Framework#frontend-impact), which lists them.
9. **One vocabulary for names.**
   - A function's leading verb says what it does and what happens when the thing is absent (`get_` raises, `find_` answers `None`).
   - A test reads the table in `backend/CLAUDE.md` and fails on a verb that is not in it.
   - See the Naming section of [`backend/CLAUDE.md`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/CLAUDE.md#naming).
10. **A test must be shown to fail.**
    - A new test is run against the one change to production code that should break it.
    - Nothing records that this was done.
    - See [Testing philosophy](Testing-Philosophy).

## The backend in one picture

The core names no framework. It finds each framework's three packages by entry point, and both
sides import only the foundations.

```mermaid
flowchart LR
    subgraph core["The core: names no framework"]
        direction TB
        app["tz_ps_app · tz_ps_http"]
        wf["tz_ps_workflow"]
        conductor["tz_ps_conductor"]
        exec["tz_ps_runner<br/>tz_ps_durable_runner"]
        store["tz_ps_datawarehouse<br/>tz_ps_local_objectstore"]
        app --> wf --> conductor --> exec --> store
    end
    subgraph plug["A framework x: pypsa, calliope"]
        direction TB
        solver["tz_ps_solver_x<br/>solves"]
        files["tz_ps_files_x<br/>reads and writes files"]
        desc["tz_ps_x<br/>describes components"]
        solver --> files --> desc
    end
    subgraph base["Foundations"]
        direction TB
        ports["tz_ps_ports<br/>the contracts"]
        models["tz_ps_expression_sql<br/>tz_ps_expressions<br/>tz_ps_models"]
        ports --> models
    end
    core -. "entry points,<br/>no import" .-> plug
    core --> base
    plug --> base
```

The picture leaves some packages out. The table has every one, in the order of the
import-linter layers. A package may import the rows below it. Packages on one row may not
import each other.

| Layer | Packages | Job |
| --- | --- | --- |
| 1 | `tz_ps_app` | The `tz-ps-conductor` command; serves the built frontend |
| 2 | `tz_ps_http` | FastAPI routes and problem documents; the MCP server |
| 3 | `tz_ps_workflow` · `tz_ps_demo_data` | Workflows and the demo project |
| 4 | `tz_ps_conductor` | `Project` and `Network`; the composition root |
| 5 | `tz_ps_runner` · `tz_ps_durable_runner` · `tz_ps_solver_pypsa` · `tz_ps_solver_calliope` | Runs, durable jobs, and each framework's solver |
| 6 | `tz_ps_files_pypsa` · `tz_ps_files_calliope` | Each framework's file formats |
| 7 | `tz_ps_pypsa` · `tz_ps_calliope` · `tz_ps_datawarehouse` · `tz_ps_local_objectstore` · `tz_ps_reader_support` · `tz_ps_solver_support` | Framework descriptions, storage, and shared helpers |
| 8 | `tz_ps_duckdb_filesystem` | DuckDB's bridge to stored objects |
| 9 | `tz_ps_ports` | The plug-in and execution contracts |
| 10 | `tz_ps_expression_sql` | An expression as one SQL aggregate over stored values |
| 11 | `tz_ps_expressions` | The expression language |
| 12 | `tz_ps_models` | The domain model |

`tz_ps_testing`, which holds the shared test fixtures, sits above all of these and never ships.

## The life of a network

This section follows one network through the whole system. A cylinder is the warehouse, and the double border is the
child process. The steps below the picture say more, with the page that explains each.

```mermaid
flowchart LR
    create(["1 · Create"]) --> edit["2 · Edit"] --> store[("3 · Store")] --> run["4 · Run"] --> solve[["5 · Solve"]] --> publish[("6 · Publish")] --> read["7 · Read"]
    read -. "change something and run again" .-> edit
```

1. **Create.** The modeller makes a project and a network, and picks a framework. The app
   reads the framework's component types and attributes from the API, so the forms and the
   grid are built from the framework description.
   ([The domain model](The-Domain-Model).)
2. **Edit.** Each save sends the changed components with the `version_id` the editor last
   read. The warehouse refuses the write when another save got there first, and the app shows
   a conflict. ([HTTP API](Architecture-HTTP-API-and-Contracts), optimistic concurrency.)
3. **Store.** The warehouse splits the version into a JSON document and its series. By
   default every series moves out of the document, into parquet or into array rows in PostgreSQL.
   ([Storage](Storage-‐-Warehouses-&-Stores).)
4. **Run.** `POST …/runs` records a run and a job and hands the job to the durable runtime.
   The runtime writes an input handover, starts a child process for the network's framework,
   and streams the solver's log back. ([Execution](Execution-‐-Runs-&-Durable-Jobs).)
5. **Solve.** In the child, the framework's solver package reads the handover, builds the
   framework's own model, solves it, and writes an output handover.
   ([Adding a framework](Adding-a-Framework), the solver port.)
6. **Publish.** The runtime writes the output as a new version of the network, authored by the
   run, and records the outcome. The inputs it solved are that version's parent.
7. **Read.** The app reads results, measures and custom statistics from that version. A custom
   statistic or a custom constraint is an expression in one language that the backend and the
   editor both parse from one grammar.

## Where it runs

There are four ways to run Conductor. The first two are for a modeller's own machine, and both
keep their data in the same folder.

| Shape | What is installed | Where the data is |
| --- | --- | --- |
| The desktop app | <ul><li>An installer.</li><li>It carries its own Python runtime with every released backend package.</li><li>It includes PyPSA, and not the optional Calliope packages.</li></ul> | `~/tz-ps-conductor`: <ul><li>`projects/` and `.git/` hold the warehouse.</li><li>`state/` holds runs and checkpoints.</li><li>`objects/` holds handovers.</li></ul> |
| The wheel | <ul><li>`uv tool install` of the one `tz-ps-conductor` wheel.</li><li>It holds the same packages and the built `frontend/`.</li></ul> | The same folder as the desktop app. |
| A container | <ul><li>The image, built with `DATABASE=git` or `DATABASE=postgresql`.</li><li>The API is on port 8080. MCP, when enabled, listens on a port of its own, 8081.</li></ul> | <ul><li>With `git`: a mounted storage root.</li><li>With `postgresql`: one database holds the warehouse, the run records and the workflow checkpoints.</li><li>With `postgresql`, a mounted root still holds the object store, scratch space and logs.</li></ul> |
| A checkout | <ul><li>`make dev` at the root.</li><li>The backend is on port 8080.</li><li>`frontend/` is on port 5173 and proxies the API.</li></ul> | `.context/tz_ps_composer/` in the checkout. |

[Build, CI and release](Architecture-Build-CI-and-Release) has the commands for each.

## Where the rules are written

This wiki explains how the system fits together. The rules a change must follow live in the
repository, next to the code they govern. They take precedence where this wiki disagrees.

- `CLAUDE.md` at the root, and one in each subproject and in some packages, holds the rules
  and traps that no code, test or config states.
- `docs/specs/` holds the design document of each feature, dated, as it was decided.
- `GLOSSARY.md` holds the words.
- Docstrings hold each contract, on the Protocol or the method it governs.
