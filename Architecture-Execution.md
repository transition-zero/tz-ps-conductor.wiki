# Execution: runs, durable jobs, imports, exports and workflows

[Home](Home) · [Architecture](Architecture)

Written against [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f44) on 19 Nov 2026.

**In short**

- Every long piece of work is a DBOS workflow: a solve, a network file import, a network file export, the measures backfill, a workflow run and a scheduled job. There is no non-durable path.
- A job's record is written to its store before anything is queued, and a cancel is recorded before the workflow is touched. Start-up sweeps repair whatever a crash leaves between the two.
- Each solve attempt runs in a child process of its own, under a memory limit. The API process never turns a solved number into a Python object: a network crosses processes as a *handover* in the object store.
- A workflow (the modeller's multi-step script) is built with a fluent API, stored as a generated Python module, and run step by step. A step is either recorded (its output is kept and replayed) or recomputed.
- Recovery after a stop is a take-over by heartbeat, and depends on a hand-pinned `APPLICATION_VERSION`.

All paths below are relative to `backend/`.

## The packages and how they join

| Package | Role |
| --- | --- |
| `libs/tz_ps_ports` | The contracts: `Solver`, `Executor`, `ImportExecutor`, `ExportExecutor`, `WorkflowRunExecutor`, the step Protocols (`SolveSteps`, `ImportSteps`, `ExportSteps`, `MeasuresSteps`, `WorkflowRuns`), `StepRecorder`, `NetworkHandover`. |
| `libs/tz_ps_runner` | `Runner` (submit, cancel, read a run), `LocalSolveWorker` (the solve, publish and record steps), `SolverRegistry`, `LocalProcessSolver` and `LocalProcessExporter` (the child process), `HandoverSpace`. |
| `libs/tz_ps_durable_runner` | Everything that names DBOS: the workflows and queues (`runtime.py`), the executors (`executor.py`), the start-up sweeps (`sweep.py`), the take-over (`takeover.py`), `DurableConfig` and `RetryPolicy`. |
| `libs/tz_ps_workflow` | The workflow builder, the code generator and parser, the step registry, the engine and the built-in steps. |
| `libs/tz_ps_solver_support` | Helpers a solver uses to read an input handover and write an output handover. See [Adding a Framework](Adding-a-Framework). |
| `src/tz_ps_conductor` | The composition root (`dependencies.py`, `durability.py`), and the steps of the jobs that need a `Project`: `NetworkImports`, `NetworkExports`, `MeasuresBackfill`. Also what a child process runs first: `solve_process.py`, `export_process.py`. |

Import-linter makes `tz_ps_runner` and `tz_ps_durable_runner` siblings that may not import each other. The durable runtime sees the work only through the step Protocols, and the runner sees DBOS only through the `Executor` port. `start_durable_runner` in [`src/tz_ps_conductor/durability.py`](https://github.com/transition-zero/tz-ps-composer/blob/main/backend/src/tz_ps_conductor/durability.py) joins them. `tz_ps_workflow` sits above the conductor, so the conductor finds the workflow engine through the `tz_ps_conductor.workflow_runs` entry point and never imports it.

The diagram shows which component calls which, and where the process boundary is.

```mermaid
flowchart TB
  http["tz_ps_http routes"]
  py["Python API<br/>Network.solve and Workflow.run"]
  subgraph conductor["tz_ps_conductor"]
    imports["NetworkImports"]
    exports["NetworkExports"]
    backfill["MeasuresBackfill"]
  end
  subgraph runner["tz_ps_runner"]
    r["Runner"]
    w["LocalSolveWorker"]
    lps["LocalProcessSolver and LocalProcessExporter"]
    hs["HandoverSpace"]
  end
  subgraph durable["tz_ps_durable_runner"]
    ex["Dbos executors"]
    rt["DBOS workflows and queues"]
    sw["Start-up sweeps and take-over"]
  end
  wf["tz_ps_workflow engine"]
  stores["Run, import, export and workflow run stores"]
  wh["Network warehouse"]
  os["Object store"]
  dbos["DBOS system database"]
  child["Child process<br/>solver or file writer"]

  http --> py
  http --> imports
  http --> exports
  py --> r
  py --> wf
  r --> stores
  r --> ex
  imports --> ex
  exports --> ex
  wf --> ex
  ex --> rt
  rt --> dbos
  rt -->|"SolveSteps"| w
  rt -->|"ImportSteps"| imports
  rt -->|"ExportSteps"| exports
  rt -->|"MeasuresSteps"| backfill
  rt -->|"WorkflowRuns"| wf
  w --> wh
  w --> hs
  hs --> os
  w --> lps
  exports --> lps
  backfill --> lps
  lps -->|"spawn and pipe"| child
  child --> os
  wf -->|"solve step"| r
  wf --> stores
  wf --> os
  sw --> stores
```

## The durable jobs at a glance

Every workflow is a module-level function in [`libs/tz_ps_durable_runner/src/tz_ps_durable_runner/runtime.py`](https://github.com/transition-zero/tz-ps-composer/blob/main/backend/libs/tz_ps_durable_runner/src/tz_ps_durable_runner/runtime.py), because `@DBOS.workflow` cannot decorate a closure. Each takes ids and keys only, and reads the rest from storage.

| Work | Workflow | Queue | At once | Steps implemented by | Record |
| --- | --- | --- | --- | --- | --- |
| Solve | `solve_durably` | `tz-ps-solve` | `durable.worker_concurrency` (2) | `LocalSolveWorker` | `RunStore` |
| File import | `import_durably` | `tz-ps-import` | `durable.import_concurrency` (2) | `NetworkImports` | `ImportStore` |
| File export | `export_durably` | `tz-ps-measures` | 1 | `NetworkExports` | `ExportStore` |
| Measures backfill | `write_missing_measures_durably` | `tz-ps-measures` | 1 | `MeasuresBackfill` | on the network version |
| Workflow run | `run_workflow_durably` | `tz-ps-workflow-run:<executor id>` | `worker_concurrency` | `WorkflowEngine` | `WorkflowRunStore` |
| Scheduled job | `run_scheduled_job` | `tz-ps-scheduled-job` | 1 across all processes | the storage backend's `ScheduledJobs` | none |

The stores are described in [Architecture-Storage](Storage-‐-Warehouses-&-Stores). On a PostgreSQL warehouse DBOS keeps its tables in the warehouse database's `dbos` schema; otherwise in `<root>/state/dbos.sqlite`, apart from the job records in `jobs.sqlite`.

## The process model

| Process | Started by | Lives for | Memory bound |
| --- | --- | --- | --- |
| API process (`tz-ps-conductor serve`, one uvicorn worker) | operator or the desktop supervisor | the service | none of its own; the warehouse's DuckDB has `storage.duckdb_memory_limit_bytes` |
| Solve child | `LocalProcessSolver`, from a `tz-ps-solve` worker thread | one attempt | `compute.solve_memory_limit_bytes`; its queries `compute.memory_limit_bytes` |
| Measures child | `LocalProcessSolver.write_measures`, from the backfill | one run's measures | the solve limit |
| Export child | `LocalProcessExporter`, from the export's write step | one file | the solve limit |
| Notebook or script | a modeller | its own | as the API process |

In the API process each DBOS queue worker is a thread that blocks while its child runs. A child imports the conductor for config and logging, then one framework's solver and its heavy libraries. A notebook that calls `Network.solve` or `Workflow.run` builds a durable runtime of its own through `get_runner()`, without the storage root's lock (see [Architecture-Storage](Storage-‐-Warehouses-&-Stores)) and without scheduled jobs.

File imports and workflow steps other than `solve` run in the API process, not in a child.

**Sizing.** `durable.worker_concurrency` solves run at once, plus one more solve-sized process for the backfill or an export, which share a queue so they are never two. With no explicit limit, `ComputeConfig.calculate_memory_limits` in `src/tz_ps_conductor/compute_config.py` divides `solve_memory_fraction` (0.8) of the visible memory by `worker_concurrency + 1`, with a floor of 4 GiB or 80% of the visible memory, and gives the queries a quarter of that, at most 1 GiB.

## The life of a solve

### Submission

`POST /api/projects/{project}/networks/{name}/runs` (`create_run` in `tz_ps_http/routes.py`) calls `Network.solve`, which validates the network, the method and the params before anything is recorded, saves unsaved changes, and calls `Runner.solve` with a `RunRequest`. The route answers 202 at once. See [Architecture-HTTP-API-and-Contracts](Architecture-HTTP-API-and-Contracts) for the resource.

A request pairs an input with a target, and only two pairings exist:

| Kind | Input | Target | Used by |
| --- | --- | --- | --- |
| Version run | `StoredVersionInput` (a pinned `NetworkRef`) | `NewVersionTarget` | `Network.solve`, `POST …/runs` |
| Handover run | `HandoverInput` (keys the caller owns) | `HandoverTarget` | the workflow `solve` step |

`Runner.solve` does three things:

1. Validates the pairing and refuses a caller's key under the reserved `handover/` prefix.
2. `RunStore.submit` creates the **run** and its first **job** in one atomic write. With an idempotency key, a repeated submission answers the first run however it ended, and the same key with a different request raises `IdempotencyConflictError`.
3. Calls `Executor.submit_solve`. If that raises, the run fails with `dispatch_error`.

`DbosExecutor.submit_solve` makes a workflow id `<job_id>:<8 hex>`, claims the job with `RunStore.record_dispatch`, and only then enqueues `solve_durably`. The claim comes first so that a crash between the two leaves a job whose workflow id names nothing, which the start-up sweep can see. The two `RetryPolicy` values travel in the workflow's input, so a job keeps the policy it was submitted with.

Three words to keep apart: a **run** is what a caller addresses; a **job** is one dispatch of it, and the run reports its latest job's status; an **attempt** is a number inside one job, counted from 1 by the retry loop, which keys the handover prefix `handover/<job_id>/<attempt>/` and the log lines.

### The workflow

`solve_durably` is three checkpointed steps, in an order that makes the run's `finished_at` mean "the results are readable":

1. **Solve** (`_solve_once`). Retried in a loop only for `TransientSolveError`.
2. **Publish** (`_publish_attempt`). Retried only for a `storage_error`, under the storage policy.
3. **Record the outcome** (`_record_outcome`).

A step never raises a failure it can report. `LocalSolveWorker.solve` returns a `SolveAttempt(outcome, handover keys)` for every failure but a transient one, because an escape would leave the job `running` for good.

### The solve step

For a version run, `LocalSolveWorker` in [`libs/tz_ps_runner/src/tz_ps_runner/worker.py`](https://github.com/transition-zero/tz-ps-composer/blob/main/backend/libs/tz_ps_runner/src/tz_ps_runner/worker.py):

1. Finds the network's current name with `read_current_key`, since the project or network may have been renamed since submission.
2. Reads the version's record, not its model, to learn the framework, and takes the solver from the `SolverRegistry`. No solver is `no_solver_found`; one whose runtime is missing is `solver_not_provisioned`.
3. Calls `mark_running`. A job already cancelled stops here.
4. Asks the warehouse to write the version into the input handover.
5. Builds a `SolveRequest`: the run id as `solve_id`, the method and params, both handovers, a log, and a cancellation that reads the job's status from the store.
6. Calls `solver.solve(request)`, and afterwards asks the cancellation again, so a cancel wins whatever the solver answered.

The handover's format is in [Architecture-Storage](Storage-‐-Warehouses-&-Stores), and what a solver must read and write is in [Adding a Framework](Adding-a-Framework).

### The child process

The composition root wraps each discovered solver in `LocalProcessSolver` (`build_solvers` in `dependencies.py`). The solver object in the API process answers only `is_provisioned` and `build_solve_options`; the solve itself happens in a child, in [`local_process_solver.py`](https://github.com/transition-zero/tz-ps-composer/blob/main/backend/libs/tz_ps_runner/src/tz_ps_runner/local_process_solver.py).

- **Start.** The child is started with `spawn`, not `fork`, because the parent runs DBOS's threads. `spawn` imports the parent's `__main__`, so any entry point that can start a solve guards its start-up with `if __name__ == "__main__":`. The request crosses as a `SolveRequestRecord` of keys and JSON values. Each solve gets a directory `<root>/solve-processes/<uuid>`, removed when it ends.
- **Pipe.** One one-way pipe carries the solver's log lines, the child's own Python log records, a memory ceiling, and finally one response: solved, a `SolveError` with its reason, or a transient error. Nothing goes on stdout, because HiGHS writes there from C.
- **Parent watch.** A daemon thread in the child waits on the parent's process handle and exits the child when the parent dies. A solve that outlived its parent would write to the objects the recovered attempt writes.
- **Preparation.** `build_prepared_solve` in `src/tz_ps_conductor/solve_process.py` configures logging to forward through the pipe, creates only the request's framework's solver, and loads that framework's `tz_ps_conductor.solve_runtimes` entry point, a module whose import pulls in every heavy library. This happens before the memory limit, since a library loaded under the limit can fail to reserve memory.
- **Config.** The child is handed the request record, the process settings and the parent's `StorageConfig`. Every other setting it reads through the inherited `TZ_PS_CONDUCTOR_CONFIG`.

**The memory limit** (`memory_limit.py`) counts what the solve adds after preparation. On Linux and macOS the parent samples the child's footprint every 0.1 seconds and kills it when over, with a hard `RLIMIT_DATA` at twice the limit behind it; on Windows a Job Object enforces the limit. A solve over its limit fails as `out_of_memory`, and a child that exits with no response as `solver_error`, naming the exit code. `backend/README.md` ("Each solve runs in a process of its own") has the operator's detail.

The sequence shows one successful version run across the two processes.

```mermaid
sequenceDiagram
  participant C as Client
  participant API as API process
  participant RS as RunStore
  participant Q as DBOS solve queue
  participant W as Worker thread in API process
  participant WH as Warehouse
  participant OS as Object store
  participant P as Solve child

  C->>API: POST runs
  API->>RS: submit creates run and job
  API->>RS: record_dispatch
  API->>Q: enqueue solve_durably
  API-->>C: 202 queued
  Q->>W: step solve, attempt 1
  W->>WH: read record for framework
  W->>RS: mark_running
  W->>WH: write_handover
  WH->>OS: input handover
  W->>P: spawn with request record and pipe
  P->>P: parent watch, load runtime, limit memory
  P->>OS: read input handover
  loop while solving
    P-->>W: log lines
    W->>RS: append_log
    W->>RS: read cancel
    W->>P: sample footprint
  end
  P->>OS: write output handover
  P-->>W: solved
  Q->>W: step publish
  W->>RS: mark_publishing
  W->>WH: update with SolveResult
  WH-->>W: new version id
  Q->>W: step record outcome
  W->>RS: record_outcome
  W->>OS: discard handovers of the job
  C->>API: GET run, log, results
```

### Publish and outcome

`LocalSolveWorker.publish` first calls `mark_publishing`. From that mark on a cancel is refused, so a cancelled run never has a result version.

- **Version run.** `NetworkWarehouse.update` writes a new version whose parent is the version the run read, with content `SolveResult(author, handover)`. Its status is the one the solver wrote into the output document. A failed attempt has no handover: its version is the parent with its outputs dropped and a status of `failed`, `infeasible` or `invalid`. The runner never writes a handover for a failed solve, so it never learns the warehouse's document format.
- **Handover run.** `HandoverSpace` writes the solved network into the caller's target keys, and no version.

`record_outcome` reads the objective, solve time and warnings from the authored version's metadata, writes the outcome (for a success the run and the job finish in one write), wakes any waiter in this process, and then deletes every handover of the job.

Results are not a store of their own: they are the version the run wrote. A handover is deleted by an action, never by a clock: at the outcome, at a cancel, and at start-up for every ended job.

## Status state machines

### Job, and so run

`JobStatus` in `tz_ps_models/job.py` has five members. The HTTP `RunStatus` shows `submitted` as `queued`. Publishing is a mark inside `running`, not a status. No transition raises on a repeat: `mark_running` answers the status after the call, and `record_outcome` answers a `RecordResult` of `applied`, `duplicate`, `conflict` or `cancelled`.

The diagram shows every transition of a job.

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED: submit
  SUBMITTED --> RUNNING: mark_running
  SUBMITTED --> FAILED: dispatch error or sweep or early failure
  SUBMITTED --> CANCELLED: mark_cancelled
  RUNNING --> RUNNING: mark_publishing
  RUNNING --> SUCCEEDED: record_outcome success
  RUNNING --> FAILED: record_outcome failure
  RUNNING --> CANCELLED: mark_cancelled before publishing
  SUCCEEDED --> [*]
  FAILED --> [*]
  CANCELLED --> [*]
```

A failed outcome carries a `FailureReason`: `infeasible`, `invalid`, `no_solver_found`, `solver_not_provisioned`, `solver_error`, `out_of_memory`, `storage_error`, `dispatch_error`, `retries_exhausted`, `unknown`, `timed_out` (both solvers map a solver time limit to it) and `transport_not_configured`, which nothing in the repo produces. The authored version has its own `NetworkStatus`: `not_run`, `succeeded`, `failed`, `invalid`, `infeasible`.

### Import and export

`ImportStatus` and `ExportStatus` share one shape.

| From | To | By |
| --- | --- | --- |
| (new) | `queued` | `submit` |
| `queued` | `running` | `mark_running`; an import enters phase `reading` |
| `running` | `running` | `mark_saving`, import only, phase `saving` |
| `running` | `succeeded` or `failed` | `record_outcome` |
| `queued` | `failed` | the executor refused it, or the sweep found its workflow ended |
| `queued` or `running` | `cancelled` | `mark_cancelled`, which records no outcome |

### Workflow run and step

`WorkflowRunStatus` and `StepStatus` are in `tz_ps_models/workflow_run.py`. A step is `running`, `succeeded`, `infeasible`, `not_converged`, `failed` or `cancelled`. A cancel is a flag on the run, read as `running, cancel requested` until the run stops.

The diagram shows every transition of a workflow run.

```mermaid
stateDiagram-v2
  [*] --> queued: create
  queued --> running: mark_running
  queued --> failed: not submitted or stored code cannot run
  running --> succeeded: entry function returned
  running --> not_converged: loop reached its pass limit
  running --> failed: a step raised
  running --> cancelled: cancel read before a step or after the last
  succeeded --> [*]
  not_converged --> [*]
  failed --> [*]
  cancelled --> [*]
```

## Retries, cancel and recovery

### Retries

`RetryPolicy(max_attempts, backoff_seconds, backoff_rate)` waits `backoff_seconds * backoff_rate ** (attempt - 1)` between attempts, with `DBOS.sleep` so the wait survives a restart.

| Policy | Config keys | Default | Retries |
| --- | --- | --- | --- |
| Solve | `durable.max_attempts`, `backoff_seconds`, `backoff_rate` | 3, 2 s, ×2 | a solve step that raised `TransientSolveError`; then `retries_exhausted` |
| Storage | `durable.storage_max_attempts`, … | 3, 5 s, ×3 | a publish that ended as `storage_error` |

Anything else is permanent and recorded on the first attempt. No solver in the repo raises `TransientSolveError` today.

### Cancel

`POST /api/runs/{id}/cancel` or `SolveRun.cancel()` reaches `Runner.cancel`:

1. `RunStore.mark_cancelled`. It applies only to a live job that has not begun to publish. A job that began to publish answers 409 `run-writing-results`; one that ended answers 409 `run-finished`.
2. `Executor.cancel_solve` cancels the DBOS workflow, so no further attempt or publish starts.
3. The job's handovers are deleted.

The order matters: a sweep fails a job with no outcome whose workflow is gone, so cancelling the workflow first could leave the run failed. A solve already running stops because the parent side of `LocalProcessSolver` asks the cancellation every `durable.cancel_poll_seconds` (1) and kills the child. This works from any process that shares the storage, because the answer is read from the store.

### Recovery and `APPLICATION_VERSION`

DBOS recovers a workflow only when its application version matches, replays it by step position, and reads back the recorded arguments and results. Left alone, that version is a hash of the workflow source, so any edit would strand in-flight work. `runtime.py` pins it to the constant `APPLICATION_VERSION` (`"24"` at this commit), and the comment above it is its change log.

**Bump it** when a step, a parameter, or a type a step returns changes in any of the workflows, including a type another package owns such as `ImportOutcome`. Also bump it when a framework's measures change, because the backfill records its failures under it. A change inside a step needs no bump.

### What start-up does

`start_durable_runner` deletes the objects of ended exports, launches DBOS with a new random executor id, and then sweeps what the previous process left:

| Left behind | Sweep | Result |
| --- | --- | --- |
| A solve with no workflow, or one not waiting or pending under the current version | `mark_stranded_jobs_failed` | failed as `dispatch_error` |
| An import or export in the same state | `submit_stranded_imports`, `submit_stranded_exports` | submitted again under a new workflow, since the staged file or stored version is still there |
| The network of a cancelled import | `discard_networks_of_cancelled_imports` | deleted |
| Handovers of an ended or missing job | `discard_orphan_handovers` | deleted |

It then queues the measures backfill. The HTTP app's lifespan builds the runner at start, so this happens before the first request.

### Take-over

Each launch has an executor id of its own and writes a heartbeat every `durable.heartbeat_seconds` (10). Each cycle of `TakeOverLoop` treats an executor with no beat in `durable.takeover_seconds` (300) as stopped and recovers its pending workflows. A restarted process does not know its old id, so the work it was running when it stopped resumes after that limit, five minutes by default; work still waiting on a shared queue is taken at once. A recovered solve step runs its attempt again with the same handover keys and a restarted log.

## The solver log

The modeller sees the solver's output while the solve runs. The path, for PyPSA:

1. **Capture.** In the child, `collect_solve_output` in `tz_ps_solver_pypsa/_solve_log.py` points linopy's `log_fn` at a file in the solve's directory and attaches a handler to the `pypsa` and `linopy` loggers. Every `durable.log_poll_seconds` it reads the file's new bytes and calls `request.log.write(lines)`. The file is read, not redirected, because redirecting the file descriptor would take every concurrent solve's output.
2. **Transport.** The lines cross the pipe. The worker's log wrapper swallows a failed write: a solve does not fail for want of its log.
3. **Store.** `RunStore.append_log(job_id, attempt, lines)` keeps each attempt within a `LogCap`: its first `log_head_lines` (1,000) and last `log_tail_lines` (9,000) lines, with one `conductor` line counting what was dropped between. It writes nothing once the job has ended.
4. **Read.** `GET /api/runs/{id}/log` reads lines after a `seq` cursor.

Before each attempt the worker calls `restart_log`, so a recovered attempt does not double its lines. The child's own Python log records also cross the pipe, so only the API process writes the log file.

## Network file imports and exports

A file package advertises one class per format under the `tz_ps_conductor.network_file_formats` entry point, subclassing `NetworkFileReader`, `NetworkFileWriter` or both (`tz_ps_ports/network_file_format.py`). `src/tz_ps_conductor/network_file_formats.py` discovers them and skips a broken one. Only a self-contained reader can be imported over HTTP, which keeps a Calliope `model.yaml`, which names other files, off the upload path. Writing a format is covered in [Adding a Framework](Adding-a-Framework).

### Import

An import is a durable job of its own, not a run. `NetworkImports.submit` refuses what it can before a byte is stored, streams the upload to `<root>/imports/<uuid><extension>` (a reader needs a path, which the object store never gives), records the request and enqueues `import_durably(import_id)`.

The workflow reads the file and saves the network in separate steps, marking each phase, and reads a cancel from the record at each mark. The read step keeps the parsed network in memory for the save step; after a restart the save step reads the file again. A failure is returned as an `ImportOutcome` with an `ImportFailureReason`, not raised, and what the reader could not carry over comes back as `NetworkFileWarning`s. A cancelled import deletes the network it saved, unless another write has added a version since.

The sequence shows an import from upload to outcome. All of it runs in the API process.

```mermaid
sequenceDiagram
  participant C as Client
  participant N as NetworkImports
  participant ST as Staging directory
  participant IS as ImportStore
  participant Q as DBOS import queue
  participant WH as Warehouse

  C->>N: POST import with file
  N->>ST: write staged file
  N->>IS: submit as queued
  N->>IS: record_dispatch
  N->>Q: enqueue import_durably
  N-->>C: 202 with import id
  Q->>N: step mark_running
  Q->>N: step read_staged_file
  N->>ST: reader reads the file
  Q->>N: step mark_saving
  Q->>N: step save_read_network
  N->>WH: add imported network
  Q->>N: step record_outcome
  N->>IS: record_outcome
  N->>ST: delete staged file
  C->>N: GET import
```

### Export

`NetworkExports.submit` pins the version, checks the network's framework has a writer for the format, records the request and enqueues `export_durably(export_id)`. Its three steps are mark running, write the file, record the outcome.

The write step puts the version into an input handover at `exports/<id>/input/` and runs the format's writer in a child through `LocalProcessExporter`: the same machinery as a solve, with the pipe, the parent watch, the memory limit and the kill on cancel. `build_prepared_export` in `src/tz_ps_conductor/export_process.py` reads the handover into a model, calls `writer.write`, and copies the file to the object `exports/<id>/file`. `GET /api/exports/{id}/file` streams it for a succeeded export and deletes it once sent; an export with no file answers 409 `export-not-succeeded`, and a file already gone 410 `export-file-gone`. An export's objects are deleted by an action: the input at the outcome, everything on a failure or cancel, and whatever an ended export left at the next start.

## The workflow engine

A workflow is a modeller's repeatable script over networks: load, change, solve, loop until a condition, save. The design is `docs/specs/2026-10-22-workflow-fluent-api-design.md`.

### Builder and generated module

`Workflow(name)` builds a frozen graph through chained calls, each of which checks the whole graph:

| Call | Adds |
| --- | --- |
| `add_variable(name, type, default=)` | a plain variable |
| `add_network_variable(name, framework=)` | a network the run pins to a version when it starts |
| `add_step(step_id, function, *args, **kwargs)` | a step call; with no input named it reads the previous step's output |
| `add_condition(id, condition, then=Branch(), otherwise=Branch())` | a branch |
| `add_loop_until(id, body=LoopBody(), max_passes=, on_limit=)` | a loop, whose body calls `set_finished_when(condition, value=)` |

Arguments refer to other values with `Var("name")`, `Output("step id").field` and `LoopInput()`.

The graph is not what runs. `build_module_text` generates a Python module: a header comment, imports, one entry function whose parameters are the variables, one call per step carrying `id="<step id>"`, and one pass function per loop, called through `loop_until`. `Workflow.write(path)` saves it. `Workflow.load_module(path)` reads it back with `ast`, never by importing it: it rebuilds the graph with the builder's own calls, generates the module again and compares the syntax trees, and refuses anything else with `NotGeneratedCodeError`. The parser accepts an import only from a module that a step entry point announces.

### Steps and the registry

`@step(name=, version=, recovery=)` marks a function as a step. A call with `id=` is a step of the active run; a call without is a plain call, which is how a step is tested. A step returns a `Network`, a plain value, or a frozen pydantic model of these.

A run uses only steps announced under the `tz_ps_workflow.steps` entry point, whose value names a module. `discover_steps` imports each announced module once per process and collects its top-level steps. `Workflow.run` refuses a step from a module that failed to import, from an unannounced module, or with a name two packages announce.

| Recovery | On a replay | Built-in steps (`tz_ps_workflow/steps.py`) |
| --- | --- | --- |
| `RECORD` (the default) | answered from its record; the function does not run | `load`, `solve`, `save` |
| `RECOMPUTE` | runs again | `check_predicate`, `update_component`, `add_constraint`, `update_constraint`, `remove_constraint` |

### Running

`Workflow.run(project=, **values)` checks the project, the steps and the values, writes the module text to `workflow-code/<sha256>.py` in the object store, creates the record in the `WorkflowRunStore` with the names and versions of the steps it needs, enqueues `run_workflow_durably(run_id)` on this process's own run queue, and returns a `WorkflowRun` handle at once.

`WorkflowEngine.run` reads everything from storage, on the first attempt too: the record, the module by its hash, and a strict parse (`parse_generated_text`) that accepts only text equal, byte for byte, to what the generator writes. Only then does it execute the module. A missing, changed or foreign module fails the run with a note and runs no step.

The engine runs the entry function in a thread, and each step call goes through `_engine.py`:

- Before each step it reads the cancel flag from the store.
- A `RECORD` step goes through the `StepRecorder`, which is `DBOS.run_step` named by the step key. What DBOS records is a small JSON record; the output itself is written by `StepOutputs` to `workflow-run/<run_id>/<step key>/recorded/output.json`, with each `Network` in it as a handover beside it. Nothing is pickled. On a replay the engine reads the output back through the step's return type.
- A `RECOMPUTE` step is called directly.
- Step statuses are batched and written when a `RECORD` step starts, when it ends and when the run ends, so a long solve shows as `running`.

A step key has one part for each loop around the step, as `raise-loop/2/solve`. A loop has a status row of its own.

### The solve step

`solve` does not solve inside the engine. It calls `Network.solve_into_handover` with keys under `workflow-run/<run_id>/<step key>/` and the idempotency key `workflow:<run_id>:<step key>`, so a replay gets the same run. That is an ordinary handover run: a run record, `solve_durably` on the solve queue, a solve child. The step waits for it and returns a `SolveResult` with `is_feasible`, `detail`, `objective`, `run_id` and `network`. With `OnInfeasible.CONTINUE` an infeasible solve is a result and the step reads `infeasible`; every other failed solve raises `SolveFailedError`.

The sequence shows a workflow run with a load, a solve and a save.

```mermaid
sequenceDiagram
  participant U as Caller
  participant WS as WorkflowRunStore
  participant OS as Object store
  participant Q as Run queue of this process
  participant E as WorkflowEngine
  participant R as Runner
  participant S as Solve workflow and child

  U->>OS: write generated module by hash
  U->>WS: create run as queued
  U->>Q: enqueue run_workflow_durably
  Q->>E: run with a DBOS step recorder
  E->>OS: read module, strict parse, execute
  E->>WS: mark_running
  E->>E: load, a RECORD step
  E->>OS: write recorded output of load
  E->>E: update_component, a RECOMPUTE step
  E->>WS: read cancel flag
  E->>WS: record steps, solve running
  E->>OS: write input handover of the step
  E->>R: solve as a handover run
  R->>S: solve_durably
  S->>OS: publish writes the target handover
  S-->>E: outcome
  E->>OS: write recorded output of solve
  E->>E: save, a RECORD step
  E->>WS: record outcome succeeded
```

### Ownership, take-over and cancel

A process takes workflow runs only from its own queue, so a run reaches a process that has its step packages. When its owner stops beating, another process that has every step package claims the run in the store, a write guarded on the old owner, and then moves its workflow to its own queue; one without a package leaves a note naming it. The engine records a run's end only as the owner it started with.

`run.cancel()` sets the flag, and the run stops before its next step, or after its last when the cancel came during it; a solve already running finishes and keeps its output. `get_workflow_run(run_id)` gives a handle in any process. Over HTTP a workflow run can be read but not started or cancelled.

## The measures backfill

A measure is a quantity a framework's solver works out from a solved network. When a release adds one, earlier runs lack it. At start-up the service queues `write_missing_measures_durably`: one step lists every succeeded run whose version lacks a declared measure, then one step per run. `MeasuresBackfill` in `src/tz_ps_conductor/measures_backfill.py` writes the stored version to a handover under `measures/<run_id>/`, has the solver's `MeasuresWriter` work out only the missing measures in a solve-sized child, and merges them into the version. A failure is recorded on the version under the current `APPLICATION_VERSION` and is not tried again until that moves. A PostgreSQL warehouse keeps no measures, so nothing is queued there. `tz-ps-conductor backfill-measures` runs it by hand.

## Known gaps and debt

- **Nothing deletes workflow run objects.** `workflow-code/<hash>.py` and everything under `workflow-run/<run_id>/`, including each solve step's handovers, have no discard path or sweep (`libs/tz_ps_workflow/src/tz_ps_workflow/_step_objects.py`, `_stored_code.py`).
- **A restart waits five minutes for its own interrupted work**, because each launch gets a new executor id (`runtime.py`, `takeover.py`). The take-over also calls the private `DBOS._recover_pending_workflows`.
- **`backend/README.md` is stale on executors**: "every process recovers workflows as the same DBOS executor" contradicts the code and its own neighbouring note.
- **Imports and workflow steps run in the API process** with no memory limit, unlike solves and exports (`network_imports.py`, `tz_ps_workflow/steps.py`). The API process also imports `linopy` and `highspy` when `PyPSASolver` is created (`tz_ps_solver_pypsa/solver.py`).
- **"Attempt" has two meanings.** `Job` is documented as an attempt at a run, but `RunStore.create_job` has no caller, so a run has one job and the only retries are attempts inside it.
- **Exports share the measures queue** (`EXPORT_QUEUE_NAME`), so a long backfill delays every export.
- **Cancel is spelled two ways over HTTP**: `/runs/{id}/cancel` but `/imports/{id}:cancel` and `/exports/{id}:cancel` (`tz_ps_http/routes.py`).
