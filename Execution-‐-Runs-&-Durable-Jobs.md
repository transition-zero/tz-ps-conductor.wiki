[Home](Home) · [Architecture](Architecture)

**In short**

- Every long piece of work is a DBOS workflow. There is no non-durable path.
  - That covers a solve, a network file import, a network file export, the measures backfill, the figures backfill, a workflow run and a scheduled job.
- A job's record is written to its store before anything is queued, and a cancel is recorded before the workflow is touched.
  - Start-up sweeps repair whatever a crash leaves between the two.
- Each solve attempt runs in a child process of its own, under a memory limit.
  - The API process never turns a solved number into a Python object. A network passes between processes as a *handover* in the object store.
- Imports and exports, and the workflow engine, each have their own page.
  - [Network file imports and exports](Network-File-Imports-&-Exports).
  - [The workflow engine](The-Workflow-Engine).
- Recovery after a stop is a take-over by heartbeat, and depends on a hand-pinned `APPLICATION_VERSION`.

All paths below are relative to `backend/`.

## Overview

Every job goes through the same four stages. A solve or an export also starts a child process, which reads and writes a handover in the object store.

```mermaid
flowchart LR
    caller(["Caller<br/>a route, an MCP tool or the Python API"])
    record["1 · Record<br/>the job, in its store"]
    queue["2 · Queue<br/>a DBOS workflow"]
    steps["3 · Run the steps<br/>each one checkpointed"]
    outcome["4 · Record the outcome"]
    child[["Child process<br/>one per solve attempt or export"]]
    objects[("Object store<br/>the handover")]
    caller --> record --> queue --> steps --> outcome
    steps -- "starts" --> child
    child -- "reads and writes" --> objects
```

## The packages and how they join

| Package | Role |
| --- | --- |
| `libs/tz_ps_ports` | The contracts: `Solver`, `Executor`, `ImportExecutor`, `ExportExecutor`, `WorkflowRunExecutor`, the step Protocols (`SolveSteps`, `ImportSteps`, `ExportSteps`, `MeasuresSteps`, `FiguresSteps`, `WorkflowRuns`), `StepRecorder`, `NetworkHandover`. |
| `libs/tz_ps_runner` | `Runner` (submit, cancel, read a run), `LocalSolveWorker` (the solve, publish and record steps), `SolverRegistry`, `LocalProcessSolver` and `LocalProcessExporter` (the child process), `HandoverSpace`. |
| `libs/tz_ps_durable_runner` | Everything that names DBOS: the workflows and queues (`runtime.py`), the executors (`executor.py`), the start-up sweeps (`sweep.py`), the take-over (`takeover.py`), `DurableConfig` and `RetryPolicy`. |
| `libs/tz_ps_workflow` | The workflow builder, the code generator and parser, the step registry, the engine and the built-in steps. |
| `libs/tz_ps_solver_support` | Helpers a solver uses to read an input handover and write an output handover. See [Adding a framework](Adding-a-Framework). |
| `src/tz_ps_conductor` | The composition root (`dependencies.py`, `durability.py`), and the steps of the jobs that need a `Project` or the warehouse: `NetworkImports`, `NetworkExports`, `MeasuresBackfill`, `FiguresBackfill`. Also what a child process runs first: `solve_process.py`, `export_process.py`. |

How they join:

- Import-linter makes `tz_ps_runner` and `tz_ps_durable_runner` siblings that may not import each other.
- The durable runtime sees the work only through the step Protocols.
- The runner sees DBOS only through the `Executor` port.
- `start_durable_runner` in [`src/tz_ps_conductor/durability.py`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/src/tz_ps_conductor/durability.py) joins them.
- `tz_ps_workflow` sits above the conductor. So the conductor finds the workflow engine through the `tz_ps_conductor.workflow_runs` entry point and never imports it.

The diagram shows who owns the steps, and how the work and the durable runtime call each other.

