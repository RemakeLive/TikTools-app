// Limit each unfinished line before parsing it. Never log a rejected host frame.
export async function readStageLines(chunks: AsyncIterable<string>, receive: (value: unknown) => void, limit: number) {
  let line = '';
  let dropping = false;
  for await (const chunk of chunks) {
    const parts = chunk.split('\n');
    for (const [index, part] of parts.entries()) {
      if (line.length + part.length > limit) dropping = true;
      if (!dropping) line += part;
      if (index === parts.length - 1) break;
      if (!dropping && line) {
        let frame: unknown;
        try { frame = JSON.parse(line); } catch { /* Skip malformed lines. */ }
        if (frame) receive(frame);
      }
      line = '';
      dropping = false;
    }
  }
}
