import type { IStatusItemRequest, IStatusItemUpdate } from './protocol';

/** An item shown in the status bar, as the view gives it back. */
export interface IShownItem {
  /** Changes the item's text. */
  setText(text: string): void;
  /** Changes the item's progress: null when unknown. */
  setProgress(progress: number | null): void;
  /** Removes the item from the status bar. */
  dispose(): void;
}

/**
 * What the registry needs of a status bar: JupyterLab's in the extension, a
 * fake in tests.
 */
export interface IStatusView {
  /** Shows an item of a kernel. */
  add(kernelId: string, item: IStatusItemRequest): IShownItem;
}

interface IEntry {
  kernelId: string;
  commId: string;
  item: IStatusItemRequest;
  shown: IShownItem;
}

/**
 * The items kernels created, by kernel and item id (PROTOCOL.md, "Ids").
 *
 * Every connection to a kernel receives its comms: a notebook and a console
 * on the same kernel, in the same page, both receive each item and each
 * update. The registry shows the item once, and applies an update once.
 *
 * An item belongs to the comm that created it. A new comm with the id of an
 * existing item replaces it, as when a cell that creates an item runs again;
 * messages on the replaced item's comm are then ignored.
 */
export class StatusItemRegistry {
  constructor(private readonly _view: IStatusView) {}

  /** Shows an item of a kernel, created on a comm. */
  create(kernelId: string, commId: string, item: IStatusItemRequest): void {
    const key = StatusItemRegistry.key(kernelId, item.id);
    const existing = this._items.get(key);
    if (existing !== undefined) {
      if (existing.commId === commId) {
        return;
      }
      existing.shown.dispose();
    }
    const shown = this._view.add(kernelId, { ...item });
    this._items.set(key, { kernelId, commId, item: { ...item }, shown });
  }

  /**
   * Updates an item of a kernel. Ignored for an item that is not shown, or
   * that another comm now owns, and when nothing changes.
   */
  update(
    kernelId: string,
    commId: string,
    id: string,
    update: IStatusItemUpdate
  ): void {
    const entry = this._owned(kernelId, commId, id);
    if (entry === undefined) {
      return;
    }
    if (update.text !== undefined && update.text !== entry.item.text) {
      entry.item.text = update.text;
      entry.shown.setText(update.text);
    }
    if (
      update.progress !== undefined &&
      update.progress !== entry.item.progress
    ) {
      entry.item.progress = update.progress;
      entry.shown.setProgress(update.progress);
    }
  }

  /** Removes an item of a kernel, if its comm still owns it. */
  remove(kernelId: string, commId: string, id: string): void {
    const entry = this._owned(kernelId, commId, id);
    if (entry !== undefined) {
      this._items.delete(StatusItemRegistry.key(kernelId, id));
      entry.shown.dispose();
    }
  }

  /** Removes the items of a kernel, as when it restarts or shuts down. */
  removeKernel(kernelId: string): void {
    for (const [key, entry] of this._items) {
      if (entry.kernelId === kernelId) {
        this._items.delete(key);
        entry.shown.dispose();
      }
    }
  }

  /** The kernels that have items. */
  kernels(): Set<string> {
    return new Set([...this._items.values()].map(entry => entry.kernelId));
  }

  /** The item of a kernel with an id, as shown. */
  get(kernelId: string, id: string): IStatusItemRequest | undefined {
    const entry = this._items.get(StatusItemRegistry.key(kernelId, id));
    return entry === undefined ? undefined : { ...entry.item };
  }

  get size(): number {
    return this._items.size;
  }

  private _owned(
    kernelId: string,
    commId: string,
    id: string
  ): IEntry | undefined {
    const entry = this._items.get(StatusItemRegistry.key(kernelId, id));
    return entry?.commId === commId ? entry : undefined;
  }

  private static key(kernelId: string, id: string): string {
    return JSON.stringify([kernelId, id]);
  }

  private readonly _items = new Map<string, IEntry>();
}