```mermaid
flowchart TB
    entry["tz_ps_http routes and MCP tools · the Python API"]
    subgraph work["The work: who owns the steps"]
        direction LR
        runner["tz_ps_runner<br/>Runner, LocalSolveWorker"]
        jobs["tz_ps_conductor<br/>NetworkImports, NetworkExports,<br/>MeasuresBackfill, FiguresBackfill"]
        engine["tz_ps_workflow<br/>WorkflowEngine"]
    end
    subgraph durable["tz_ps_durable_runner: the only package that names DBOS"]
        direction LR
        executors["Executors"] --> workflows["Workflows and queues"] ~~~ sweeps["Start-up sweeps<br/>and take-over"]
    end
    child[["Child process<br/>solver or file writer"]]
    data[("Stores, warehouse<br/>and object store")]
    entry --> work
    work -- "submits through<br/>the Executor ports" --> durable
    durable -- "calls back through<br/>the step Protocols" --> work
    work -- "spawn and pipe" --> child
    work --> data
    child --> data
```

Two calls the diagram leaves out: the workflow engine's `solve` step calls the `Runner`, as any caller does, and the sweeps read the stores.

## The durable jobs at a glance

- Every workflow is a module-level function in [`libs/tz_ps_durable_runner/src/tz_ps_durable_runner/runtime.py`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/libs/tz_ps_durable_runner/src/tz_ps_durable_runner/runtime.py), because `@DBOS.workflow` cannot decorate a closure.
- Each takes ids and keys only, and reads the rest from storage.

| Work | Workflow | Queue | At once | Steps implemented by | Record |
| --- | --- | --- | --- | --- | --- |
| Solve | `solve_durably` | `tz-ps-solve` | `durable.worker_concurrency` (2) | `LocalSolveWorker` | `RunStore` |
| File import | `import_durably` | `tz-ps-import` | `durable.import_concurrency` (2) | `NetworkImports` | `ImportStore` |
| File export | `export_durably` | `tz-ps-measures` | 1 | `NetworkExports` | `ExportStore` |
| Measures backfill | `write_missing_measures_durably` | `tz-ps-measures` | 1 | `MeasuresBackfill` | on the network version |
| Figures backfill | `write_missing_figures_durably` | `tz-ps-measures` | 1 | `FiguresBackfill` | on the network version |
| Workflow run | `run_workflow_durably` | `tz-ps-workflow-run:<executor id>` | `worker_concurrency` | `WorkflowEngine` | `WorkflowRunStore` |
| Scheduled job | `run_scheduled_job` | `tz-ps-scheduled-job` | 1 across all processes | the storage backend's `ScheduledJobs` | none |

Where the records live:

- The stores are described in [Storage](Storage-‐-Warehouses-&-Stores).
- On a PostgreSQL warehouse, DBOS keeps its tables in the warehouse database's `dbos` schema.
- Otherwise DBOS keeps them in `<root>/state/dbos.sqlite`, apart from the job records in `jobs.sqlite`.

## The process model

| Process | Started by | Lives for | Memory bound |
| --- | --- | --- | --- |
| API process (`tz-ps-conductor serve`, one uvicorn worker) | operator or the desktop supervisor | the service | none of its own; the warehouse's DuckDB has `storage.duckdb_memory_limit_bytes` |
| Solve child | `LocalProcessSolver`, from a `tz-ps-solve` worker thread | one attempt | `compute.solve_memory_limit_bytes`; its queries `compute.memory_limit_bytes` |
| Measures child | `LocalProcessSolver.write_measures`, from the backfill | one run's measures | the solve limit |
| Export child | `LocalProcessExporter`, from the export's write step | one file | the solve limit |
| Notebook or script | a modeller | its own | as the API process |

What runs where:

- In the API process, each DBOS queue worker is a thread that blocks while its child runs.
- A child imports the conductor for config and logging, then one framework's solver and its heavy libraries.
- File imports, the figures backfill, and workflow steps other than `solve`, run in the API process, not in a child.
- A notebook that calls `Network.solve` or `Workflow.run` builds a durable runtime of its own through `get_runner()`. It has no lock on the storage root (see [Storage](Storage-‐-Warehouses-&-Stores)) and no scheduled jobs.

### Sizing

- `durable.worker_concurrency` solves run at once.
- One more solve-sized process runs for the measures backfill or an export. Those two share a queue, so only one of them runs at a time.
- With no explicit limit, `ComputeConfig.calculate_memory_limits` in `src/tz_ps_conductor/compute_config.py` works the limits out:
  - it takes `solve_memory_fraction` (0.8) of the visible memory and divides it by `worker_concurrency + 1`;
  - the floor is 4 GiB or 80% of the visible memory;
  - the queries get a quarter of that, at most 1 GiB.

