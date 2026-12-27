# jupyterlab-r-statusbar

[![Github Actions Status](https://github.com/r-jupyter/jupyterlab-r-statusbar/workflows/Build/badge.svg)](https://github.com/r-jupyter/jupyterlab-r-statusbar/actions/workflows/build.yml)

A JupyterLab extension that lets code running in a kernel show items in
JupyterLab's status bar, and update and remove them while it runs: the state
of a simulation, the data that is loaded, a job in the background.
Notifications report events; status items show something that lasts.

From R, with [jupyter.statusbar](https://github.com/r-jupyter/jupyter.statusbar)
and the [xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel:

```r
library(jupyter.statusbar)

item <- status_item("Starting", align = "right")
for (i in seq_len(100)) {
  Sys.sleep(0.05)
  item$update(sprintf("Computing: %d%%", i), progress = i / 100)
}
item$remove()
```

The extension knows nothing of R. Any kernel that speaks the
[protocol](PROTOCOL.md) can show items: from Python, a few lines over `comm`
are enough ([examples/python.ipynb](examples/python.ipynb)).

## How it works

A kernel opens a comm to the target `r-jupyter.statusbar` for each item,
sends updates on it, and closes it to remove the item.
[PROTOCOL.md](PROTOCOL.md) documents the protocol, independently of any
language: the extension implements it, and other frontends can too.

- **JupyterLab's own status bar:** items are text, styled as JupyterLab's
  own, after them on the left or on the right. A long text is shortened, and
  shows whole on hover.
- **Progress:** an item with a progress shows it as a small bar next to its
  text.
- **Live:** updates show while the cell runs.
- **Items belong to their kernel:** they show while a notebook or console
  on that kernel is the current one, and are removed when the kernel
  restarts or shuts down.
- **Once per page:** a notebook and a console on the same kernel both receive
  each item. It shows once.
- **Ids:** creating an item with the id of one that is shown replaces it, so
  that a cell can run again.
- **Without the extension:** JupyterLab closes the comm, and nothing shows.
  Code runs the same.

Two tours: [examples/r.ipynb](examples/r.ipynb) and
[examples/python.ipynb](examples/python.ipynb).

## Requirements

- JupyterLab >= 4.0.0
- A kernel that speaks the protocol: xeus-r 1.0.0 or later with the R
  package jupyter.statusbar, or any kernel with comms (examples/python.ipynb).

The extension tells kernels that it shows status items, so that a page opened
later shows the items jupyter.statusbar already shows.

## Install

From conda-forge, which brings the xeus-r kernel with it. With
[Pixi](https://pixi.sh), in a project that uses conda-forge:

```bash
pixi add jupyterlab jupyterlab-r-statusbar
```

or with conda or mamba:

```bash
conda install -c conda-forge jupyterlab jupyterlab-r-statusbar
```

From R, the items come from the R package
[jupyter.statusbar](https://github.com/r-jupyter/jupyter.statusbar), which is
installed separately. To install the extension from source, see the
[Contributing Guide](CONTRIBUTING.md).

## The name

The name says where the extension started: as an experiment of the R–Jupyter
ecosystem ([r-jupyter/roadmap#12](https://github.com/r-jupyter/roadmap/issues/12)).
It isn't specific to R, and the name may change if it finds a wider audience.

## Contributing

See the [Contributing Guide](CONTRIBUTING.md).
