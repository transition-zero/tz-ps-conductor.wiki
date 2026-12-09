[Home](Home) · [Architecture](Architecture) · [Execution](Execution-‐-Runs-&-Durable-Jobs)

**In short**

- A workflow is a modeller's repeatable script over networks: load, change, solve, loop until a condition, save.
- It is built with a fluent API, stored as a generated Python module, and run step by step as a durable job.
- A project stores a workflow as a line of versions, and a run names the version it runs.
- A step is either recorded (its output is kept and replayed) or recomputed.
- A run uses only steps registered under an entry point, and runs only in a process that has its step packages.

## What a workflow is

A workflow is a modeller's repeatable script over networks: load, change, solve, loop until a condition, save. The design is `docs/specs/2026-10-22-workflow-fluent-api-design.md`.

## Builder and generated module

`Workflow(name)` builds a frozen graph through chained calls, each of which checks the whole graph:

| Call | Adds |
| --- | --- |
| `add_variable(name, type, default=)` | a plain variable |
| `add_network_variable(name, framework=)` | a network the run pins to a version when it starts |
| `add_step(step_id, function, *args, **kwargs)` | a step call; with no input named it reads the previous step's output |
| `add_condition(id, condition, then=Branch(), otherwise=Branch())` | a branch |
| `add_loop_until(id, body=LoopBody(), max_passes=, on_limit=)` | a loop, whose body calls `set_finished_when(condition, value=)` |

Arguments refer to other values with `Var("name")`, `Output("step id").field` and `LoopInput()`. A loop test can also read `PassNumber()` and `Previous(Output("step id"))`, the value in the pass before.

The graph is not what runs. `build_module_text` generates a Python module:

- a header comment and the imports;
- one entry function, whose parameters are the variables;
- one call per step, carrying `id="<step id>"`;
- one pass function per loop, called through `loop_until`.

Writing and reading it:

- `Workflow.write(path)` saves the module.
- `Workflow.load_module(path)` reads it back with `ast`, never by importing it.
- It rebuilds the graph with the builder's own calls, generates the module again, and compares the syntax trees.
- It refuses anything else with `NotGeneratedCodeError`.
- The parser accepts an import only from a module registered under a step entry point.

## Steps and the registry

- `@step(name=, version=, recovery=, label=, group=, description=)` marks a function as a step.
- A call with `id=` is a step of the active run. A call without `id=` is a plain function call. Tests call a step this way.
- A step returns a `Network`, a plain value, or a frozen pydantic model of these.
- A run uses only steps registered under the `tz_ps_workflow.steps` entry point, whose value names a module.
- `discover_steps` imports each registered module once per process and collects its top-level steps.
- `Workflow.run` refuses a step from a module that failed to import, from an unregistered module, or with a name two packages register.

| Recovery | On a replay | Built-in steps (`tz_ps_workflow/steps.py`) |
| --- | --- | --- |
| `RECORD` (the default) | answered from its record; the function does not run | `load`, `calculate`, `solve`, `save` |
| `RECOMPUTE` | runs again | `check_predicate`, `update_component`, `add_constraint`, `update_constraint`, `remove_constraint` |

## Running

`Workflow.run(project=, solve_params=, **values)`:

1. checks the project, the steps and the values;
2. writes the module text to `workflow-code/<sha256>.py` in the object store;
3. creates the record in the `WorkflowRunStore`, with the names and versions of the steps it needs;
4. submits the run through the `WorkflowRunExecutor`, which enqueues `run_workflow_durably(run_id)` on this process's own run queue;
5. returns a `WorkflowRun` handle at once.

`solve_params` maps a framework's name to solve params. Each `solve` of a network on that framework uses them for any option the step does not set.

`WorkflowEngine.run` reads everything from storage, on the first attempt too:

- the record;
- the module, by its hash;
- a strict parse (`parse_stored_text`) that accepts only text equal, byte for byte, to what the generator writes for its graph, in either of its two call forms.

Only then does it run the module. A missing, changed or foreign module fails the run with a note and runs no step.

The engine runs the entry function in a thread, and each step call goes through `_engine.py`:

- Before each step it reads the cancel flag from the store.
- A `RECORD` step goes through the `StepRecorder`, which is `DBOS.run_step` named by the step key.
  - What DBOS records is a small JSON record.
  - The output itself is written by `StepOutputs` to `workflow-run/<run_id>/<step key>/recorded/output.json`, with each `Network` in it as a handover beside it.
  - Nothing is pickled.
  - On a replay, the engine reads the output back through the step's return type.
- A `RECOMPUTE` step is called directly.
- Every step that answers, a `RECOMPUTE` step included, gets a preview: `StepPreviews` writes the first rows of its output to `workflow-run/<run_id>/<step key>/preview.json`.
- Step statuses are batched and written when a `RECORD` step starts, when it ends and when the run ends, so a long solve shows as `running`.