## The life of a solve

### Submission

`POST /api/projects/{project}/networks/{name}/runs` (`create_run` in `tz_ps_http/routes.py`) calls `Network.solve`, which:

1. validates the network, the method and the params, before anything is recorded;
2. saves unsaved changes;
3. calls `Runner.solve` with a `RunRequest`.

The route answers 202 at once. See [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts) for the resource.

The MCP tool `solve_network` (`tz_ps_http/mcp/run_tools.py`) calls `Network.solve` the same way, on the version the caller names.

A request pairs an input with a target, and only two pairings exist:

| Kind | Input | Target | Used by |
| --- | --- | --- | --- |
| Version run | `StoredVersionInput` (a pinned `NetworkRef`) | `NewVersionTarget` | `Network.solve`, `POST …/runs`, the MCP `solve_network` tool |
| Handover run | `HandoverInput` (keys the caller owns) | `HandoverTarget` | the workflow `solve` step |

`Runner.solve` does three things:

1. Validates the pairing and refuses a caller's key under the reserved `handover/` prefix.
2. `RunStore.submit` creates the **run** and its first **job** in one atomic write. With an idempotency key, a repeated submission answers the first run however it ended, and the same key with a different request raises `IdempotencyConflictError`.
3. Calls `Executor.submit_solve`. If that raises, the run fails with `dispatch_error`.

`DbosExecutor.submit_solve` then:

1. makes a workflow id, `<job_id>:<8 hex>`;
2. claims the job with `RunStore.record_dispatch`;
3. enqueues `solve_durably`.

The claim comes first. A crash between the two then leaves a job whose workflow id names no workflow, and the start-up sweep can find that job. The two `RetryPolicy` values travel in the workflow's input, so a job keeps the policy it was submitted with.

Three words to keep apart:

| Word | Means |
| --- | --- |
| Run | What a caller addresses. It reports its latest job's status |
| Job | One dispatch of a run |
| Attempt | A number inside one job, counted from 1 by the retry loop. It keys the handover prefix `handover/<job_id>/<attempt>/` and the log lines |

### The workflow

`solve_durably` is three checkpointed steps, in an order that makes the run's `finished_at` mean "the results are readable":

1. **Solve** (`_solve_once`). Retried in a loop only for `TransientSolveError`.
2. **Publish** (`_publish_attempt`). Retried only for a `storage_error`, under the storage policy.
3. **Record the outcome** (`_record_outcome`).

A step never raises a failure it can report. `LocalSolveWorker.solve` returns a `SolveAttempt(outcome, handover keys)` for every failure but a transient one, because an exception that escaped the step would leave the job `running` for ever.

### The solve step

For a version run, `LocalSolveWorker` in [`libs/tz_ps_runner/src/tz_ps_runner/worker.py`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/libs/tz_ps_runner/src/tz_ps_runner/worker.py):

1. Finds the network's current name with `read_current_key`, since the project or network may have been renamed since submission.
2. Reads the version's record, not its model, to learn the framework, and takes the solver from the `SolverRegistry`. If there is no solver, the run fails as `no_solver_found`. If the solver's runtime is missing, it fails as `solver_not_provisioned`.
3. Calls `mark_running`. A job already cancelled stops here.
4. Asks the warehouse to write the version into the input handover.
5. Builds a `SolveRequest`: the run id as `solve_id`, the method and params, both handovers, a log, and a cancellation that reads the job's status from the store.
6. Calls `solver.solve(request)`, and afterwards asks the cancellation again, so a cancel wins whatever the solver answered.

The handover's format is in [Storage](Storage-‐-Warehouses-&-Stores#the-handover), and what a solver must read and write is in [Adding a framework](Adding-a-Framework).

### The child process

The composition root wraps each discovered solver in `LocalProcessSolver` (`build_solvers` in `dependencies.py`).

- The solver object in the API process answers only `is_provisioned` and `build_solve_options`.
- Before it discovers the solvers, `build_solvers` calls `configure_gurobi` (`src/tz_ps_conductor/gurobi_config.py`). With a `gurobi` config section it puts the Gurobi package folder first on `sys.path` and sets `GRB_LICENSE_FILE`, so the PyPSA solver can offer Gurobi among its solve options.
- The solve itself happens in a child, in [`local_process_solver.py`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/libs/tz_ps_runner/src/tz_ps_runner/local_process_solver.py).

