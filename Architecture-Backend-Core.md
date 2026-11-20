# Backend core: packages, layers, seams and the domain model

[Home](Home) · [Architecture](Architecture)

**In short**

- The backend is one uv workspace: 
  - the application package `tz_ps_conductor` under `backend/src/` and 21 member packages under `backend/libs/`. 
  - They are published as a single wheel, `tz-ps-conductor`.
- The packages form twelve layers. 
  - import-linter enforces the order, and eleven further contracts forbid specific imports the order would allow.
- Anything a package may not import by name it reaches through a Protocol in `tz_ps_ports` or an entry point. 
  - Frameworks, solvers, file formats, the workflow engine and the demo data are all plug-ins.
- `backend/src/tz_ps_conductor/dependencies.py` is the composition root. 
  - It reads one JSON config document and builds everything shared, once per process.
- The domain model lives in `tz_ps_models` and depends only on numpy and pydantic. 
  - `Project`, `Network` and `ComponentHandle` in `tz_ps_conductor` are the Python API over it.

## Overview

Callers reach the backend through the Python API. The composition root reads the config, builds what a process shares, and discovers the plug-ins. Everything rests on the domain model and the contracts.

```mermaid
flowchart TD
    callers["Callers<br/>tz_ps_http routes, a notebook"]
    config[/"One JSON config document"/]
    subgraph conductor["tz_ps_conductor"]
        direction LR
        api["The Python API<br/>Project, Network, ComponentHandle"]
        root["The composition root<br/>dependencies.py"]
        api -- "asks for what it needs" --> root
    end
    subgraph built["Built once per process"]
        direction LR
        persistence["Persistence<br/>warehouse and stores"] ~~~ objects["Object store"] ~~~ runner["Runner and the<br/>durable runtime"]
    end
    subgraph plugins["Found by entry point"]
        direction LR
        frameworks["Frameworks"] ~~~ formats["File formats"] ~~~ solvers["Solvers"]
    end
    models["tz_ps_models · tz_ps_ports<br/>the domain model and the contracts everything shares"]
    callers --> conductor
    config --> conductor
    conductor -- "builds" --> built
    conductor -- "discovers" --> plugins
    built --> models
    plugins --> models
```

## The package map

- Every member is a hatchling src-layout package for Python 3.13 or 3.14.
- A member's own `pyproject.toml` matters inside the workspace and to import-linter.
- The wheel is built from the generated `backend/release/pyproject.toml`, which folds the members into one distribution.

### Foundations

Every other package may import these.

| Package | What it is for | Third-party libraries of note |
| --- | --- | --- |
| `tz_ps_models` | The domain model: networks, components, frameworks, runs, versions, the `Config` base. Imports no sibling. | numpy, pydantic |
| `tz_ps_expressions` | The expression language: parser, check, evaluator, the measure catalogue. | antlr4-python3-runtime |
| `tz_ps_ports` | The plug-in and execution contracts, and the exceptions they raise. | none |
| `tz_ps_duckdb_filesystem` | The fsspec filesystem through which DuckDB reads and writes an object store. | fsspec |

### Storage

See [Storage](Architecture-Storage).

| Package | What it is for | Third-party libraries of note |
| --- | --- | --- |
| `tz_ps_datawarehouse` | Storage contracts and their adapters: git, non-versioned JSON, SQLite, PostgreSQL. See [Storage](Architecture-Storage). | duckdb, filelock; sqlalchemy, alembic and asyncpg as extras |
| `tz_ps_local_objectstore` | The local-filesystem `ObjectStore` adapter. | none |

### Frameworks

Each framework is a description, its file formats and its solver, with two shared support packages. See [Adding a framework](Adding-a-Framework).

| Package | What it is for | Third-party libraries of note |
| --- | --- | --- |
| `tz_ps_pypsa` | The PyPSA framework description: generated component models, lookups, solve options. Does not import `pypsa`. | pandas |
| `tz_ps_calliope` | The Calliope framework description. May import neither `calliope` nor `xarray`. | pandas, pyyaml |
| `tz_ps_files_pypsa`, `tz_ps_files_calliope` | Each framework's file formats, and the projection of a `NetworkModel` into the framework's own object. | pypsa 1.4.0, calliope 0.7.0, xarray |
| `tz_ps_solver_pypsa`, `tz_ps_solver_calliope` | Each framework's solver behind the `Solver` contract. The Calliope solver is not in the published wheel. | pypsa, highspy, calliope |
| `tz_ps_reader_support` | What every file reader shares: refuse a URL, open a NetCDF file under one lock. | xarray, netcdf4 |
| `tz_ps_solver_support` | What every solver shares: read the input handover, write the output handover. | duckdb, pandas |

