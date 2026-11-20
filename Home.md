# Conductor

Conductor keeps power system networks and solves them with an energy modelling framework such
as PyPSA. On a versioned warehouse, the default, it also keeps every version of each. This wiki
explains how it is built and how to work on it. The repository is
[transition-zero/tz-ps-composer](https://github.com/transition-zero/tz-ps-composer); Conductor
was named Composer until 17 Nov 2026.

## How it is built

- [Architecture](Architecture): the map. Start here.
- [Backend core](Backend-Core): packages, layers and plug-in seams.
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

## How it is used

- [Walkthroughs](Walkthroughs): PyPSA examples built and solved in the app's UI, each checked
  against PyPSA, with the findings.
- [The expression language](Expression-Language): how to write a custom constraint and a
  custom statistic.

The architecture and testing pages were written against commit
[d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f44) on 19 Nov 2026.
The rules a change must follow live in the repository's `CLAUDE.md` files and win where a page
here disagrees.
