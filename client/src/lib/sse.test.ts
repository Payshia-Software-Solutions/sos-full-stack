import { describe, expect, it } from 'vitest';
import { createEventParser } from './sse';

describe('event stream parser', () => {
  it('finds events in chunks that are cut anywhere', () => {
    const stream = 'event: chat\ndata: {"id":"1"}\n\nevent: text\ndata: {"text":"a\\n\\nb"}\n\nevent: done\ndata: {}\n\n';
    const expected = [
      { event: 'chat', data: { id: '1' } },
      { event: 'text', data: { text: 'a\n\nb' } },
      { event: 'done', data: {} },
    ];
    for (const size of [1, 7, 1000]) {
      const parse = createEventParser();
      const events = [];
      for (let i = 0; i < stream.length; i += size) events.push(...parse(stream.slice(i, i + size)));
      expect(events).toEqual(expected);
    }
  });

  it('keeps an unfinished event back', () => {
    const parse = createEventParser();
    expect(parse('event: text\ndata: {"text":"x"}\n')).toEqual([]);
    expect(parse('\n')).toEqual([{ event: 'text', data: { text: 'x' } }]);
  });
});
