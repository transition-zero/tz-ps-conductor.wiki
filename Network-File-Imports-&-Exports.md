[Home](Home) · [Architecture](Architecture) · [Execution](Execution-‐-Runs-&-Durable-Jobs)

**In short**

- A network file import and a network file export are each a durable job of their own, not a run.
- A file package registers its formats under an entry point, and the core names none of them.
- An import runs in the API process. An export's writer runs in a child process, as a solve does.
- Both are recorded before they are queued. Their files are deleted only by an action, such as an outcome or a cancel, never after a set time.

## File formats

- A file package registers one class per format under the `tz_ps_conductor.network_file_formats` entry point.
- The class subclasses `NetworkFileReader`, `NetworkFileWriter` or both (`tz_ps_ports/network_file_format.py`).
- `src/tz_ps_conductor/network_file_formats.py` discovers them and skips a broken one.
- Only a self-contained reader can be imported over HTTP. A Calliope `model.yaml` names other files, so it cannot be imported over HTTP. In Python, `Network.load_network_file(framework, path)` reads any installed format by the path's file extension and saves nothing.
- The `network_files` capability lists the installed formats, each with whether it imports and exports.
- `tz_ps_reader_support` opens a NetCDF file for any framework's reader and names why an open failed.

The file packages in the repository register three formats:

| Format | Class | Framework | Extension | Reads | Writes | Self-contained |
| --- | --- | --- | --- | --- | --- | --- |
| `pypsa-netcdf` | `tz_ps_files_pypsa:PyPSANetCDF` | PyPSA | `.nc` | yes | yes | yes |
| `calliope-netcdf` | `tz_ps_files_calliope:CalliopeNetCDF` | Calliope | `.nc` | yes | yes | yes |
| `calliope-yaml` | `tz_ps_files_calliope:CalliopeYaml` | Calliope | `.yaml` | yes | no | no |
- [Adding a framework](Adding-a-Framework) describes how to write a format.

## Import

An import is a durable job of its own, not a run. `NetworkImports.submit` does four things:

1. refuses what it can before a byte is stored;
2. streams the upload to `<root>/imports/<uuid><extension>`, because a reader needs a path, which the object store never gives;
3. records the request;
4. enqueues `import_durably(import_id)`.

The workflow:

- It reads the file and saves the network in separate steps, marking each phase.
- At each mark it reads the record to see whether the import was cancelled.
- The read step keeps the parsed network in memory for the save step. After a restart, the save step reads the file again.
- A failure is returned as an `ImportOutcome` with an `ImportFailureReason`, not raised. Its `problems` hold one `LocatedMessage` for each place in the file that failed it. The server writes all the message text a client shows.
- What the reader could not carry over comes back as `NetworkFileWarning`s. The outcome keeps the first 500 and counts the rest in `dropped_warnings`.
- A cancelled import deletes the network it saved, unless another write has added a version since.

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

## Export

`NetworkExports.submit` pins the version, checks the network's framework has a writer for the format, records the request and enqueues `export_durably(export_id)`. Its three steps are: mark running, write the file, record the outcome.

A failure is returned as an `ExportOutcome` with an `ExportFailureReason`. A writer that refuses a network raises `UnwritableNetworkError`, and the outcome's `problems` hold one `LocatedMessage` for each place it refused.

**The write step**

1. It puts the version into an input handover at `exports/<id>/input/`.
2. It runs the format's writer in a child through `LocalProcessExporter`. It uses the same mechanism as a solve: the pipe, the parent watch, the memory limit and the kill on cancel.
3. In the child, `build_prepared_export` in `src/tz_ps_conductor/export_process.py` reads the handover into a model, calls `writer.write`, and copies the file to the object `exports/<id>/file`.

**Fetching the file**

| Request | Answer |
| --- | --- |
| `GET /api/exports/{id}/file`, export succeeded | The file is streamed. A full download deletes it; a download that breaks keeps it |
| The export has no file | 409 `export-not-succeeded` |
| The file is already gone | 410 `export-file-gone` |

The export resource carries `has_file`, so a client can tell whether its download link still works.

**Clean-up.** An export's objects are deleted only by an action, never after a set time: the input at the outcome, everything on a failure or cancel, and anything an ended export left behind at the next start.

## Statuses

`ImportStatus` and `ExportStatus` share one shape.

| From | To | By |
| --- | --- | --- |
| (new) | `queued` | `submit` |
| `queued` | `running` | `mark_running`; an import enters phase `reading` |
| `running` | `running` | `mark_saving`, import only, phase `saving` |
| `running` | `succeeded` or `failed` | `record_outcome` |
| `queued` | `failed` | the executor refused it, or the sweep found its workflow ended |
| `queued` or `running` | `cancelled` | `mark_cancelled`, which records no outcome |
