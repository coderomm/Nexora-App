const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../content.js'), 'utf8');

for (const scenario of ['idle', 'invalidated', 'restored page']) {
  test(scenario, async () => {
    const events = {}, writes = [], errors = [], timers = [];
    const chrome = {
      runtime: { id: 'test', onMessage: { addListener() {} } },
      storage: {
        sync: {
          async get(defaults) {
            return defaults;
          },
          async set(value) { writes.push(value); }
        },
        onChanged: { addListener() {} }
      }
    };
    vm.runInNewContext(src, {
      chrome, Document: class {}, document: { readyState: 'complete', addEventListener() {} },
      window: {
        location: { href: 'test' }, requestAnimationFrame() {},
        setInterval(fn) { timers.push(fn); }, clearInterval() {},
        addEventListener(name, fn) { events[name] = fn; }
      },
      MutationObserver: class { observe() {} disconnect() {} },
      console: { info() {}, error(...e) { errors.push(e); } }
    });
    await new Promise(setImmediate);
    if (scenario === 'invalidated') chrome.runtime = undefined;
    timers[0]();
    events.pagehide();
    if (scenario === 'restored page') {
      events.pageshow({ persisted: true });
      assert.equal(timers.length, 2);
    }
    await new Promise(setImmediate);
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
  });
}

test('reply sheet takes priority over an existing inline editor', () => {
  const inline = {}, sheet = {}, extra = {};
  const editors = [inline];
  for (const editor of [inline, sheet, extra]) {
    editor.getClientRects = () => [1];
    editor.closest = () => null;
    editor.matches = () => true;
  }
  const context = {
    Document: class {}, document: { readyState: 'loading', addEventListener() {}, querySelectorAll: () => editors },
    window: { location: { href: 'test' }, addEventListener() {} },
    location: { pathname: '/compose/post', search: '?in_reply_to=123' },
    URLSearchParams
  };
  vm.runInNewContext(src.replace('  function init() {', '  globalThis.findEditor = findReplyComposerRoot; function init() {'), context);
  const existing = new Set([inline]);
  assert.equal(context.findEditor(existing), null);
  editors.push(sheet);
  assert.equal(context.findEditor(existing), sheet);
  editors.push(extra);
  assert.equal(context.findEditor(existing), null);
  sheet.closest = selector => selector.includes('dialog') ? {} : null;
  assert.equal(context.findEditor(existing), sheet);
});

test('nothing in the content script can publish or automate', () => {
  const clicks = src.match(/[\w.()]+\.click\(\)/g);
  assert.deepEqual(clicks, ['replyButton.click()']);
  assert.doesNotMatch(src, /tweetButton|retweetConfirm|submit/i);
});

test('reads the post, its author and a quoted post in both X layouts', () => {
  for (const [textKey, authorKey] of [['tweetText', 'User-Name'], ['[lang]', '-author']]) {
    const tweet = {}, quoted = {};
    const block = (innerText, article) => ({ innerText, contains: () => false, closest: () => article });
    tweet.closest = () => tweet;
    tweet.querySelectorAll = s => s.startsWith('img')
      ? [{ src: 'https://pbs.twimg.com/profile_images/1.jpg' }, { src: 'https://pbs.twimg.com/media/2.jpg' }]
      : s.includes(textKey) ? [block('Main post', tweet), block('Inner post', quoted)] : [];
    tweet.querySelector = s => (s.includes(authorKey) ? { innerText: 'Alex\n@alex' } : null);
    const context = {
      Document: class {}, document: { readyState: 'loading', addEventListener() {} },
      window: { location: { href: 'test' }, addEventListener() {} }
    };
    vm.runInNewContext(src.replace('  function init() {', '  globalThis.readPost = readPost; function init() {'), context);
    assert.deepEqual(JSON.parse(JSON.stringify(context.readPost(tweet))), {
      text: 'Main post\n\nQuoted post:\nInner post', author: 'Alex @alex', images: ['https://pbs.twimg.com/media/2.jpg']
    });
  }
});

test('recognizes ads labelled with a link', () => {
  const context = {
    Document: class {}, document: { readyState: 'loading', addEventListener() {} },
    window: { location: { href: 'test' }, addEventListener() {} }
  };
  vm.runInNewContext(src.replace('  function init() {', '  globalThis.isAd = isPromotedTweet; function init() {'), context);
  const post = label => ({ closest: () => null, querySelector: () => null,
    querySelectorAll: s => (s.split(', ').includes('a') ? [{ textContent: label }] : []) });
  assert.equal(context.isAd(post('Ad')), true);
  assert.equal(context.isAd(post('Dec 22')), false);
});