### Execution

See [Execution](Architecture-Execution).

| Package | What it is for | Third-party libraries of note |
| --- | --- | --- |
| `tz_ps_runner` | The solve seam: record a run, dispatch its job, solve in a child process, publish, record the outcome. | none |
| `tz_ps_durable_runner` | The DBOS adapters for the runner's outbound seams. dbos lives only here. | dbos, sqlalchemy |

### The API and what sits on it

See [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts) for the transport.

| Package | What it is for | Third-party libraries of note |
| --- | --- | --- |
| `tz_ps_conductor` | The Python API and the composition root. | opentelemetry (one minor series), pandas |
| `tz_ps_workflow` | The fluent workflow builder, its code generator and parser, and the engine that runs a stored workflow. | pydantic |
| `tz_ps_demo_data` | The `Demo` project a server writes at its first start. | none |
| `tz_ps_http` | The FastAPI transport. See [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts). | fastapi, uvicorn |
| `tz_ps_app` | The `tz-ps-conductor` command and the app that serves the built frontend beside the API. | fastapi, uvicorn |

### Development only

Never shipped.

| Package | What it is for | Third-party libraries of note |
| --- | --- | --- |
| `tz_ps_testing` | Shared pytest fixtures and the object store conformance suite. Development only. | embedded-postgres, pytest |

## Layers and import contracts

