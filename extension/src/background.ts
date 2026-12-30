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
