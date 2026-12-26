(() => {
  const TWEET_SELECTOR = ':is(article, [role="article"], [data-testid="tweet"], [data-testid="cellInnerDiv"])';
  const PEER_ACTION_SELECTOR = '[data-testid="like"], [data-testid="unlike"], [data-testid="retweet"], button[aria-label$=". Like"], button[aria-label$=". Liked"], button[aria-label$=". Repost"]';
  const REPLY_BUTTON_SELECTOR = '[data-testid="reply"], button[aria-label$=". Reply"], [role="button"][aria-label$=". Reply"]';
  // Only the real Draft.js editable. Do NOT match _label / RichTextInputContainer.
  const COMPOSER_EDITABLE_SELECTOR = '[data-testid^="tweetTextarea"][contenteditable="true"]';
  // X serves two page layouts: one marked with data-testid, a newer one with id suffixes and lang.
  const POST_TEXT_SELECTOR = '[data-testid="tweetText"], [dir="auto"][lang]';
  const AUTHOR_SELECTOR = '[data-testid="User-Name"], [id$="-author"]';
  const EDITOR_SELECTOR = 'textarea, [contenteditable="true"], [contenteditable="plaintext-only"]';
  const DIALOG_SELECTOR = '[role="dialog"], [aria-modal="true"]';
  const REPLY_LABEL = '[aria-label="Post your reply"], [placeholder="Post your reply"]';
  const ENGAGE_BUTTON_CLASS = 'nexora-engage-btn';
  const ENGAGE_BUTTON_WRAPPER_CLASS = 'nexora-engage-btn-wrapper';
  const actionPaths = {
    reply: 'M12 2.8c-5.8 0-10 3.5-10 8.4 0 3.8 2.7 6.8 7 7.8v3l3.8-2.4c5.6-.3 9.2-3.7 9.2-8.4 0-4.9-4.2-8.4-10-8.4Z',
    quote: 'M5 19C5 9 12 3 22 2c-.4 4.1-1.5 7.2-3.4 9.6L14 13h3c-2.8 3.2-6.5 5.2-12 6ZM2 22 15 9'
  };
  const LOG_PREFIX = '[Nexora][content]';

  const URL_CHECK_INTERVAL_MS = 1200;
  const SUCCESS_RESET_MS = 1800;
  const ERROR_RESET_MS = 4000;
  const MAX_POST_CHARS = 4000;
  const MAX_IMAGES = 4;

  let mutationObserver = null;
  let urlCheckTimer = null;
  let injectQueued = false;
  let lastKnownUrl = window.location.href;
  let generating = false;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function queueInjection() {
    if (!contextActive()) return cleanup();
    if (injectQueued) return;
    injectQueued = true;

    window.requestAnimationFrame(() => {
      injectQueued = false;
      injectButtons(document);
    });
  }

  function renderActionIcon(button, kind) {
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns, 'svg');
    icon.setAttribute('viewBox', '0 0 40 24');
    icon.setAttribute('aria-hidden', 'true');
    const star = document.createElementNS(ns, 'path');
    star.setAttribute('d', 'M7 5Q8 11 14 12Q8 13 7 19Q6 13 0 12Q6 11 7 5Z');
    star.setAttribute('fill', 'currentColor');
    const glyph = document.createElementNS(ns, 'path');
    glyph.setAttribute('transform', 'translate(16 0)');
    glyph.setAttribute('d', actionPaths[kind]);
    glyph.setAttribute('stroke', 'currentColor');
    glyph.setAttribute('stroke-width', '1.9');
    glyph.setAttribute('stroke-linejoin', 'round');
    glyph.setAttribute('stroke-linecap', 'round');
    glyph.setAttribute('fill', 'none');
    icon.append(star, glyph);
    button.replaceChildren(icon);
    button.title = 'Generate an AI ' + kind + ' for this post';
    button.setAttribute('aria-label', kind === 'reply' ? 'AI Reply' : 'AI Quote');
  }

  function setButtonState(button, state, message) {
    button.dataset.state = state;
    button.disabled = state === 'loading';
    if (state === 'idle') return renderActionIcon(button, 'reply');
    button.removeAttribute('aria-label');
    button.textContent = message;
  }

  // Read only the post the user clicked. Nothing else on the page is collected.
  function readPost(tweetElement) {
    const blocks = Array.from(tweetElement.querySelectorAll(POST_TEXT_SELECTOR))
      .filter((el, i, all) => !all.some((other) => other !== el && other.contains(el)));
    // A quoted post is an article nested inside the one that was clicked.
    const isQuoted = (el) => el.closest('article') !== (tweetElement.closest('article') || tweetElement.querySelector('article'));
    const join = (els) => els.map((el) => el.innerText.trim()).filter(Boolean).join('\n');
    const quoted = join(blocks.filter(isQuoted));
    const text = [join(blocks.filter((el) => !isQuoted(el))), quoted && `Quoted post:\n${quoted}`]
      .filter(Boolean).join('\n\n').slice(0, MAX_POST_CHARS);
    const author = (tweetElement.querySelector(AUTHOR_SELECTOR)?.innerText || '')
      .replace(/\s+/g, ' ').trim().slice(0, 120);
    const images = Array.from(tweetElement.querySelectorAll('img[src^="https://pbs.twimg.com/"]'))
      .map((img) => img.src)
      .filter((url) => !/\/(profile_images|profile_banners|emoji)\//.test(url));
    const post = { text, author, images: [...new Set(images)].slice(0, MAX_IMAGES) };
    if (!post.text && !post.images.length) throw new Error('Could not read this post.');
    return post;
  }

  async function requestDraft(tweetElement, kind) {
    const result = await sendRuntimeMessage({ action: 'generateDraft', post: readPost(tweetElement), kind });
    if (!result?.success || !result.draft?.trim()) throw new Error(result?.error || 'Empty draft.');
    return result.draft.trim();
  }

  function findActionBar(tweetElement) {
    const reply = tweetElement.querySelector(REPLY_BUTTON_SELECTOR);
    if (!reply || reply.closest(TWEET_SELECTOR) !== tweetElement) return null;
    // Find the smallest row shared by Reply and another post action.
    for (let row = reply.parentElement; row && row !== tweetElement; row = row.parentElement) {
      if (row.matches('[role="group"]') || row.querySelector(PEER_ACTION_SELECTOR)) return row;
    }
    return null;
  }

  function contextActive() {
    try {
      return Boolean(globalThis.chrome?.runtime?.id);
    } catch {
      return false;
    }
  }

  async function withContext(operation) {
    if (!contextActive()) throw new Error('Nexora was reloaded. Refresh X.');
    return operation();
  }

  const sendRuntimeMessage = payload => withContext(() => chrome.runtime.sendMessage(payload));

  function isReplyPage() {
    return location.pathname === '/compose/post' &&
      /^\d+$/.test(new URLSearchParams(location.search).get('in_reply_to'));
  }

  function getEditableComposerElement(composerRoot) {
    if (!composerRoot) return null;
    if (composerRoot.matches('textarea, [contenteditable="true"], [contenteditable="plaintext-only"]')) return composerRoot;
    return composerRoot.querySelector('[contenteditable="true"]');
  }

  // Draft.js still needs the legacy editing command API.
  // Resolve dynamically to avoid deprecated document.execCommand typings.
  const legacyExecCommand = Reflect.get(Document.prototype, 'execCommand');

  function runLegacyEditCommand(commandId, value) {
    if (typeof legacyExecCommand !== 'function') return false;
    return Reflect.apply(
      legacyExecCommand,
      document,
      value === undefined || value === null ? [commandId, false] : [commandId, false, value]
    );
  }

  function composerContainsText(composer, text) {
    if (!composer || !text) return false;
    const needle = text.slice(0, Math.min(24, text.length));
    return (composer.value ?? composer.textContent ?? '').includes(needle);
  }

  function isHomeTimelineComposer(el) {
    if (!el) return true;
    if ((isReplyPage() || /^\/[^/]+\/status\/\d+\/?$/.test(location.pathname)) && el.matches('[aria-label="Post your reply"], [placeholder="Post your reply"]')) return false;
    if (el.closest('[role="dialog"]')) return false;
    const labelRoot =
      el.closest('[data-testid$="_label"]') ||
      el.parentElement?.querySelector?.('[data-testid$="_label"]');
    const label = (labelRoot?.textContent || '').toLowerCase();
    if (label.includes("what's happening") || label.includes('what’s happening')) return true;
    if (label.includes('post your reply')) return false;
    return !el.closest(TWEET_SELECTOR);
  }

  function listHomeComposerEditables() {
    return Array.from(document.querySelectorAll(COMPOSER_EDITABLE_SELECTOR)).filter((el) =>
      isHomeTimelineComposer(el)
    );
  }

  function withOtherComposersLocked(targetComposer, fn) {
    const locked = [];
    for (const el of document.querySelectorAll(COMPOSER_EDITABLE_SELECTOR)) {
      if (el === targetComposer) continue;
      locked.push({ el, prev: el.getAttribute('contenteditable') });
      el.setAttribute('contenteditable', 'false');
    }

    try {
      return fn();
    } finally {
      for (const { el, prev } of locked) {
        if (prev === null) el.removeAttribute('contenteditable');
        else el.setAttribute('contenteditable', prev);
      }
    }
  }

  function placeCaretInComposer(composer) {
    try {
      composer.focus({ preventScroll: true });
    } catch (_) {
      try {
        composer.focus();
      } catch (_) {
        // Background tabs may ignore focus; selection + locked peers still help.
      }
    }

    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(composer);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function tryPasteIntoComposer(composer, text) {
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      return composer.dispatchEvent(
        new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        })
      );
    } catch (_) {
      return false;
    }
  }

  function clearComposerText(composer) {
    if (!composer) return;
    try {
      placeCaretInComposer(composer);
      runLegacyEditCommand('delete');
    } catch (_) {
      // best effort
    }
  }

  function insertTextIntoComposer(composerRoot, text) {
    const composer = getEditableComposerElement(composerRoot);
    if (!composer) {
      throw new Error('Reply composer is not editable yet.');
    }

    if ((composer.value ?? composer.textContent ?? '').trim()) throw new Error('Reply already contains a draft.');
    if (composer instanceof HTMLTextAreaElement) {
      composer.focus();
      composer.select();
      if (!runLegacyEditCommand('insertText', text) && !composer.value) {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(composer, text);
        composer.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }

    // Background tabs often keep focus on Home "What's happening?".
    // Lock every other composer so insertText/paste can only hit the reply modal.
    withOtherComposersLocked(composer, () => {
      placeCaretInComposer(composer);
      runLegacyEditCommand('delete');
      runLegacyEditCommand('insertText', text);

      if (!composerContainsText(composer, text)) {
        placeCaretInComposer(composer);
        runLegacyEditCommand('delete');
        tryPasteIntoComposer(composer, text);
      }

      if (!composerContainsText(composer, text)) {
        placeCaretInComposer(composer);
        composer.dispatchEvent(
          new InputEvent('beforeinput', {
            inputType: 'insertText',
            data: text,
            bubbles: true,
            cancelable: true
          })
        );
        if (!composerContainsText(composer, text)) {
          runLegacyEditCommand('insertText', text);
        }
      }
    });

    // If anything still leaked into Home compose, clear it and retry once on the modal.
    for (const home of listHomeComposerEditables()) {
      if (!composerContainsText(home, text)) continue;
      console.warn(`${LOG_PREFIX} Reply text leaked into home compose — clearing and retrying modal insert.`);
      clearComposerText(home);
      withOtherComposersLocked(composer, () => {
        placeCaretInComposer(composer);
        runLegacyEditCommand('delete');
        runLegacyEditCommand('insertText', text);
        if (!composerContainsText(composer, text)) {
          tryPasteIntoComposer(composer, text);
        }
      });
    }
  }

  function findReplyComposerRoot(existing) {
    const editors = Array.from(document.querySelectorAll(EDITOR_SELECTOR)).filter(editor =>
      editor.getClientRects().length && !editor.closest('[inert], [aria-hidden="true"]') &&
      (editor.matches(REPLY_LABEL) || editor.matches(COMPOSER_EDITABLE_SELECTOR))
    );
    const modal = editors.filter(editor => editor.closest(DIALOG_SELECTOR));
    if (modal.length) return modal.length === 1 ? modal[0] : null;

    // A post detail page keeps its inline editor mounted behind the reply sheet.
    if (isReplyPage()) {
      const opened = editors.filter(editor => !existing.has(editor) && editor.matches(REPLY_LABEL));
      return opened.length === 1 ? opened[0] : null;
    }
    const focused = document.activeElement;
    return editors.includes(focused) && focused.matches(REPLY_LABEL) &&
      /^\/[^/]+\/status\/\d+\/?$/.test(location.pathname) ? focused : null;
  }

  async function waitForReplyComposer(existing, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const editor = findReplyComposerRoot(existing);
      await sleep(200);
      if (editor && findReplyComposerRoot(existing) === editor) return editor;
    }
    return null;
  }

  async function openReplyComposerAndInsert(tweetElement, generatedReply) {
    const replyButton = tweetElement.querySelector(REPLY_BUTTON_SELECTOR);

    if (!replyButton || replyButton.matches(':disabled, [aria-disabled="true"]')) {
      throw new Error('Could not find Twitter reply button.');
    }

    console.info(`${LOG_PREFIX} Opening reply composer.`);
    const existing = new Set(document.querySelectorAll(EDITOR_SELECTOR));
    replyButton.click();
    await sleep(500);

    const composerRoot = await waitForReplyComposer(existing);
    if (!composerRoot) {
      throw new Error('Reply input did not appear in time.');
    }

    insertTextIntoComposer(composerRoot, generatedReply);
    await sleep(250);

    // Final safety: never leave the draft sitting in Home compose.
    for (const home of listHomeComposerEditables()) {
      if (composerContainsText(home, generatedReply)) {
        clearComposerText(home);
      }
    }

    if (!composerRoot.isConnected || !composerContainsText(composerRoot, generatedReply)) {
      throw new Error('X did not retain the generated reply.');
    }
    console.info(`${LOG_PREFIX} Reply text inserted into composer.`, {
      replyLength: generatedReply.length,
      inDialog: Boolean(composerRoot.closest('[role="dialog"]'))
    });
  }

  async function handleGenerateReply(tweetElement, button) {
    if (button.disabled || generating) return;
    const id = postId(tweetElement);
    generating = true;
    try {
      // Start reading before the button label changes, so it never ends up in the prompt.
      const pending = requestDraft(tweetElement, 'reply');
      setButtonState(button, 'loading', 'Drafting…');
      const draft = await pending;
      // X recycles timeline nodes, so make sure this is still the same post.
      if (!tweetElement.isConnected || postId(tweetElement) !== id) throw new Error('Post changed. Try again.');
      await openReplyComposerAndInsert(tweetElement, draft);
      setButtonState(button, 'success', 'Review & post');
      window.setTimeout(() => setButtonState(button, 'idle'), SUCCESS_RESET_MS);
    } catch (error) {
      if (!contextActive()) {
        cleanup();
        setButtonState(button, 'error', 'Refresh X');
        return;
      }
      console.error(`${LOG_PREFIX} Reply draft failed.`, error);
      setButtonState(button, 'error', 'Retry');
      button.title = error.message;
      window.setTimeout(() => setButtonState(button, 'idle'), ERROR_RESET_MS);
    } finally {
      generating = false;
    }
  }

  function createEngageButton(tweetElement) {
    const wrapper = document.createElement('div');
    wrapper.className = ENGAGE_BUTTON_WRAPPER_CLASS;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = ENGAGE_BUTTON_CLASS;
    renderActionIcon(button, 'reply');

    button.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      await handleGenerateReply(tweetElement, button);
    });

    wrapper.appendChild(button);
    const quote = document.createElement('button');
    quote.type = 'button';
    quote.className = 'nexora-quote';
    renderActionIcon(quote, 'quote');
    quote.addEventListener('click', async event => {
      event.preventDefault();
      event.stopPropagation();
      if (generating) return;
      const id = postId(tweetElement);
      if (!id) return;
      generating = quote.disabled = true;
      try {
        const pending = requestDraft(tweetElement, 'quote');
        quote.removeAttribute('aria-label');
        quote.textContent = 'Drafting…';
        const text = await pending;
        if (!tweetElement.isConnected || postId(tweetElement) !== id) throw Error('Post changed.');
        const url = new URL('https://x.com/intent/tweet');
        url.searchParams.set('text', text + ' https://x.com/i/status/' + id);
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'nexora-quote';
        link.textContent = 'Review quote ↗';
        link.title = text;
        link.onclick = e => {
          e.stopPropagation();
          if (postId(tweetElement) !== id) e.preventDefault();
          setTimeout(() => link.replaceWith(quote), 0);
        };
        quote.replaceWith(link);
      } catch (error) {
        quote.title = error.message;
        quote.textContent = 'Retry quote';
      } finally {
        generating = quote.disabled = false;
        if (quote.textContent === 'Drafting…') renderActionIcon(quote, 'quote');
      }
    });
    wrapper.appendChild(quote);
    return wrapper;
  }

  function injectButtons(rootNode = document) {
    const tweets = rootNode.querySelectorAll(TWEET_SELECTOR);

    for (const tweetElement of tweets) {
      if (isPromotedTweet(tweetElement) || tweetElement.querySelector(REPLY_BUTTON_SELECTOR)?.matches(':disabled, [aria-disabled="true"]')) {
        // Don't inject buttons on ads; strip any leftover buttons.
        const actionBar = findActionBar(tweetElement);
        if (actionBar) {
          actionBar
            .querySelectorAll(
              `.${ENGAGE_BUTTON_WRAPPER_CLASS}`
            )
            .forEach((el) => el.remove());
        }
        continue;
      }

      const actionBar = findActionBar(tweetElement);
      if (!actionBar) continue;

      if (actionBar.querySelector(`.${ENGAGE_BUTTON_CLASS}`)) continue;

      const engageButton = createEngageButton(tweetElement);
      actionBar.appendChild(engageButton);
    }
  }

  function isPromotedTweet(tweetElement) {
    if (!tweetElement) return false;

    // X wraps / marks ads with placementTracking.
    if (
      tweetElement.closest('[data-testid="placementTracking"]') ||
      tweetElement.querySelector('[data-testid="placementTracking"]')
    ) {
      return true;
    }

    if (tweetElement.querySelector('a[href*="ads.x.com/"], [aria-label="Ad"], [aria-label="Promoted"]')) return true;
    const cell = tweetElement.closest('[data-testid="cellInnerDiv"]') || tweetElement;
    const labels = cell.querySelectorAll('span, a, [data-testid="socialContext"]');
    for (const el of labels) {
      const text = (el.textContent || '').trim().toLowerCase();
      if (text === 'ad' || text === 'promoted' || text === 'promoted by') {
        return true;
      }
    }

    return false;
  }

  function postId(tweet) {
    const link = tweet.querySelector('a[id$="-time"][href*="/status/"]') ||
      tweet.querySelector('a[href*="/status/"] time')?.closest('a') ||
      tweet.querySelector('a[href*="/status/"]');
    return link?.pathname.match(/^\/[^/]+\/status\/(\d+)/)?.[1];
  }

  function startObservers() {
    mutationObserver = new MutationObserver(queueInjection);
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    urlCheckTimer = window.setInterval(() => {
      if (!contextActive()) return cleanup();
      if (window.location.href === lastKnownUrl) return;
      lastKnownUrl = window.location.href;
      queueInjection();
    }, URL_CHECK_INTERVAL_MS);
  }

  function cleanup() {
    if (mutationObserver) mutationObserver.disconnect();
    if (urlCheckTimer) window.clearInterval(urlCheckTimer);
  }

  function init() {
    if (!contextActive()) return;
    queueInjection();
    startObservers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.addEventListener('pagehide', cleanup);
  window.addEventListener('pageshow', event => {
    if (event.persisted) init();
  });
})();
