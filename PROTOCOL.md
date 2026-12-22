# The status bar protocol

How code running in a Jupyter kernel shows items in the frontend's status bar,
updates them, and removes them. This document is the contract between kernels
and the frontends that implement it, starting with this JupyterLab extension.
They are released separately.

The protocol knows no language: it is made of
[comm](https://jupyter-client.readthedocs.io/en/latest/messaging.html#custom-messages)
messages with JSON data. The R package
[jupyter.statusbar](https://github.com/r-jupyter/jupyter.statusbar) speaks
it, and so does a Python notebook with a few lines over `comm`
([examples/python.ipynb](examples/python.ipynb)). It says what to show, not
how: any frontend with a status bar can implement it.

## Transport

An item is a comm to the target `r-jupyter.statusbar`, opened by the kernel.
There is one comm for each item, and opening it creates the item. The name
says who defines the protocol, not which kernels may speak it.

- **The kernel never waits for the frontend.** It doesn't need to know whether
  a frontend is listening, and code never blocks on an item. Updates are sent
  while code runs, and frontends show them as they arrive.
- **No cell output.** Comm messages are not outputs, so an item leaves
  nothing in the notebook.
- **Every frontend connected to the kernel** receives the comm, and shows the
  item if it implements the protocol.

## Versions

The kernel opens the comm with the version of the protocol it speaks, in
`version`. A frontend that doesn't know that version doesn't show the item,
and closes the comm with `{"reason": "unsupported-version", "versions": [...]}`,
the versions it speaks. A frontend closes the comm of an invalid item with
`{"reason": "invalid"}`.

Fields a side doesn't know are ignored, so adding an optional field doesn't
need a new version. A change that an older side would misunderstand does.

## Version 1

### Creating an item

The kernel opens the comm with:

```json
{
  "version": 1,
  "id": "simulation",
  "text": "Preparing simulation",
  "align": "right"
}
```

| Field      | Type           | Meaning                                                                                                                                                             |
| ---------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`  | integer        | The protocol version, `1`.                                                                                                                                          |
| `id`       | string         | The item's id, chosen by the kernel. Not empty.                                                                                                                     |
| `text`     | string         | The text to show. Plain text, not Markdown or HTML. Frontends may shorten it, and show it whole on hover.                                                           |
| `align`    | string         | Optional: `"left"` or `"right"`, the side of the status bar. `"left"` when absent or unknown.                                                                       |
| `progress` | number or null | Optional: the progress of what the item shows, between 0 and 1, or `null` when it is unknown. Shown as a small bar next to the text. No bar when absent or invalid. |

### Updating an item

The kernel sends a message on the item's comm:

```json
{ "method": "update", "text": "Simulating: 42%" }
```

`text` and `progress` are optional: the fields present replace the item's. A frontend that
didn't receive the creation, such as a page opened later, ignores the update.

### Removing an item

```json
{ "method": "remove" }
```

The kernel then closes the comm. A frontend removes the item when it receives
`remove`, or when the comm closes, whichever comes first. The kernel sends
both because a comm can be closed by a frontend without the extension (below),
after which a close from the kernel may reach no one, while messages still do.

### Ids

The kernel chooses item ids, so that it never waits for the frontend. A
frontend identifies an item by its kernel and its id:

- When several connections to the same kernel receive the same item, a
  frontend shows it once. In JupyterLab, they don't: one connection per
  kernel handles comms in a page, and a console opened on a notebook's
  kernel shares the notebook's items.
- A new comm with the id of an item that is shown **replaces** it: the old
  item is removed, the new one shown, and later messages on the old comm are
  ignored. Code that creates an item can then run again without adding
  another. The kernel's side still closes the old comm, as it would remove
  the item: the frontend doesn't close it for it.

## Lifecycle

An item belongs to the kernel that created it, and lives at most as long as
the kernel's process.

- **Scope.** A frontend shows an item while the kernel's notebook, console or
  other document is the current one, and hides it otherwise. JupyterLab shows
  the items of the current notebook's kernel, as its own kernel status does.
- **Restart and shutdown.** A frontend removes a kernel's items when the
  kernel restarts, dies or shuts down. A restarted kernel starts with no
  items.
- **Disconnecting.** A frontend that can no longer receive a kernel's
  messages, as when JupyterLab disposes the connection of a closed notebook,
  removes the kernel's items: it couldn't tell when they are updated or
  removed. If it connects to the kernel again, it doesn't show them until the
  kernel sends them again.
- **Closing a comm** removes the item, whoever closes it. In particular, a
  frontend without the extension closes the comm at once: the kernel ignores
  that and keeps sending, and other frontends keep showing the item, as long
  as the kernel passes messages on a comm a frontend has closed.
- **Pages opened later** don't see items created before they connected,
  unless the kernel sends them again. A frontend with
  [jupyterlab-frontend-capabilities](https://github.com/r-jupyter/jupyterlab-frontend-capabilities)
  tells the kernel that it speaks this protocol, under the name of its comm
  target, `r-jupyter.statusbar`, with the versions it speaks. A kernel can
  then send its items again, each on a new comm with its id, and close the
  old one: frontends that show it replace it (see "Ids"), and the new page
  shows it. jupyter.statusbar does.

## Planned

Not part of version 1 yet, and subject to change: a tooltip and an icon; the
frontend telling the kernel that an item was clicked, which needs a comm
target on the kernel's side.
