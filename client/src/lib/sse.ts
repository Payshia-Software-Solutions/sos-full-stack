export type ServerEvent = { event: string; data: any };

/** Splits a text/event-stream into events. Keeps an unfinished event until the rest arrives. */
export const createEventParser = () => {
  let buffer = "";
  return (chunk: string): ServerEvent[] => {
    buffer += chunk;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    return blocks.flatMap((block) => {
      const field = (name: string) => block.split("\n").find((line) => line.startsWith(`${name}: `))?.slice(name.length + 2);
      const data = field("data");
      return data === undefined ? [] : [{ event: field("event") ?? "message", data: JSON.parse(data) }];
    });
  };
};
