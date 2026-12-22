import type { IStatusItemRequest } from '../protocol';
import type { IShownItem, IStatusView } from '../registry';
import { StatusItemRegistry } from '../registry';

/** A status bar that records what it shows. */
class FakeView implements IStatusView {
  shown: Array<{ kernelId: string; item: IStatusItemRequest }> = [];
  log: string[] = [];

  add(kernelId: string, item: IStatusItemRequest): IShownItem {
    const entry = { kernelId, item: { ...item } };
    this.shown.push(entry);
    this.log.push(`add ${kernelId}/${item.id} ${item.text}`);
    return {
      setText: text => {
        entry.item.text = text;
        this.log.push(`text ${kernelId}/${item.id} ${text}`);
      },
      setProgress: progress => {
        entry.item.progress = progress;
        this.log.push(`progress ${kernelId}/${item.id} ${progress}`);
      },
      dispose: () => {
        this.shown = this.shown.filter(e => e !== entry);
        this.log.push(`remove ${kernelId}/${item.id}`);
      }
    };
  }
}

const item = (id: string, text = 'x'): IStatusItemRequest => ({
  id,
  text,
  align: 'left'
});

describe('StatusItemRegistry', () => {
  let view: FakeView;
  let registry: StatusItemRegistry;

  beforeEach(() => {
    view = new FakeView();
    registry = new StatusItemRegistry(view);
  });

  it('shows, updates and removes an item', () => {
    registry.create('k', 'c1', item('sim', 'Starting'));
    registry.update('k', 'c1', 'sim', { text: '42%' });
    expect(registry.get('k', 'sim')?.text).toBe('42%');
    registry.remove('k', 'c1', 'sim');
    expect(registry.size).toBe(0);
    expect(view.log).toEqual([
      'add k/sim Starting',
      'text k/sim 42%',
      'remove k/sim'
    ]);
  });

  it('updates the progress of an item, when it changes', () => {
    registry.create('k', 'c1', { ...item('sim'), progress: null });
    registry.update('k', 'c1', 'sim', { progress: 0.5 });
    registry.update('k', 'c1', 'sim', { progress: 0.5 });
    registry.update('k', 'c1', 'sim', { text: 'y' });
    expect(registry.get('k', 'sim')?.progress).toBe(0.5);
    expect(view.log).toEqual([
      'add k/sim x',
      'progress k/sim 0.5',
      'text k/sim y'
    ]);
  });

  it('shows an item once when two connections receive it', () => {
    registry.create('k', 'c1', item('sim', 'Starting'));
    registry.create('k', 'c1', item('sim', 'Starting'));
    registry.update('k', 'c1', 'sim', { text: '42%' });
    registry.update('k', 'c1', 'sim', { text: '42%' });
    registry.remove('k', 'c1', 'sim');
    registry.remove('k', 'c1', 'sim');
    expect(view.log).toEqual([
      'add k/sim Starting',
      'text k/sim 42%',
      'remove k/sim'
    ]);
  });

  it('keeps items of different kernels apart', () => {
    registry.create('k1', 'c1', item('sim'));
    registry.create('k2', 'c1', item('sim'));
    expect(registry.size).toBe(2);
    expect(registry.kernels()).toEqual(new Set(['k1', 'k2']));
  });

  it('replaces an item created again on another comm', () => {
    registry.create('k', 'c1', item('sim', 'first'));
    registry.create('k', 'c2', item('sim', 'second'));
    expect(view.shown.map(e => e.item.text)).toEqual(['second']);

    // The replaced item's comm no longer owns it.
    registry.update('k', 'c1', 'sim', { text: 'stale' });
    registry.remove('k', 'c1', 'sim');
    expect(registry.get('k', 'sim')?.text).toBe('second');

    registry.remove('k', 'c2', 'sim');
    expect(registry.size).toBe(0);
  });

  it('ignores updates of items it never saw', () => {
    registry.update('k', 'c1', 'sim', { text: '42%' });
    registry.remove('k', 'c1', 'sim');
    expect(view.log).toEqual([]);
  });

  it('removes the items of a kernel', () => {
    registry.create('k1', 'c1', item('a'));
    registry.create('k1', 'c2', item('b'));
    registry.create('k2', 'c3', item('a'));
    registry.removeKernel('k1');
    expect(view.shown.map(e => e.kernelId)).toEqual(['k2']);
    expect(registry.kernels()).toEqual(new Set(['k2']));
  });
});
