import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { AnthropicLlmService } from '../core/llm/anthropic.llm.service.js';

describe('Anthropic Messages requests', () => {
  it('uses the current model and low effort on the configured Messages endpoint', async () => {
    const requests: Array<{ path: string | undefined; body: Record<string, unknown> }> = [];
    const server = createServer((req, res) => {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => { body += chunk; });
      req.on('end', () => {
        requests.push({ path: req.url, body: JSON.parse(body) });
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({
          content: [{ type: 'text', text: 'ok' }],
          stop_reason: 'end_turn',
        }));
      });
    });
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      const { port } = server.address() as AddressInfo;
      const service = new AnthropicLlmService({
        providerId: 'anthropic',
        apiKey: 'test-key',
        baseUrl: `http://127.0.0.1:${port}/v1`,
      });
      const result = await service.generateChatCompletion(
        [{ role: 'user', content: 'Classify this request.' }],
        'claude-haiku-5-5',
        { temperature: 0.1, top_p: 0.9, max_tokens: 220, lowReasoningEffort: true },
      );

      expect(result.text).toBe('ok');
      expect(requests).toHaveLength(1);
      expect(requests[0].path).toBe('/v1/messages');
      expect(requests[0].body).toMatchObject({
        model: 'claude-haiku-5-5',
        max_tokens: 220,
        output_config: { effort: 'low' },
      });
      expect(requests[0].body).not.toHaveProperty('temperature');
      expect(requests[0].body).not.toHaveProperty('top_p');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