A step key has one part for each loop around the step, as `raise-loop/2/solve`. A loop has a status row of its own.

## Step outputs after the run

- When a run ends, the process that recorded the end discards the recorded network of each step that is not a solve. A solve keeps its network, and every step keeps its JSON record.
- `WorkflowRun.get_step_output(step_key)` reads a recorded output, and `get_step_preview(step_key)` reads a preview. Each read counts as a use of the run's outputs.
- `WorkflowRun.save_step_output(step_key, as_new_version_of=, as_new_network=)` saves the one network of an output to the warehouse. The version records the run and the step as its `AuthoringStep`.
- The take-over loop sweeps every `output_sweep_seconds`. `WorkflowEngine.discard_unused_outputs` deletes every object of each ended run whose outputs nobody used for `step_output_days` (7 by default). It never deletes the outputs of a run that has not ended.
- A read after the sweep raises `StepOutputExpiredError`.

## The solve step

`solve` does not solve inside the engine.

- It calls `Network.solve_into_handover` with keys under `workflow-run/<run_id>/<step key>/`.
- The idempotency key is `workflow:<run_id>:<step key>`, so a replay gets the same run.
- That is an ordinary handover run: a run record, `solve_durably` on the solve queue, a solve child.
- The step waits for it and returns a `SolveResult` with `is_feasible`, `detail`, `objective`, `run_id` and `network`.
- With `OnInfeasible.CONTINUE`, an infeasible solve is a result and the step reads `infeasible`.
- The target handover names a `run_values.parquet`, so the solved network carries its measures and `calculate` can read them.
- Every other failed solve raises `SolveFailedError`.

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
  E->>OS: write recorded output and preview of load
  E->>E: update_component, a RECOMPUTE step
  E->>WS: read cancel flag
  E->>WS: record steps, solve running
  E->>OS: write input handover of the step
  E->>R: solve as a handover run
  R->>S: solve_durably
  S->>OS: publish writes the target handover
  S-->>E: outcome
  E->>OS: write recorded output and preview of solve
  E->>E: save, a RECORD step
  E->>WS: record outcome succeeded
  E->>OS: discard the recorded network of load
```

## Ownership, take-over and cancel

**Ownership and take-over**

- A process takes workflow runs only from its own queue, so a run goes only to a process that has its step packages.
- When a run's owner stops sending heartbeats, another process that has every step package claims the run in the store. The claim is a write guarded on the old owner.
- That process then moves the run's workflow to its own queue.
- A process without a package leaves a note naming it.
- The engine records a run's end only as the owner it started with.

**Cancel**

- `run.cancel()` sets the cancel flag. The run stops before its next step, or after its last step if the cancel came during that step.
- A solve already running finishes and keeps its output.

**Reading a run**

- `get_workflow_run(run_id)` gives a handle in any process.
- Over HTTP, a client can start and read a run of a stored workflow and save a step output, but it cannot cancel a run.

## Stored workflows

`ProjectWorkflows.get(project)` gives the workflows of one project, over the `WorkflowWarehouse` port of `tz_ps_datawarehouse`.

| Call | What it does |
| --- | --- |
| `add(workflow, title=)` | stores the first version |
| `save(workflow, title=, expected_version_id=)` | stores a new version on top of the one the caller read, or raises `WorkflowChangedError` |
| `open(name, version_id=)` | answers a `StoredWorkflow`: the builder, the version and the version count |
| `read_code`, `get_record`, `list`, `list_versions` | read without parsing the code |
| `restore_version`, `rename`, `copy` | store an old version's code as a new version, move the whole history, or start a new workflow from one version |

- A workflow's history is one straight line. Every backend keeps every version of a workflow, including the backend that keeps no network history.
- A version owns its code, the text of `build_stored_module_text`. Its `code_hash` is the hash a run of the same workflow writes, so a version and a run of one workflow name one module.
- A file-backed warehouse keeps the code in the workflow's own directory. PostgreSQL keeps it in the object store.
- `open` parses the stored text with `parse_generated_text`, so it raises for a version whose step package is no longer installed. `read_code` still answers for that version.
- `StoredWorkflow.run(**values)` starts a run of that version and records its `workflow_version_id`. The store refuses a second live run of one stored workflow with `WorkflowRunInProgressError`. An `idempotency_key` makes a retried start answer the first run.
- The HTTP routes are in `tz_ps_http/workflow_routes.py`. They accept no Python. Instead, `workflow_replay.py` replays the JSON form of a workflow as builder calls, and `workflow_forms.py` writes that form from a graph.

## Statuses

- `WorkflowRunStatus` and `StepStatus` are in `tz_ps_models/workflow_run.py`.
- A step is `running`, `succeeded`, `infeasible`, `not_converged`, `failed` or `cancelled`.
- A cancel is a flag on the run, read as `running, cancel requested` until the run stops.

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