**Start**

- The child is started with `spawn`, not `fork`, because the parent runs DBOS's threads.
- `spawn` imports the parent's `__main__`. So any entry point that can start a solve guards its start-up with `if __name__ == "__main__":`.
- The request crosses as a `SolveRequestRecord` of keys and JSON values.
- Each solve gets a directory `<root>/solve-processes/<uuid>`, removed when it ends.

**Pipe**

- One one-way pipe carries the solver's log lines, the child's own Python log records, a memory ceiling, and finally one response.
- The response is one of: solved, a `SolveError` with its reason, a transient error, or, from an export, a refused write with the problems the format's writer located.
- Nothing goes on stdout, because HiGHS writes there from C.

**Parent watch**

- A daemon thread in the child waits on the parent's process handle and exits the child when the parent dies.
- A solve that outlived its parent would write to the objects the recovered attempt writes.

**Preparation**

`build_prepared_solve` in `src/tz_ps_conductor/solve_process.py`:

1. configures logging to forward through the pipe;
2. creates only the request's framework's solver;
3. loads that framework's `tz_ps_conductor.solve_runtimes` entry point, a module whose import pulls in every heavy library.

Preparation happens before the memory limit applies, because a library loaded under the limit can fail to reserve memory.

**Config**

- The child is handed the request record, the process settings and the parent's `StorageConfig`.
- It reads every other setting through the inherited `TZ_PS_CONDUCTOR_CONFIG`.

**The memory limit** (`memory_limit.py`)

- It counts what the solve adds after preparation.
- On Linux and macOS, the parent samples the child's footprint every 0.1 seconds and kills it when over. A hard `RLIMIT_DATA` at twice the limit is a second check.
- On Windows, a Job Object enforces the limit.
- A solve over its limit fails as `out_of_memory`.
- A child that exits with no response fails as `solver_error`, naming the exit code.
- `backend/README.md` ("Each solve runs in a process of its own") has the operator's detail.

The sequence shows one successful version run across the two processes. The worker thread is a DBOS queue worker in the API process.

```mermaid
sequenceDiagram
  participant C as Client
  participant API as API process
  participant RS as RunStore
  participant W as Worker thread
  participant WH as Warehouse
  participant OS as Object store
  participant P as Solve child

  C->>API: POST runs
  API->>RS: submit the run and its job, then record_dispatch
  API-->>C: 202 queued
  Note over W: step 1, solve
  W->>RS: mark_running
  W->>WH: write_handover
  WH->>OS: input handover
  W->>P: spawn with the request record and a pipe
  P->>OS: read the input handover
  loop while solving
    P-->>W: log lines
    W->>RS: append_log, read cancel
  end
  P->>OS: write the output handover
  P-->>W: solved
  Note over W: step 2, publish
  W->>RS: mark_publishing
  W->>WH: update with SolveResult
  Note over W: step 3, record the outcome
  W->>RS: record_outcome
  W->>OS: discard the job's handovers
```

### Publish and outcome

`LocalSolveWorker.publish` first calls `mark_publishing`. From that mark on a cancel is refused, so a cancelled run never has a result version.

**A version run**

- `NetworkWarehouse.update` writes a new version whose parent is the version the run read, with content `SolveResult(author, handover)`.
- Its status is the one the solver wrote into the output document.
- A failed attempt has no handover. Its version is the parent with its outputs dropped, and a status of `failed`, `infeasible` or `invalid`.
- The runner never writes a handover for a failed solve, so it never learns the warehouse's document format.

**A handover run**

- `HandoverSpace` writes the solved network into the caller's target keys, and no version.

**`record_outcome`**

1. reads the objective, solve time and warnings from the authored version's metadata;
2. writes the outcome (for a success, the run and the job finish in one write);
3. wakes any waiter in this process;
4. deletes every handover of the job.

Two rules to remember:

- Results are not a store of their own: they are the version the run wrote.
- A handover is deleted only by an action, never after a set time: at the outcome, at a cancel, and at start-up for every ended job.

## Status state machines

### Job, and so run

