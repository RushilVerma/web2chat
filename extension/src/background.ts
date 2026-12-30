const SERVER = 'http://127.0.0.1:8787';

// Runs only on the tab where the toolbar button was clicked.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['dist/content.js'] });
    await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch {
    // Browser pages and the extension store do not allow extensions.
    await chrome.action.setBadgeText({ tabId: tab.id, text: 'n/a' });
    await chrome.action.setTitle({ tabId: tab.id, title: 'web2chat cannot run on this page' });
  }
});

/** Passes chat requests to the local server. Only two fixed addresses can be reached this way. */
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  const path = message?.web2chat;
  if (path !== '/health' && path !== '/chat') return false;
  fetch(SERVER + path, { method: 'POST', body: JSON.stringify(message.body), signal: AbortSignal.timeout(path === '/chat' ? 120_000 : 4000) })
    .then(async (res) => {
      const data = await res.json();
      reply(res.ok ? { ok: true, data } : { ok: false, error: data.error });
    })
    .catch((e) => reply({ ok: false, error: e.name === 'TimeoutError' ? 'The model took too long.' : 'The chat server is not running.' }));
  return true;
});
