<img src="images/conductor-logo.svg" alt="Conductor logo" width="80">

# Conductor

Conductor is a free desktop app that lets you build, run, and analyse power system models on your own machine. We’re starting with PyPSA, one of the most widely used open modelling frameworks, and adding more frameworks.

- **Build or import a network.** A network describes a power system: its buses (nodes), generators,
  loads, lines, storage and the hours it runs over. You build it in the web or desktop
  app, or from Python.
- **Solve it.** Conductor hands the network to an energy modelling framework, today
  [PyPSA](https://pypsa.org). The framework works out the cheapest way to run the system, or to
  build and run it. You read the results in the app's tables and charts.
- **Keep every version.** Each saved change and each solve is stored as a numbered
  version, so you can go back to, copy or solve again any earlier state of a network.

New to the terms? See the [Glossary](Glossary).

## How to use it

- [Walkthroughs](Walkthroughs): PyPSA examples built and solved step by step in the app,
  with the files to download and the key learnings of each.
- [Glossary](Glossary): the power system and PyPSA terms the walkthroughs use.
- [The expression language](Expression-Language): how to write a custom constraint and a
  custom statistic.
- [Work with AI Agents](Work-with-AI-Agents): set up an agent with Conductor's MCP server.

The rest of this wiki explains how Conductor is built and how to work on it. The
repository is [transition-zero/tz-ps-conductor](https://github.com/transition-zero/tz-ps-conductor).

## How it is built

- [Architecture](Architecture): an overview of the whole system. Start here.
- [Backend core](Backend-Core): packages, layers and extension points.
- [The domain model](The-Domain-Model): what a network, a component, a value and a
  framework are in memory.
- [The Python API](The-Python-API): `Project`, `Network` and `ComponentHandle`.
- [The composition root and configuration](Composition-Root-&-Configuration): where each shared
  dependency is built, start-up and shutdown, and the config document.
- [The expression language: how it is built](Expression-Language-‐-How-Its-Built): the grammar,
  the two parsers, and who checks and evaluates.
- [Storage](Storage-‐-Warehouses-&-Stores): warehouses, stores, the object store and the handover.
- [Execution](Execution-‐-Runs-&-Durable-Jobs): runs, durable jobs, the solve process, retries and recovery.
- [Network file imports and exports](Network-File-Imports-&-Exports): the file formats and the two jobs.
- [The workflow engine](The-Workflow-Engine): the builder, the generated module, steps and running.
- [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts): routes, problem
  documents, the OpenAPI contract, the SDK and the expression grammar.
- [The frontend and the desktop app](Architecture-Frontends-and-Desktop): the React app and
  the Electron shell.
- [Build, CI and release](Architecture-Build-CI-and-Release): set-up, CI, deployment and
  releases.

## How to work on it

- [Adding a framework](Adding-a-Framework): what a framework is made of and the steps to add
  one to the backend.
- [Adding an object store](Adding-an-Object-Store): what an alternate store such as S3 takes,
  and what it does not cover.
- [Testing philosophy](Testing-Philosophy): which test a change needs, and the rules the suites
  hold.
- [Testing review](Testing-Review): what the suites cover today and where they are thin.

The architecture and testing pages were written against commit
[d5aad1f44](https://github.com/transition-zero/tz-ps-conductor/commit/d5aad1f44) on 19 Nov 2026.
The rules a change must follow live in the repository's `CLAUDE.md` files. They take precedence where a page
here disagrees.