- `JobStatus` in `tz_ps_models/job.py` has five members.
- The HTTP `RunStatus` shows `submitted` as `queued`.
- Publishing is a mark inside `running`, not a status.
- No transition raises on a repeat. `mark_running` answers the status after the call, and `record_outcome` answers a `RecordResult` of `applied`, `duplicate`, `conflict` or `cancelled`.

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

A failed outcome carries a `FailureReason`:

| Reason | Note |
| --- | --- |
| `infeasible`, `invalid` | The solver's verdict on the network |
| `no_solver_found`, `solver_not_provisioned` | No solver for the framework, or its runtime is missing |
| `solver_error`, `out_of_memory` | The solve itself failed |
| `timed_out` | Both solvers map a solver time limit to it |
| `storage_error`, `dispatch_error`, `retries_exhausted` | The publish, the queue, or the retry loop |
| `unknown` | Anything else |
| `transport_not_configured` | Nothing in the repo produces it |

The authored version has its own `NetworkStatus`: `not_run`, `succeeded`, `failed`, `invalid`, `infeasible`.

## Retries, cancel and recovery

### Retries

`RetryPolicy(max_attempts, backoff_seconds, backoff_rate)` waits `backoff_seconds * backoff_rate ** (attempt - 1)` between attempts, with `DBOS.sleep` so the wait survives a restart.

| Policy | Config keys | Default | Retries |
| --- | --- | --- | --- |
| Solve | `durable.max_attempts`, `backoff_seconds`, `backoff_rate` | 3, 2 s, ×2 | a solve step that raised `TransientSolveError`; then `retries_exhausted` |
| Storage | `durable.storage_max_attempts`, … | 3, 5 s, ×3 | a publish that ended as `storage_error` |

Anything else is permanent and recorded on the first attempt. No solver in the repo raises `TransientSolveError` today.

### Cancel

`POST /api/runs/{id}/cancel`, `SolveRun.cancel()` or the MCP tool `cancel_run` reaches `Runner.cancel`:

1. `RunStore.mark_cancelled`. It applies only to a live job that has not begun to publish. A job that began to publish answers 409 `run-writing-results`; one that ended answers 409 `run-finished`.
2. `Executor.cancel_solve` cancels the DBOS workflow, so no further attempt or publish starts.
3. The job's handovers are deleted.

Why this order, and how a running solve stops:

- **The order matters.** A sweep fails a job with no outcome whose workflow is gone, so cancelling the workflow first could leave the run failed.
- **A solve already running stops** because the parent side of `LocalProcessSolver` asks the cancellation every `durable.cancel_poll_seconds` (1) and kills the child.
- **It works from any process that shares the storage,** because the answer is read from the store.

### Recovery and `APPLICATION_VERSION`

- DBOS recovers a workflow only when its application version matches.
- It replays the workflow by step position, and reads back the recorded arguments and results.
- By default, that version is a hash of the workflow source, so any edit to the source would stop DBOS recovering the work that was running.
- `runtime.py` pins it to the constant `APPLICATION_VERSION` (`"27"` at this commit). The comment above it is its change log.

**Bump it** when a step, a parameter, or a type a step returns changes in `solve_durably`, `import_durably`, `export_durably`, `write_missing_measures_durably` or `write_missing_figures_durably`. That includes a type another package owns, such as `ImportOutcome`.

Two changes need no bump:

- a change inside a step;
- a change to a framework's measures, or to how its solver works them out. The measures backfill keys its failures on those, not on this version (see [The measures backfill](#the-measures-backfill)).

### What start-up does

`start_durable_runner` does these in order:

1. It deletes the objects of ended exports.
2. It launches DBOS with a new random executor id.
3. It sweeps what the previous process left, as the table shows.
4. It queues the measures backfill and the figures backfill.

| Left behind | Sweep | Result |
| --- | --- | --- |
| A solve with no workflow, or one not waiting or pending under the current version | `mark_stranded_jobs_failed` | failed as `dispatch_error` |
| An import or export with no workflow, or one waiting or pending under another version | `submit_stranded_imports`, `submit_stranded_exports` | submitted again, since the staged file or stored version is still there |
| An import or export whose workflow ended without recording an outcome | the same two sweeps | failed as `unknown` |
| The network of a cancelled import | `discard_networks_of_cancelled_imports` | deleted |
| Handovers of an ended or missing job | `discard_orphan_handovers` | deleted |

