import test from 'node:test';
import assert from 'node:assert/strict';
import plugin from './index.mjs';

const spec = plugin({ webProvider: x => x, buildCookieHeader: () => '', buildSapisidAuth: () => '' });
const image = 'https://lh7-us.googleusercontent.com/test=w1344-h756';
const video = 'https://contribution-rt.usercontent.google.com/download?c=test';
const jpeg = Buffer.from('ffd8ffe000104a46494600010100', 'hex');
const mp4 = Buffer.from('000000146674797069736f6d0000000169736f6d', 'hex');

async function run(kind, urls, download, poll = true) {
  const calls = [];
  const raw = [null, null, true, urls.map(url => kind === 'image'
    ? ['key', url, 1344, 756]
    : [null, null, null, null, url, 1280, 720])];
  const result = await spec.execute({
    async webFetch(profile, url, init) {
      calls.push({ profile, url, init });
      if (url.startsWith('https://appsgenaiserver-pa.clients6.google.com/')) {
        return { status: 200, ok: true, text: () => '', json: () => raw };
      }
      return download(url);
    }
  }, {
    kind, model: 'vids-' + kind,
    account: { profileId: 'original', session: { apiKey: 'k', serverToken: 'stub', docId: 'test', flags: {} } },
    ...(poll ? { task: 'local', remote: 'op' } : { body: { prompt: 'test' } }),
  });
  return { result, calls };
}

for (const [kind, url, bytes, mime] of [['image', image, jpeg, 'image/jpeg'], ['video', video, mp4, 'video/mp4']]) {
  for (const poll of [true, false]) {
    test(kind + (poll ? ' 轮询完成' : ' 直接完成') + '通过原会话取回，返回可保存的文件', async () => {
      const { result, calls } = await run(kind, [url], () => ({ status: 200, url: '', buffer: () => bytes }), poll);
      assert.equal(result.state, 'succeeded');
      assert.deepEqual(result.body[kind + 's'], ['data:' + mime + ';base64,' + bytes.toString('base64')]);
      const media = calls.filter(x => x.url === url);
      assert.equal(media.length, 1);
      assert.equal(media[0].profile, 'original');
      assert.deepEqual(media[0].init, { method: 'GET', redirect: 'follow', headers: { Referer: 'https://docs.google.com/' } });
      assert.equal(calls.filter(c => c.init.method === 'POST' && c.url.includes('/generate?')).length, poll ? 0 : 1);
      assert.ok(!JSON.stringify(result).includes(url));
    });
  }
}

test('第三方链接不带账号发起请求，授权失败、登录页、部分响应、异常或类型不符不报告成功', async () => {
  for (const [url, download] of [
    ['https://lh7-us.googleusercontent.com.example.org/file', () => ({ status: 200, buffer: () => jpeg })],
    [image, () => ({ status: 403 })],
    [image, () => ({ status: 200, buffer: () => Buffer.from('<html>Sign in</html>') })],
    [image, () => ({ status: 206, buffer: () => jpeg })],
    [image, () => ({ status: 200, buffer: () => mp4 })],
    [image, () => { throw Error('private-url'); }],
  ]) {
    const { result, calls } = await run('image', [url], download);
    assert.equal(result.state, 'failed');
    assert.equal(result.body.code, 'VIDS_MEDIA_UNAVAILABLE');
    assert.equal(calls.length, url === image ? 2 : 1);
    assert.ok(!JSON.stringify(result).includes('private-url'));
    assert.ok(!calls.some(c => c.init.method === 'POST'));
  }
});

test('图片和视频超过上限时不跨进程传大文件', async () => {
  for (const [kind, url, max] of [['image', image, 32], ['video', video, 47]]) {
    const { result } = await run(kind, [url], () => ({ status: 200, buffer: () => ({ length: max * 1024 * 1024 + 1 }) }));
    assert.equal(result.state, 'failed');
    assert.equal(result.body.code, 'VIDS_MEDIA_TOO_LARGE');
  }
});

test('批量图片去重，任一取回失败时不误报全部成功', async () => {
  const second = image.replace('/test=', '/second=');
  const urls = [image, image, second];
  const ok = await run('image', urls, () => ({ status: 200, buffer: () => jpeg }));
  assert.equal(ok.result.body.images.length, 2);
  assert.equal(ok.calls.length, 3);
  const partial = await run('image', urls, url => ({ status: url === image ? 200 : 403, buffer: () => jpeg }));
  assert.equal(partial.result.state, 'failed');
  assert.ok(!JSON.stringify(partial.result).includes(second));
});
