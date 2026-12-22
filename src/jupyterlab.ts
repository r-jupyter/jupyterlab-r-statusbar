import type { JupyterFrontEnd } from '@jupyterlab/application';
import type { ISessionContext } from '@jupyterlab/apputils';
import type { IStatusBar } from '@jupyterlab/statusbar';
import { Signal } from '@lumino/signaling';
import type { ISignal } from '@lumino/signaling';
import { Widget } from '@lumino/widgets';

import type { IStatusItemRequest } from './protocol';
import type { IShownItem, IStatusView } from './registry';

/**
 * Items from kernels come after JupyterLab's own: higher ranks are closer
 * to the middle of the status bar, on both sides.
 */
const RANK = 1000;

/** The session context of a widget, if it has one, as notebooks do. */
function sessionContextOf(widget: Widget | null): ISessionContext | null {
  const context = (widget as { sessionContext?: ISessionContext } | null)
    ?.sessionContext;
  return context?.kernelChanged !== undefined ? context : null;
}

/**
 * The kernel of the current widget of the shell: a notebook, a console, or
 * any other widget with a session context. Items of that kernel are shown,
 * others hidden.
 */
export class CurrentKernel {
  constructor(shell: JupyterFrontEnd.IShell) {
    this._shell = shell;
    shell.currentChanged?.connect(this._onCurrentChanged, this);
    this._onCurrentChanged();
  }

  /** The id of the current widget's kernel, or null. */
  get id(): string | null {
    return this._id;
  }

  /** Emitted when the current widget's kernel changes. */
  get changed(): ISignal<this, void> {
    return this._changed;
  }

  private _onCurrentChanged(): void {
    const context = sessionContextOf(this._shell.currentWidget);
    if (context !== this._context) {
      this._context?.kernelChanged.disconnect(this._refresh, this);
      this._context = context;
      this._context?.kernelChanged.connect(this._refresh, this);
    }
    this._refresh();
  }

  private _refresh(): void {
    const id = this._context?.session?.kernel?.id ?? null;
    if (id !== this._id) {
      this._id = id;
      this._changed.emit();
    }
  }

  private readonly _shell: JupyterFrontEnd.IShell;
  private readonly _changed = new Signal<this, void>(this);
  private _context: ISessionContext | null = null;
  private _id: string | null = null;
}

/**
 * An item's widget: its text, in the style of JupyterLab's own items, after
 * a small bar if it has a progress.
 */
class StatusItemWidget extends Widget {
  constructor({ text, progress }: IStatusItemRequest) {
    super();
    this.addClass('jp-r-StatusItem');
    this._text = document.createElement('span');
    this._text.className = 'jp-StatusBar-TextItem jp-r-StatusItem-text';
    this.node.appendChild(this._text);
    this.setText(text);
    if (progress !== undefined) {
      this.setProgress(progress);
    }
  }

  setText(text: string): void {
    this._text.textContent = text;
    // The full text, when the status bar shortens it.
    this.node.title = text;
  }

  setProgress(progress: number | null): void {
    if (this._bar === null) {
      this._bar = document.createElement('div');
      this._bar.className = 'jp-r-StatusItem-progress';
      this._bar.setAttribute('role', 'progressbar');
      this._bar.setAttribute('aria-valuemin', '0');
      this._bar.setAttribute('aria-valuemax', '100');
      this._bar.appendChild(document.createElement('div'));
      this.node.insertBefore(this._bar, this._text);
    }
    const fill = this._bar.firstElementChild as HTMLElement;
    this._bar.classList.toggle('jp-mod-indeterminate', progress === null);
    if (progress === null) {
      this._bar.removeAttribute('aria-valuenow');
      fill.style.transform = '';
    } else {
      this._bar.setAttribute('aria-valuenow', `${Math.round(progress * 100)}`);
      fill.style.transform = `scaleX(${progress})`;
    }
  }

  private readonly _text: HTMLSpanElement;
  private _bar: HTMLElement | null = null;
}

/** Shows items in JupyterLab's status bar, each while its kernel is current. */
export class JupyterLabStatusView implements IStatusView {
  constructor(
    private readonly _statusBar: IStatusBar,
    private readonly _current: CurrentKernel
  ) {}

  add(kernelId: string, item: IStatusItemRequest): IShownItem {
    const widget = new StatusItemWidget(item);
    const registration = this._statusBar.registerStatusItem(
      `@r-jupyter/jupyterlab-statusbar:${kernelId}:${item.id}`,
      {
        item: widget,
        align: item.align,
        rank: RANK,
        isActive: () => this._current.id === kernelId,
        activeStateChanged: this._current.changed
      }
    );
    return {
      setText: text => widget.setText(text),
      setProgress: progress => widget.setProgress(progress),
      dispose: () => registration.dispose()
    };
  }
}