- All packages install into one virtualenv, so nothing in Python stops one importing another.
- The `[tool.importlinter]` section of [`backend/pyproject.toml`](https://github.com/transition-zero/tz-ps-composer/blob/main/backend/pyproject.toml) is the only enforcement.
- `make lint` runs it.

### The layers

- A package may import any layer below its own.
- Packages in one layer are siblings and may not import each other.

These are the twelve layers of the `packages are layered` contract, top to bottom. [Architecture](Architecture#the-backend-in-one-picture) draws the idea behind them.

| # | Layer | Packages |
| --- | --- | --- |
| 1 | Development only | `tz_ps_testing` |
| 2 | Deployment | `tz_ps_app` |
| 3 | Transport | `tz_ps_http` |
| 4 | Above the root | `tz_ps_workflow` · `tz_ps_demo_data` |
| 5 | Composition root and Python API | `tz_ps_conductor` |
| 6 | Execution | `tz_ps_solver_pypsa` · `tz_ps_solver_calliope` · `tz_ps_runner` · `tz_ps_durable_runner` |
| 7 | File formats | `tz_ps_files_pypsa` · `tz_ps_files_calliope` |
| 8 | Frameworks, support and storage | `tz_ps_pypsa` · `tz_ps_calliope` · `tz_ps_reader_support` · `tz_ps_solver_support` · `tz_ps_datawarehouse` · `tz_ps_local_objectstore` |
| 9 | DuckDB bridge | `tz_ps_duckdb_filesystem` |
| 10 | Contracts | `tz_ps_ports` |
| 11 | Expression language | `tz_ps_expressions` |
| 12 | Domain model | `tz_ps_models` |

Three things the order does not show:

- `tz_ps_conductor` sits above the framework, file and solver packages but declares none of them as a dependency. It reaches them by entry point.
- `tz_ps_runner` and `tz_ps_durable_runner` are siblings. The conductor gives the runner its `DbosExecutor`.
- `tz_ps_workflow` and `tz_ps_demo_data` sit above the conductor, use its Python API, and are loaded by entry point.

### The forbidden contracts

Each of these bans an import that the layer order would allow.

| Contract | Who is bound | What is banned | Why |
| --- | --- | --- | --- |
| Only the warehouse library names a storage adapter | Every package above the warehouse, except the test fixtures | `tz_ps_datawarehouse.adapters` | Naming an adapter binds a deployment to one backend. |
| Only the composition root names an object store adapter | Every package above the object store, except `tz_ps_conductor` | `tz_ps_local_objectstore` | The same rule for the object store. |
| A framework package does not know the expression grammar | `tz_ps_pypsa`, `tz_ps_calliope` | `tz_ps_expressions` | A framework answers questions about one reference and never parses. |
| A solver must not import the warehouse | The solver packages and `tz_ps_solver_support` | `tz_ps_datawarehouse` | Both sides share an object store, and the warehouse's series codec must not leak. |
| The conductor, the runner and `tz_ps_http` do not know about frameworks (three contracts) | `tz_ps_conductor`, `tz_ps_runner`, `tz_ps_http` | The six framework, file and solver packages | Each works with whichever frameworks are installed. |
| The durable runner depends only on models, ports and the warehouse | `tz_ps_durable_runner` | Runner, conductor, HTTP and the six | Keeps dbos out of the core. |
| `tz_ps_calliope` imports neither `calliope` nor `xarray` | `tz_ps_calliope` | Those two libraries | The description stays importable without the runtime. |
| The support packages do not know about frameworks | `tz_ps_reader_support`, `tz_ps_solver_support` | The six | A framework import there would make every framework install it. |
| The constraint grammar does not know about frameworks | `tz_ps_expressions` | `pypsa`, `calliope`, `linopy` | The grammar is shared, and each framework supplies its own names. |

### What the contract tests add

`backend/tests/test_import_contracts.py` holds the rules import-linter cannot express:

- Every workspace member appears in each hand-kept list: the import-linter root packages, the mypy path, the coverage sources and the two adapter contracts. import-linter ignores a package no layer names, so a test catches that too.
- `tz_ps_testing` stays the top layer, so no shipped module can import the fixtures.
- Every package that announces a framework is installed by `backend/scripts/serve.sh`. The test reads the script's `uv sync` lines and follows the extras.
- Every package that announces a framework, a file format or a solver is banned in each framework-blind contract.
- No package below the conductor imports the OpenTelemetry SDK, and no package imports another package's underscore-prefixed name. Both are syntax-tree scans.
- `tz_ps_models` declares exactly numpy and pydantic, and imports no pandas.
- Every module of `tz_ps_solver_pypsa` imports `pypsa`, with five named exceptions; code that does not belongs in `tz_ps_solver_support`.

## Ports and plug-ins

### The contracts in `tz_ps_ports`

| Contract | What it promises | Implemented by | Used by |
| --- | --- | --- | --- |
| `ObjectStore` | Keyed objects: a seekable read, an atomic write, `exists`, `discard`, a listing by prefix. | `LocalObjectStore` | Warehouse, runner, solvers, workflow engine |
| `Solver` | `is_provisioned` and `solve(SolveRequest)`, which answers a `NetworkHandover`. | `PyPSASolver`, `CalliopeSolver`, wrapped by `LocalProcessSolver` | `SolverRegistry`, the solve process |
| `SolveOptionsBuilder`, `MeasuresWriter` | Optional abilities of a solver, found with `isinstance`. | `MeasuresWriter`: both solvers. `SolveOptionsBuilder`: `PyPSASolver` only. `LocalProcessSolver` passes each through. | `Runner`, the measures backfill |
| `Executor` | `submit_solve` and `cancel_solve`, off the caller's thread. | `DbosExecutor` | `Runner` |
| `ImportExecutor`, `ExportExecutor`, `WorkflowRunExecutor` | The same for an import, an export and a workflow run. The payload is an id, never the data. | The `Dbos...Executor` classes | `NetworkImports`, `NetworkExports`, the routes, `Workflow.run` |
| `SolveSteps` | The checkpointed steps of a solve: `solve`, `publish`, `record_outcome`. | `LocalSolveWorker` in `tz_ps_runner` | The durable workflow |
| `ImportSteps`, `ExportSteps`, `MeasuresSteps` | The checkpointed steps of an import, an export and the measures backfill. | `NetworkImports`, `NetworkExports`, `MeasuresBackfill` in `tz_ps_conductor` | The durable workflows and start-up sweeps |
| `WorkflowRuns`, `StepRecorder` | Run a stored workflow to its end; run one step, or replay its record. | `WorkflowEngine`; `DbosStepRecorder` | The durable runtime; the engine |
| `ScheduledJobs` | The jobs a storage backend needs run on a schedule. | A warehouse backend, through `Persistence.scheduled_jobs` | The durable runtime |
| `NetworkFileReader`, `NetworkFileWriter` | One file format: its slug, framework, title, extension, and `read` or `write`. Abstract base classes, not Protocols. | `PyPSANetCDF`, `CalliopeNetCDF`, `CalliopeYaml` | Imports and exports |

The same package also holds three things that are not contracts:

- `NetworkHandover`: the set of objects through which a network passes to and from a solver.
- `StoredObject`: one object in an object store, held without its key.
- `set_log_context`: lets any layer name the request, run and job a log record is for.

Two families of contract live elsewhere, with the concept they belong to:

- The `Framework` contract is in `tz_ps_models`.
- The storage contracts (`NetworkWarehouse`, `ProjectWarehouse`, `RunStore` and the other stores) are in `tz_ps_datawarehouse` beside their adapters. See [Storage](Architecture-Storage).

### Entry-point groups

| Group | Announced by | Loaded by |
| --- | --- | --- |
| `tz_ps_conductor.frameworks` | `tz_ps_pypsa`, `tz_ps_calliope` | `discover_frameworks` in `dependencies.py` |
| `tz_ps_conductor.network_file_formats` | `tz_ps_files_pypsa`, `tz_ps_files_calliope` | `tz_ps_conductor/network_file_formats.py` |
| `tz_ps_conductor.library_loggers` | The file and solver packages | `tz_ps_conductor/logging_config.py`, which reads the names and imports nothing |
| `tz_ps_conductor.solve_runtimes` | The solver packages | `load_solve_runtime` in `tz_ps_conductor/solve_process.py`, inside the solve process |
| `tz_ps_conductor.demo_data` | `tz_ps_demo_data` | `tz_ps_conductor/seed.py` |
| `tz_ps_conductor.workflow_runs` | `tz_ps_workflow` | `discover_workflow_runs` in `dependencies.py` |
| `tz_ps_runner.solvers` | The solver packages | `SolverRegistry` in `tz_ps_runner/registry.py` |
| `tz_ps_datawarehouse.warehouses` | `tz_ps_datawarehouse` itself: `GIT`, `NON_VERSIONED`, `POSTGRESQL` | `discover_backends` in `tz_ps_datawarehouse/backends.py` |
| `tz_ps_workflow.steps` | `tz_ps_workflow`, and `tz_ps_testing` for the tests | `tz_ps_workflow/_registry.py` |

The loaders do not all fail the same way:

- **Frameworks, file formats, solvers and warehouse backends:** each candidate that fails to load is logged and left out, and the rest still load.
- **Demo data and the workflow engine:** only the first candidate by name is tried, with a warning when there are several. If it fails, it is logged and the process has none.
- **Library loggers:** the names are read from the metadata, and nothing is imported.
- **Solve runtimes:** `load_solve_runtime` does not catch an import error, so a broken runtime module fails that solve. A missing or misnamed entry is skipped without a message, and the framework's libraries then load under the memory limit.

[Adding a framework](Adding-a-Framework) walks through what a new framework has to announce.

## The composition root

[`backend/src/tz_ps_conductor/dependencies.py`](https://github.com/transition-zero/tz-ps-composer/blob/main/backend/src/tz_ps_conductor/dependencies.py) builds everything a process shares.

- Nothing is held as a ready-made module-level instance.
- The module keeps empty slots behind one re-entrant lock and fills them on first use.

### `build_x`, `get_x`, `stop_x`

- `build_x()` reads config and assembles the object.
- `get_x()` hands it out.
  - Built once per process: `get_runner`, `get_persistence`, `get_object_store`, `get_network_file_formats` and the config itself.
  - Built on each call: the staging spaces, the export space and the three executors, which are light objects.
  - The executors first call `get_runner()`, because only that starts the durable runtime.
- `stop_x()` exists for whatever starts something process-wide: `stop_runner`, `stop_persistence`, `stop_telemetry`, `stop_root_lock`.
- `clear_dependencies()` resets everything and exists for tests.

The rule for callers is "pull at a root, push below it".

- Only a root may call a `get_x()`: `dependencies.py` itself, a `__main__`, a FastAPI dependency, the HTTP lifespan, or a public entry point such as `Project.get` and `Network.solve`.
- Everything deeper takes its collaborators as arguments.
- A caller with its own warehouse uses `Project.build_factory(warehouse, staging_space)`.

### What it builds

- **`Persistence`**, from `tz_ps_datawarehouse.build_persistence`: the `Warehouse` (networks and projects) and the run, import, export, workflow-run and heartbeat stores, with one `stop`. `get_warehouse()` and the store getters read their part of it.
- **The warehouse kind.** `storage.warehouse_kind` defaults to `GIT`. Only the root falls back to `NON_VERSIONED`, and only when the document names no kind, sets no warehouse settings, and git is not installed.
- **The object store**: a `LocalObjectStore`. This is the one place an object store adapter is named.
- **The solver registry.** Each discovered solver is wrapped in `LocalProcessSolver`, so the instance in the API process only answers whether it is provisioned and which options it offers. The solve runs in a child process, which `tz_ps_conductor/solve_process.py` prepares.
- **The runner.** `start_durable_runner` in `tz_ps_conductor/durability.py` builds the `Runner` with a `DbosExecutor`, starts the durable runtime with the import, export, workflow and measures steps, runs the start-up sweeps, and queues the measures backfill.
- **Capabilities**, described below.

### The root lock

One process owns a storage root.

- `start_root_lock()` takes an operating-system lock under the root's `state` folder.
- A held root raises `StorageRootInUseError`.
- `serve`, the HTTP lifespan, `seed` and `backfill-measures` take the lock. A notebook that uses the Python API does not.
- [Storage](Architecture-Storage) describes the lock itself.

### Start-up and shutdown

`tz-ps-conductor serve` (`backend/libs/tz_ps_app/src/tz_ps_app/__main__.py`) does three things, in this order:

1. It lays `--root` and `--port` over the default config file.
2. It takes the root lock, before it binds the port.
3. It builds the app.

The rest happens in the FastAPI lifespan in `tz_ps_http/app.py`, which the `tz-ps-http` command runs as well. The command's standard-output lines and exit codes are a contract with the desktop app, which [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts) owns.

The diagram shows the order in which `serve` and the lifespan start the shared dependencies, and the order in which they stop.

```mermaid
sequenceDiagram
    participant CLI as tz-ps-conductor serve
    participant Root as dependencies.py
    participant Life as HTTP lifespan
    participant Store as Persistence
    participant Run as Runner and durable runtime
    CLI->>Root: lay flags over the config document
    CLI->>Root: start_root_lock
    CLI->>Life: build the app and start uvicorn
    Life->>Root: start_telemetry
    Life->>Root: start_root_lock again, a no-op
    Life->>Root: get_warehouse
    Root->>Root: configure logging and discover frameworks
    Root->>Store: build_persistence
    Life->>Root: get_import_store
    Life->>Root: write the demo project at a first start
    Life->>Root: get_runner
    Root->>Run: discover solvers and start the durable runtime
    Run->>Run: recover workflows, run sweeps, queue the measures backfill
    Life-->>CLI: listening
    Note over Life,Run: shutdown
    Life->>Run: stop_runner
    Life->>Store: stop_persistence
    Life->>Root: stop_telemetry
    Life->>Root: stop_root_lock
```

What the order guarantees:

- **Telemetry starts first,** so a bad telemetry config stops the start before storage opens.
- **The runner stops first,** because it holds the warehouse and the run store.
- **A failed demo-project write** is logged and never stops the server.

In a notebook there is no lifespan. Importing `tz_ps_conductor` installs framework discovery on `Framework`, so the first read of the framework registry configures logging from the config and discovers the frameworks.

## Configuration

A process reads one JSON document, once.

- `TZ_PS_CONDUCTOR_CONFIG` holds either the JSON itself or a path to a file.
- Unset, `~/tz-ps-conductor/config.json` is read when it exists.
- Otherwise every package uses its defaults.

Each top-level key belongs to one package.

- The package subclasses `Config` (`tz_ps_models`) and names its `key`.
- The root reads it with `get_config(MyConfig)`. A validation failure becomes `InvalidConfigError`.
- A key no package claims is ignored.
- The retired key `warehouse` is refused by name, because ignoring it would quietly move storage to the default root.

| Key | Class | Package | What it sets |
| --- | --- | --- | --- |
| `storage` | `StorageConfig` | `tz_ps_datawarehouse` | The root path, the warehouse kind and its settings, the inline series length, DuckDB's memory limit |
| `durable` | `DurableConfig` | `tz_ps_durable_runner` | Worker and import concurrency, retry and backoff, the solver log cap and polls, heartbeat and takeover times |
| `compute` | `ComputeConfig` | `tz_ps_conductor` | The memory limits of the solve process |
| `logging` | `LoggingConfig` | `tz_ps_conductor` | The console level, and the log file's path and level |
| `telemetry` | `TelemetryConfig` | `tz_ps_conductor` | Whether to export, and the OTLP endpoint |
| `seed` | `SeedConfig` | `tz_ps_conductor` | Whether a first start writes the demo project |
| `updates` | `UpdatesConfig` | `tz_ps_conductor` | Whether to look for a newer release |
| `http_server` | `HttpServerConfig` | `tz_ps_http` | Host, port, allowed origins, the import size limit, the live evaluation limits |

**No environment variable overrides a key,** with two exceptions, each applied by a validator on its own config class:

- `TZ_PS_CONDUCTOR_SEED` over `seed.demo_data`.
- `TZ_PS_CONDUCTOR_CHECK_RELEASES` over `updates.check_releases`.

**Nothing below the root reads config.** The root hands values down inside objects:

- `DuckdbLimits` to the warehouse.
- `SolveLimits` inside `SolverDependencies`.
- A `LogCap` to the run store.

The solve process is the exception in mechanism only: it reads the same document through the environment variable it inherits.

## The domain model

`tz_ps_models` holds plain pydantic models and no I/O. The diagram shows the core types and how the Python API wraps them. Each class lists only its main members.

```mermaid
classDiagram
    direction LR
    class Framework {
        <<Protocol>>
        +name
        +component_types
        +build_component(data)
    }
    class ComponentType {
        +name
        +url_token
        +parameter_types
    }
    class ParameterType {
        +name
        +value_type
        +kind
    }
    class NetworkModel {
        +name
        +framework_name
        +timesteps
        +components
    }
    class ComponentModel {
        +name
        +component_type
        +parameters
    }
    class Parameter {
        +attribute
        +value_kind
        +values
    }
    class Network {
        +add_component()
        +save()
        +solve()
    }
    class Project {
        +get_network(name)
        +save_network(network)
        +list_versions(name)
    }
    class ComponentHandle {
        +set()
        +clear()
    }
    Framework "1" o-- "*" ComponentType
    ComponentType "1" *-- "*" ParameterType
    NetworkModel "1" *-- "*" ComponentModel
    ComponentModel "1" *-- "*" Parameter
    NetworkModel ..> Framework : framework_name
    ComponentModel ..> ComponentType : component_type
    Network o-- NetworkModel
    Network ..> Project : saves through
    ComponentHandle o-- ComponentModel
```

### Network and components

- A `NetworkModel` is a named collection of components, unique by `ComponentKey` (component type and name).
- It has one shared `timesteps` axis.
- `components` is a computed, sorted view.
- `timesteps` and series values are positional and are never sorted.

### Values

- A component holds each attribute as a `Parameter` with a `ValueKind`:
  - a constant: one value;
  - a series: one value per timestep;
  - a curve: values at breakpoints in `x_values`.
- Values are numpy float arrays (`FloatArray`), so a large series never becomes a list of Python floats.
- A component does not know the timesteps. The check that a series has one value per timestep runs at the network boundary, in `NetworkModel.validate_values()`, which a save and a solve call.

### Frameworks and the component registry

- `Framework` is the contract a framework package implements.
- It also holds the registry of installed frameworks (`Framework.register`, `Framework.get`).
- A framework declares its `ComponentType`s. Each has `ParameterType`s that say:
  - the value type;
  - whether the attribute takes a series or a curve;
  - whether it is an input or an output;
  - what it references.
- `tz_ps_models` loads no entry points itself. The composition root installs discovery with `Framework.set_discovery`.

### Strict when built, lenient when loaded

- **Built:** `Network(name, framework)` and an import refuse a framework nothing registers, with `UnknownFrameworkError`.
- **Loaded:** a stored network loads on whatever framework it names. `get_framework_or_fallback` answers a generic framework, and its components become plain `ComponentModel`s.
- So a saved network stays readable on a host without its framework.

### Identifiers

| Type | What it is |
| --- | --- |
| `VersionId` | A `str` subclass for a stored version's id, with the sentinel `VersionId.LATEST`. Compare with `==`. |
| `VersionInfo` | A version's number, title, parent, and what authored it: a run, an import, a restore, a copy or a workflow step. |
| `NetworkRef` | Project, network name and an optional version. A run's input names one. |
| `SeriesIdentity` | Component type, component name and attribute: the one name for a series everywhere. |
| `ObjectKey` | A validated `str` subclass for an object store key. |

### Constraints, statistics and measures

- A network carries `constraints`. A `CustomConstraint` is a name and an expression.
- A network carries `derived_values`. A `DerivedValue` is a name, an expression and a unit label.
- The glossary calls a derived value a custom statistic, and a measure a built-in statistic.
- Measures are declared in the shared catalogue, `tz_ps_expressions/measures.py`, where each `Measure` names the frameworks that provide it.
- `Framework.measure_keys` declares the fields a run's measures may be grouped and filtered by.
- A solve stores measures in the run values table described by `tz_ps_models/run_values.py`.
- Snapshot weightings are a mapping from a weighting name to one number per timestep.

### Results

A solve's outputs are values on a network version, with the objective in `NetworkModel.metadata`.

## The Python API

`tz_ps_conductor` exports `Project`, `Network` and `ComponentHandle`. The HTTP routes call the same objects.

### `Project`

`Project` owns every operation that names a network:

- create, read, save, copy, rename and delete;
- version history: `list_versions`, `compare_versions`, `restore_version`;
- series reads and writes;
- the partial edits: `update_components`, `update_timesteps`, `update_constraints`, and the like;
- results;
- file import and export.

`Project.create`, `Project.get` and `Project.list_projects` pull the warehouse from the composition root.

**Object or record.** A plain name answers an object to act on. The `_record` name answers the stored, frozen value without building a model.

- On `Project` the pair is `get_network` and `get_network_record`.
- For projects themselves the record reads are on `ProjectFactory`: `list_project_records` and `get_project_record`, beside its `list_projects` and `get`.

### `Network`

- It wraps a `NetworkModel` and the `VersionInfo` it was loaded from or last saved as.
- It offers the self-named call over each `Project` method (`save`, `get_results`, `has_results`, `list_versions`), and `solve`.
- It keeps a digest of the saved model, so `has_unsaved_changes` needs no read.

`add_component`, `add_or_replace_component` and `set_timesteps` answer the network, so they chain:

```python
network = Network(name="dispatch", framework="PyPSA")
network.timesteps = ("t0", "t1", "t2")
network.add_component("Bus", "bus").add_component(
    "Generator", "cheap", bus="bus", p_nom=100.0, marginal_cost=10.0
)
```

### `ComponentHandle`

`Network.get_component_handle` answers a handle that edits one component.

- `set(**attributes)`, `set_curve(**curves)` and `clear(*attributes)` answer the handle.
- `find_value` and `find_curve` read.
- A handle refuses once its network no longer holds that component.

The conductor turns a framework's `pydantic.ValidationError` into its own `InvalidComponentAttributesError`, so a caller never has to catch a third-party error.

## The expression language

One language serves two purposes: a **custom constraint** added to the optimisation, and a **derived value** worked out from a run's results. [The expression language](Expression-Language) describes it for a modeller. The contract is `contracts/grammar/`:

- `Expression.g4`, an ANTLR grammar. A constraint is `expression sense expression`; a derived value is one expression.
- `functions.json` and `messages.json`: the function table and every error message.
- `cases.json`: conformance cases.

Two parsers are generated from it:

- Python, by `make grammar`, into `tz_ps_expressions/_generated/`.
- TypeScript, in `frontend-sdk`, for the editor.

Both test suites read `cases.json`, and both word their errors from `messages.json`.

An expression refers to values as `Type[filters].attribute`, where the selection is a list of names or filters such as `carrier = "wind"`. It combines them with arithmetic and with functions that take `over=` to say which dimension to aggregate.

The work is split across three layers:

- `tz_ps_models/expressions.py` holds the reference types (`Quantity`, `Selection`, `Filter`), the value grid `Cells`, and the lookup Protocols `ConstraintLookup` and `ValueLookup`.
- A framework package implements the lookups. It says what an attribute is and which components a selection matches, and it never sees the expression text.
- `tz_ps_expressions` parses, checks shape and dimensions (`list_constraint_problems`, `list_derived_value_problems`), and evaluates (`calculate_derived_value`).

An expression passes through these stages:

1. **Check.** `tz_ps_conductor/expression_checks.py` takes the framework's lookup and calls the shared check.
   - An error raises `InvalidConstraintsError` or `InvalidDerivedValuesError`.
   - The check runs on a model built without its series.
2. **Solve.** Each solver parses the constraints again and compiles them: `tz_ps_solver_pypsa` onto the linopy model, and `tz_ps_files_calliope` into Calliope maths.
3. **Read.** `tz_ps_conductor/derived_value_results.py` evaluates a derived value over a stored version's inputs, outputs and measures, for `Project.calculate_derived_values`.

## Cross-cutting concerns

### Errors

- Each package raises its own typed errors, never a bare `ValueError`, so a transport can map them.
- `ConductorError` and `ModelsError` are the roots for the two packages a caller meets first.
- An error a plug-in raises across a seam is defined with the seam, in `tz_ps_ports`: `SolveError`, `TransientSolveError`, `NetworkLoadError`, `ObjectNotFoundError`.
- The HTTP layer maps error types to problem documents in one table. Anything unmapped is a 500.

### Logging

`configure_logging` in `tz_ps_conductor/logging_config.py` attaches one console handler and one nightly-rotating file handler (14 days kept). It attaches them to:

- the backend's own loggers;
- every plug-in package it finds in the entry-point metadata;
- a fixed list of third-party loggers.

Other rules:

- A library named under `tz_ps_conductor.library_loggers` is held to WARNING.
- Each record carries the request, run and job ids from `set_log_context`.
- A solve process forwards its records to the parent.
- Shipped code does not `print`, except `tz_ps_app`'s command line.

### Telemetry

- `tz_ps_conductor/telemetry.py` is the only module that configures the OpenTelemetry SDK.
- `start_telemetry` refuses to start over a provider another library installed.
- It builds an OTLP-over-HTTP pipeline for traces, metrics and logs, and bridges standard logging into it.
- The SDK's own `OTEL_*` variables stay live, so `OTEL_SDK_DISABLED=true` switches it off.

### Capabilities

- `build_capabilities` in the composition root says what this server can do, from the warehouse it opened and not from the config.
- The types are in `tz_ps_conductor/capabilities.py`.
- [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts) describes the route and its fields.

### Update check

- `release.py` reads the installed version and its channel.
- `find_newer_release` in `update_check.py` lists the GitHub releases, with a short timeout and a cache, and answers a newer one on the same channel.

### Demo data

- `tz_ps_demo_data` builds a `Demo` project of two PyPSA networks with the Python API.
- A server writes it only into a root that holds no projects and no `demo-data-seeded` marker.
- `tz-ps-conductor seed` writes it whenever the project is absent.

## Known gaps and debt

- **An undeclared dependency.** `tz_ps_conductor` imports `tz_ps_expressions` (`expression_checks.py`, `derived_value_results.py`, `measures_backfill.py`), but the core dependencies in `backend/pyproject.toml` do not declare it. `tz-ps-http`, the `pypsa` and `calliope` extras and the published wheel all bring it in, so only a bare install of the root package, or one with only `pypsa-import`, lacks it. `tz_ps_solver_calliope` also imports it and gets it only through `tz-ps-files-calliope`.
- **`backend/README.md` "Modules" is stale.** It omits `tz_ps_expressions`, lists two of the contracts in `tz_ps_ports`, leaves PostgreSQL out of the warehouse adapters, and omits the `backfill-measures` and `migrate-root` commands.
- **`backend/CLAUDE.md` understates the unmemoised getters.** It names the two staging spaces; `get_export_space` and the three executor getters also build a new object on each call.
- **`Framework` carries global state.** It is a Protocol, a base class and a process-wide registry at once, and importing `tz_ps_conductor.dependencies` installs a discovery hook on it that configures logging on the first registry read.
- **Group names are repeated.** `"tz_ps_conductor.frameworks"` is a constant in both `dependencies.py` and `logging_config.py`, and `"tz_ps_runner.solvers"` in both `tz_ps_runner/registry.py` and `logging_config.py`.
- **No common error root in four packages.** `tz_ps_datawarehouse`, `tz_ps_runner`, `tz_ps_durable_runner` and `tz_ps_ports` derive their errors directly from `RuntimeError`, `KeyError`, `ValueError` or `Exception`.
- **No span or metric is recorded by the backend's own code.** Only `telemetry.py` imports `opentelemetry`; the log bridge is the signal the repo itself produces.
- **The old name remains in places.** The repository is `tz-ps-composer`, `backend/scripts/serve.sh` stores under `.context/tz_ps_composer`, and `GLOSSARY.md` still says "Composer" in its entry for the modeller.