The HTTP app's lifespan builds the runner at start, so this happens before the first request.

### Take-over

- Each launch has an executor id of its own, and writes a heartbeat every `durable.heartbeat_seconds` (10).
- Each cycle of `TakeOverLoop` treats an executor with no beat in `durable.takeover_seconds` (300) as stopped, and recovers its pending workflows.
- A restarted process does not know its old id. So the work it was running when it stopped resumes after that limit, five minutes by default.
- Work still waiting on a shared queue is taken at once.
- A recovered solve step runs its attempt again, with the same handover keys and a restarted log.
- The same loop also deletes the step outputs of ended workflow runs that nobody has used for `durable.step_output_days` (7). It checks every `durable.output_sweep_seconds` (3,600), on a thread of its own. See [The workflow engine](The-Workflow-Engine).

## The solver log

The modeller sees the solver's output while the solve runs. The path, for PyPSA:

1. **Capture.** In the child, `collect_solve_output` in `tz_ps_solver_pypsa/_solve_log.py` points linopy's `log_fn` at a file in the solve's directory and attaches a handler to the `pypsa` and `linopy` loggers. Every `durable.log_poll_seconds` it reads the file's new bytes and calls `request.log.write(lines)`. The file is read, not redirected, because redirecting the file descriptor would take every concurrent solve's output.
2. **Transport.** The lines cross the pipe. The worker's log wrapper ignores a failed write, so a solve does not fail because its log could not be written.
3. **Store.** `RunStore.append_log(job_id, attempt, lines)` keeps each attempt within a `LogCap`: its first `log_head_lines` (1,000) and last `log_tail_lines` (9,000) lines, with one `conductor` line counting what was dropped between. It writes nothing once the job has ended.
4. **Read.** `GET /api/runs/{id}/log` reads lines after a `seq` cursor.

Two more rules:

- Before each attempt the worker calls `restart_log`, so a recovered attempt does not double its lines.
- The child's own Python log records also cross the pipe, so only the API process writes the log file.

## Imports, exports and workflows

Imports, exports and workflow runs are described on pages of their own:

- [Network file imports and exports](Network-File-Imports-&-Exports): the file formats, the two jobs and their statuses.
- [The workflow engine](The-Workflow-Engine): the builder, the generated module, steps, running, take-over and cancel.

## The measures backfill

A measure is a quantity a framework's solver works out from a solved network. When a release adds one, earlier runs lack it.

At start-up the service queues `write_missing_measures_durably`:

1. One step lists every succeeded run whose version lacks a declared measure. A framework whose solver cannot work out measures in this process is left out.
2. One step per run follows. `MeasuresBackfill` in `src/tz_ps_conductor/measures_backfill.py`:
   - writes the stored version to a handover under `measures/<run_id>/`;
   - has the solver's `MeasuresWriter` work out only the missing measures, in a solve-sized child;
   - merges them into the version.

Three more rules:

- A failure is recorded on the version under a retry key: the solver's `measures_revision` and a hash of the measures its framework declares. It is not tried again until one of the two changes.
- A PostgreSQL warehouse keeps no measures, so nothing is queued there.
- `tz-ps-conductor backfill-measures` runs it by hand.

## The figures backfill

A figure is a headline number a framework declares. It is worked out when a version is written, and stored in that version's metadata. A version written before its framework provided a figure, or whose write could not work one out, lacks it.

At start-up the service queues `write_missing_figures_durably`, on the measures backfill's queue:

1. One step lists every network that holds a version lacking a figure its framework provides.
2. One step per network follows. `FiguresBackfill` in `src/tz_ps_conductor/figures_backfill.py`:
   - reads each version through the warehouse, as a page does;
   - works out the figures the version lacks;
   - stores them with `NetworkWarehouse.write_figures`, which keeps the version's id.

Four more rules:

- It runs in the API process and starts no child.
- A figure it cannot work out is stored as "not worked out" under the hash of the figure's own definition, and is not tried again until that definition changes.
- A version that cannot be read is reported in the step's result, not raised. The network's other versions are still filled, and the next start-up reaches that one again.
- It is queued on every kind of warehouse, and has no command of its own.
