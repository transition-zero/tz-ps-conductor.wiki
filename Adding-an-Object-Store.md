# Adding an object store, such as S3

[Home](Home)

Written against [d5aad1f44](https://github.com/transition-zero/tz-ps-conductor/commit/d5aad1f44) on 20 Nov 2026.

## In short

Conductor keeps three kinds of data, and S3 fits only one of them: the **object store**, which
holds the files that pass between processes. Its interface is a five-method port,
`ObjectStore`, with one adapter today, `LocalObjectStore`. An S3 adapter is a new package that
implements the port, passes the shared conformance suite, and is built in one function of the
composition root.

The adapter itself is small. Most of the work is elsewhere:

- **Nothing selects an object store today.** `build_object_store` names `LocalObjectStore`
  directly, so how a deployment chooses S3 is a convention the owner must decide first.
- **A parquet read must seek,** and DuckDB asks for an object's size six times to read it
  once. `StoredObjectFileSystem` keeps each size it measures, so a read opens the object
  twice: once to measure it and once to read it. A remote adapter has to serve the seeks
  without a network round trip each time.
- **Each solve builds its own store** in a child process, so the settings and the credentials
  must reach that child.
- **Storing networks on S3 is a different and larger job.** It is a new kind of warehouse, not
  an object store. [What this does not do](#what-this-does-not-do) says why.

## The three kinds of storage

| Kind | Holds | Today | Is S3 a fit? |
| --- | --- | --- | --- |
| Warehouse | Projects, networks, every version, and the numbers a solve produced | Git, plain files, or PostgreSQL | Not through this port. See [below](#what-this-does-not-do) |
| Stores | The bookkeeping of work: runs, jobs, imports, exports, workflow runs, and the durable checkpoints | SQLite under `state/`, or the PostgreSQL database | No. They need transactions |
| Object store | Whole files handed between processes | A folder, `objects/`, under the storage root | Yes. This page |

[Storage](Storage-‐-Warehouses-&-Stores) describes all three.

## What the object store holds

| Key prefix | What | Written by | Deleted by |
| --- | --- | --- | --- |
| `handover/<job>/<attempt>/` | A solve's input and output: the network document, the series parquet and the run values parquet | The API process (input) and the solve process (output) | The run's outcome, a cancel, and the start-up sweep |
| `exports/<id>/` | An export's input handover and the file it wrote | The API process and the export process | The export's outcome and the start-up sweep |
| `upload/…` | A series upload, staged as parquet before it is written to a version | The API process | The call that staged it |
| `workflow-run/<run>/<step>/` | The recorded output of each workflow step, and a workflow solve's handovers | The workflow engine | A regular sweep, once the run has ended and its outputs have not been used since a set time (`discard_unused_outputs` in `tz_ps_workflow/_durable_runs.py`) |
| `workflow-code/<hash>.py` | The generated module of a workflow run | `Workflow.run` | Nothing, today |

Three things stay on local disk whatever the object store is: the warehouse, an import's
staged file (a reader opens a path, which the object store never hands out), and each solve's
scratch folder and logs.

```mermaid
flowchart LR
    subgraph users["Who reads and writes objects"]
        api["API process<br/>handover input, uploads, exports"]
        solve["Solve process<br/>one per attempt"]
        export["Export process"]
        engine["Workflow engine<br/>step outputs, stored code"]
    end
    bridge["StoredObjectFileSystem<br/>DuckDB reads and writes parquet"]
    port["ObjectStore port<br/>tz_ps_ports"]
    local["LocalObjectStore<br/>objects/ under the storage root"]
    remote["An S3 adapter<br/>tz_ps_s3_objectstore, to be written"]
    root["build_object_store<br/>dependencies.py"]
    api --> port
    solve --> bridge
    export --> bridge
    engine --> port
    bridge --> port
    port --> local
    port -.-> remote
    root -->|"builds one, in each process"| port
```

## Decisions to take to the owner first

The repository's rule is to ask the owner before choosing a convention or a technology. This work
needs several.

| Decision | Why it is open | Options |
| --- | --- | --- |
| How a deployment chooses the store | `build_object_store` takes `StorageConfig` and returns `LocalObjectStore(storage.object_store_path)`. No config key or entry point selects another | A key in the `storage` section, as `warehouse_kind` selects a warehouse; or an entry-point group, as a kind of warehouse registers itself under `tz_ps_datawarehouse.warehouses` |
| The client library | A new runtime dependency must be confirmed before `pyproject.toml` changes. No S3 library is in `uv.lock` today | `boto3`, `s3fs`, or another |
| Where the credentials come from | No environment variable overrides a config key, by rule. The AWS libraries read their own environment and instance roles | The library's default chain, as the `OTEL_*` variables stay live for telemetry; or keys in the config document |
| How a read is served | A read must seek. DuckDB asks for the size six times for each read, and `StoredObjectFileSystem` measures it once by opening the object and keeps it | Stage the object to local disk as the stream opens, which the port's docstring allows; or range requests with the size cached |
| Whether to add a `size` method to the port | The design noted it as the fix for the opens that measure a size, and did not add it. With the kept size, it would save one open for each object | Add it with the adapter; or leave it and stage |
| Whether the wheel carries it | A new workspace member ships in the wheel by default, and its driver with it | Ship it; an extra of the root package, as `postgresql` is; or leave it out of the release |
| What CI tests it against | The conformance suite needs a real store to run on | An emulator in the test process, a container, or a bucket |

## The contract

`ObjectStore` is in `backend/libs/tz_ps_ports/src/tz_ps_ports/object_store.py`, and its
docstrings are the contract. What each method must do, and what that means on S3:

| Method | Must | On S3 |
| --- | --- | --- |
| `open_for_read_seekable(key)` | Answer a stream with `read`, `seek`, `tell` and `close`. Raise `ObjectNotFoundError` when nothing is at the key | Staging to a temporary file gives a real seek and one download. Turn the client's "no such key" into `ObjectNotFoundError` |
| `open_for_write(key)` | A context manager. The object changes only when the block exits cleanly. A block that raises leaves the object as it was. A write to a held key replaces it | A multipart upload: complete it on a clean exit, abort it on an exception. The stream needs no `seek` or `tell`, so parts can go up as they fill |
| `exists(key)` | Answer without any side effect | A head request |
| `discard(key)` | Raise nothing when the key is absent. Delete an unfinished write to the key as well | Delete the object, and abort any multipart upload still open for that key |
| `iterate_keys_under(prefix)` | Every key at or below the prefix, in lexical order, matching whole segments: `run/21` is not under `run/2` | List with the prefix plus `/`, and include an object sitting at the prefix itself. Check the order the service lists in against the suite's case |

Four rules apply to every adapter.

- **No number becomes a Python object, and no object is held whole in memory.** A year of
  hourly results is about 110 million numbers. A write that buffers the whole object before it
  uploads breaks the rule the port exists for.
- **A retry writes the keys its predecessor wrote.** So a write replaces, and never refuses.
- **A key is already safe.** `ObjectKey` refuses a backslash, a colon, `..` and an empty
  segment, so the adapter needs no path checks of its own, only its bucket and an optional
  prefix.
- **The DuckDB bridge commits on close, whatever happened.** `StoredObjectFileSystem` cannot
  tell a finished `COPY` from a failed one, so a failed `COPY` leaves an object, and every
  caller discards on failure. The adapter must make that discard work on a half-written
  object.

## The procedure

### 1. The package

Each object store backend has a distribution of its own, named for it: `tz_ps_s3_objectstore`, never
an extra of `tz_ps_local_objectstore`. Copy the shape of
`backend/libs/tz_ps_local_objectstore`:

```
backend/libs/tz_ps_s3_objectstore/
  pyproject.toml            # depends on tz-ps-models, tz-ps-ports and the client library
  src/tz_ps_s3_objectstore/
    __init__.py             # exports the adapter
    s3_object_store.py
  tests/
    test_s3_object_store.py
```

- `tz-ps-testing` goes in the package's own `[dependency-groups] dev`, so the wheel does not
  carry it.
- The adapter raises its own typed errors and turns the client library's errors into them. A
  missing driver should name what to install, as `PostgresqlDriverNotInstalledError` does.
- The adapter takes its bucket, prefix and limits as constructor arguments. Nothing below the
  composition root reads config.

### 2. The conformance suite

`tz_ps_testing.object_store_contract.ObjectStoreContract` holds what every adapter must do,
in 17 cases. An adapter's test class subclasses it and supplies one fixture:

```python
class TestS3ObjectStore(ObjectStoreContract):
    @pytest.fixture()
    def object_store(self) -> ObjectStore:
        return S3ObjectStore(...)
```

The cases that a remote adapter is most likely to fail:

- `test_a_failed_write_leaves_no_object` and `test_a_failed_write_leaves_an_existing_object_alone`.
- `test_a_read_stream_seeks_to_the_end_and_back`.
- `test_iterate_keys_under_matches_a_whole_segment` and `…_returns_lexical_order`.
- `test_duckdb_writes_and_reads_a_parquet_object_through_the_store`, which drives a real
  DuckDB `COPY` and `read_parquet` through the bridge.

Add the adapter's own tests for what the suite cannot see: an aborted upload leaves no parts
behind, `discard` removes an upload in flight, a missing bucket and refused credentials each
raise the typed error. Each test must be shown to fail against the one change that should
break it ([Testing philosophy](Testing-Philosophy)).

### 3. Building it in the composition root

`build_object_store` in `backend/src/tz_ps_conductor/dependencies.py` is the only function
that may name an adapter. Three processes call it:

| Caller | Process |
| --- | --- |
| `get_object_store()` | The API process, and a notebook |
| `solve_process.py` | Each solve's child process |
| `export_process.py` | Each export's child process |

A child is started with `spawn` and is handed `StorageConfig` only. It reads the rest of the
config through the inherited `TZ_PS_CONDUCTOR_CONFIG`. So whatever selects and configures S3
must be in the config document or in `StorageConfig`, never held in the API process's memory.
A child process must also be able to resolve the credentials.

### 4. The hand-kept lists

A new backend package has a place in each of these. `backend/tests/test_import_contracts.py`
names what is missing.

- `backend/pyproject.toml`: the workspace dependency and source, the mypy path, the row in the
  import-linter `layers` contract (beside `tz_ps_local_objectstore`), and
  `forbidden_modules` of the contract "only the composition root names an object store
  adapter".
- `backend/mutation.toml`: the package's entry.
- `backend/release/pyproject.toml`: regenerate with `make -C backend release-manifest`, after
  the packaging decision above. `_NOT_RELEASED` in `generate_release_manifest.py` is the list
  of what stays out.
- `uv.lock`: `uv lock` in `backend/`.
- `deploy/` and the `Dockerfile`, if the image should offer it.

[Adding a framework](Adding-a-Framework#stage-4-release-and-ci) walks the same lists for a
framework package.

### 5. The gate

`make check` at the root, and the backend gate in `backend/CLAUDE.md`. Then one real solve end
to end on the new store: run, read results, cancel a second run, and restart the server during
a third.

## What changes once objects are remote

- **One bucket prefix for one deployment.** The start-up sweep deletes every handover whose
  job its own run store does not hold, or holds as ended. Two servers with separate run stores
  on one prefix would delete each other's handovers.
- **The storage root is still local, and still owned by one process.** The root lock, the
  warehouse (unless PostgreSQL), the scratch folders and the logs do not move.
- **Start-up lists keys.** `discard_orphan_handovers` and `discard_ended_export_objects` walk
  `handover/` and `exports/` at each start.
- **Workflow code is never deleted.** Nothing removes `workflow-code/` objects. A sweep
  removes a run's `workflow-run/` objects once its outputs go unused. On a local disk the
  code objects are a slow leak; on S3 they are a bill. A lifecycle rule on those
  prefixes is the stopgap, and it must not touch `handover/`: a handover is deleted by an
  action, never by a clock, because a timer would delete one from under a replay.
- **Uploads that died.** A killed process leaves a multipart upload open, which no listing of
  objects shows. `discard` reaches the ones whose key is known; a bucket rule that aborts old
  incomplete uploads covers the rest.
- **Time.** A solve reads its input and writes its output once, so the cost is two transfers
  for each attempt, plus one open to measure each parquet object if the adapter does not
  stage or cache.

## What this does not do

**It does not put networks on S3.** The default warehouse is git, and every git operation is a
subprocess against a local folder that needs real files, locks and an atomic rename. An object
store offers keyed bytes and none of those.

**It does not let two servers share one warehouse.** The git adapter settles a concurrent
write with a compare-and-swap on refs and a lock file, and both work because the writers share
one disk. If a repository is staged locally and uploaded, neither protects anything: the
second upload overwrites the first without raising.

A warehouse on S3 would be a new kind of `NetworkWarehouse` that uses no git: a third
adapter beside the file-backed ones and PostgreSQL, registered under
`tz_ps_datawarehouse.warehouses`, and held to the warehouse contract suites and the memory
tests. For a deployment that wants no local state today, the route that exists is the
`POSTGRESQL` warehouse, which also holds the stores and the durable checkpoints.
[Storage](Storage-‐-Warehouses-&-Stores#choosing-and-building-a-backend) describes it.

## Known gaps

- No object store but the local one has been built, so the port has been proved against one
  adapter and an in-memory test double.
- The port has no `size` method.
- Nothing deletes workflow code objects.

The design is `docs/specs/2026-09-10-object-store-port-design.md`, with the handover designs
of 14 and 15 Sep 2026 beside it.
