[Home](Home) · [Architecture](Architecture)

**In short**

- A *warehouse* holds the modelling data: projects, networks, their versions and the numbers a solve produced. It also holds the stored workflows and the views each network has saved.
- A *store* holds the bookkeeping of running work.
- Every contract is a Protocol in `tz_ps_datawarehouse`, with a sync and an async form.
- Three kinds of warehouse implement them:
  - `GIT`, the default: every version is a git commit.
  - `NON_VERSIONED`: one JSON record per network.
  - `POSTGRESQL`: rows in one database.
- Long series never pass through Python objects. They move as numpy arrays and parquet, through DuckDB.
- The *handover* is the parquet and JSON form in which a warehouse passes a network to a solver and gets it back. It is kept in the object store.

Throughout, `DW` stands for `backend/libs/tz_ps_datawarehouse/src/tz_ps_datawarehouse` and `OUT` for `DW/adapters/outbound`.

## Overview

One `Persistence` holds the warehouse and the stores for a process. The config chooses which kind of warehouse it uses. The object store is separate from them, and a solve process reads and writes it.

```mermaid
flowchart TD
    callers["tz_ps_conductor<br/>Project, Network, the runner"]
    solver["Solve process"]
    subgraph persistence["Persistence: one per process"]
        direction LR
        warehouse["Warehouse<br/>projects, networks, versions, results,<br/>workflows, views"]
        stores["Stores<br/>runs, jobs, imports, exports, workflow runs"]
    end
    objects["Object store<br/>handovers, exports, staged uploads, workflow code"]
    subgraph kinds["One kind of warehouse, chosen by config"]
        direction LR
        git["GIT<br/>a commit per version"] ~~~ nv["NON_VERSIONED<br/>one JSON record per network"] ~~~ pg["POSTGRESQL<br/>rows in one database"]
    end
    callers --> persistence
    callers --> objects
    solver -- "reads and writes a handover" --> objects
    persistence --> kinds
```

## The packages

| Package | What it owns |
| --- | --- |
| `tz_ps_models` | The value types storage agrees on: `ObjectKey`, `SERIES_COLUMNS`, `SeriesIdentity`, `RUN_VALUES_COLUMNS`, `HandoverKeys`, `VersionId`, `VersionInfo`, `NetworkRecord`. |
| `tz_ps_ports` | The interfaces that an adapter implements: `ObjectStore`, `StoredObject`, `NetworkHandover`, the stream Protocols. |
| `tz_ps_datawarehouse` | Every storage contract, `StorageConfig`, the backend registry, the factories and all adapters. |
| `tz_ps_local_objectstore` | `LocalObjectStore`, the one `ObjectStore` adapter today. |
| `tz_ps_duckdb_filesystem` | `StoredObjectFileSystem`, which lets DuckDB read and write a stored object. |
| `tz_ps_expression_sql` | A formula as one SQL aggregate statement (`AggregatePlan`, `build_aggregate_statement`) that a warehouse runs over the values it stores. It emits SQL text and holds no connection. |
| `tz_ps_conductor` | The composition root (`dependencies.py`) and storage-root ownership (`root_lock.py`). |

## Warehouse or store

- A warehouse answers "what does this network hold at this version".
- A store answers "what happened to this piece of work".
- Results are not a store: they are values on a network version.

One `Persistence` dataclass (`DW/persistence.py`) bundles all of them for a process:

- a `Warehouse`: `networks`, `projects`, `workflows`, `views` and `stop`;
- the run, import, export and workflow run stores;
- the heartbeat store;
- a `stop` callable;
- optional `scheduled_jobs`.

## The contracts

The main file to open is
[`warehouse.py`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/libs/tz_ps_datawarehouse/src/tz_ps_datawarehouse/warehouse.py);
its docstrings are the contract.

### `NetworkWarehouse`

Three properties say what a backend keeps: `keeps_history`, `keeps_run_values` and `has_unique_version_ids`. Callers read these rather than naming a kind.

| Group | Methods |
| --- | --- |
| Write | `add` (first version), `update` (append a version), `write_series` (a series edit) |
| Read a model | `get_version` (model and `VersionInfo` in one pass), `build_diff` |
| Read without numbers | `get_record`, `get_document`, `get_series_index`, `get_output_series_index`, `list_versions`, `list_summaries`, `list`, `exists`, `list_aliases` |
| Reference checks | `list_unresolved_references`, `list_held_component_keys` |
| Parquet out | `write_handover`, `write_input_series`, `write_output_series` |
| Aggregates worked out in storage | `read_series_aggregates`, `read_expression_aggregate` |
| Run values | `list_run_value_names`, `read_run_values`, `update_run_values`, `record_measure_failures`, `list_measure_failures` |
| Headline figures | `write_figures` |
| Lifecycle | `rename`, `delete`, `delete_version` |

There is no plain `get`.

What the narrower reads promise:

