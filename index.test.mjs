import test from 'node:test';
import assert from 'node:assert/strict';
import plugin from './index.mjs';

const spec = plugin({ webProvider: options => options });

test('按类别仅返回有有效剩余配额的 live 模型', async () => {
  const quotas = ['图片', '视频', '语音', '音乐'].map((label, i) => ({ label, remaining: [1, 0, 2, 3][i], total: 2 }));
  const models = await spec.discoverModels.call({ readAccountInfo: async () => ({ quotas }) }, {}, {});
  assert.deepEqual(models, [
    { id: 'vids-image', category: 'image', source: 'live' },
    { id: 'vids-speech', category: 'speech', source: 'live' },
  ]);
});
