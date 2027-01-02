import test from 'node:test';
import assert from 'node:assert/strict';
import plugin from './index.mjs';
import { buildSapisidAuth, currentGoogleIdentity } from './google-web.mjs';

const spec = plugin({ webProvider: options => options });

test('网页身份与 SAPISID 签名由插件自包含模块提供', () => {
  assert.equal(spec.googleIdentity, undefined);
  assert.equal(spec.pageIdentity, currentGoogleIdentity);
  const auth = buildSapisidAuth([{ name: 'SAPISID', value: 'token' }], 'https://docs.google.com');
  assert.match(auth, /^SAPISIDHASH \d+_[0-9a-f]{40}$/);
});

test('配置读取优先 ctx.config.get，并兼容旧 store', async () => {
  const provider = plugin({ webProvider: options => options, buildCookieHeader: () => '' });
  let usedConfig = false;
  await assert.rejects(() => provider.execute({
    config: { get: () => { usedConfig = true; return {}; } },
    store: { read: () => { throw Error('不应回退到旧 store 配置'); } },
  }, { kind: 'image', model: 'vids-image', body: { prompt: 'test' }, account: { profileId: 'p', session: {} } }), /文档编辑页/);
  assert.equal(usedConfig, true);
});

test('按类别仅返回有有效剩余配额的 live 模型', async () => {
  const quotas = ['图片', '视频', '语音', '音乐'].map((label, i) => ({ label, remaining: [1, 0, 2, 3][i], total: 2 }));
  const models = await spec.discoverModels.call({ readAccountInfo: async () => ({ quotas }) }, {}, {});
  assert.deepEqual(models, [
    { id: 'vids-image', category: 'image', source: 'live' },
    { id: 'vids-speech', category: 'speech', source: 'live' },
  ]);
});
