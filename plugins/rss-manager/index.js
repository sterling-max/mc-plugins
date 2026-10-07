const ROOT = 'rss://';
const MAX_READ_IDS = 2000;
const MAX_BODY_BYTES = 1500 * 1024;

const provider = {
  id: 'rss-manager', name: 'RSS Manager', scheme: 'rss', type: 'filesystem', pluginUiVersion: 2,
  capabilities: { readonly: true, no_stream: true, preferredViewMode: 'normal', description: 'A focused RSS reader with durable reading state.' },
  customColumns: {
    rss_read: { label: 'Read', width: 84, type: 'string' },
    rss_published: { label: 'Published', width: 154, type: 'date' },
    rss_feed: { label: 'Feed', width: 150, type: 'string' },
    rss_category: { label: 'Category', width: 108, type: 'string' }
  },
  _cache: new Map(),

  getConfigSchema() { return [
    { id: 'itemsPerFeed', type: 'number', label: 'Articles per feed', description: 'Maximum latest items fetched from each source.', defaultValue: 30 },
    { id: 'cacheMinutes', type: 'number', label: 'Refresh cache minutes', defaultValue: 10 }
  ]; },
  _cfg(key, fallback) { const value = config && config[key]; return value === undefined || value === null || value === '' ? fallback : value; },
  _feeds() { return Array.isArray(config?.feeds) ? config.feeds.map(normalizeFeed).filter(Boolean) : []; },
  _readIds() { return new Set(Array.isArray(config?.readArticleIds) ? config.readArticleIds.map(String).slice(-MAX_READ_IDS) : []); },
  _parts(path) {
    const input = String(path || ROOT);
    if (!/^rss:/i.test(input)) throw new Error('[INVALID_PATH] Path must belong to RSS Manager.');
    const value = input.replace(/^rss:[/\\]*/i, '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    let parts;
    try { parts = value ? value.split('/').filter(Boolean).map(decodeURIComponent) : []; }
    catch (_) { throw new Error('[INVALID_PATH] Invalid RSS path encoding.'); }
    if (parts.some(part => part.split(/[/\\]/).some(segment => segment === '.' || segment === '..') || /[\x00-\x1f]/.test(part))) throw new Error('[INVALID_PATH] Unsafe RSS path.');
    return parts;
  },
  _path(...parts) { return ROOT + parts.map(part => encodeURIComponent(String(part))).join('/'); },
  _feed(id) { return this._feeds().find(feed => feed.id === String(id)); },

  async _fetchFeed(feed) {
    const ttl = Math.max(1, Number(this._cfg('cacheMinutes', 10))) * 60 * 1000;
    const cached = this._cache.get(feed.id);
    if (cached?.expiresAt > Date.now()) return cached.items;
    const response = await fetchText(feed.url, 'application/rss+xml, application/atom+xml, application/xml, text/xml', 512 * 1024);
    const items = parseFeed(response.body, feed).slice(0, Math.max(1, Math.min(100, Number(this._cfg('itemsPerFeed', 30)))));
    if (!items.length) throw new Error('[PARSE_ERROR] This source did not return readable RSS or Atom entries.');
    this._cache.set(feed.id, { expiresAt: Date.now() + ttl, items, thumbnailUrl: feedImageUrl(response.body, response.finalUrl) || feed.thumbnailUrl || faviconUrl(feed.url) });
    return items;
  },
  async _feedThumbnail(feed) {
    try { await this._fetchFeed(feed); } catch (_) { /* Listing must remain usable when one publisher is unavailable. */ }
    return this._cache.get(feed.id)?.thumbnailUrl || feed.thumbnailUrl || faviconUrl(feed.url);
  },
  async _articles(feeds) {
    const settled = await Promise.allSettled(feeds.map(feed => this._fetchFeed(feed)));
    const articles = settled.filter(result => result.status === 'fulfilled').flatMap(result => result.value);
    if (!articles.length && feeds.length) {
      const first = settled.find(result => result.status === 'rejected');
      throw first?.reason || new Error('[NETWORK_OFFLINE] No feeds could be loaded.');
    }
    return articles.sort((a, b) => safeDate(b.published).localeCompare(safeDate(a.published)));
  },
  async _findArticle(feedId, articleId) {
    const feed = this._feed(feedId);
    if (!feed) throw new Error('[NOT_FOUND] Feed no longer exists.');
    const article = (await this._fetchFeed(feed)).find(item => item.id === articleId);
    if (!article) throw new Error('[NOT_FOUND] Article is no longer in this feed.');
    return article;
  },
  async _readerText(article) {
    let body = '';
    if (article.url && /^https?:/i.test(article.url)) {
      try { const response = await fetchText(article.url, 'text/html,application/xhtml+xml', MAX_BODY_BYTES); body = extractArticleMarkdown(response.body, response.finalUrl); }
      catch (error) { API.log('RSS reader fallback', String(error?.message || error)); }
    }
    body = body || htmlToMarkdown(article.content || article.summary || 'The publisher did not include readable article content in this feed.', article.url);
    const leadImage = article.thumbnailUrl && !/!\[[^\]]*\]\(/.test(body) ? `![${escapeMarkdown(article.title)}](${article.thumbnailUrl})\n\n` : '';
    return `# ${escapeMarkdown(article.title)}\n\n${article.feedName} · ${safeDate(article.published)}\n\n${leadImage}${body}\n\n---\nOriginal: ${article.url || 'Unavailable'}`;
  },
  async _setRead(articleId, read) {
    const ids = Array.isArray(config?.readArticleIds) ? config.readArticleIds.map(String) : [];
    const next = ids.filter(id => id !== String(articleId));
    if (read) next.push(String(articleId));
    await API.appAPI.updateConfig({ readArticleIds: next.slice(-MAX_READ_IDS) });
  },
  async _saveFeed(values, feedId) {
    const detected = await detectFeedUrl(values?.url);
    const current = this._feeds();
    const duplicate = current.find(feed => feed.url === detected.url && feed.id !== feedId);
    if (duplicate) throw new Error('[DUPLICATE] This feed is already configured.');
    const previous = feedId ? current.find(item => item.id === feedId) : null;
    const feed = { id: feedId || `feed-${hash(detected.url)}`, name: cleanText(values?.name) || detected.name || new URL(detected.url).hostname, url: detected.url, category: cleanText(values?.category) || detected.category || suggestCategory(detected.url, detected.name), thumbnailUrl: detected.thumbnailUrl || previous?.thumbnailUrl || faviconUrl(detected.url) };
    await API.appAPI.updateConfig({ feeds: feedId ? current.map(item => item.id === feedId ? feed : item) : [...current, feed] });
  },

  async readDir(path) {
    const parts = this._parts(path);
    if (!parts.length) return [
      folder('Unread', this._path('unread'), { sortPriority: -30 }),
      folder('All Articles', this._path('all'), { sortPriority: -20 }),
      folder('Feeds', this._path('feeds'), { sortPriority: -10 }),
      folder('Categories', this._path('categories')),
      virtualFile('Getting started.md', this._path('README'), 'Open RSS Manager from Tools to add a source. You never need to edit JSON.')
    ];
    if (parts[0] === 'feeds' && parts.length === 1) return Promise.all(this._feeds().map(async feed => folder(feed.name, this._path('feeds', feed.id), { rss_feed: feed.name, rss_category: feed.category, thumbnailUrl: await this._feedThumbnail(feed) })));
    if (parts[0] === 'categories' && parts.length === 1) return Array.from(new Set(this._feeds().map(feed => feed.category))).sort().map(category => folder(category, this._path('categories', category)));
    let feeds = this._feeds();
    if (parts[0] === 'feeds' && parts[1]) feeds = feeds.filter(feed => feed.id === parts[1]);
    if (parts[0] === 'categories' && parts[1]) feeds = feeds.filter(feed => feed.category === parts[1]);
    if (['all', 'unread', 'feeds', 'categories'].includes(parts[0])) {
      const readIds = this._readIds();
      const articles = await this._articles(feeds);
      return (parts[0] === 'unread' ? articles.filter(article => !readIds.has(article.id)) : articles).map(article => articleItem(article, readIds.has(article.id)));
    }
    throw new Error('[NOT_FOUND] This RSS folder does not exist.');
  },
  async getStat(path) {
    const parts = this._parts(path);
    if (parts[0] === 'article' && parts[1] && parts[2]) { const article = await this._findArticle(parts[1], parts[2]); return { size: Math.max(0, Number(article.summary?.length || 0)), is_dir: false, modified: safeDate(article.published) }; }
    return { size: 0, is_dir: !parts.length || ['unread', 'all', 'feeds', 'categories'].includes(parts[0]), modified: new Date().toISOString() };
  },
  async getFolderSize() { return 0; },
  async readFile(path) {
    const parts = this._parts(path);
    if (parts[0] === 'README') return '# RSS Manager\n\nOpen the RSS Manager dashboard from Tools, choose **Add feed**, and paste a website or RSS URL. Use **Detect from clipboard** after copying a link.';
    if (parts[0] !== 'article' || !parts[1] || !parts[2]) throw new Error('[NOT_FOUND] This RSS file does not exist.');
    const article = await this._findArticle(parts[1], parts[2]);
    const reader = await this._readerText(article);
    // Viewers read passively, including detached previews. History changes only through Mark as Read.
    return reader;
  },
  async resolvePath(path) {
    const parts = this._parts(path); const crumbs = [{ name: 'RSS Manager', path: ROOT }];
    if (parts[0] === 'article' && parts[1] && parts[2]) { const feed = this._feed(parts[1]); if (feed) crumbs.push({ name: feed.name, path: this._path('feeds', feed.id) }); crumbs.push({ name: 'Article', path }); return crumbs; }
    if (parts[0]) crumbs.push({ name: parts[0] === 'all' ? 'All Articles' : title(parts[0]), path: this._path(parts[0]) });
    if (parts[1]) crumbs.push({ name: parts[1], path: this._path(parts[0], parts[1]) });
    return crumbs;
  },
  getItemActions(item) {
    if (!item?.extra?.articleId) return [];
    const actions = [{ id: 'mark-unread', label: 'Mark as Unread', icon: 'eyeOff' }];
    if (!item.extra.rss_is_read) actions.unshift({ id: 'mark-read', label: 'Mark as Read', icon: 'eye' });
    if (item.extra.url) actions.push({ id: 'open-original', label: 'Open Original', icon: 'external', primary: true }, { id: 'copy-url', label: 'Copy Article URL', icon: 'copy' });
    return actions;
  },
  async executeItemAction(actionId, item) {
    if (!item?.extra?.articleId) return false;
    if (actionId === 'mark-read' || actionId === 'mark-unread') { await this._setRead(item.extra.articleId, actionId === 'mark-read'); API.appAPI.refresh(); return true; }
    if (actionId === 'open-original' && item.extra.url) { await API.appAPI.openUrl(item.extra.url); return true; }
    if (actionId === 'copy-url' && item.extra.url) { await API.appAPI.writeClipboard(item.extra.url); return true; }
    return false;
  },
  async getUI(context = {}) {
    const mode = context?.mode || 'dashboard';
    if (mode === 'feed-form' || mode === 'edit-feed') {
      const existing = mode === 'edit-feed' ? this._feed(context?.feedId) : null;
      if (mode === 'edit-feed' && !existing) return [{ type: 'notice', id: 'missing-feed', tone: 'danger', content: 'This feed no longer exists.' }];
      const initial = { url: existing?.url || context?.initial?.url || '', name: existing?.name || context?.initial?.name || '', category: existing?.category || context?.initial?.category || '' };
      const blocks = [{ type: 'header', id: 'feed-header', title: existing ? 'Edit feed' : 'Add feed', subtitle: 'Paste a publisher page or a direct RSS/Atom URL.' }, { type: 'form', id: 'feed-form', title: 'Source', actionId: 'save-feed', submitLabel: existing ? 'Save changes' : 'Add feed', closeOnSubmit: true, fields: [{ id: 'url', type: 'url', label: 'Website or feed URL', placeholder: 'https://example.com', required: true }, { id: 'name', type: 'text', label: 'Name', placeholder: 'Detected automatically when blank' }, { id: 'category', type: 'text', label: 'Category', placeholder: 'Suggested automatically when blank' }], initialValues: initial }];
      if (existing) blocks.push({ type: 'confirm', id: 'remove-feed', title: 'Remove this feed?', content: 'This removes the source from RSS Manager.', actionId: 'remove-feed', confirmLabel: 'Remove feed', danger: true, data: { feedId: existing.id } });
      return blocks;
    }
    const feeds = this._feeds(); const readIds = this._readIds();
    return [
      { type: 'header', id: 'header', title: 'RSS Manager', subtitle: 'Read deliberately. Keep your sources.' },
      { type: 'notice', id: 'status', tone: feeds.length ? 'success' : 'info', title: feeds.length ? `${feeds.length} feeds configured` : 'Start with a source', content: feeds.length ? `${readIds.size} article IDs are retained as read history. Open Unread for focused reading.` : 'Add a website or feed URL. RSS Manager will validate it for you.' },
      { type: 'group', id: 'actions', label: 'Sources', children: [{ type: 'button', id: 'add', label: 'Add feed', actionId: 'show-add-feed', variant: 'primary' }, { type: 'button', id: 'clipboard', label: 'Detect from clipboard', actionId: 'detect-clipboard', variant: 'secondary' }] },
      { type: 'list', id: 'quick-links', label: 'Reading', items: [{ id: 'unread', title: 'Unread', subtitle: 'Articles not opened in the internal reader', actionId: 'open-path', data: { path: this._path('unread') } }, { id: 'all', title: 'All Articles', subtitle: 'Unified chronological feed', actionId: 'open-path', data: { path: this._path('all') } }] },
      { type: 'list', id: 'feed-list', label: 'Your feeds', items: feeds.map(feed => ({ id: feed.id, title: feed.name, subtitle: `${feed.category} · ${feed.url}`, actionId: 'edit-feed', data: { feedId: feed.id } })) }
    ];
  },
  async handleUIAction(actionId, data, context = {}) {
    if (actionId === 'open-path' && data?.path) { this._parts(data.path); await API.appAPI.navigate(data.path); return true; }
    if (actionId === 'show-add-feed') { await API.appAPI.showDialog(this.id, { mode: 'feed-form' }); return true; }
    if (actionId === 'edit-feed' && data?.feedId) { await API.appAPI.showDialog(this.id, { mode: 'edit-feed', feedId: data.feedId }); return true; }
    if (actionId === 'detect-clipboard') { const detected = await detectFeedUrl(await API.appAPI.readClipboardText()); await API.appAPI.showDialog(this.id, { mode: 'feed-form', initial: detected }); return true; }
    if (actionId === 'save-feed') { await this._saveFeed(data, context?.feedId); return true; }
    if (actionId === 'remove-feed' && data?.feedId) { await API.appAPI.updateConfig({ feeds: this._feeds().filter(feed => feed.id !== data.feedId) }); return true; }
    return false;
  },
  getCommands() { return [{ id: 'rss.openUnread', label: 'RSS: Open Unread', icon: 'rss', execute: async () => API.appAPI.navigate(this._path('unread')) }, { id: 'rss.addFeed', label: 'RSS: Add Feed', icon: 'plus', execute: async () => API.appAPI.showDialog(this.id, { mode: 'feed-form' }) }, { id: 'rss.detectClipboard', label: 'RSS: Detect Feed from Clipboard', icon: 'clipboard', execute: async () => { const detected = await detectFeedUrl(await API.appAPI.readClipboardText()); await API.appAPI.showDialog(this.id, { mode: 'feed-form', initial: detected }); } }, { id: 'rss.refresh', label: 'RSS: Refresh Feeds', icon: 'refresh', execute: async () => { this._cache.clear(); API.appAPI.refresh(); } }]; }
};

async function fetchText(url, accept, maxBytes) {
  try {
    const response = await API.appAPI.networkFetch({ url, accept });
    const status = Number(response?.status);
    if (status === 429) throw new Error('[RATE_LIMITED] The publisher rate-limited this public RSS request. Try again later.');
    if (status === 403) throw new Error('[HTTP_403] The publisher refused this public request. This source may block RSS readers.');
    if (status < 200 || status >= 300) throw new Error(`[HTTP_${status || 'ERROR'}] The publisher could not provide this page.`);
    const body = String(response?.body || '');
    if (new TextEncoder().encode(body).byteLength > maxBytes) throw new Error('[CONTENT_TOO_LARGE] This page is too large for the internal reader.');
    return { body, finalUrl: String(response?.finalUrl || url), status: Number(response?.status || 200) };
  } catch (error) { if (String(error?.message || '').startsWith('[')) throw error; throw new Error(`[NETWORK_FETCH] ${String(error?.message || 'The publisher could not be reached.')}`); }
}
async function detectFeedUrl(value) {
  const source = String(value || '').trim(); const match = source.match(/https?:\/\/[^\s<>'"\`]+/i); if (!match) throw new Error('[CLIPBOARD_INVALID] Paste or copy a website or feed URL first.');
  const pageUrl = new URL(match[0]).toString(); const page = await fetchText(pageUrl, 'application/rss+xml, application/atom+xml, text/html, application/xhtml+xml', 512 * 1024);
  if (looksLikeFeed(page.body)) return { url: page.finalUrl, name: feedTitle(page.body) || new URL(page.finalUrl).hostname, category: feedCategory(page.body), thumbnailUrl: feedImageUrl(page.body, page.finalUrl) };
  const links = Array.from(page.body.matchAll(/<link\b[^>]*>/gi)).map(match => match[0]);
  const candidate = links.find(tag => /\brel\s*=\s*["'][^"']*alternate/i.test(tag) && /(rss|atom|xml)/i.test(tag));
  const href = candidate && attr(candidate, 'href'); if (!href) throw new Error('[FEED_NOT_FOUND] No RSS or Atom feed was found at that URL.');
  const discoveredUrl = new URL(href, page.finalUrl).toString(); const feed = await fetchText(discoveredUrl, 'application/rss+xml, application/atom+xml, application/xml, text/xml', 512 * 1024);
  if (!looksLikeFeed(feed.body)) throw new Error('[FEED_NOT_FOUND] The discovered link was not a readable RSS or Atom feed.');
  return { url: feed.finalUrl, name: feedTitle(feed.body) || new URL(page.finalUrl).hostname, category: feedCategory(feed.body), thumbnailUrl: feedImageUrl(feed.body, feed.finalUrl) };
}
function normalizeFeed(value) { try { const url = new URL(String(value?.url || '')).toString(); if (!/^https?:/i.test(url)) return null; const thumbnailUrl = publicUrl(value.thumbnailUrl, url); return { id: cleanText(value.id) || `feed-${hash(url)}`, name: cleanText(value.name) || new URL(url).hostname, url, category: cleanText(value.category) || 'Uncategorized', thumbnailUrl: thumbnailUrl && thumbnailUrl !== url ? thumbnailUrl : '' }; } catch (_) { return null; } }
function suggestCategory(url, name) { const value = `${url} ${name || ''}`.toLowerCase(); if (/(openai|anthropic|ai|machine-learning)/.test(value)) return 'AI'; if (/(cloudflare|aws|azure|kubernetes|devops|docker)/.test(value)) return 'Cloud'; if (/(github|developer|programming|tech|code)/.test(value)) return 'Technology'; if (/(news|journal|press)/.test(value)) return 'News'; return 'Uncategorized'; }
function parseFeed(xml, feed) { const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || []; return blocks.map(block => { const url = tagText(block, 'link') || attr((block.match(/<link\b[^>]*>/i) || [''])[0], 'href'); const identity = tagText(block, 'guid') || tagText(block, 'id') || url || tagText(block, 'title'); return { id: `article-${hash(`${feed.id}|${identity}`)}`, feedId: feed.id, feedName: feed.name, category: feed.category, title: tagText(block, 'title') || 'Untitled', url, published: tagText(block, 'pubDate') || tagText(block, 'published') || tagText(block, 'updated') || new Date().toISOString(), summary: tagRaw(block, 'description') || tagRaw(block, 'summary'), content: tagRaw(block, 'content:encoded') || tagRaw(block, 'content') || tagRaw(block, 'description') || tagRaw(block, 'summary'), thumbnailUrl: articleImageUrl(block, feed.url) || feed.thumbnailUrl || faviconUrl(feed.url) }; }); }
function looksLikeFeed(value) { return /<(rss|feed|rdf:RDF)\b/i.test(String(value || '')); }
function feedTitle(xml) { return tagText(xml, 'title'); }
function feedCategory(xml) { return cleanText(tagText(xml, 'category')).slice(0, 80); }
function feedImageUrl(xml, baseUrl) { const source = String(xml); const image = tagRaw(source, 'image'); const channelImage = publicUrl(tagText(image, 'url'), baseUrl); const institutional = publicUrl(attr((source.match(/<itunes:image\b[^>]*>/i) || [''])[0], 'href') || tagText(source, 'logo'), baseUrl); if (institutional) return institutional; if (channelImage) return channelImage; const lead = (source.match(/<(item|entry)\b[\s\S]*?<\/\1>/i) || [''])[0]; return articleImageUrl(lead, baseUrl) || publicUrl(tagText(source, 'icon'), baseUrl); }
function articleImageUrl(xml, baseUrl) { const tags = String(xml).match(/<(media:(?:content|thumbnail)|enclosure|itunes:image)\b[^>]*>/gi) || []; const media = tags.map(tag => attr(tag, 'url') || attr(tag, 'href')).find(Boolean); const html = tagRaw(xml, 'content:encoded') || tagRaw(xml, 'content') || tagRaw(xml, 'description') || tagRaw(xml, 'summary'); return publicUrl(media || attr((String(html).match(/<img\b[^>]*>/i) || [''])[0], 'src'), baseUrl); }
function publicUrl(value, baseUrl) { const candidate = String(value || '').trim(); if (!candidate) return ''; try { const url = new URL(candidate, baseUrl); const host = url.hostname.replace(/\.$/, ''); return /^https?:$/i.test(url.protocol) && !url.username && !url.password && !/^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\]|asset\.localhost|tauri\.localhost|ipc\.localhost)$/i.test(host) ? url.toString() : ''; } catch (_) { return ''; } }
function faviconUrl(url) { try { return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(url).hostname)}&sz=128`; } catch (_) { return ''; } }
function tagRaw(xml, name) { const match = String(xml || '').match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i')); return match ? match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : ''; }
function tagText(xml, name) { return toText(tagRaw(xml, name)); }
function attr(xml, name) { const match = String(xml || '').match(new RegExp(`\\b${name}=["']([^"']+)`, 'i')); return match ? decodeXml(match[1]) : ''; }
function extractArticleMarkdown(html, baseUrl) { const source = String(html || '').replace(/<!--[\s\S]*?-->/g, ''); const article = source.match(/<article\b[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[\s\S]*?<\/main>/i)?.[0] || source.match(/<body\b[\s\S]*?<\/body>/i)?.[0] || source; return htmlToMarkdown(article, baseUrl); }
function htmlToMarkdown(value, baseUrl) { let html = String(value || '').replace(/<(script|style|nav|header|footer|aside|form|noscript|svg|iframe)[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, ''); html = html.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (tag, label) => { const href = publicUrl(attr(tag, 'href'), baseUrl); const image = (String(label).match(/<img\b[^>]*>/i) || [''])[0]; const src = image && publicUrl(attr(image, 'src'), baseUrl); if (src) { const markdownImage = `![${escapeMarkdown(attr(image, 'alt') || 'Image')}](${src})`; return href ? `[${markdownImage}](${href})` : markdownImage; } const text = escapeMarkdown(toText(label)); return href && text ? `[${text}](${href})` : text; }).replace(/<img\b[^>]*>/gi, tag => { const src = publicUrl(attr(tag, 'src'), baseUrl); return src ? `\n\n![${escapeMarkdown(attr(tag, 'alt') || 'Image')}](${src})\n\n` : ''; }).replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, text) => `\n\n${'#'.repeat(Number(level))} ${escapeMarkdown(toText(text))}\n\n`).replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, text) => `**${escapeMarkdown(toText(text))}**`).replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, text) => `*${escapeMarkdown(toText(text))}*`).replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/?(p|div|section|ul|ol|blockquote)\b[^>]*>/gi, '\n\n').replace(/<br\s*\/?\s*>/gi, '\n'); return decodeXml(html.replace(/<[^>]+>/g, '')).replace(/\n[ \t]+/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }
function toText(value) { return decodeXml(String(value || '').replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/blockquote)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim()); }
function escapeMarkdown(value) { return String(value || '').replace(/([\\`*_{}\[\]<>])/g, '\\$1'); }
function decodeXml(value) { return String(value).replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, number) => String.fromCharCode(Number(number))).replace(/&nbsp;/gi, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"); }
function articleItem(article, read) { return { name: `${safeName(article.title)}.md`, path: `rss://article/${encodeURIComponent(article.feedId)}/${encodeURIComponent(article.id)}`, is_dir: false, size: Math.max(0, Number((article.summary || article.content || '').length)), modified: safeDate(article.published), attributes: read ? 'Read' : 'Unread', extra: { articleId: article.id, url: article.url, thumbnailUrl: article.thumbnailUrl, rss_is_read: read, rss_read: read ? 'Read' : 'Unread', rss_published: safeDate(article.published), rss_feed: article.feedName, rss_category: article.category } }; }
function folder(name, path, extra = {}) { return { name, path, is_dir: true, size: 0, modified: new Date().toISOString(), extra }; }
function virtualFile(name, path, body) { return { name, path, is_dir: false, size: body.length, modified: new Date().toISOString(), extra: { virtualText: true } }; }
function cleanText(value) { return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 160); }
function safeName(value) { return cleanText(value || 'Untitled').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 150); }
function safeDate(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString(); }
function title(value) { return String(value || '').replace(/\b\w/g, char => char.toUpperCase()); }
function hash(value) { let hashValue = 0; const text = String(value || ''); for (let index = 0; index < text.length; index += 1) hashValue = ((hashValue << 5) - hashValue + text.charCodeAt(index)) | 0; return Math.abs(hashValue).toString(36); }

self.provider = provider;
return provider;
