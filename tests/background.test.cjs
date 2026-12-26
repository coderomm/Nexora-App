const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../background.js'), 'utf8');

const KEY_A = 'AIza' + 'a'.repeat(35);
const KEY_B = 'new-format.' + 'b'.repeat(35);
const ok = text => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));

function load(stored, fetch) {
  let listener;
  const store = { ...stored };
  const chrome = {
    runtime: { onMessage: { addListener: fn => { listener = fn; } } },
    storage: { local: { get: async d => ({ ...d, ...store }), set: async v => Object.assign(store, v) } }
  };
  vm.runInNewContext(src, { chrome, fetch, URL, btoa, Uint8Array, console });
  return { store, send: message => new Promise(resolve => listener(message, {}, resolve)) };
}
const post = { text: 'hello world', author: 'A @a', images: [] };

test('sends the post to Gemini with the key in a header, never the URL', async () => {
  const calls = [];
  const { send } = load({ apiKeys: [KEY_A] }, async (url, init) => { calls.push({ url, init }); return ok(' nice '); });
  const result = await send({ action: 'generateDraft', kind: 'reply', post });
  assert.equal(result.draft, 'nice');
  assert.ok(!calls[0].url.includes(KEY_A));
  assert.equal(calls[0].init.headers['x-goog-api-key'], KEY_A);
  assert.match(calls[0].init.body, /hello world/);
});

test('missing key gives a clear error', async () => {
  const { send } = load({}, () => assert.fail('no request expected'));
  assert.match((await send({ action: 'generateDraft', kind: 'reply', post })).error, /Add a Gemini API key/);
});

test('rate limits move to the next key and remember it', async () => {
  const { send, store } = load({ apiKeys: [KEY_A, KEY_B] }, async (url, init) =>
    init.headers['x-goog-api-key'] === KEY_A ? new Response('{}', { status: 429 }) : ok('ok'));
  assert.equal((await send({ action: 'generateDraft', kind: 'reply', post })).draft, 'ok');
  assert.equal(store.activeApiKeyIndex, 1);
});

test('other errors do not try more keys', async () => {
  let calls = 0;
  const { send } = load({ apiKeys: [KEY_A, KEY_B] }, async () => { calls++; return new Response('{}', { status: 400 }); });
  assert.equal((await send({ action: 'generateDraft', kind: 'reply', post })).success, false);
  assert.equal(calls, 1);
});

test('images load only from X media, and a failure still drafts from text', async () => {
  const urls = [];
  const { send } = load({ apiKeys: [KEY_A] }, async url => {
    urls.push(url);
    if (url.startsWith('https://pbs.twimg.com')) return new Response('x', { status: 404 });
    return ok('ok');
  });
  const images = ['https://evil.example/a.jpg', 'https://pbs.twimg.com/media/a.jpg'];
  assert.equal((await send({ action: 'generateDraft', kind: 'quote', post: { ...post, images } })).draft, 'ok');
  assert.ok(!urls.some(url => url.includes('evil')));
});
