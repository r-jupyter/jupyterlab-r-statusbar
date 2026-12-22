/**
 * The status bar protocol, documented in PROTOCOL.md. Kernels and this
 * extension are released separately: a change that an older side would
 * misunderstand gets a new version.
 */

/** The comm target a kernel opens a comm to, one for each item. */
export const COMM_TARGET = 'r-jupyter.statusbar';

/** The versions of the protocol this extension speaks. */
export const PROTOCOL_VERSIONS = [1];

/** Where an item goes in the status bar, in version 1. */
export const ALIGNMENTS = ['left', 'right'] as const;

export type Alignment = (typeof ALIGNMENTS)[number];

/** An item, as the kernel creates it when it opens the comm. */
export interface IStatusItemRequest {
  id: string;
  text: string;
  align: Alignment;
  /** Between 0 and 1, null when unknown, absent without a bar. */
  progress?: number | null;
}

/** The fields an update changes; absent fields are unchanged. */
export interface IStatusItemUpdate {
  text?: string;
  progress?: number | null;
}

/** What to do with the data of a comm_open. */
export type ParseResult =
  | { ok: true; item: IStatusItemRequest }
  | { ok: false; reason: 'unsupported-version' | 'invalid' };

/** A message the kernel sends on an item's comm. */
export type CommMessage =
  { method: 'update'; update: IStatusItemUpdate } | { method: 'remove' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An unknown or absent alignment is 'left'. */
function parseAlign(align: unknown): Alignment {
  return ALIGNMENTS.includes(align as Alignment)
    ? (align as Alignment)
    : 'left';
}

/** A progress between 0 and 1, null when unknown, or undefined. */
function parseProgress(progress: unknown): number | null | undefined {
  return progress === null ||
    (typeof progress === 'number' && progress >= 0 && progress <= 1)
    ? progress
    : undefined;
}

/**
 * Reads the data the kernel opens the comm with. Fields this extension
 * doesn't know are ignored.
 */
export function parseCreate(data: unknown): ParseResult {
  if (!isRecord(data)) {
    return { ok: false, reason: 'invalid' };
  }
  const { version, id, text, align } = data;
  if (typeof version !== 'number' || !PROTOCOL_VERSIONS.includes(version)) {
    return { ok: false, reason: 'unsupported-version' };
  }
  if (typeof id !== 'string' || id === '' || typeof text !== 'string') {
    return { ok: false, reason: 'invalid' };
  }
  const item: IStatusItemRequest = { id, text, align: parseAlign(align) };
  const progress = parseProgress(data.progress);
  if (progress !== undefined) {
    item.progress = progress;
  }
  return { ok: true, item };
}

/**
 * Reads a message the kernel sends on an item's comm, or returns null for a
 * message this extension doesn't know, which it ignores.
 */
export function parseMessage(data: unknown): CommMessage | null {
  if (!isRecord(data)) {
    return null;
  }
  if (data.method === 'remove') {
    return { method: 'remove' };
  }
  if (data.method !== 'update') {
    return null;
  }
  const update: IStatusItemUpdate = {};
  if (typeof data.text === 'string') {
    update.text = data.text;
  }
  const progress = parseProgress(data.progress);
  if (progress !== undefined) {
    update.progress = progress;
  }
  return { method: 'update', update };
}
