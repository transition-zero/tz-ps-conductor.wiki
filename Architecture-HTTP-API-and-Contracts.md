# The HTTP API and the contracts

[Home](Home) · [Architecture](Architecture)

Written against [0eb799838](https://github.com/transition-zero/tz-ps-conductor/commit/0eb799838) on 6 Dec 2026.

**In short**

- `tz_ps_http` owns the API routes: 98 operations under `/api`, each a short route that calls `Project`, `Network` or `Runner`. `tz_ps_app` adds the frontend and the `tz-ps-conductor` command on top.
- `contracts/openapi/core-api.yaml` is written by hand. A test compares it with the description the app generates from its routes. Orval generates the TypeScript SDK from it.
- Every error is an RFC 9457 problem document with a fixed `type` slug. A write that saves a version of a network takes `If-Match` with the `version_id` the client read. A write to a stored workflow requires it.
- The UI learns component types, solve options and what the server can do from the API (`/frameworks/...`, `/capabilities`). A few places in the frontend still assume PyPSA.
- `contracts/grammar` holds one expression grammar, from which a Python parser and a TypeScript parser are generated.
- `tz_ps_http` also holds an MCP server, off by default, whose tools call `Project` in the same process. It answers at `/api/mcp`, on the API's port or on a port of its own.
- There is no authentication. The server binds to loopback by default, and a loopback server refuses any other `Host` and a write from another site.

## The packages

| Package | Path | Role |
| --- | --- | --- |
| `tz_ps_http` | `backend/libs/tz_ps_http/src/tz_ps_http/` | The FastAPI app: routes, wire schemas, problem documents, and the MCP server |
| `tz_ps_app` | `backend/libs/tz_ps_app/src/tz_ps_app/` | The `tz-ps-conductor` command and the built frontend, served beside the API |
| contracts | `contracts/` | `openapi/core-api.yaml`, `grammar/`, `fixtures/` |
| `@tz-ps-conductor/sdk` | `frontend-sdk/` | Generated client and hooks, and the expression language for the browser |

Inside `tz_ps_http`:

| File | Holds |
| --- | --- |
| [`routes.py`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/libs/tz_ps_http/src/tz_ps_http/routes.py) | Every route but the stored workflow routes, the FastAPI dependencies, the ETag and `If-Match` helpers |
| `workflow_routes.py` | The stored workflow routes, on a router of their own |
| `segments.py` | The path, query and header parsers both routes modules read, `parse_if_match` among them |
| `schemas.py` | The wire models, `build_problem_responses`, `OptInDescription` |
| [`app.py`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/libs/tz_ps_http/src/tz_ps_http/app.py) | `build_app`, the lifespan, `Problem`, `_PROBLEM_BY_ERROR` |
| `multipart.py` | A streaming multipart reader, for the import file and the batch form |
| `correlation.py` | `CorrelationIdMiddleware` |
| `cross_site.py` | `CrossSiteMiddleware` and `CrossSitePolicy`: the `Host` and `Origin` checks |
| `errors.py` | Errors only the transport raises, under `HttpError` |
| `config.py` | `HttpServerConfig`, read from the `http_server` config key |
| `results.py`, `measures.py`, `comparisons.py`, `derived_value_results.py`, `workflow_forms.py`, `workflow_run_resources.py` | Builders for the larger response bodies |
| `workflow_replay.py` | Replays the JSON form of a workflow as calls to the fluent API |
| `component_checks.py` | The checks on a component a client sends, shared by the routes and the MCP tools |
| `mcp/` | The MCP server: its tools, its config and its listener. See [The MCP server](#the-mcp-server) |

## How the app is built

`build_app(allowed_origins=(), serves_mcp=False, mcp_own_address=None, cross_site=None, …)` in `app.py` assembles the app. It takes these as arguments and reads no config, because the module-level `app` is built at import.

1. It creates the FastAPI app with its OpenAPI and docs routes under the prefix: `/api/openapi.json`, `/api/docs`, `/api/redoc`. The prefix is `API_PREFIX` in `routes.py`.
2. It adds `GZipMiddleware` (level 1), `CrossSiteMiddleware` only when it is given a `cross_site` policy, `CorrelationIdMiddleware`, and `CORSMiddleware` only when `allowed_origins` is not empty.
3. It includes each router of `_ROUTERS` under the prefix: the `router` of `routes.py` and the one of `workflow_routes.py`. A new routes module joins that tuple.
4. It registers one exception handler for each entry of `_PROBLEM_BY_ERROR`, then handlers for `BatchRefusedError`, FastAPI's `RequestValidationError`, Starlette's `HTTPException`, and any other `Exception`.
5. It patches the generated OpenAPI description so that it adds the `Error` schema and the schemas of the streamed bodies, drops the 422 that FastAPI adds to operations that cannot answer one, and describes `If-Match` as the contract does.
6. When MCP is served on the API, it adds the MCP routes and `McpEncodingMiddleware`, and wraps the lifespan so that the MCP session manager runs inside it.

The lifespan, `_build_dependencies`, starts telemetry, takes the storage root lock, opens the warehouse and the import store, writes the demo project into an empty root, and builds the runner in a worker thread. When MCP has a port of its own, it then starts that listener. Shutdown stops them in reverse. [The composition root and configuration](Composition-Root-&-Configuration) describes the composition root and start-up in full.

A route reaches its collaborators through FastAPI dependencies that wrap the composition root: `ProjectsDep` (a `ProjectFactory`), `RunnerDep`, `NetworkImportsDep`, `NetworkExportsDep`, `WorkflowRunStoreDep`. The headers and common query parameters are dependencies too: `IfMatch`, `VersionQuery`, and `ProjectSegment`, which maps the token of the unassigned project to the empty name. The stored workflow routes reach `ProjectWorkflows` the same way.

### Request ids and logging

`CorrelationIdMiddleware` gives each request a UUID and sets it in the log context. The same id is the `instance` of a problem document (`urn:uuid:<id>`), is in each log record the request makes, and is the default description of a version the request saves. The server always makes the id itself.

`tz_ps_http` adds no access log and no request span. It logs one line for each mapped error, and a traceback for one it did not map.

## The resource map

All paths are under `/api`. The contract defines 98 operations on 82 paths: 54 `GET`, 29 `POST`, 7 `PUT`, 3 `PATCH` and 5 `DELETE`. Paths below a network are shortened to `…/`, which stands for `/projects/{project}/networks/{name}/`.

| Family | Operations | Representative paths |
| --- | --- | --- |
| Projects | 5 | `POST` and `GET /projects`; `GET`, `PATCH`, `DELETE /projects/{project}` |
| Networks | 7 | `POST` and `GET /projects/{project}/networks`; `GET /networks` (every project); `GET`, `PATCH`, `DELETE` on the network; `POST …:copy` |
| Time axis | 4 | `PUT …/timesteps`, `POST …/timesteps:slice`, `GET` and `PUT …/snapshot-weightings` |
| Constraints | 2 | `PUT …/constraints`, `POST …/constraints:check` |
| Derived values (custom statistics) | 4 | `PUT …/derived-values`, `POST …/derived-values:check`, `POST …/expressions:preview`, `GET …/results/derived-values` |
| Values and views | 7 | `POST …/values:query`; `GET` and `POST …/views`, `POST …/views:reorder`, `GET`, `PUT`, `DELETE …/views/{view}` |
| Input series | 7 | `GET` and `PATCH …/series`, `GET …/series:index`, `POST …/series:csv`, `GET`, `PUT`, `DELETE …/series/{type}/{attribute}/{component_name}` |
| Versions | 4 | `GET …/versions`, `GET …/versions/{version_id}`, `GET …/versions:compare`, `POST …/versions/{version_id}:restore` |
| Results of a network | 5 | `GET …/results`, `GET …/results/series`, its `:index` and `:csv`, and one output series by path |
| Components | 6 | `GET` and `POST …/components/{type}`, `DELETE …/components/{type}/{component_name}`, `POST …/components:batch`, `GET …/components:referrers`, `GET …/components:columns` |
| Runs | 11 | `GET …/methods`, `POST …/runs`, `GET /runs`, `GET /runs/{id}`, `POST /runs/{id}/cancel`, `GET /runs/{id}/log`, `GET /runs/{id}/results`, `POST /runs/{id}/measures:query`, `GET /runs/{id}/derived-values`, `POST /runs/{id}/derived-values:calculate`, `POST /runs:compare` |
| Imports | 3 | `POST /projects/{project}/networks:import`, `GET /imports/{id}`, `POST /imports/{id}:cancel` |
| Exports | 4 | `POST …:export`, `GET /exports/{id}`, `POST /exports/{id}:cancel`, `GET /exports/{id}/file` |
| Stored workflows | 7 | `GET` and `POST /projects/{project}/workflows`; `GET` and `PUT /projects/{project}/workflows/{name}`; its `/versions`, `/versions/{version_id}:restore` and `:copy` |
| Workflow runs | 9 | `GET /projects/{project}/workflow-runs`, `POST /projects/{project}/workflows/{name}/runs`, `GET /projects/{project}/workflows/{name}/saved-versions`, `GET /workflow-runs/{id}` and its `/steps`, `/preview`, `/graph`, `/nodes`, `POST /workflow-runs/{id}:save-step-output` |
| Framework description | 11 | `GET /frameworks`, `/frameworks/{framework}`, and below it `component-types`, `component-types/{type}`, `component-types/{type}/standard-types`, `view-presets`, `solve-options`, `methods`, `constraint-vocabulary`, `measures`, `figures` |
| Server | 2 | `GET /capabilities`, `GET /version` |

The diagram shows how the families sit below the two roots: the project tree and the flat resources.

```mermaid
flowchart TD
    api["/api"]
    api --> projects["projects (5)"]
    api --> allnets["networks of every project (1)"]
    api --> runs["runs (9)"]
    api --> imports["imports by id (2)"]
    api --> exports["exports by id (3)"]
    api --> wfr["workflow-runs by id (6)"]
    api --> frameworks["frameworks (11)"]
    api --> server["capabilities and version (2)"]
    projects --> networks["networks of one project (2), and import (1)"]
    projects --> pwf["workflow-runs (1) and workflows (9)"]
    networks --> net["one network (3), copy (1), export (1)"]
    net --> components["components (6)"]
    net --> series["input series (7)"]
    net --> versions["versions (4)"]
    net --> axis["timesteps (2) and snapshot-weightings (2)"]
    net --> expr["constraints (2), derived-values (2), expression preview (1)"]
    net --> results["results (6)"]
    net --> views["values query (1) and views (6)"]
    net --> submit["methods (1) and submit a run (1)"]
    frameworks --> ctypes["component-types and standard-types"]
    frameworks --> solveopts["solve-options and methods"]
    frameworks --> vocab["constraint-vocabulary and measures"]
    frameworks --> presets["view-presets and figures"]
```

Conventions to keep when you add a route:

- **A verb is `:verb`** on a collection or an item: `:copy`, `:import`, `:batch`, `:check`, `:restore`, `:query`. `POST /runs/{id}/cancel` is the one published exception.
- **A component name is the rest of its path** (`{component_name:name_path}`), so it may hold `/` and `:`. No path can go below a component, so `components:referrers` is a verb on the network.
- **There is no `GET`, `PUT` or `PATCH` of one component.** A component is read in its type's page and edited through `components:batch`.
- **Work that takes time answers 202 with a `Location`:** a run, an import, an export, a workflow run. The client polls that resource.
- **A workflow travels as a JSON document, never as code.** `workflow_replay.py` replays the document as calls to the fluent API. The fluent API generates the Python module that the version stores. Each stored workflow route calls the `ProjectWorkflows` method of the same name. A workflow run starts with `POST /projects/{project}/workflows/{name}/runs`. See [Architecture-Execution](Execution-‐-Runs-&-Durable-Jobs).
- **A view write saves no version of the network.** A view has a revision of its own.
- **A route function is named by its `operation_id`,** which the contract publishes and the SDK turns into a hook name.

## Problem documents

Every error response is an RFC 9457 problem document, served as `application/problem+json`:

```json
{
  "type": "/problems/precondition-failed",
  "title": "Network changed since the version the If-Match names",
  "status": 412,
  "detail": "the If-Match names version 'a1', and the network is now at 'b2'",
  "instance": "urn:uuid:5f0c…"
}
```

A client matches on `type`. `title` and `detail` are prose and may be reworded.

`Problem` in `app.py` builds each one, and `_PROBLEM_BY_ERROR` maps an exception type to a status and a slug. It holds 95 exception types. The lookup walks the exception's MRO, so register specific types. Do not register `ValueError`, because `ConductorError`, `ModelsError` and pydantic's `ValidationError` all descend from it.

| Source | Slug | Status |
| --- | --- | --- |
| A type in `_PROBLEM_BY_ERROR` | its own, such as `network-not-found`, `version-conflict`, `invalid-solve-params` | 404, 409, 410, 412, 413, 415, 422, 428, 500, 501, 503 |
| FastAPI's request validation | `validation-failed` | 422 |
| A refusal of `CrossSiteMiddleware` | `misdirected-request`, `cross-site-request` | 421, 403 |
| Starlette's own 404 and 405 | `not-found`, `method-not-allowed` | 404, 405 |
| Any other `HTTPException` | `request-failed` | as raised |
| An error nothing maps | `internal-error`, with fixed wording | 500 |

Four things to know:

- **A failure of one field goes in the `errors` extension member,** one `LocatedError` (`location`, `message`) each. An expression error is a `PositionedError`, which adds `position` and `end` in code points.
- **A detail never carries the server's layout.** Several entries give their own `detail` builder to keep a filesystem path, or a remedy written for a Python caller, out of the response.
- **A refusal the body schema cannot make still answers `validation-failed`.** A timestep label judged against the network's axis, a value query and a view order are mapped to 422 `validation-failed` with their own `errors`, as the schema's refusals are.
- **A batch reports the cause's own problem.** `BatchRefusedError` wraps the error of one operation, and its handler rewrites each location to `operations[i].<field>`.

A route documents its errors with `schemas.build_problem_responses(404, 409, …)`. Do not inline `Error.model_json_schema()`: its `#/$defs/…` references resolve nowhere in an OpenAPI document.

## Optimistic concurrency

A network moves from one version to the next (see [Architecture-Storage](Storage-‐-Warehouses-&-Stores)). The API exposes the id of the version as the validator:

- A response that answers a version sets `ETag: "<version_id>"` and also carries `version_id` in its body, because the generated SDK cannot read response headers.
- A write may send `If-Match: "<version_id>"`. `parse_if_match` takes exactly one strong entity tag and refuses a weak tag, a list or `*` with 422.
- The guard belongs to the warehouse. The route passes the id down as `expected_version_id` and wraps the write in `_validate_if_match`. When the warehouse raises `VersionConflictError`, that wrapper answers 412 `precondition-failed`.
- A route compares the id itself, with `_validate_the_if_match_is_current`, only before a refusal that depends on the network's content, or when it writes no version, as `POST …/runs` does.

`If-Match` is optional on a network write. Without it, a write applies to whatever version the route read, and a write that loses a race answers 409 `version-conflict` instead of 412.

Two resources beside the network follow the same pattern with a validator of their own:

- **A view has a revision.** `PUT` and `DELETE …/views/{view}` take `If-Match` with it and answer 412 when the view has changed since that revision. Without the header the write replaces whatever is stored.
- **A stored workflow requires `If-Match`.** A save, a restore and a copy of the current version answer 428 `precondition-required` without it, and 412 when it names an earlier version. `_IF_MATCH_IS_REQUIRED` in `app.py` marks the header required in the served description.

Where the guard does not reach:

- **A `DELETE` of a project or a network takes no `If-Match`.**
- **A component batch that changes nothing commits nothing.** `Project.update_components_from_edits` answers the version it read, and the route answers it with 200, whatever `If-Match` says.
- **`POST …/runs` checks the header when it reads the network,** then submits a run of that version. The check and the submission are not one warehouse write, but the run names the version it loaded, so it never solves another.

The diagram shows one edit that succeeds or loses to another writer.

```mermaid
sequenceDiagram
    participant UI as Frontend (SDK hook)
    participant API as tz_ps_http route
    participant P as Project and Network
    participant W as NetworkWarehouse
    UI->>API: GET the generators page
    API-->>UI: 200 ComponentPage with version_id v7
    UI->>API: POST the components batch with If-Match v7
    API->>P: update_components_from_edits with expected_version_id v7
    P->>W: read the network without series values
    W-->>P: network at v7
    P->>P: apply the edits in memory and validate
    P->>W: update with a ComponentsChange, parent v7, expected v7
    alt the current version is still v7
        W-->>P: VersionInfo v8
        API-->>UI: 200 ComponentBatchWrite with version_id v8
    else another writer saved v8 first
        W-->>P: VersionConflictError
        API-->>UI: 412 precondition-failed
        UI->>API: read again, then retry with If-Match v8
    end
```

`POST …/runs` also takes an `Idempotency-Key` header. A retry of the same request answers the first run, and the same key on a different request answers 409 `idempotency-conflict`. The start of a workflow run takes both headers too: its `If-Match` names the workflow version the modeller saw.

### ETags on reads that seldom change

The framework reads, `/capabilities`, the component page, `components:columns`, the series reads, and the steps and nodes of a workflow run use `ETag` for caching instead. They take `If-None-Match`, answer 304 through `_respond_unless_unchanged`, and send `Cache-Control: no-cache`.

- `get_framework` and the standard types answer the framework's `Framework.revision`. `list_frameworks` hashes the revisions of every framework it lists, and `solve-options` and `methods` also hash the revision of their solve options, because the body depends on the machine. `/capabilities` hashes its body.
- A query parameter that changes the body is hashed too (`_build_described_etag`), with a marker for its absent and its present form.
- A series read, of inputs or of outputs, hashes the version, the framework's revision and every narrowing parameter (`_build_series_etag`). A conditional read that is unchanged answers 304 from the network's record alone and reads no series.
- A series read at a named version, on a warehouse whose version ids are unique, answers `Cache-Control: private, max-age=31536000, immutable`, on its 304 as on its 200.

## Paging and opt-in body parts

A listing that pages takes `limit` (`PageLimit`, 1 to 200) and `offset` (`PageOffset`), and answers `total`, `limit` and `offset` beside `items`. The exceptions:

| Listing | Differs how |
| --- | --- |
| `list_components` | `ComponentPageLimit`: with no `limit` the page holds every match |
| `list_networks` (one project), `list_network_versions`, `list_workflows`, `list_workflow_versions` | Answer `items` alone |
| `list_network_views` | Answers `items` and `total`, and takes no `limit` |
| The series reads | `offset` and `limit` take a window of the timesteps by index, not a page of series |
| `get_run_log` | A cursor: `after` and `limit` (up to 10,000), answering `next_after` and `complete` |

A part of a body that few readers need is opt-in, through a boolean query parameter named for it. Without the parameter the property is absent from the body, never null.

| Parameter | On | Effect |
| --- | --- | --- |
| `descriptions=true` | The component type reads, `solve-options`, `methods` | Includes each description. The field is `OptInDescription` in `schemas.py` |
| `outputs=true` | `list_components` | Adds the output values of the components on the page |
| `series=false` | `get_network_results` | Leaves out each output series of more than one value, and reads none |

### Bodies that are streamed

The series routes never make a Python object of a number:

- `PATCH …/series` and `PUT` of one series read the request as bytes on a worker thread and hand them to DuckDB. Their request schemas are written by hand in `openapi_extra`.
- `GET …/series` streams JSON text that DuckDB writes.
- `POST …/components:batch` also takes `multipart/form-data`, with a `batch` part and a streamed `series` part, saved as one version. It is a second, hidden route on the same path (`_FormBodyRoute`), registered before the JSON route and matched on the content type.

## Capabilities and the framework description

### `GET /api/capabilities`

The frontend learns what the server can do here, never from the shape of another response. The types are in `backend/src/tz_ps_conductor/capabilities.py`. `dependencies.build_capabilities()` reads the warehouse that the server opened, not the config, because the server can fall back from the warehouse the config names. Whether MCP is served comes from the app's own state, which `build_app` sets.

| Capability | Says | Reasons |
| --- | --- | --- |
| `network_history` | The storage keeps every version | `configured`, `git-not-installed` |
| `run_measures` | The storage keeps the measures of a run | `configured`, `storage-keeps-no-measures` |
| `network_files` | Network files can be imported or exported. Carries `formats`, each with `can_import` and `can_export` | `configured` |
| `mcp_server` | The server serves MCP. `detail` names the port when MCP has one of its own | `configured` |

Each is `{is_available, reason, detail}`. `reason` is a slug of `CapabilityReason` that the frontend matches on, so a new reason is a change to the contract. `detail` is a sentence a page may show.

One gate is not a capability: the frontend offers chart filters on the network's `framework`, PyPSA only, until a capability for them exists.

`GET /api/version` answers the server's version, its release channel and a newer release when there is one.

### The framework description

The frontend builds the UI from the framework description, not from a list of component types of its own. Some places still assume PyPSA, which [Adding-a-Framework](Adding-a-Framework#frontend-impact) lists.

| Read | Answers |
| --- | --- |
| `/frameworks`, `/frameworks/{framework}` | Name, version, `revision`, whether it takes constraints |
| `…/component-types` | Each type's `url_token`, field count and `display` (`glyph`, `rank`, `visibility`, `section`, `parent`) |
| `…/component-types/{type}` | The type's fields in declared order: type, unit, default, reference, curve support |
| `…/component-types/{type}/standard-types` | The catalogue the framework ships for the type |
| `…/view-presets` | The quantities the framework offers a view of its networks, each a title and a query |
| `…/solve-options` | The options a run may set, each in a group, narrowed to what this machine can solve with |
| `…/methods` | The methods a run may name |
| `…/constraint-vocabulary`, `…/measures` | What an expression may name, and the measures a run computes |
| `…/figures` | The headline figures a network carries, each with its formula, its unit and whether it needs a solve's results |

`GET …/networks/{name}/methods` adds whether each method can run on the network's current version, with the slug a refused run would get.

A URL names a component type by its `url_token` (`links`) and a body by its declared name (`Link`). A route builds `ComponentTypeSpellings` from the framework of the network it holds. [Adding-a-Framework](Adding-a-Framework) describes where these descriptions come from.

## Two requests, traced

### Edit a component

`POST /api/projects/{project}/networks/{name}/components:batch` is `edit_components`.

1. FastAPI parses the body into `schemas.ComponentBatch`: a list of `create`, `update` and `delete` operations, and optionally the `constraints` that replace the network's own.
2. The route reads the network's record for its version and its framework's spellings, turns each operation into a `ComponentEdit`, and calls `Project.update_components_from_edits`. The MCP edit tools call the same method.
3. `Project` reads the network without its series values. Each series in it is a stand-in that holds its length and no value, so no series is loaded and the save writes only what changed. A batch of updates to one type reads only the components it names. That read still refuses everything that a read of the whole network would refuse (`_get_network_to_edit`).
4. `run_component_edits` in `tz_ps_conductor/component_edits.py` applies each edit to that network in memory. An update is a merge patch: a null clears an attribute, and a new `name` renames. A refusal is a `ComponentEditRefusedError`, which the route answers as a `BatchRefusedError` at `operations[i]`.
5. The references are checked once, against the state the batch leaves.
6. `network.save(..., expected_version_id=…)` builds a `ComponentsChange`, which reaches `NetworkWarehouse.update`. Edits that change nothing save nothing.
7. The response is a `ComponentBatchWrite`: `version_id`, the written components, `warnings` (`unresolved-advisory-reference`, `negative-capacity`) and `removed`.

### Submit a run and read its results

1. `POST …/runs` is `create_run`. Its optional body, `RunCreate`, names a `method` and the `solve_params`.
2. `Network.solve` validates the network, the method, the solve parameters against the method's solve options, and the method's preconditions. Each failure is a problem document, and nothing is submitted.
3. `Runner.solve` records the run in the run store and hands a job to the executor. The route answers 202, `Location: /api/runs/{id}` and a `Run` whose `status` is `queued`.
4. The client polls `GET /api/runs/{id}` until `status` is `succeeded`, `failed` or `cancelled`. `GET /api/runs/{id}/log?after=` follows the solver log.
5. `GET /api/runs/{id}/results` reads the version the run wrote. It answers 409 `run-unfinished` before the end, and 409 `results-expired` when that version is gone. `GET …/results?version=` reads the same results by version.

[Architecture-Execution](Execution-‐-Runs-&-Durable-Jobs) follows the job from the executor to the version it writes.

## The MCP server

`tz_ps_http/mcp/` holds an [MCP](https://modelcontextprotocol.io) server, so an AI client on the same computer can list, build, import, change and solve networks. `docs/mcp/quickstart.md` is the user's guide. It is off until `mcp.enabled` is set (`McpConfig`, the `mcp` config key).

- **The tools call `Project`, `Runner` and the import and export executors in this process,** not the REST routes, so the server runs inside the process that holds the storage root. A change a tool saves is a version, as an edit in the app is.
- **A refusal is a tool error, not a problem document.** `raise_refusals_as_tool_errors` in `tool_support.py` answers the error's own message. A tool that changes a network takes `expected_version_id`, and a stale one answers the current version to send instead.
- **A response is capped** at `mcp.max_response_bytes`, 60,000 by default, to fit the client's tool-output limit. A capped read sends fewer rows and a `next_offset`.
- **A tool reads a file only from the import folder and writes one only to the export folder:** `mcp-imports` and `mcp-exports` in the storage root, unless `mcp.import_folder` or `mcp.export_folder` names another.
- **The endpoint is not in the OpenAPI contract.** It is streamable HTTP at `MCP_PATH`, `/api/mcp`, stateless and streamed. `McpEncodingMiddleware` drops `Accept-Encoding` on that path so that gzip does not buffer the stream.

There are 31 tools:

| Group | Tools |
| --- | --- |
| Read | `list_projects`, `list_networks`, `get_network`, `list_components`, `summarise_series`, `list_versions`, `compare_versions` |
| Build and edit | `create_project`, `create_network`, `copy_network`, `set_timesteps`, `slice_timesteps`, `write_series`, `add_components`, `update_components`, `remove_components`, `copy_component_values`, `update_constraints`, `restore_version` |
| Files | `import_network_file`, `get_import`, `export_results`, `get_export` |
| Runs | `solve_network`, `get_run`, `list_runs`, `cancel_run` |
| Results | `get_results_summary`, `read_output_series`, `read_constraint_cells`, `show_chart` |

`show_chart` answers a chart's numbers and, for a client that shows MCP apps, binds the view `ui://conductor/chart.html`. The view is `mcp-chart.html`, which `frontend/vite.mcp-view.config.ts` builds beside the frontend, so only `tz_ps_app` can serve it.

MCP is served in one of two places:

| Where | When | How |
| --- | --- | --- |
| On the API, at `/api/mcp` on its port | `mcp.enabled`, and `http_server.host` is a loopback name | `build_app` adds the MCP routes to the app's own router. A mount on `/api` would hide the API's 405 and its trailing-slash redirect |
| On a listener of its own, port 8081 (`MCP_OWN_PORT`) | `mcp.enabled` and `mcp.own_port`, as the image's configs set | The lifespan starts a second uvicorn server on `mcp.own_host`, and `/api/mcp` on the API's port answers 404 |

With `mcp.enabled` on a host that is not loopback and no `own_port`, MCP is not served and the server logs a warning. The image publishes the API's port without publishing MCP, which is why MCP has a port of its own there.

`tz-ps-conductor mcp` is for a client that starts an MCP server as a command. It holds no storage root: it relays each message between its standard streams and the `/api/mcp` of a running server.

## The `tz-ps-conductor` command

`tz_ps_app` adds the frontend to the API, and uses FastAPI and uvicorn directly to do it. When the packaged `static/` folder holds a build, its `build_app` serves `/assets` from it and serves each file at the top of the build (the favicon and icons) as itself. It answers `index.html` to every other `GET` outside `/api`, so the browser's router handles those paths. With no build, `GET /` answers a line that says to run `make bundle`. When MCP is served, it also reads `mcp-chart.html` from that folder and hands it to the API as the view of the `show_chart` tool.

The frontend gets into the package through `make bundle` at the root, which builds `frontend/` and copies `frontend/dist` into `backend/libs/tz_ps_app/src/tz_ps_app/static`. That folder is ignored by git, so the package's `pyproject.toml` names it as a hatchling artifact. See [Architecture-Build-CI-and-Release](Architecture-Build-CI-and-Release).

| Command | Does |
| --- | --- |
| `tz-ps-conductor serve [--root] [--port] [--no-open] [--stop-on-stdin-close]` | Serves the app and its API on one port |
| `tz-ps-conductor seed [--root]` | Writes the demo project |
| `tz-ps-conductor backfill-measures [--root]` | Gives old runs the measures they lack |
| `tz-ps-conductor mcp [--url]` | Relays MCP between its standard streams and a running server, for a client that starts an MCP server as a command. Holds no storage root |
| `tz-ps-http` | Serves the API alone. `make serve` and the image's `api` mode run this |

### The contract with the desktop shell

The desktop app starts `serve` as a child process and reads its standard streams. `desktop/src/supervisor.ts` holds the other side, so change both together. See [Architecture-Frontends-and-Desktop](Architecture-Frontends-and-Desktop).

| Signal | Meaning |
| --- | --- |
| stdout line `{"event": "listening", "url": …}` | The socket is bound. The URL is the socket's own address, so `--port 0` works |
| stdout line `{"event": "startup-failed", "reason": …, "detail": …}` | Start-up failed. `reason` is the exception's type name |
| `--stop-on-stdin-close` | The server shuts down cleanly when standard input closes. Windows has no SIGTERM to send |
| Exit code 2 | The config or the flags are refused |
| Exit code 3 | uvicorn could not start (for example a taken port), or the storage root could not be opened |
| Exit code 4 | Another process holds the storage root |
| Exit code 5 | `serve` did not stop within 15 seconds of its standard input closing |

## The OpenAPI contract

[`contracts/openapi/core-api.yaml`](https://github.com/transition-zero/tz-ps-conductor/blob/main/contracts/openapi/core-api.yaml) is written by hand. Nothing exports it from the app. Two checks keep the routes and the SDK in agreement with it.

**Conformance.** `backend/tests/features/api_contract_conformance.feature` loads the YAML and the description that `build_app().openapi()` generates, and compares them:

- each path and method, and its `operationId`, in both directions
- the status codes of each operation, in both directions
- the required fields of success bodies and request bodies, and where a body admits extra members
- path and query parameters: presence, type, and whether required
- each header parameter both documents name
- the pattern, length, format and values of each request field
- that every `$ref` resolves inside its own document

It runs with the acceptance scenarios in `.github/workflows/backend-tests.yml`. Some contract tests also check live response bodies against the YAML with `jsonschema`. See [Testing-Philosophy](Testing-Philosophy).

**Drift.** `make -C frontend-sdk drift` generates the SDK again over the committed tree and fails on any difference. `.github/workflows/frontend-sdk.yml` runs it on a change under `contracts/` as well as under `frontend-sdk/`, and so does the root `make check`.

The diagram shows what is generated from what, and which check guards each link.

```mermaid
flowchart LR
    routes["tz_ps_http<br/>routes.py and schemas.py"]
    contract["contracts/openapi/core-api.yaml<br/>(hand-written)"]
    sdk["frontend-sdk/src/generated<br/>(Orval, committed)"]
    fe["frontend"]
    g4["contracts/grammar<br/>Expression.g4 and two tables"]
    cases["contracts/grammar/cases.json"]
    pyparser["tz_ps_expressions/_generated<br/>(ANTLR, Java)"]
    tsparser["frontend-sdk/src/expressions/generated<br/>(antlr-ng)"]

    routes -. "check - conformance feature" .- contract
    contract -- "make api" --> sdk
    contract -. "check - make drift" .- sdk
    sdk -- "make refresh" --> fe
    sdk -. "check - make lock-check" .- fe
    g4 -- "make -C backend grammar" --> pyparser
    g4 -- "make -C frontend-sdk grammar" --> tsparser
    g4 -. "check - make grammar-check" .- pyparser
    g4 -. "check - make drift" .- tsparser
    cases -- "shared test cases" --> pyparser
    cases -- "shared test cases" --> tsparser
```

## The expression grammar

Custom constraints and derived values (custom statistics) are written in one small language, for example `0.3 * sum(Load.p_set) <= sum(Generator.p)`. The backend checks and evaluates an expression, and the browser checks and completes it as the modeller types, so both parse the same grammar.

| File in `contracts/grammar/` | Holds |
| --- | --- |
| `Expression.g4` | The ANTLR grammar: arithmetic, calls with `over=`, selections with filters, conditions |
| `functions.json` | Each function: its arguments and where it may be used |
| `messages.json` | The wording of each syntax error, refusal and check |
| `cases.json` | Texts with their expected verdicts, which both test suites read |

| Side | Generated into | Tool | Check |
| --- | --- | --- | --- |
| Python | `backend/libs/tz_ps_expressions/src/tz_ps_expressions/_generated/` | ANTLR 4.13.2, which needs Java (`make -C backend grammar`) | `make -C backend grammar-check`, the `grammar-drift` job of `backend-drift.yml`, which `backend.yml` calls |
| TypeScript | `frontend-sdk/src/expressions/generated/` | antlr-ng, which needs no Java (`make -C frontend-sdk grammar`) | `make -C frontend-sdk drift` |

Each generator copies the two tables beside its parser. The checks that a grammar cannot state are written by hand on each side (`tz_ps_expressions/_checks.py` and `frontend-sdk/src/expressions/check.ts`), and the cases in `cases.json` make sure that the two give the same answers.

`contracts/fixtures/wide-series.json` is shared the same way: the backend's and the frontend's series CSV tests read it.

## The SDK

`@tz-ps-conductor/sdk` is the package the frontend imports. It ships TypeScript source with no build step, and the app compiles it.

| Part | Path | Written by |
| --- | --- | --- |
| Client, TanStack Query hooks, MSW handlers, faker factories | `src/generated/<tag>/` and `src/generated/model/` | Orval, from the contract. Never edit by hand |
| Expression parser | `src/expressions/generated/` | antlr-ng, from the grammar. Never edit by hand |
| `customFetch`, `ApiError`, `apiUrl`, the batch form builder | `src/client.ts` | Hand |
| Syntax check, semantic check, highlighting, completion | `src/expressions/*.ts` | Hand. No React and no styling |

`frontend-sdk/orval.config.ts` splits the output by contract tag, so a route tagged `runs` lands in `src/generated/runs/runs.ts`. `customFetch` prefixes each URL with `VITE_API_BASE_URL` or `/api`, and throws `ApiError(status, body)` with the problem document as `body`. An export's file is the exception: the browser downloads it from a link built with `apiUrl`.

The app depends on the package as `file:../frontend-sdk` and holds a copy of its own, which only `make refresh` updates. `frontend-sdk/CLAUDE.md` explains the traps (`file:` not `link:`, peer ranges, the pinned Orval).

### Adding or changing a route

1. Write or change the route in `routes.py` and its models in `schemas.py`. Give it an `operation_id`, a tag, and `responses=schemas.build_problem_responses(...)`. Map a new error type in `_PROBLEM_BY_ERROR`.
2. Make the same change by hand in `contracts/openapi/core-api.yaml`: the path, parameters, bodies, status codes and `operationId`.
3. Run `make -C backend test-bdd`. The conformance feature fails until the two agree.
4. Run `make -C frontend-sdk api`. It runs Orval, then `make refresh`, which updates the SDK copy in `frontend/` and clears Vite's pre-bundle.
5. Restart any running dev server, then use the new hook in the app.
6. Commit the route, the contract, `frontend-sdk/src/generated` and the app's lockfile together.
7. Run `make check` at the root, which includes `drift` and `lock-check`.

For a change to the expression language, edit `contracts/grammar/`, add cases to `cases.json`, then run `make -C backend grammar` and `make -C frontend-sdk grammar`. If the change alters a step of a durable workflow, [Architecture-Execution](Execution-‐-Runs-&-Durable-Jobs) says when to bump `APPLICATION_VERSION`.

## Security posture as built

| Area | As built |
| --- | --- |
| Authentication | None. There is no auth dependency or middleware, and the contract declares no security scheme |
| Bind address | `http_server.host` defaults to `127.0.0.1`, port 8080. The image's configs in `deploy/` set `0.0.0.0` |
| CORS | Off unless `http_server.allowed_origins` is set. The app and the API share an origin, and in development the Vite server proxies `/api` |
| Host and origin checks | On a loopback `host`, `CrossSiteMiddleware` answers 421 `misdirected-request` to a `Host` that is not `127.0.0.1`, `localhost` or `::1`, and 403 `cross-site-request` to a write whose `Origin` is neither loopback nor in `allowed_origins`, or that says `Sec-Fetch-Site: cross-site`. On any other `host` nothing is checked unless `http_server.allowed_hosts` is set. There is no CSRF token |
| MCP | Off unless `mcp.enabled` is set. It has no sign-in, is mounted on the API only on a loopback `host`, and refuses a `Host` or an `Origin` that is not loopback, whatever `allowed_hosts` and `allowed_origins` say. A tool reads a file only from the import folder and writes one only to the export folder |
| Upload limits | An import file: `http_server.max_import_bytes`, 1 GiB by default, answering 413 `file-too-large`. The `batch` form part: 16 MiB. A streamed series body and an ordinary JSON body have no limit in `tz_ps_http` |
| File formats | A format is imported over HTTP only when its reader is self-contained (`can_import_over_http`). A Calliope `model.yaml` makes Calliope read every file it names, so an upload never reaches the YAML reader |
| Error detail | An unmapped error answers fixed wording. Filesystem paths are kept out of details |
| API docs | `/api/docs`, `/api/redoc` and `/api/openapi.json` are always served |
| Outbound calls | `GET /api/version` looks up newer releases unless `updates.check_releases` is off |
| One process per root | The storage root lock refuses a second server (exit code 4). This protects the data's integrity, not access to it |

## Known gaps and debt

- **No authentication, and the image binds `0.0.0.0`** (`deploy/config.git.json`, `deploy/config.postgresql.json`), for the API and for MCP's own port. Neither config sets `allowed_hosts`, so the image checks no `Host` or `Origin` on the API. A hosted deployment depends on a proxy the repository does not provide.
- **`If-Match` is optional on a network write,** and the same lost race answers 409 without it and 412 with it (`_validate_if_match` in `routes.py`). Only a stored workflow requires it.
- **The contract is maintained by hand beside the routes.** The conformance feature does not compare descriptions, optional response fields or `info`. The YAML's title and version (`0.1.0`) differ from what `build_app` reports.
- **`routes.py` is one module of about 5,600 lines** with 91 operations, the dependencies and many body builders.
- **`backend/README.md` calls the contract "the whole API",** but the app also serves the docs routes and, when it is on, `/api/mcp`.
- **The MCP tools have no contract file.** Their names and shapes are the functions in `tz_ps_http/mcp/`, and `contracts/` holds nothing for them.
- **No request span and no access log come from `tz_ps_http`,** and a successful response does not return the request id (`correlation.py`).
- **No health route.** The release smoke test reads `/`, `/api/projects` and `/api/version`, and sends `initialize` to `/api/mcp`.
- **Paging is uneven:** `list_networks`, `list_network_versions`, `list_workflows` and `list_workflow_versions` answer `items` alone.
- **Streamed series bodies have no size limit** (`update_network_series`, `write_network_series_item`). Memory is bounded for each value, so the disk is the limit.
- **One grammar, two toolchains.** The semantic checks are written twice, and only `contracts/grammar/cases.json` keeps them in agreement.
- **`MAX_IMPORT_BYTES` in the frontend repeats the server's default,** so a raised limit reaches only an API client.