- `get_document` takes a `ComponentSelection` or a `ColumnSelection`, and then answers only those components, or only those attributes of them. A backend that stores rows must not read the others.
- `write_input_series` and `write_output_series` take a `SeriesSelection`. Its timestep window narrows the rows that reach the target.
- `read_series_aggregates` answers the mean, minimum and maximum of each series, never a value.
- `read_expression_aggregate` runs one `AggregatePlan` of `tz_ps_expression_sql` where the values sit, and answers one number. The answer must equal what `tz_ps_expressions` works out in memory, to a relative tolerance. That package's conformance suite checks that the two agree.
- The reference checks read the stored document or rows. They answer which references name no component, and which of a given set of keys a version holds. No `NetworkModel` is built.
- A write stores each headline figure it can work out in the version's metadata. `write_figures` adds one later, and the version keeps its id.

`update` takes its content as one union, `VersionContent`, so each form carries its own facts:

| Content | The new version is |
| --- | --- |
| `NetworkModel`, `StepSave` | The whole network, stored as it stands (`StepSave` under the rule of a run's save). |
| `SolveResult(authored_by, handover)` | The parent with its outputs dropped and the handover's outputs added. With no handover: the parent without outputs, which is how a failed solve reaches the network. |
| `InputsChange` | A run that rewrote inputs: parent without outputs, the handover's inputs written in place. |
| `TimestepsChange`, `ConstraintsChange`, `SnapshotWeightingsChange`, `ComponentsChange` | The parent's stored document edited, outputs dropped. No `NetworkModel` is built. |
| `DerivedValuesChange` | The parent's document with its derived values replaced. The only edit that keeps the parent's results. |
| `None` | The parent with its outputs dropped. It must carry a `status`. |

A series edit is not in the union. `write_series`:

- takes a `SeriesChange`: one parquet object plus the series to remove;
- compares each named series with the current version, inside storage;
- writes only what changed, and answers a `SeriesWriteResult`;
- writes no version when the change changes nothing;
- may carry a `ComponentsChange`, applied first, and the two make one version.

### `ProjectWarehouse`

| Group | Methods |
| --- | --- |
| Write | `create`, `update` (description only), `rename` (records a `ProjectAlias`), `delete` (optionally cascading) |
| Read | `get`, `exists`, `list`, `list_network_records`, `list_aliases`, `find_renamed_project` |

A project has no version history at the contract level.

### `WorkflowWarehouse` and `ViewWarehouse`

| Contract | File | What it keeps |
| --- | --- | --- |
| `WorkflowWarehouse` | `DW/workflow_warehouse.py` | <ul><li>The versions of each stored workflow, keyed by project and name.</li><li>The history is one straight line: `save` appends to the current version and never branches.</li><li>Every kind keeps every version, `NON_VERSIONED` included.</li><li>A version owns its code: `WorkflowSave` carries the module's text and `read_code` answers it.</li></ul> |
| `ViewWarehouse` | `DW/view_warehouse.py` | <ul><li>The views a network has saved, as one ordered list.</li><li>The list belongs to the network and to none of its versions, so a save writes no version.</li><li>`save` takes a function from the held list to the new one, and a `ViewGuard` names the revision of one view.</li></ul> |

A rename of a network or of its project carries the views, and a delete of either removes them. A project's rename carries its workflows. A cascading delete removes them, and a plain delete of a project that still holds one raises `ProjectHasWorkflowsError`.

### The stores

| Contract | File | What it records |
| --- | --- | --- |
| `RunStore`, `DurableRunStore` | `DW/run_store.py` | <ul><li>A run and its jobs. A temporary failure retries as an attempt within a job.</li><li>`submit` with an idempotency key.</li><li>The transitions `mark_running`, `mark_publishing`, `mark_cancelled` and `record_outcome`.</li><li>The solver log, and listings.</li><li>The durable form adds `record_dispatch` and `list_pending_dispatches`.</li></ul> |
| `ImportStore` | `DW/import_store.py` | A network file import, its phases and its outcome. |
| `ExportStore` | `DW/export_store.py` | A network file export and its outcome. |
| `WorkflowRunStore` | `DW/workflow_run_store.py` | A workflow run, its idempotency key, its steps, its owner, take-over and cancel requests, the versions its steps saved and whether its step outputs were used. |
| `ExecutorHeartbeatStore` | `DW/heartbeat_store.py` | When each durable executor last showed it was alive. |

[Execution](Execution-‐-Runs-&-Durable-Jobs) explains what these calls mean in the life of a run.

All contracts share one shape:

- `get` raises rather than answering `None`.
- `exists` or `has_…` is the question form.
- A lifecycle transition does not fail on a redelivered event. It answers a status or a `RecordResult` (`APPLIED`, `DUPLICATE`, `CANCELLED`, `CONFLICT`) instead of raising.

### Sync and async forms

- Each contract has an `Async…` Protocol with the same methods as coroutines.
- The rules are written once, on the sync form.
- Not every contract can be built in both forms. The factories offer an async warehouse and async run, import and export stores, but no async workflow run store or heartbeat store.

Two sets of wrappers convert one form to the other:

| Wrapper | What it does | Why |
| --- | --- | --- |
| `OUT/threaded_wrappers.py` | Wraps a sync adapter in an async interface with `asyncio.to_thread` | Each call runs whole in one worker thread, because the file adapters' locks are held per thread |
| `OUT/sync_wrappers.py` | Wraps an async adapter in a sync interface by running each coroutine on one `EventLoopThread` (`OUT/event_loop_thread.py`) | A connection pool binds to the loop that opened it, so every call of one warehouse must run on that one loop |

Which form is native:

- The file and SQLite adapters are natively sync.
- The PostgreSQL adapters are natively async (SQLAlchemy with asyncpg).
- A sync PostgreSQL call past its limit raises `StorageTimeoutError`. The async form raises the builtin `TimeoutError`.

## Choosing and building a backend

The config names a kind, the entry-point group supplies the backends, and each backend builds its adapters.

```mermaid
flowchart LR
    cfg["StorageConfig<br/>config key storage"] --> gb["get_backend(warehouse_kind)"]
    ep(["entry point group<br/>tz_ps_datawarehouse.warehouses"]) --> gb
    gb --> GIT["GitBackend"]
    gb --> NV["NonVersionedBackend"]
    gb --> PG["PostgresqlBackend"]
    GIT --> gitw["Git warehouse<br/>with a JSON mirror"]
    NV --> jsonw["JSON warehouse"]
    GIT --> sqlite["SQLite stores<br/>state/jobs.sqlite"]
    NV --> sqlite
    PG --> pgall["PostgreSQL warehouse and stores<br/>on one engine"]
```

| Kind | Warehouse adapters | Stores |
| --- | --- | --- |
| `GIT` | `GitJsonNetworkWarehouse` and `GitJsonProjectWarehouse`, which publish through `NetworkMirror` and `ProjectMirror` to the JSON adapters; `GitJsonWorkflowWarehouse`; `JsonViewWarehouse` | SQLite, in `state/jobs.sqlite` |
| `NON_VERSIONED` | `JsonNetworkWarehouse`, `JsonProjectWarehouse`, `JsonWorkflowWarehouse` and `JsonViewWarehouse` | SQLite, in `state/jobs.sqlite` |
| `POSTGRESQL` | `SyncNetworkWarehouse`, `SyncProjectWarehouse`, `SyncWorkflowWarehouse` and `SyncViewWarehouse`, each over its `Postgresql…` adapter | Sync wrappers over the five PostgreSQL stores |

The SQLite stores are `SqliteRunStore`, `SqliteImportStore`, `SqliteExportStore`, `SqliteWorkflowRunStore` and `SqliteExecutorHeartbeatStore`. Every PostgreSQL adapter shares one `LoopBoundEngine`: an `AsyncEngine` on an `EventLoopThread`.

### A kind of warehouse

- A kind is a `WarehouseBackend` (`DW/backends.py`), registered under the `tz_ps_datawarehouse.warehouses` entry point.
- It declares its `kind`, a `settings_type` that parses `storage.warehouse_settings` and refuses unknown keys, and one `build_…` method per contract.
- A backend imports its adapters inside each method, so discovery imports no driver that an install may lack.
- `DW/factories.py` names no kind. Every function is `get_backend(storage.warehouse_kind).build_x(...)`, so another package can add a kind.
- The three factories that build a warehouse take one `WarehouseDependencies` (`DW/warehouse_dependencies.py`): the `StorageConfig`, the object store and the log cap. `POSTGRESQL` puts a stored workflow's code in that object store; the file kinds never read it.
- `WarehouseKind` has three members: `GIT`, `NON_VERSIONED` and `POSTGRESQL`.
- The kind also chooses the stores: SQLite for the two file kinds, the warehouse's own database for `POSTGRESQL`.

### `StorageConfig`

`StorageConfig` (`DW/config.py`) holds:

| Setting | Default |
| --- | --- |
| `root_path` | `~/tz-ps-conductor` |
| `max_inline_series_length` | 0 |
| `duckdb_memory_limit_bytes` | 1 GiB |

It derives `state_path`, `object_store_path`, `jobs_url` and `duckdb_limits`.

`max_inline_series_length` applies only when a series is written. A stored series takes the new form the next time its network is saved.

### What the composition root does

- It builds one `Persistence` per process: `get_persistence()` in `backend/src/tz_ps_conductor/dependencies.py` memoises `build_persistence()`.
- `get_warehouse()`, `get_import_store()`, `get_export_store()` and `get_workflow_run_store()` read their part of it.
- `build_object_store()` is the only place that names `LocalObjectStore`.
- [The composition root and configuration](Composition-Root-&-Configuration) covers the composition root as a whole.

### Fallback from `GIT` to `NON_VERSIONED`

- The library never infers a kind. Without git, `GitJsonNetworkWarehouse` raises `GitNotInstalledError`.
- Only the composition root falls back (`_is_git_fallback`), and only when all three hold:
  - the config document names no `warehouse_kind`;
  - its `warehouse_settings` hold nothing but defaults;
  - `is_git_installed()` is False.
- `GET /api/capabilities` reports the result from the warehouse the server opened.

## How each kind keeps a version

### The split: document and parquet

For the two file kinds, `build_version_to_write` in `OUT/_series_codec.py` is the one place a
series is split from its network document. For each entry of the document's `parameters` it:

- leaves a constant or a curve in the document;
- keeps a series of at most `max_inline_series_length` values inline, tagged `form: "inline"`;
- moves a longer series out, leaving its identity with `form: "parquet"` and a `length`, and
  hands its numpy array to the writer;
- for a parameter already tagged `parquet` (a stored document read back), lists it as a series
  to copy from the previous version, because the document holds none of its numbers.

The default limit is 0, so every series leaves the document and a stored document holds the
topology alone. A document stored under another limit still reads, because each parameter
carries its own `form`.

`StoredSeries` is one version's long series on local disk: a directory of parquet files
partitioned by `component_type` and `attribute`. A new version copies its parent's series by name
(`SeriesToCopy`), never the parent's directory whole, which also holds the parent's results.

A partition is split into groups, one file for each (`OUT/_series_files.py`):

- A series goes in the group its component name hashes to (md5, so every process agrees),
  and stays in its file when another component is added or renamed.
- The group count aims each file at `TARGET_FILE_BYTES`, 32 MB, at 8 bytes a value.
- A file is named `group_<group>_of_<count>_<part>.parquet`, so a reader knows which files
  can hold a series without opening one.
- A series save writes only the files that hold a changed series and carries the rest, and
  a read opens only the files of the groups it wants.

### The storage root on disk

A name becomes a path segment through a lossy lowercase slug plus 12 hex characters of a digest of
the exact name (`_paths.encode_segment`). The real name is read from the stored body.

```
<root>/                                  storage.root_path
  .git/                                  GIT only
    refs/tz-ps-warehouse/
      networks/<project>/<network>/current        the current version's commit
      networks/<project>/<network>/versions/<sha> one ref per version
      networks/<project>/<network>/mirror         the last mirror publish
      projects/<project>/current, mirror
      workflows/<project>/<workflow>/current      a stored workflow's document and code
      attempts/<attempt or step>                  the version that attempt wrote
      run-values/<sha>                            run values added after the commit
      figures/<sha>                               headline figures added after the commit
  projects/
    _aliases.json  _network_aliases.json  _renames/  _network_renames/
    <project>/project.json
    <project>/networks/<network>/network.json
    <project>/networks/<network>/views.json
    <project>/networks/<network>/series-<uuid>/component_type=<t>/attribute=<a>/group_<g>_of_<n>_<part>.parquet
    <project>/networks/<network>/series-<uuid>-aggregates.parquet
    <project>/networks/<network>/run_values-<uuid>.parquet
    <project>/workflows/<workflow>/workflow.json  every version of the workflow
    <project>/workflows/<workflow>/workflow.py    the current version's module
    <project>/workflows/<workflow>/code/<hash>.py one file for each distinct module
  state/
    jobs.sqlite             runs, jobs, logs, imports, exports, workflow runs, heartbeats
    dbos.sqlite             the durable runtime's checkpoints
    warehouse-index.sqlite  GIT only, the summaries behind list_summaries
    git-gc-ran              GIT only, its modified time is when git gc last ran
    conductor.lock          the root lock
  objects/                  the object store
  imports/  solve-processes/  duckdb-temp/
```

This diagram shows what one version consists of in the two file kinds. `GIT` keeps every version as a commit, and also publishes the current one in the `NON_VERSIONED` layout. [`POSTGRESQL`](#postgresql) has its own diagram below.

```mermaid
flowchart LR
    subgraph gitc["GIT: one commit per version"]
      direction TB
      commit["commit<br/>title, description and trailers"] --> tree["tree"]
      commit --> parent["parent commit<br/>the parent version"]
      tree --> doc["network document<br/>JSON"]
      tree --> part["series partitions<br/>parquet blobs"]
      tree --> agg["series-aggregates.parquet<br/>optional"]
      tree --> rv["run_values.parquet<br/>optional"]
    end
    subgraph mirrorc["NON_VERSIONED layout: the current version only"]
      direction TB
      nj["network.json"] --> sd["series directory<br/>of partitions"]
      nj --> aggf["aggregates<br/>parquet file"]
      nj --> rvf["run values<br/>parquet file"]
    end
    gitc -. "published when current advances" .-> mirrorc
```

### `GIT`

The adapter (`OUT/git_document_store/`) uses git plumbing only (`hash-object`, `mktree`,
`commit-tree`, `update-ref --stdin`, `for-each-ref`, `cat-file`), never a working tree. Every
git process starts through `_git._build_git_command`.

- **The adapter starts few git processes.** Starting git costs about 14 ms, so the adapter keeps
  two running for each repository:
  - `GitReader` (`_git_reader.py`) answers reads of refs and objects through one
    `git cat-file --batch-command`.
  - `GitWriter` (`_git_writer.py`) writes blobs, trees and commits as loose objects from the
    Python process, and runs ref transactions through one `git update-ref --stdin`.
  - Partition files are the exception: `git hash-object` reads them off disk, uncompressed, in
    up to `HASH_PROCESS_CAP` (4) processes, so no partition's bytes are held in Python.
  - Both need git 2.36. The writer also needs a plain SHA-1 repository with default object settings
    (`can_write_in_process`). Otherwise the adapter starts a process for each call. `GitSettings`
    turns either off (`long_lived_reader`, `in_process_writes`).
- **A version is a commit** whose tree holds only that network's blobs: its document, its
  partition files, `series-aggregates.parquet` and, for a run's version, `run_values.parquet`.
  The version id is the commit sha, and the parent version is the parent commit.
- **Metadata is in commit trailers**: `Version-Number`, `Status`, `Written-At`, `Authoring-Run`,
  `Authoring-Attempt`, `Restored-From`, `Authoring-Import`, the workflow step pair and
  `Copied-From-…`.
- **Refs are the index and the guard.** One `update-ref --stdin` transaction creates the version
  ref, creates the attempt ref (the replay guard), re-asserts the parent's ref, and moves
  `current` from the sha the writer read. The transaction applies all of these changes or none of them.
- **Unchanged partitions are carried by blob sha**, with no read or write, for a constraints,
  snapshot weightings or derived values change, and for a components change that keeps every
  series in place (`write_network_tree_over_partitions`).
- **A series save carries the files it did not change.** `_series_carry.py` plans, before
  any series is compared, which group files of the parent commit hold no named series. Those
  are carried by blob sha, and only the files holding a changed series are extracted and
  written again. A save that also changes components carries nothing.
- **Run values and figures can be added to a version.** `update_run_values` and
  `write_figures` write under `run-values/<sha>` and `figures/<sha>`, so the commit and the
  version id stay as they are.
- **The mirror.** When `current` advances, the adapter also writes that version in the
  `NON_VERSIONED` layout (`_json_mirror.py`), so switching kinds is a setting and not a
  conversion. On construction it imports any JSON record git holds no ref for.
- **A read of the current version's numbers opens the mirror's parquet in place**
  (`_mirrored_series.py`), with no extraction out of git. It does so only while the publish
  marker names that commit and the mirror's files are exactly the commit's files. This covers
  the handover, a series read and a series aggregates read; `get_version` reads the commit.
  On Windows every read takes the commit.
- **A stored workflow is one ref**, `workflows/<project>/<workflow>/current`, whose commits
  carry the document and the code that the `NON_VERSIONED` layout keeps as files.
- `warehouse-index.sqlite` is a derived index for paged summaries. Three scheduled jobs
  maintain the root: `pack-warehouse-refs` hourly, `repair-network-index` every five minutes
  and `collect-warehouse-garbage`, which runs `git gc --prune=1.hour.ago` at most once a day.

### `NON_VERSIONED`

`JsonNetworkWarehouse` keeps one record per network and overwrites it.

- `network.json` holds `created_at`, the document, the name of its series directory, and a `version_id` token minted on each write.
- The document names its series directory, so writing the document is the only step that publishes a save. The adapter writes it to a temporary file, then renames it, then removes the old directory.
- `list_versions` answers one fixed version with no parent.
- The adapter still checks `expected_version_id`, under the record lock.
- A run's results are written onto whatever network is stored when the publish runs. Only a versioned kind pairs results with the inputs that produced them.

### `POSTGRESQL`

There is no parquet and no file: a version is rows (`OUT/postgresql/_schema.py`). The design is `docs/specs/2026-10-07-postgresql-warehouse-design.md`.

```mermaid
flowchart LR
    ver["version row<br/>fields, ancestors, keyframe_id"]
    ver --> comp["component rows<br/>added_in"]
    ver --> val["value rows<br/>a series is one float8 array"]
    ver --> rem["removal rows<br/>removed_in"]
    ver --> kf["keyframe<br/>and its listed rows"]
```

- **Deltas and keyframes.** A `component` or `value` row carries the version that added it
  (`added_in`). A removal is a row of its own with `removed_in`. Each `version` row holds its
  `ancestors` and its nearest `keyframe_id`. The rows in a version are the keyframe's listed rows,
  plus the rows its newer ancestors added, less the rows they removed. Every read goes through
  one query, `_lineage.build_rows_in_version_query`. A save writes a new keyframe once
  `changes_since_keyframe` reaches `keyframe_interval` (50 by default).
- **A series is one `value` row** whose `values` column is a `float8[]`, with its `length` in a
  column beside it so that no read has to load the array to count it.
- **A version id is a per-network integer**, never given twice within a network, so
  `has_unique_version_ids` is False: a network deleted and added again reuses ids.
- `version.authoring_run_id` is a foreign key to `runs.run_id`, so a run's save that names an
  unknown run raises `RunNotFoundError`.
- **Delete hides, then removes.** `delete` empties the network's `project_id`. The scheduled job
  `remove-deleted-networks` removes its rows 5,000 at a time.
- **Checks and aggregates run in the database.** The reference checks are one anti-join over
  the version's rows (`_references.py`), and the series aggregates one query
  (`_lineage.build_series_aggregates_query`). A formula's aggregate unnests the arrays in a
  DuckDB session attached to the database (`_crossings.read_expression_aggregate`).
- **Workflows and views are rows too.** `workflow` and `workflow_version` hold a stored
  workflow, and a version's code sits in the object store under a key that is its hash.
  `network_views` holds a network's views as one JSONB document.
- This kind keeps no run values, so a formula that names a measure raises
  `RunValuesNotKeptError`, and it cannot rename a network (`NetworkRenameNotSupportedError`).

### Versions and the current version

One rule holds on every kind that keeps history: **a version becomes the current version only when the current version is still the one its writer built on.**

- A person's save that loses the race raises `VersionConflictError`.
- A run's or a workflow step's save never raises. Its version stays in the history, and the current version stays where the other writer put it.
- One version is written per attempt, so a replayed publish answers the version the first call wrote.

| Kind | Version id | Guard that makes check and write one step |
| --- | --- | --- |
| `GIT` | commit sha | the expected value of `current` in the ref transaction |
| `NON_VERSIONED` | a token per write | comparison under the record lock |
| `POSTGRESQL` | integer per network | `UPDATE network … WHERE current_version_number = :expected` (`update_current_version`) |

### Locks

**File kinds** (`git_document_store/_paths.py`)

- `record_lock(path)` is an in-process `threading.RLock` outside a cross-process `filelock.FileLock` on `<record>.lock`.
- A plain read takes it too, because a rename over an open file misbehaves on Windows.
- The project lock is the record lock of `project.json`.
- The order is a project before its networks.

| Operation | Locks it takes |
| --- | --- |
| `add` | The project lock, then the network lock, so a project delete cannot happen between the existence check and the write |
| A git `update` | None while it builds and commits the version, because a publish may be committing a year of hourly results. The network lock only around the ref transaction, the index update and the mirror write |
| A JSON `update` | The record lock, across its read, its DuckDB write and its rename |
| A project rename | Both project locks, then every network lock in the old project, then the project alias lock. The two project locks are taken in path order, so a rename the other way cannot deadlock |
| A network rename | The project lock, then the old and new network locks, then the network alias lock. The two network locks are taken in path order |

**PostgreSQL**

- A write shares the project row (`FOR KEY SHARE`), then locks the network row `FOR UPDATE`.
- A read locks the network row `FOR SHARE`.
- A whole-model save computes its change before it locks, and checks under the lock that the parent is unchanged.
- A run's publish also holds a session advisory lock on its network and attempt, taken on a connection outside the pool (`_attempt_locks.py`).

### Migrations

| Where | Revisions | How they run |
| --- | --- | --- |
| `state/jobs.sqlite` | `OUT/sqlite/_migrations/versions/` | Alembic, on every store construction, under `BEGIN IMMEDIATE`, with WAL enabled. There is no `create_all`. |
| PostgreSQL | `OUT/postgresql/_migrations/versions/` | One Alembic environment for the warehouse tables and every store, under an advisory lock, before any factory answers. |
| File layout | none | The adapters still read older layouts: no `form` tag means inline, a partition file with no group in its name is read whole, and a version with no aggregates file is aggregated from its partitions. A `GIT` warehouse imports unseen JSON records on each construction. |

### The main tables

This diagram shows the run store's tables, which have the same shape on SQLite and PostgreSQL,
and the PostgreSQL warehouse's own tables.

```mermaid
erDiagram
    runs ||..o{ jobs : "has"
    jobs ||..o{ run_log_lines : "writes"
    workflow_runs ||..o{ workflow_steps : "has"
    project ||--o{ network : "files"
    network ||--o{ version : "has"
    version ||--o{ component : "added_in"
    version ||--o{ value : "added_in"
    version ||--o{ value_removal : "removed_in"
    version ||--o{ component_removal : "removed_in"
    network ||--o{ keyframe : "has"
    network ||--o| network_views : "saves"
    project ||--o{ workflow : "files"
    workflow ||--o{ workflow_version : "has"
    keyframe ||--o{ keyframe_value : "lists"
    keyframe ||--o{ keyframe_component : "lists"
    runs ||..o{ version : "authors"
    runs {
        text run_id UK
        text input_kind
        text network_project
        text network_name
        text network_version_id
        text target_kind
        text output_version_id
        text idempotency_key UK
    }
    jobs {
        text job_id UK
        text run_id
        text status
        text outcome_json
        text workflow_id
    }
    run_log_lines {
        bigint seq PK
        text job_id
        int attempt
        string text
    }
    version {
        bigint network_id PK
        int version_number PK
        int parent_version_number
        int_array ancestors
        bigint keyframe_id
        text status
    }
    value {
        bigint row_id PK
        text value_kind
        float8_array values
        int length
        int added_in
        boolean is_output
    }
```

Notes on the diagram:

- A dotted link is a column that names another table's row with no foreign key, such as `jobs.run_id`.
- The `runs` to `version` link is a foreign key on PostgreSQL only.
- Both databases also hold `run_log_restarts`, `imports`, `exports`, `workflow_run_saves` and `executor_heartbeats`. PostgreSQL adds `project_alias` and `staging_value`.
- The two dialects build their statements from shared modules (`OUT/_run_statements.py` and its siblings), which keeps them aligned.

## DuckDB and the memory rules

A year of hourly results is about 110 million numbers. The rule that follows: **no stored number becomes a Python object on a write path or a read path.**

- A network model holds each series as a numpy array.
- Storage moves arrays and parquet.
- DuckDB is the engine that does the moving. It is opened per call, in memory, with no database file of its own.

How DuckDB is used:

- **It always has a memory cap and a spill directory** (`DuckdbLimits`: `memory_limit` in bytes
  and `<root>/duckdb-temp`). Without a cap, DuckDB uses most of the machine's memory. Each connection
  spills into a folder of its own under that directory, because two that share one corrupt
  each other's blocks. Each also sets `preserve_insertion_order` to false, or the parquet
  writer buffers finished row groups in memory that does not spill.
- **Stored partitions are compressed with ZSTD at level 1** (`STORED_PARQUET_OPTIONS`), and
  git stores them without compressing them again.
- **Values go in by parts** of `PART_VALUE_COUNT`, one million (`OUT/_series_view.py`). A write
  that copies no stored rows writes each part straight to a partition file
  (`write_partitions`). A write that also copies stored rows puts the parts in scratch files and
  reads them back as one view (`create_series_view`). Then one `COPY` statement can merge new
  values, rows from an incoming parquet and rows from the parent's partitions.
- **Values come out by parts** (`OUT/_series_arrays.py`). One query finds each series' length and
  its place in a single array. Each million-row window of each file is then fetched as numpy and
  written to its place. There is no `ORDER BY`. A gap or a repeated timestep index raises
  `MisindexedSeriesError`.
- **Comparison stays in DuckDB.** `read_unchanged_series` joins the incoming and the held rows
  and answers only the identities that are equal.
- **Aggregates stay in storage.** The write that writes a version's partitions also writes
  the mean, minimum and maximum of each series to one small parquet file
  (`write_stored_aggregates`), so a later read answers from a few thousand rows. That write
  is best effort: a version without the file is aggregated from its partitions. A formula
  is one streaming statement over the series and the run values
  (`git_document_store/_expression_aggregates.py`), which makes one row whatever the
  network's size.
- **A read loads only what it asks for.** A series read opens only the group files that can
  hold the series it wants, and a timestep window narrows the rows inside DuckDB.
- **Writes take the model's own arrays.** A write path uses
  `NetworkModel.serialize_with_series_lengths()` and `iterate_series_values()`, never
  `model_dump(mode="json")`.
- **PostgreSQL crosses as bytes.** A read takes `array_send` of the `values` column and parses it
  without a copy. A write is a binary `COPY` built from the arrays (`postgresql/_array_series.py`).
  A handover crosses through a DuckDB session that attaches the database with DuckDB's `postgres`
  extension (`postgresql/_crossings.py`). That session writes on a connection of its own, so
  incoming series go to `staging_value` first and the save's transaction moves them. The
  staging runs in batches sized from the memory limit, at `BYTES_PER_STAGED_VALUE` (256) a
  value, because the statement that builds each array does not spill.

`libs/tz_ps_datawarehouse/tests/test_warehouse_memory.py` checks that a write, a read and an edit stay within a
memory cost per value on every kind; [Testing philosophy](Testing-Philosophy) covers the approach.

## The object store

`ObjectStore` (`tz_ps_ports/object_store.py`) is a small port: `open_for_read_seekable`, `open_for_write`, `exists`, `discard` and `iterate_keys_under`.

- A write is a context manager, and the object changes only when the block exits without an exception.
- A read must be seekable, because a parquet reader jumps to the footer first.
- `LocalObjectStore` keeps objects under `<root>/objects`. It writes to a `.part` file and renames.
- [Adding an object store](Adding-an-Object-Store) says what another adapter, such as S3, would take.

**Keys and objects**

- An `ObjectKey` is a `str` subclass that refuses anything that reads as a path: a backslash, a colon, `..` or an empty segment.
- It stays a `str` so that it survives a durable checkpoint as plain JSON.
- A `StoredObject` binds a store and a key, so code below the composition root holds an object and never a key.

**The DuckDB bridge**

- `StoredObjectFileSystem` is an fsspec filesystem registered on a DuckDB connection.
- It serves fixed names (`handover://series`, `handover://topology`, `handover://run_values`). It also serves any other object under a name its caller gives, so SQL can name an object without a key.
- Every `COPY … TO` through it must carry `PARQUET_COPY_OPTIONS` (`FORMAT PARQUET, USE_TMP_FILE FALSE`). Without it DuckDB writes a temporary name that the filesystem does not serve, and a retried attempt fails.
- The cost: a failed `COPY` has already replaced the object, so every caller discards on failure.

## The handover

A handover is one network in the object store, in a fixed format whatever its size:

| Object | Format |
| --- | --- |
| topology | The network document as JSON, with every series taken out |
| series | One parquet table in `SERIES_COLUMNS`: `component_type`, `component_name`, `attribute`, `timestep_index`, `value`, one row per number |
| run values (a solve's output only) | One parquet table in `RUN_VALUES_COLUMNS` |

What a solver sees:

- `SERIES_COLUMNS` is the whole agreement on the series parquet, and the topology is the network document.
- A solver reads the two streams of its input handover. It writes the two of its output handover, plus the run values object.
- It names no file and never sees the warehouse's disk.
- `NetworkHandover` is the live form, and `HandoverKeys` the recorded form that crosses a checkpoint.

How it is written:

- `OUT/_handover_codec.py` is the format's one implementation.
- `HANDOVER_INLINE_LIMIT` is 0, so every series leaves the document. A constant or a curve stays.
- `SolvedNetworkWriter` (`DW/solved_network.py`) writes a solve into a handover target by the same rules a warehouse uses for a run's version. That is how a workflow's `solve` step produces a network without writing a version.

Where it lives, and when it goes:

- A job's handovers sit under `handover/<job>/<attempt>/input` and `…/output` (`tz_ps_runner/handover.py`, `HandoverSpace`).
- **A handover is deleted only by an action, never after a set time**: when the outcome is recorded, on cancel, and by the start-up sweep `discard_orphan_handovers`.
- Keys a caller supplies for a handover run belong to the caller and are never deleted.
- [Execution](Execution-‐-Runs-&-Durable-Jobs) describes those steps.

## Three flows, traced

### Saving an edited network

On a `GIT` warehouse, a whole-model save runs as follows.

1. `Project._write` (`backend/src/tz_ps_conductor/project.py`) calls `networks.add` for a new
   network, otherwise `networks.update` with the model, the parent version and the
   `expected_version_id` from `If-Match`.
2. `GitJsonNetworkWarehouse.update` checks its arguments and takes the person's path,
   `_write_version_appended_by_a_person`: one read of the refs, `_build_tip_guard`, the parent's
   sha.
3. `_write_version_and_publish` builds the document with `serialize_with_series_lengths()` and
   collects the arrays.
4. `_write_version` commits: `_build_save_with_figures` puts each headline figure it can work
   out in the document's metadata, `build_version_to_write` splits the series,
   `StoredSeries.write` writes the partitions through DuckDB, and `_git.write_network_tree`
   (which also writes the aggregates file) and `commit_tree` make the commit. No lock is held
   yet.
5. Under the network lock it reads the refs again, runs the ref transaction (`_point_refs_at`),
   updates the index and publishes the mirror.

This diagram shows that save.

```mermaid
sequenceDiagram
    participant P as Project
    participant W as GitJsonNetworkWarehouse
    participant C as series codec
    participant D as DuckDB
    participant G as git plumbing
    participant M as JSON mirror
    P->>W: update with model, title and expected version
    W->>G: read current, parent and rename refs
    W->>C: build_version_to_write
    C-->>W: document and long series arrays
    W->>D: write partitions in parts of one million values
    W->>G: write the blobs, the tree and the commit
    Note over W,M: network record lock held from here
    W->>G: update-ref transaction
    alt current was moved by another writer
        G-->>W: transaction fails
        W-->>P: VersionConflictError
    else current advanced
        W->>M: copy partitions and write network.json
        W->>G: record the mirror publish
        W-->>P: VersionInfo with the commit sha
    end
```

A series edit takes a different entry: `Project` streams the request body into a parquet object
under `upload/<staging id>/`, calls `write_series`, and discards the staged object in a `finally`.
On `GIT`, `_write_series_appended_by_a_person` extracts only the parent files that hold a named
series, compares them with the upload inside DuckDB, and commits a tree that carries every
other file by blob sha.

### Loading a version

`Project.get_network` calls `networks.get_version`.

- **`GIT`**: resolve the commit from the refs, read the document blob, and, if the document names
  a parquet series, extract the partition blobs to a temporary directory and read them with
  `read_series_arrays`. `NetworkModel.parse_with_series_values` builds the model.
- **`NON_VERSIONED`**: the same codec path, from the record's own files, under the record lock.
- **`POSTGRESQL`**: one transaction reads every row without series numbers. The series are then
  read outside the lock in parts of about a million numbers, each added to a
  `NetworkAwaitingSeries` before the next is read.

This diagram shows the `GIT` read.

```mermaid
sequenceDiagram
    participant P as Project
    participant W as GitJsonNetworkWarehouse
    participant G as git plumbing
    participant D as DuckDB
    participant N as NetworkModel
    P->>W: get_version with key and version id
    W->>G: read refs to find the commit
    W->>G: read the document blob
    opt the document names a parquet series
        W->>G: extract partition blobs to a temporary directory
        W->>D: read_series_arrays, one window at a time
        D-->>W: one read-only array, sliced per series
    end
    W->>N: parse_with_series_values
    W->>G: read commit metadata
    W-->>P: NetworkVersion with the model and VersionInfo
```

### Publishing solve results as a new version

1. Before the solve, the worker (`tz_ps_runner/worker.py`) calls `networks.write_handover` to
   put the version the run read into the job's input handover. The solver writes the output
   handover.
2. `LocalSolveWorker.publish` calls `mark_publishing` (from here a cancel is refused), finds the network
   under its current name, and calls `networks.update` with `SolveResult(author, handover)` and
   the version the run read as `parent_version_id`. A failed attempt sends `SolveResult(author)`
   and a status.
3. On `GIT`, `_write_version_appended_by_a_run` looks up the attempt ref (a replay answers the
   earlier version), builds the document from the parent's document and the handover's topology
   (`build_solved_document`), and extracts only the parent partitions the new document still
   names. One DuckDB statement then copies the handover's rows and the parent's rows into the new
   partitions. The tip guard is not required: if someone saved meanwhile, the version is written
   and `current` stays.
4. On `POSTGRESQL`, the call holds the attempt's advisory lock, stages the handover's series
   through DuckDB, and in one transaction creates the version, moves the staged rows and tries to
   advance the current version.
5. `LocalSolveWorker.record_outcome` records the outcome with the `output_version_id`, and the job's
   handovers are discarded.

## Who owns a storage root

One process owns a local storage root.

- `RootLock` (`backend/src/tz_ps_conductor/root_lock.py`) takes a non-blocking OS lock on `state/conductor.lock`.
- The lock is the open file, not the file's existence, so the OS releases it however the process ends.
- A second process raises `StorageRootInUseError`.
- `serve`, the HTTP lifespan, `seed` and `backfill-measures` take the lock through `dependencies.start_root_lock()`. A notebook does not.
- The root lock guards a local root only. A `POSTGRESQL` deployment relies on row locks, advisory locks and executor heartbeats instead.
