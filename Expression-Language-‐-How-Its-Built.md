[Home](Home) · [Architecture](Architecture) · [Backend core](Backend-Core)

**In short**

- One language serves two purposes: a **custom constraint** added to the optimisation, and a **derived value** (a custom statistic) worked out from a run's results.
- The grammar is one contract in `contracts/grammar/`, and a Python parser and a TypeScript parser are generated from it.
- `tz_ps_expressions` parses, checks and evaluates. A framework package answers questions about names and never sees the expression text.
- `tz_ps_expression_sql` compiles a formula that answers one number into one SQL aggregate, which the warehouse runs over the values it stores.
- [The expression language](Expression-Language) describes the language for a modeller: what to write, with examples.

## The contract

The contract is `contracts/grammar/`:

| File | Holds |
| --- | --- |
| `Expression.g4` | An ANTLR grammar. A constraint is `expression sense expression`; a derived value is one expression. The value of `over=` is a `window`: a name, with a size in brackets for `rolling(24)` |
| `functions.json` | The function table |
| `messages.json` | Every error message |
| `cases.json` | Conformance cases |

Two parsers are generated from it:

- Python, by `make grammar`, into `tz_ps_expressions/_generated/`.
- TypeScript, by `make grammar` in `frontend-sdk`, into `src/expressions/generated/`, for the editor.

Both test suites read `cases.json`, and both word their errors from `messages.json`. [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts#the-expression-grammar) describes the generators and the drift checks.

## What an expression looks like

- An expression refers to values as `Type[filters].attribute`.
- The selection is a list of names, or filters such as `carrier = "wind"`.
- It combines values with arithmetic, and with functions that take `over=` to say which dimension to aggregate.
- In a constraint, `over=` can also name a window of timesteps: `day`, `month` or `rolling(N)`.

## Who does what

The work is split across four layers:

| Layer | What it does |
| --- | --- |
| `tz_ps_models/expressions.py` | Holds the reference types (`Quantity`, `Selection`, `Filter`), the value grid `Cells`, and the lookup Protocols `ConstraintLookup` and `ValueLookup` |
| A framework package | Implements the lookups. It says what an attribute is and which components a selection matches, and it never sees the expression text |
| `tz_ps_expressions` | Parses, checks shape and dimensions (`list_constraint_problems`, `list_derived_value_problems`), and evaluates (`calculate_derived_value`) as grids in memory |
| `tz_ps_expression_sql` | Resolves a parsed formula into an `AggregatePlan` (`build_aggregate_plan`) and emits its SQL (`build_aggregate_statement`). It holds no connection and names no database. `find_unsupported_part` says what stops a formula from compiling |

Each framework declares what a formula may call besides the functions of `functions.json`:

- `Framework.measures`: the values its solver computes and stores. `Measure` is in `tz_ps_models/measures.py`.
- `Framework.built_ins`: its own formulas, each a `BuiltIn` worked out on request from an expression over `{components}`.
- `Framework.figures`: its headline numbers, each a `Figure` with an expression.

## Windows of timesteps

A function in a constraint can reduce time into windows: `over=day`, `over=month` or `over=rolling(N)`. [The expression language](Expression-Language#windows-of-timesteps-constraints-only) gives the rules for a modeller. Each layer handles a window as follows:

| Layer | What it does for a window |
| --- | --- |
| The grammar | `argument : OVER ASSIGN window`, and `window : name (LPAR NUMBER RPAR)?`. The grammar accepts any name. The parsers decide which names are windows |
| The parsers | The Python parser puts a `Period` (`day` or `month`) or a `RollingWindow` with its size in `Call.window`, and leaves `Call.over` as `None`. A reader of `over` alone takes `None` for both dimensions, so code must read `window` first. The TypeScript parser holds the same in `window` on its call node |
| The checks | `Shape` in `tz_ps_expressions/_checks.py` has a `window` field beside `has_components` and `has_time`. Two sides combine only when one has no time, or both have the same window. `frontend-sdk/src/expressions/check.ts` applies the same rule in the browser |
| The labels | `tz_ps_models/snapshot_windows.py` reads a timestep label as a date. `build_period_keys` gives the day or month of each label, and `build_period_spans` gives each period's length and whether the timesteps cut it short |
| The warnings | `tz_ps_expressions/problems.py` warns of a period that the timesteps cut short, and of weightings that do not match the lengths of the periods. A warning does not stop a save or a solve |
| The PyPSA solver | `tz_ps_solver_pypsa/_constraint_cells.py` builds one cell for each window, at the window's first timestep on the snapshot dimension. Two windowed sides therefore align, and the run stores each row at that timestep. A rolling window that the last timestep cuts short gets no cell |
| The Calliope solver | It builds no window yet. The run fails as invalid, and the message names the window |

A window changes two other things:

- **A change of the time axis checks the constraints again.** `Project.update_timesteps` and `Project.slice_timesteps` refuse a new time axis that a stored constraint cannot use, such as one with fewer timesteps than a rolling window's size.
- **A rolling constraint has no total.** A timestep counts in several windows, so the results answer no total for its rows.

Both parsers and both checks read the same cases in `cases.json`, so a window that one accepts, the other accepts.

## The stages an expression passes through

1. **Check.** `tz_ps_conductor/expression_checks.py` takes the framework's lookup and calls the shared check.
   - An error raises `InvalidConstraintsError` or `InvalidDerivedValuesError`.
   - The check runs on a model built without its series. A window needs the timestep labels and their weightings, which the model holds without its series.
2. **Solve.** Each solver parses the constraints again and compiles them.
   - `tz_ps_solver_pypsa` compiles them onto the linopy model. A window becomes a sum over each group of timesteps.
   - `tz_ps_files_calliope` compiles them into Calliope maths.
3. **Read.** `tz_ps_conductor/derived_value_results.py` evaluates a derived value over a stored version's inputs, outputs and measures, for `Project.calculate_derived_values`.
4. **Query.** `tz_ps_conductor/value_queries.py` answers a formula grouped and reduced, for `Project.read_grouped_values`.
   - For a request for one number whose formula states its own reduction, `tz_ps_expression_sql` compiles the formula and the warehouse's `read_expression_aggregate` runs it. That request takes no cell limit and no evaluation lock.
   - A formula of one measure is grouped in storage.
   - Any other formula is counted against `MAX_EXPRESSION_CELLS`, then evaluated in memory under the evaluation lock, one at a time.
   - The conformance suite of `tz_ps_expression_sql` checks that the compiled answer equals the engine's answer, within a relative tolerance.
5. **Store.** When a version is written, `build_document_with_figures` works out each figure the framework declares and stores it in the version's metadata. A read answers a figure from there without running its expression.
