import type {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import type { ISessionContext } from '@jupyterlab/apputils';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker } from '@jupyterlab/notebook';
import type { Kernel } from '@jupyterlab/services';
import { IStatusBar } from '@jupyterlab/statusbar';

import { CurrentKernel, JupyterLabStatusView } from './jupyterlab';
import {
  COMM_TARGET,
  PROTOCOL_VERSIONS,
  parseCreate,
  parseMessage
} from './protocol';
import { StatusItemRegistry } from './registry';
import { CapabilityAnnouncer } from './capabilities';

/**
 * Kernel statuses after which the items of the kernel's previous process are
 * gone (PROTOCOL.md, "Lifecycle").
 */
const ENDED: Kernel.Status[] = ['restarting', 'autorestarting', 'dead'];

/**
 * Registers the comm target on a kernel connection, and removes the kernel's
 * items when it restarts. JupyterLab keeps the targets of a connection
 * across restarts, so once is enough.
 *
 * In a page, JupyterLab lets one connection per kernel handle comms: all
 * the kernel's items arrive through it, in order. When it goes away, as
 * when its notebook closes, nothing can update or remove them any more, so
 * the page drops them, rather than show them stale if the notebook opens
 * again on the same kernel.
 */
function registerTarget(
  kernel: Kernel.IKernelConnection,
  registry: StatusItemRegistry
): void {
  kernel.statusChanged.connect((_, status) => {
    if (ENDED.includes(status)) {
      registry.removeKernel(kernel.id);
    }
  });
  kernel.disposed.connect(() => {
    registry.removeKernel(kernel.id);
  });
  kernel.registerCommTarget(COMM_TARGET, (comm, msg) => {
    const result = parseCreate(msg.content.data);
    if (!result.ok) {
      console.warn(
        `${COMM_TARGET}: ignored item on comm ${comm.commId}: ${result.reason}`
      );
      comm.close(
        result.reason === 'unsupported-version'
          ? { reason: result.reason, versions: PROTOCOL_VERSIONS }
          : { reason: result.reason }
      );
      return;
    }
    const { id } = result.item;
    registry.create(kernel.id, comm.commId, result.item);
    comm.onMsg = msg => {
      const message = parseMessage(msg.content.data);
      if (message?.method === 'update') {
        registry.update(kernel.id, comm.commId, id, message.update);
      } else if (message?.method === 'remove') {
        registry.remove(kernel.id, comm.commId, id);
      }
    };
    comm.onClose = () => {
      registry.remove(kernel.id, comm.commId, id);
    };
  });
}

/**
 * Registers the comm target on each kernel the session connects to.
 */
function watch(
  sessionContext: ISessionContext,
  registry: StatusItemRegistry,
  registered: WeakSet<Kernel.IKernelConnection>
): void {
  const connect = () => {
    const kernel = sessionContext.session?.kernel;
    // A connection that doesn't handle comms shares the items of the one
    // that does.
    if (kernel && kernel.handleComms && !registered.has(kernel)) {
      registered.add(kernel);
      registerTarget(kernel, registry);
    }
  };
  sessionContext.kernelChanged.connect(connect);
  sessionContext.disposed.connect(() => {
    sessionContext.kernelChanged.disconnect(connect);
  });
  connect();
}

const plugin: JupyterFrontEndPlugin<void> = {
  id: '@r-jupyter/jupyterlab-statusbar:plugin',
  description: "Lets kernels show items in JupyterLab's status bar",
  autoStart: true,
  requires: [IStatusBar],
  optional: [INotebookTracker, IConsoleTracker],
  activate: (
    app: JupyterFrontEnd,
    statusBar: IStatusBar,
    notebooks: INotebookTracker | null,
    consoles: IConsoleTracker | null
  ) => {
    const current = new CurrentKernel(app.shell);
    const registry = new StatusItemRegistry(
      new JupyterLabStatusView(statusBar, current)
    );
    const registered = new WeakSet<Kernel.IKernelConnection>();

    // Kernels can tell that this frontend shows them.
    const announcer = new CapabilityAnnouncer({
      [COMM_TARGET]: { protocols: PROTOCOL_VERSIONS }
    });

    // A kernel shut down, from this page or elsewhere, takes its items.
    const kernels = app.serviceManager.kernels;
    kernels.runningChanged.connect((_, running) => {
      const alive = new Set(running.map(model => model.id));
      for (const kernelId of registry.kernels()) {
        if (!alive.has(kernelId)) {
          registry.removeKernel(kernelId);
        }
      }
    });

    // The comm target first: the kernel may open a comm as soon as it hears.
    const follow = (sessionContext: ISessionContext) => {
      watch(sessionContext, registry, registered);
      announcer.watch(sessionContext);
    };
    for (const tracker of [notebooks, consoles]) {
      tracker?.forEach(panel => follow(panel.sessionContext));
      tracker?.widgetAdded.connect((_, panel) => follow(panel.sessionContext));
    }

    console.log(
      'JupyterLab extension @r-jupyter/jupyterlab-statusbar is activated!'
    );
  }
};

export default plugin;
