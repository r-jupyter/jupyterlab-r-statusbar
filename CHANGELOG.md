# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

## 0.1.0

First release. It shows status items from any kernel that speaks version 1 of
its [protocol](PROTOCOL.md): from R, with the package jupyter.statusbar and
xeus-r 1.0.0, or from Python, with a few lines over `comm`.

- Items show in JupyterLab's own status bar, on the left or on the right, and
  update while the cell is still running.
- An item can show its progress, as a small bar next to its text.
- Items show while a notebook or console on their kernel is the current one,
  and are removed when the kernel restarts or shuts down.
- The extension tells kernels that it shows status items, so that a page
  opened later can show those already there.

<!-- <END NEW CHANGELOG ENTRY> -->
