import { readReply } from './chat.service';

function stream(content: string) {
  const bytes = new TextEncoder().encode(content);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
}

describe('AI Buddy streaming', () => {
  it('decodes split UTF-8 and preserves line breaks across frames', async () => {
    const parts: string[] = [];
    const response = await readReply(stream('{"delta":"CO₂"}\n{"delta":"\\nऊर्जा"}\n{"done":true,"limited":true}\n'),
      answer => parts.push(answer));
    expect(parts).toEqual(['CO₂', 'CO₂\nऊर्जा']);
    expect(response).toEqual({ answer: 'CO₂\nऊर्जा', limited: true });
  });

  it('rejects an unfinished reply and reports a late provider error', async () => {
    const incomplete = '{"delta":"partial"}\n';
    await expect(readReply(stream(incomplete), () => {})).rejects.toThrow('interrupted');
    await expect(readReply(stream(incomplete + '{"error":"Try again in 30 seconds."}\n'), () => {}))
      .rejects.toThrow('30 seconds');
    await expect(readReply(stream('{"done":true}\n'), () => {})).rejects.toThrow('interrupted');
  });
});
