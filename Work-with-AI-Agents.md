# Work with AI Agents

[Home](Home)

- An MCP client, such as Claude Code, Cursor or Claude Desktop, can list, build, import, edit, solve and chart your projects and networks, through Conductor's [MCP](https://modelcontextprotocol.io) server.
- MCP is off until you turn it on.
- MCP has no sign-in, so it answers only on your own computer. A request from a web page on another origin is refused.
- Every change an agent makes is a version in the network's **History** tab, as an edit in the app is.

## Set up an agent

### 1. Turn MCP on

In the Conductor desktop app:

During setup
1. Turn on Let AI agents connect.
2. Choose your agent and follow what the next step. For Claude Code, copy the command and run it in a terminal.
3. Click Continue and finish setup. Conductor then restarts its server, and your agent can connect.


If you want to connect to an AI agent in your app after setup
1. Open **Settings…**, then the **AI Agents** tab.
2. Tick **Let AI agents connect**, then **Save and apply**. Conductor restarts its server.

The tab then shows the MCP address, such as `http://127.0.0.1:<port>/api/mcp`.

Running Conductor another way through `make dev`, `tz-ps-conductor serve` or the Docker image?
Set `mcp.enabled` in its config file. The [MCP quickstart](https://github.com/transition-zero/tz-ps-conductor/blob/main/docs/mcp/quickstart.md#which-conductor-are-you-running) has a table of each one's config file, address and data folder.

### 2. Connect your agent

The **AI Agents** tab holds a setup prompt with your address in it:

> Add an MCP server named `conductor` that uses the Streamable HTTP transport at `<address>`, then list my Conductor projects.

The agent adds the server in its own settings and answers with the projects the app shows. Some agents need a restart before they see a new server.

### 3. Check it works

Ask the agent:

> Create a project called "MCP test" with a network of two buses joined by a line.

The project appears in the app within a few seconds, without a reload.

If the agent cannot connect, see [When it does not connect](https://github.com/transition-zero/tz-ps-conductor/blob/main/docs/mcp/quickstart.md#when-it-does-not-connect) in the quickstart.

## Where the agent reads and writes files

The agent works with files in two folders, inside Conductor's data folder:

| Folder | What it holds |
|---|---|
| **Import folder**, `mcp-imports` | Files you give the agent: a network file to import, such as a PyPSA `.nc` file, or a CSV of timesteps. |
| **Export folder**, `mcp-exports` | Files the agent exports, one folder for each project. |

**The agent imports a file only from the import folder.** Conductor refuses a path anywhere else before it reads any byte. To give the agent a file, copy it into the import folder first, then ask for it by name.

Where the data folder is depends on how you run Conductor:

| How you run Conductor | Data folder |
|---|---|
| Desktop app | `~/tz-ps-conductor` |
| `tz-ps-conductor serve` | `~/tz-ps-conductor` |
| `make dev`, from a checkout | `<checkout>/.context/tz_ps_conductor` |
| Docker image | The folder you mount at `/data` |

So in the desktop app the import folder is `~/tz-ps-conductor/mcp-imports`, and the export folder is `~/tz-ps-conductor/mcp-exports`.

A config that sets `storage.root_path` moves the data folder, and both folders with it. `mcp.import_folder` and `mcp.export_folder` move one folder alone. The Docker image takes neither from its config. See the [quickstart](https://github.com/transition-zero/tz-ps-conductor/blob/main/docs/mcp/quickstart.md#which-conductor-are-you-running) for each case.

## What an agent can do

Each section gives a request to try and what the agent does with it. The agent's tools are named in `code`, in case you want to read what it called.

### Create a network

**From your data**

> Create a project called "Island grid" with a network of three buses, a gas generator and a wind farm on each, over the hours of 2030. Take the wind profile from `wind.csv` in the import folder.

The agent:

- creates the project (`create_project`) and an empty network with its time axis (`create_network`). The time axis can be labels, a start, length and step, or a CSV in the import folder;
- adds the components in batches (`add_components`);
- writes each time series once the components exist (`write_series`).

**From a file**

> Import `europe.nc` from the import folder into the project "Island grid".

The agent starts the import (`import_network_file`) and waits for it (`get_import`). It then tells you what the import left out, from the import's warnings.

If Conductor cannot hold a network's time axis, for example because it has more than one investment period, the import changes the network to fit. The agent tells you what changed, and what you can no longer model or solve. Conductor does not yet solve a PyPSA network with more than one investment period.

### Edit a network

> Raise the capacity of every wind farm by 20 %, and add a battery on bus 2.

The agent reads the components first (`list_components`, `summarise_series`), then edits them:

| To change | The agent uses |
|---|---|
| Components | `add_components`, `update_components`, `remove_components` |
| One component's values and series, copied onto others | `copy_component_values` |
| Time series | `write_series` |
| The time axis | `set_timesteps` (only while the network holds no series), `slice_timesteps` |
| Custom constraints | `update_constraints`, which replaces the whole list |

**Each batch is one version** in the network's **History** tab, so an agent's edit can be compared and undone as any other.

**An agent never edits over a change made in the app.** Each edit names the version the agent last read (`expected_version_id`). If someone saved another version in the app since then, Conductor refuses the edit and names the current version. The agent then reads the network again before it retries.

The agent also works with the history:

> What changed between version 3 and version 5? Then go back to version 3.

It lists the versions (`list_versions`), compares two of them (`compare_versions`), and restores one as a new version on top (`restore_version`). Every version in between is kept.

### Solve and read results

> Solve the network, then tell me the total system cost and how much each carrier generated.

The agent:

- **starts a solve** of one version (`solve_network`). The solve runs in the background, as it does from the app, and writes a new version with the results;
- **checks its status** (`get_run`), waiting up to 50 seconds at a time, with the solver log. It can find a run it lost track of (`list_runs`) and cancel one that has not ended (`cancel_run`);
- **reads the summary** (`get_results_summary`): the objective, each constraint, and each component's output values, with no series;
- **reads series a page at a time** (`read_output_series`, `read_constraint_cells`): up to 20 components a page, over a window of timesteps. A long result is read in several pages rather than all at once;
- **exports the results** (`export_results`, then `get_export`) as a PyPSA `.nc` file into the export folder, in a folder for the project. The file holds the outputs and the objective, but not the cells of a custom constraint.

The agent names the version its results come from. If the network was edited after the solve, those results are not a solve of the current inputs, and the agent says so.

### Charts

> Show me a chart of supply over time.

The agent calls `show_chart`, which answers the chart's numbers. **In a client that shows views, the chart appears in the chat**, drawn by the same code as the app's Visualisation tab, with the same colours. To compare two versions, the agent draws one chart for each.

**A terminal client shows no view.** Claude Code's command-line interface, for example, gets the chart's numbers only, and the agent writes them as a table. To keep a chart, make it in the **Visualisation** tab, which exports PNG, SVG and CSV.
