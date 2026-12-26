# AGENTS.md

Instructions for coding agents and contributors.

## What this is

The JupyterLab extension `@r-jupyter/jupyterlab-statusbar` (Python package
`jupyterlab_r_statusbar`): kernels show items in JupyterLab's status bar, over
the comm protocol of [PROTOCOL.md](PROTOCOL.md). The R package
[jupyter.statusbar](https://github.com/r-jupyter/jupyter.statusbar) is its
first user. Created from the JupyterLab extension template
(`.copier-answers.yml`).

- `PROTOCOL.md`: the protocol, independent of any language.
- `src/protocol.ts`: the comm target and the parsing of its messages.
- `src/registry.ts`: items by kernel and id, shown and updated once per page,
  replaced by a new comm with the same id.
- `src/jupyterlab.ts`: items as JupyterLab status bar items, and the kernel of
  the current widget, which decides which items show.
- `src/capabilities.ts`: tells kernels that the frontend shows status items,
  by the frontend capabilities protocol. The same file in all of r-jupyter's
  extensions.
- `src/index.ts`: the plugin; registers the comm target on the kernels of
  notebooks and consoles, and removes a kernel's items when it restarts or
  shuts down.
- `examples/`: the same tour in R and in Python.

## Build and check

With [pixi](https://pixi.sh): `pixi run build`, `pixi run test` (Jest),
`pixi run lint`, and `pixi run ui-test` (Playwright, `ui-tests/`), which runs
with the Python kernel, or another with `STATUSBAR_KERNEL` (see
`CONTRIBUTING.md`). Releases: `RELEASE.md`.

## Invariants

- `PROTOCOL.md` is the contract with kernels, released separately. A change
  that an older side would misunderstand gets a new version
  (`PROTOCOL_VERSIONS` in `src/protocol.ts`), and PROTOCOL.md changes first.
- The extension and the protocol know nothing of R: no check of the kernel's
  language, and no R-specific representation. The Playwright tests run with
  the Python kernel, and must pass with any kernel that speaks the protocol.
- No status UI of its own beyond the text of an item: JupyterLab's
  `IStatusBar`, and no duplicate of JupyterLab's own items.
- The comm target callback must not throw: JupyterLab would close the comm.
