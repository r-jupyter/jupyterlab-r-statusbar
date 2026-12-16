import { parseCreate, parseMessage } from '../protocol';

describe('parseCreate', () => {
  it('reads an item', () => {
    expect(
      parseCreate({ version: 1, id: 'sim', text: 'Starting', align: 'right' })
    ).toEqual({
      ok: true,
      item: { id: 'sim', text: 'Starting', align: 'right' }
    });
  });

  it('places an item without a known alignment on the left', () => {
    for (const align of [undefined, 'middle', 'top', 1]) {
      const result = parseCreate({ version: 1, id: 'a', text: 'x', align });
      expect(result.ok && result.item.align).toBe('left');
    }
  });

  it('ignores fields it does not know', () => {
    expect(
      parseCreate({ version: 1, id: 'a', text: 'x', icon: 'r', rank: 3 })
    ).toEqual({ ok: true, item: { id: 'a', text: 'x', align: 'left' } });
  });

  it('accepts an empty text', () => {
    expect(parseCreate({ version: 1, id: 'a', text: '' }).ok).toBe(true);
  });

  it('refuses versions it does not speak', () => {
    for (const version of [undefined, 0, 2, '1']) {
      expect(parseCreate({ version, id: 'a', text: 'x' })).toEqual({
        ok: false,
        reason: 'unsupported-version'
      });
    }
  });

  it('refuses invalid items', () => {
    for (const data of [
      null,
      'x',
      [1],
      { version: 1, text: 'x' },
      { version: 1, id: '', text: 'x' },
      { version: 1, id: 'a' },
      { version: 1, id: 'a', text: ['x'] }
    ]) {
      expect(parseCreate(data)).toEqual({ ok: false, reason: 'invalid' });
    }
  });
});

describe('parseMessage', () => {
  it('reads updates', () => {
    expect(parseMessage({ method: 'update', text: '42%' })).toEqual({
      method: 'update',
      update: { text: '42%' }
    });
  });

  it('ignores invalid and unknown fields of an update', () => {
    expect(parseMessage({ method: 'update', text: 1, icon: 'r' })).toEqual({
      method: 'update',
      update: {}
    });
  });

  it('reads remove', () => {
    expect(parseMessage({ method: 'remove' })).toEqual({ method: 'remove' });
  });

  it('ignores messages it does not know', () => {
    for (const data of [null, [], {}, { method: 'click' }]) {
      expect(parseMessage(data)).toBeNull();
    }
  });
});
