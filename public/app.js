// Front-end for the URL shortener.
// All server data is written with textContent / DOM APIs, never innerHTML,
// so a malicious URL or alias cannot inject HTML or scripts.

const form = document.getElementById('shorten-form');
const urlInput = document.getElementById('url-input');
const aliasInput = document.getElementById('alias-input');
const submitButton = document.getElementById('submit-button');
const formError = document.getElementById('form-error');
const result = document.getElementById('result');
const resultLink = document.getElementById('result-link');
const copyButton = document.getElementById('copy-button');
const linksBody = document.getElementById('links-body');
const emptyState = document.getElementById('empty-state');
const listError = document.getElementById('list-error');
const refreshButton = document.getElementById('refresh-button');

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Calls the API and throws an Error with the server's message on failure. */
async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.error?.message ?? `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data;
}

function showMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function makeLink(href, text) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function renderRow(link) {
  const tr = document.createElement('tr');

  const shortCell = document.createElement('td');
  shortCell.append(makeLink(link.shortUrl, link.code));

  const urlCell = document.createElement('td');
  urlCell.className = 'destination';
  const target = makeLink(link.url, link.url);
  target.title = link.url;
  urlCell.append(target);

  const clicksCell = document.createElement('td');
  clicksCell.className = 'num';
  clicksCell.textContent = String(link.clicks);

  const dateCell = document.createElement('td');
  dateCell.className = 'date';
  dateCell.textContent = dateFormat.format(new Date(link.createdAt));

  const actionCell = document.createElement('td');
  actionCell.className = 'actions';
  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'button small danger';
  deleteButton.textContent = 'Delete';
  deleteButton.setAttribute('aria-label', `Delete ${link.code}`);
  deleteButton.addEventListener('click', () => deleteLink(link.code, deleteButton));
  actionCell.append(deleteButton);

  tr.append(shortCell, urlCell, clicksCell, dateCell, actionCell);
  return tr;
}

async function loadLinks() {
  try {
    const data = await api('/api/links?page=1&limit=20');
    linksBody.replaceChildren(...data.items.map(renderRow));
    emptyState.hidden = data.items.length > 0;
    showMessage(listError, '');
  } catch (err) {
    showMessage(listError, `Could not load links: ${err.message}`);
  }
}

async function deleteLink(code, button) {
  if (!window.confirm(`Delete the short link "${code}"?`)) return;
  button.disabled = true;
  try {
    await api(`/api/links/${encodeURIComponent(code)}`, { method: 'DELETE' });
    if (resultLink.textContent.endsWith(`/${code}`)) result.hidden = true;
    await loadLinks();
  } catch (err) {
    showMessage(listError, `Could not delete "${code}": ${err.message}`);
    button.disabled = false;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage(formError, '');

  const url = urlInput.value.trim();
  const alias = aliasInput.value.trim();
  if (!url) {
    showMessage(formError, 'Please enter a URL to shorten.');
    urlInput.focus();
    return;
  }

  submitButton.disabled = true;
  try {
    const link = await api('/api/links', {
      method: 'POST',
      body: JSON.stringify(alias ? { url, alias } : { url }),
    });
    resultLink.href = link.shortUrl;
    resultLink.textContent = link.shortUrl;
    copyButton.textContent = 'Copy';
    result.hidden = false;
    form.reset();
    await loadLinks();
  } catch (err) {
    showMessage(formError, err.message);
  } finally {
    submitButton.disabled = false;
  }
});

copyButton.addEventListener('click', async () => {
  const text = resultLink.textContent;
  try {
    await navigator.clipboard.writeText(text);
    copyButton.textContent = 'Copied!';
  } catch {
    // Clipboard API unavailable (e.g. plain http on a non-localhost host):
    // select the text so the user can press Ctrl+C.
    const range = document.createRange();
    range.selectNodeContents(resultLink);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyButton.textContent = 'Press Ctrl+C';
  }
  setTimeout(() => {
    copyButton.textContent = 'Copy';
  }, 2000);
});

refreshButton.addEventListener('click', loadLinks);

loadLinks();
