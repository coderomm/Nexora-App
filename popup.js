const $ = id => document.getElementById(id);
const state = { apiKeys: [], activeApiKeyIndex: 0 };

function showStatus(message, type = 'info') {
  $('status').textContent = message;
  $('status').className = type;
}

// Google issues more than one key format, so only reject obvious mistakes here.
const isValidApiKey = key => typeof key === 'string' && /^\S{20,}$/.test(key);
const maskApiKey = key => `${key.slice(0, 4)}…${key.slice(-4)}`;

function render() {
  const select = $('activeKeySelect');
  const count = state.apiKeys.length;
  if (!state.apiKeys[state.activeApiKeyIndex]) state.activeApiKeyIndex = 0;
  select.replaceChildren(...(count
    ? state.apiKeys.map((key, i) => new Option(`Key ${i + 1} (${maskApiKey(key)})`, String(i)))
    : [new Option('No keys saved', '')]));
  if (count) select.value = String(state.activeApiKeyIndex);
  select.disabled = $('removeKeyBtn').disabled = $('testApiBtn').disabled = !count;
  $('keyCount').textContent = count ? `${count} key${count === 1 ? '' : 's'} saved` : 'No keys saved';
}

async function save(values, message) {
  try {
    await chrome.storage.local.set(values);
    showStatus(message, 'success');
  } catch (error) {
    showStatus(`Could not save: ${error.message}`, 'error');
  }
  render();
}

const saveKeys = message => save({ apiKeys: state.apiKeys, activeApiKeyIndex: state.activeApiKeyIndex }, message);

async function addKey() {
  const key = $('apiKey').value.trim();
  if (!isValidApiKey(key)) return showStatus('That does not look like a Gemini API key.', 'error');
  if (!state.apiKeys.includes(key)) state.apiKeys.push(key);
  state.activeApiKeyIndex = state.apiKeys.indexOf(key);
  $('apiKey').value = '';
  await saveKeys('API key saved and selected.');
}

async function removeKey() {
  state.apiKeys.splice(state.activeApiKeyIndex, 1);
  state.activeApiKeyIndex = 0;
  await saveKeys('API key removed.');
}

async function testKey() {
  $('testApiBtn').disabled = true;
  showStatus('Testing connection…');
  try {
    const result = await chrome.runtime.sendMessage({
      action: 'testApiKey', apiKey: state.apiKeys[state.activeApiKeyIndex]
    });
    if (!result?.success) throw new Error(result?.error || 'Test failed.');
    showStatus('Connected to Gemini.', 'success');
  } catch (error) {
    showStatus(error.message, 'error');
  } finally {
    $('testApiBtn').disabled = false;
  }
}

function toggleKey() {
  const show = $('apiKey').type === 'password';
  $('apiKey').type = show ? 'text' : 'password';
  $('toggleKey').title = show ? 'Hide API key' : 'Show API key';
  $('toggleKey').setAttribute('aria-label', $('toggleKey').title);
}

async function init() {
  const stored = await chrome.storage.local.get({ apiKeys: [], activeApiKeyIndex: 0, mode: 'normal' });
  state.apiKeys = stored.apiKeys.filter(isValidApiKey);
  state.activeApiKeyIndex = stored.activeApiKeyIndex;
  $('mode').value = stored.mode === 'banger' ? 'banger' : 'normal';
  render();

  $('addKeyBtn').onclick = addKey;
  $('apiKey').onkeydown = event => { if (event.key === 'Enter') addKey(); };
  $('removeKeyBtn').onclick = removeKey;
  $('toggleKey').onclick = toggleKey;
  $('testApiBtn').onclick = testKey;
  $('mode').onchange = () => save({ mode: $('mode').value }, 'Tone saved.');
  $('activeKeySelect').onchange = () => {
    state.activeApiKeyIndex = Number($('activeKeySelect').value);
    saveKeys('Active key switched.');
  };
  // Failover in the background worker can change the active key.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.activeApiKeyIndex) return;
    state.activeApiKeyIndex = changes.activeApiKeyIndex.newValue ?? 0;
    render();
  });
}

init().catch(error => showStatus(`Could not load settings: ${error.message}`, 'error'));
