import test from 'node:test';
import assert from 'node:assert/strict';
import plugin from './index.mjs';
const spec = plugin({ webProvider: x => x, buildCookieHeader: () => '', buildSapisidAuth: () => '' });
const run = (status, text) => spec.execute({ webFetch: async () => ({ ok: false, status, text: () => text }) }, { kind: 'image', model: 'vids-image', body: { prompt: 'test' }, account: { profileId: 'p', session: { apiKey: 'key', serverToken: 'token', docId: 'id', flags: {} } } });
test('生成请求的限流返回模型冷却契约，认证及其他错误不切换', async () => {
  for (const [status, text] of [[429, ''], [400, '[8,"",[]]']]) {
    assert.deepEqual(await run(status, text), { status: 429, retryable: true, cooldownScope: 'model', retryAfterMs: 300000, body: { code: 'RATE_LIMITED', retryable: true, error: 'Vids 当前账号该模态配额或频率受限，将自动切换其他可用账号' } });
  }
  for (const status of [401, 403, 500]) assert.equal((await run(status, '')).retryable, undefined);
});
