const provider = {
    id: 'qbittorrent',
    name: 'qBittorrent Monitor',
    scheme: 'qbit',
    type: 'filesystem',
    icon: 'download',
    capabilities: {
        readonly: true,
        no_stream: true,
        preferredViewMode: 'normal',
        description: 'Monitor and control qBittorrent WebUI from Max Commander.'
    },

    customColumns: {
        qbt_progress: { label: 'i18n:columns.qbt_progress', width: 82, type: 'number' },
        qbt_bar: { label: 'i18n:columns.qbt_bar', width: 116, type: 'string' },
        qbt_state: { label: 'i18n:columns.qbt_state', width: 105, type: 'string' },
        qbt_ratio: { label: 'i18n:columns.qbt_ratio', width: 70, type: 'number' },
        qbt_down: { label: 'i18n:columns.qbt_down', width: 90, type: 'string' },
        qbt_up: { label: 'i18n:columns.qbt_up', width: 90, type: 'string' },
        qbt_eta: { label: 'i18n:columns.qbt_eta', width: 85, type: 'string' },
        qbt_category: { label: 'i18n:columns.qbt_category', width: 120, type: 'string' },
        qbt_tags: { label: 'i18n:columns.qbt_tags', width: 160, type: 'string' }
    },

    i18n: {
        en: {
            'columns.qbt_progress': 'Progress',
            'columns.qbt_bar': 'Bar',
            'columns.qbt_state': 'State',
            'columns.qbt_ratio': 'Ratio',
            'columns.qbt_down': 'Down',
            'columns.qbt_up': 'Up',
            'columns.qbt_eta': 'ETA',
            'columns.qbt_category': 'Category',
            'columns.qbt_tags': 'Tags'
        }
    },

    _cookie: '',
    _cache: new Map(),
    _cacheAt: 0,
    _liveRefreshTimer: null,
    _liveTaskId: null,
    _liveTorrentTasks: new Map(),

    _sections: {
        all: { name: 'All', query: {} },
        downloading: { name: 'Downloading', query: { filter: 'downloading' } },
        seeding: { name: 'Seeding', query: { filter: 'seeding' } },
        completed: { name: 'Completed', query: { filter: 'completed' } },
        paused: { name: 'Paused', query: { filter: 'paused' } },
        errored: { name: 'Errored', query: { filter: 'errored' } },
        categories: { name: 'Categories', kind: 'categories' },
        tags: { name: 'Tags', kind: 'tags' }
    },

    getConfigSchema() {
        return [
            {
                id: 'qbittorrentUrl',
                type: 'string',
                label: 'qBittorrent URL',
                description: 'WebUI address, usually http://localhost:8080.',
                defaultValue: 'http://localhost:8080'
            },
            {
                id: 'cacheSeconds',
                type: 'number',
                label: 'Cache seconds',
                description: 'Short cache for folder reads. Use refresh for latest state.',
                defaultValue: 2
            },
            {
                id: 'liveRefreshSeconds',
                type: 'number',
                label: 'Live refresh seconds',
                description: 'Interval used by qBittorrent: Start Live Refresh.',
                defaultValue: 5
            },
            {
                id: 'confirmDestructive',
                type: 'boolean',
                label: 'Expose destructive delete actions',
                description: 'Show delete actions in the torrent context menu.',
                defaultValue: false
            }
        ];
    },

    _configValue(key, fallback) {
        const value = config && Object.prototype.hasOwnProperty.call(config, key) ? config[key] : undefined;
        if (value === undefined || value === null || value === '') return fallback;
        return value;
    },

    _base() {
        let url;
        try { url = new URL(String(this._configValue('qbittorrentUrl', 'http://localhost:8080'))); }
        catch (_) { throw new Error('[CONFIG_INVALID] Enter a localhost WebUI URL.'); }
        if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password || url.search || url.hash) throw new Error('[CONFIG_INVALID] Use a localhost URL without credentials, query or fragment.');
        return url.href.replace(/\/+$/, '');
    },

    _credentialKey() { return 'webui-credentials:' + this._base(); },
    _hasLegacyCredentials() { return Boolean(config?.qbittorrentUsername || config?.qbittorrentPassword); },
    _validateCredentials(value) {
        if (!value || typeof value.username !== 'string' || typeof value.password !== 'string' || value.username.length > 1024 || value.password.length > 4096 || /[\r\n\0]/.test(value.username + value.password)) throw new Error('[CONFIG_INVALID] Enter valid WebUI credentials.');
        return { username: value.username, password: value.password };
    },
    async _credentials() {
        if (this._hasLegacyCredentials()) throw new Error('[AUTH_REQUIRED] Run qBittorrent: Credentials and migrate your existing settings to Secret Vault.');
        if (!config?.useVaultCredentials) return { username: '', password: '' };
        const value = await API.appAPI.secureVault.load(this._credentialKey());
        if (value == null || value === '') throw new Error('[AUTH_REQUIRED] Save WebUI credentials for this server in Secret Vault.');
        let parsed;
        try { parsed = JSON.parse(value); } catch (_) { throw new Error('[AUTH_REQUIRED] Save valid WebUI credentials in Secret Vault.'); }
        return this._validateCredentials(parsed);
    },
    async _saveCredentials(value) {
        const credentials = this._validateCredentials(value), key = this._credentialKey(), serialized = JSON.stringify(credentials);
        await API.appAPI.secureVault.store(key, serialized);
        if (await API.appAPI.secureVault.load(key) !== serialized) throw new Error('[VAULT_ERROR] Credential storage could not be verified. Existing settings were preserved.');
        const patch = { useVaultCredentials: Boolean(credentials.username || credentials.password) };
        for (const name of ['qbittorrentUsername', 'qbittorrentPassword']) if (Object.prototype.hasOwnProperty.call(config || {}, name)) patch[name] = null;
        await API.appAPI.updateConfig(patch);
        this._cookie = ''; this._cache.clear();
        API.appAPI.refresh();
        return true;
    },
    async getUI() {
        return [
            { type: 'header', id: 'credentials-title', title: 'qBittorrent credentials', subtitle: 'Use MC’s built-in Secret Vault; the Vault plugin is not required.' },
            { type: 'notice', id: 'credentials-help', tone: 'info', content: this._hasLegacyCredentials() ? 'Choose Migrate existing credentials. Old settings are cleared only after verified encrypted storage succeeds.' : 'Unlock Secret Vault in Settings → Security. Save WebUI credentials, or leave both fields empty for localhost authentication bypass. Passwords are never prefilled.' },
            ...(this._hasLegacyCredentials() ? [{ type: 'button', id: 'migrate-credentials', actionId: 'qbittorrent.migrate-credentials', label: 'Migrate existing credentials', variant: 'secondary' }] : []),
            { type: 'form', id: 'credentials-form', actionId: 'qbittorrent.save-credentials', submitLabel: 'Save credentials', closeOnSubmit: true, fields: [{ id: 'username', type: 'string', label: 'Username' }, { id: 'password', type: 'password', label: 'Password' }], initialValues: {} }
        ];
    },
    async handleUIAction(actionId, data) {
        if (actionId === 'qbittorrent.migrate-credentials') {
            if (!this._hasLegacyCredentials()) return false;
            return this._saveCredentials({ username: String(config.qbittorrentUsername || ''), password: String(config.qbittorrentPassword || '') });
        }
        if (actionId === 'qbittorrent.save-credentials') return this._saveCredentials({ username: String(data?.username || ''), password: String(data?.password || '') });
        return false;
    },

    _parsePath(path) {
        const input = String(path || 'qbit://');
        if (!/^qbit:/i.test(input)) throw new Error('[INVALID_PATH] Foreign provider path.');
        const clean = input.replace(/^qbit:[/\\]*/i, '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
        let parts;
        try { parts = clean ? clean.split('/').filter(Boolean).map(decodeURIComponent) : []; }
        catch (_) { throw new Error('[INVALID_PATH] Invalid virtual path encoding.'); }
        if (parts.some(part => part.split(/[/\\]/).some(value => value === '.' || value === '..') || /[\x00-\x1f]/.test(part))) throw new Error('[INVALID_PATH] Unsafe virtual path.');
        return parts;
    },

    _sectionItem(id) {
        return {
            name: this._sections[id].name,
            path: `qbit://${id}`,
            is_dir: true,
            size: 0,
            modified: new Date().toISOString(),
            attributes: 'view'
        };
    },

    async _login() {
        const { username, password } = await this._credentials();
        if (!username && !password) return;

        const body = new URLSearchParams();
        body.set('username', username);
        body.set('password', password);
        const response = await API.appAPI.localHttpRequest({
            method: 'POST',
            url: `${this._base()}/api/v2/auth/login`,
            body: body.toString(),
            timeoutMs: 15000,
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        if (!response?.ok) throw new Error(`qBittorrent login failed: ${response?.status || 'unknown'}`);
        const setCookie = response.headers?.['set-cookie'];
        if (setCookie) this._cookie = String(setCookie).split(';')[0];
    },

    async _request(method, endpoint, params = {}, bodyFields = null) {
        if (!this._cookie) await this._login();

        const url = new URL(`${this._base()}${endpoint}`);
        for (const [key, value] of Object.entries(params || {})) {
            if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
        }

        const headers = {};
        let body;
        if (this._cookie) headers.Cookie = this._cookie;
        if (bodyFields) {
            const encoded = new URLSearchParams();
            for (const [key, value] of Object.entries(bodyFields)) {
                if (value !== undefined && value !== null) encoded.set(key, String(value));
            }
            body = encoded.toString();
            headers['Content-Type'] = 'application/x-www-form-urlencoded';
        }

        let response = await API.appAPI.localHttpRequest({
            method,
            url: url.toString(),
            body,
            timeoutMs: 15000,
            headers
        });

        if (response?.status === 403 || response?.status === 401) {
            this._cookie = '';
            await this._login();
            if (this._cookie) headers.Cookie = this._cookie;
            response = await API.appAPI.localHttpRequest({
                method,
                url: url.toString(),
                body,
                timeoutMs: 15000,
                headers
            });
        }

        if (!response?.ok) throw new Error(`qBittorrent ${response?.status || 'unknown'}: ${response?.body || ''}`);
        return response.body || '';
    },

    async _json(method, endpoint, params = {}, bodyFields = null) {
        const body = await this._request(method, endpoint, params, bodyFields);
        return body ? JSON.parse(body) : null;
    },

    async _torrents(params = {}, force = false) {
        const key = JSON.stringify(params || {});
        const ttl = Math.max(0, Number(this._configValue('cacheSeconds', 2))) * 1000;
        const cached = this._cache.get(key);
        if (!force && cached && Date.now() - cached.at < ttl) return cached.value;

        const value = await this._json('GET', '/api/v2/torrents/info', params);
        this._cache.set(key, { at: Date.now(), value: Array.isArray(value) ? value : [] });
        return this._cache.get(key).value;
    },

    _formatBytes(bytes) {
        const n = Number(bytes || 0);
        if (!n) return '';
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let value = n;
        let unit = 0;
        while (value >= 1024 && unit < units.length - 1) {
            value /= 1024;
            unit += 1;
        }
        return `${value.toFixed(unit === 0 ? 0 : 2)} ${units[unit]}`;
    },

    _formatSpeed(bytes) {
        const formatted = this._formatBytes(bytes);
        return formatted ? `${formatted}/s` : '';
    },

    _formatEta(seconds) {
        const n = Number(seconds || 0);
        if (!n || n >= 8640000) return '';
        const h = Math.floor(n / 3600);
        const m = Math.floor((n % 3600) / 60);
        const s = Math.floor(n % 60);
        if (h) return `${h}h ${m}m`;
        if (m) return `${m}m ${s}s`;
        return `${s}s`;
    },

    _isLiveTransfer(torrent) {
        const progress = Number(torrent.progress || 0);
        const state = String(torrent.state || '').toLowerCase();
        if (progress >= 1) return false;
        if (state.includes('error') || state.includes('missing')) return false;
        if (state.includes('stop') || state.includes('pause')) return false;
        return (
            state.includes('down') ||
            state.includes('dl') ||
            state.includes('meta') ||
            state.includes('stalled') ||
            state.includes('queued') ||
            state.includes('check') ||
            state.includes('forced') ||
            state.includes('alloc') ||
            state.includes('moving') ||
            Number(torrent.dlspeed || 0) > 0
        );
    },

    _torrentStatus(torrent) {
        const parts = [];
        if (torrent.state) parts.push(String(torrent.state));
        const down = this._formatSpeed(torrent.dlspeed);
        if (down) parts.push(down);
        const state = String(torrent.state || '').toLowerCase();
        const eta = this._formatEta(torrent.eta);
        if (eta && !state.includes('stop') && !state.includes('pause') && Number(torrent.dlspeed || 0) > 0) {
            parts.push(`ETA ${eta}`);
        }
        return parts.join(' · ') || 'Downloading';
    },

    async _syncLiveTorrentTasks() {
        const torrents = await this._torrents({}, true);
        const active = torrents.filter(t => this._isLiveTransfer(t));
        const activeHashes = new Set(active.map(t => String(t.hash)));

        for (const torrent of active) {
            const hash = String(torrent.hash);
            let taskId = this._liveTorrentTasks.get(hash);
            if (!taskId) {
                taskId = API.appAPI.startBackgroundTask(torrent.name || hash);
                this._liveTorrentTasks.set(hash, taskId);
            }
            const progress = Math.max(0, Math.min(99.9, Number((Number(torrent.progress || 0) * 100).toFixed(2))));
            API.appAPI.updateBackgroundTask(taskId, progress, this._torrentStatus(torrent));
        }

        for (const [hash, taskId] of Array.from(this._liveTorrentTasks.entries())) {
            if (!activeHashes.has(hash)) {
                API.appAPI.finishBackgroundTask(taskId);
                this._liveTorrentTasks.delete(hash);
            }
        }

        return active.length;
    },

    _stopLiveTorrentTasks() {
        for (const taskId of this._liveTorrentTasks.values()) {
            API.appAPI.finishBackgroundTask(taskId);
        }
        this._liveTorrentTasks.clear();
    },

    _updateLiveRefreshTask(activeTransfers, seconds) {
        if (activeTransfers > 0) {
            if (this._liveTaskId) API.appAPI.finishBackgroundTask(this._liveTaskId);
            this._liveTaskId = null;
            return;
        }

        if (!this._liveTaskId) {
            this._liveTaskId = API.appAPI.startBackgroundTask('qBittorrent live refresh');
        }
        API.appAPI.updateBackgroundTask(this._liveTaskId, 0, `No active downloads · checking every ${seconds}s`);
    },

    _progressBar(progress) {
        const width = 12;
        const pct = Math.max(0, Math.min(1, Number(progress || 0)));
        const filled = Math.round(pct * width);
        return `[${'#'.repeat(filled)}${'-'.repeat(width - filled)}]`;
    },

    _torrentItem(torrent) {
        const progress = Math.round(Number(torrent.progress || 0) * 1000) / 10;
        return {
            name: torrent.name || torrent.hash,
            path: `qbit://torrent-${encodeURIComponent(torrent.hash)}`,
            is_dir: false,
            size: Number(torrent.size || 0),
            modified: torrent.added_on ? new Date(torrent.added_on * 1000).toISOString() : new Date().toISOString(),
            attributes: `${progress}% ${torrent.state || ''}`.trim(),
            extra: {
                hash: torrent.hash,
                savePath: torrent.save_path,
                contentPath: torrent.content_path,
                qbt_progress: progress,
                qbt_bar: this._progressBar(torrent.progress),
                qbt_state: torrent.state || '',
                qbt_ratio: Number(torrent.ratio || 0).toFixed(2),
                qbt_down: this._formatSpeed(torrent.dlspeed),
                qbt_up: this._formatSpeed(torrent.upspeed),
                qbt_eta: this._formatEta(torrent.eta),
                qbt_category: torrent.category || '',
                qbt_tags: torrent.tags || '',
                torrent
            }
        };
    },

    _virtualTextItem(name, body) {
        return {
            name,
            path: `qbit://${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`,
            is_dir: false,
            size: body.length,
            modified: new Date().toISOString(),
            attributes: 'info',
            extra: { virtualText: true, body }
        };
    },

    async readDir(path) {
        const parts = this._parsePath(path);
        if (parts.length === 0) {
            return [
                this._sectionItem('all'),
                this._sectionItem('downloading'),
                this._sectionItem('seeding'),
                this._sectionItem('completed'),
                this._sectionItem('paused'),
                this._sectionItem('errored'),
                this._sectionItem('categories'),
                this._sectionItem('tags')
            ];
        }

        if (parts[0] === 'categories') {
            const categories = await this._json('GET', '/api/v2/torrents/categories');
            return Object.keys(categories || {}).sort().map(name => ({
                name,
                path: `qbit://category/${encodeURIComponent(name)}`,
                is_dir: true,
                size: 0,
                modified: new Date().toISOString(),
                attributes: 'category'
            }));
        }

        if (parts[0] === 'tags') {
            const tags = await this._json('GET', '/api/v2/torrents/tags');
            return (Array.isArray(tags) ? tags : []).sort().map(name => ({
                name,
                path: `qbit://tag/${encodeURIComponent(name)}`,
                is_dir: true,
                size: 0,
                modified: new Date().toISOString(),
                attributes: 'tag'
            }));
        }

        if (parts[0] === 'category' && parts[1]) {
            return (await this._torrents({ category: parts[1] })).map(t => this._torrentItem(t));
        }

        if (parts[0] === 'tag' && parts[1]) {
            return (await this._torrents({ tag: parts[1] })).map(t => this._torrentItem(t));
        }

        const section = this._sections[parts[0]];
        if (section) {
            return (await this._torrents(section.query || {})).map(t => this._torrentItem(t));
        }

        return [];
    },

    async readFile(path) {
        const parts = this._parsePath(path);
        if (parts[0]?.startsWith('torrent-')) {
            const hash = parts[0].replace(/^torrent-/i, '');
            const torrents = await this._torrents({}, true);
            const torrent = torrents.find(t => String(t.hash) === hash);
            return JSON.stringify(torrent || { hash, error: 'Torrent not found' }, null, 2);
        }
        const item = [...this._cache.values()].flatMap(entry => entry.value || []).find(t => `qbit://${parts.join('/')}` === `qbit://torrent-${t.hash}`);
        if (item) return JSON.stringify(item, null, 2);
        return 'qBittorrent Monitor';
    },

    async getStat(path) {
        const parts = this._parsePath(path);
        if (parts[0]?.startsWith('torrent-')) {
            return { size: 0, is_dir: false, modified: new Date().toISOString() };
        }
        return { size: 0, is_dir: true, modified: new Date().toISOString() };
    },

    async getFolderSize() {
        return 0;
    },

    async getMetadata(path) {
        const parts = this._parsePath(path);
        if (!parts[0]?.startsWith('torrent-')) return undefined;
        const hash = parts[0].replace(/^torrent-/i, '');
        const torrents = await this._torrents({}, true);
        const torrent = torrents.find(t => String(t.hash) === hash);
        return torrent || undefined;
    },

    async resolvePath(path) {
        const parts = this._parsePath(path);
        const crumbs = [{ name: 'qBittorrent', path: 'qbit://' }];
        if (!parts.length) return crumbs;
        if (this._sections[parts[0]]) crumbs.push({ name: this._sections[parts[0]].name, path: `qbit://${parts[0]}` });
        else if (parts[0] === 'category') crumbs.push({ name: 'Category', path: 'qbit://categories' }, { name: parts[1] || '', path });
        else if (parts[0] === 'tag') crumbs.push({ name: 'Tag', path: 'qbit://tags' }, { name: parts[1] || '', path });
        else if (parts[0]?.startsWith('torrent-')) crumbs.push({ name: 'Torrent', path });
        return crumbs;
    },

    async executeItem(item) {
        if (item?.extra?.hash) {
            await API.appAPI.showFileMetadata({
                ...item,
                name: `${item.name}.json`,
                extra: { ...(item.extra || {}), virtualText: true }
            });
            return true;
        }
        return false;
    },

    async getItemActions(item) {
        const hash = item?.extra?.hash;
        if (!hash) return [];
        const state = String(item.extra.qbt_state || '').toLowerCase();
        const actions = [
            { id: 'resume', label: 'Resume', icon: 'play', primary: state.includes('pause') || state.includes('stop') },
            { id: 'pause', label: 'Pause', icon: 'warning' },
            { id: 'force-start', label: 'Force Start', icon: 'play' },
            { id: 'recheck', label: 'Recheck', icon: 'info' },
            { id: 'open-folder', label: 'Open Save Folder', icon: 'folder' },
            { id: 'metadata', label: 'View Metadata', icon: 'info' }
        ];
        if (this._configValue('confirmDestructive', false)) {
            actions.push({ id: 'delete', label: 'Delete Torrent', icon: 'warning', danger: true });
            actions.push({ id: 'delete-data', label: 'Delete Torrent and Data', icon: 'warning', danger: true });
        }
        return actions;
    },

    async _postWithFallback(primaryEndpoint, fallbackEndpoint, fields) {
        try {
            await this._request('POST', primaryEndpoint, {}, fields);
        } catch (err) {
            await this._request('POST', fallbackEndpoint, {}, fields);
        }
        this._cache.clear();
        API.appAPI.showProgress('qBittorrent command sent', 100);
        return true;
    },

    async executeItemAction(actionId, item) {
        const hash = item?.extra?.hash;
        if (!hash) return false;

        if (actionId === 'resume') return this._postWithFallback('/api/v2/torrents/start', '/api/v2/torrents/resume', { hashes: hash });
        if (actionId === 'pause') return this._postWithFallback('/api/v2/torrents/stop', '/api/v2/torrents/pause', { hashes: hash });
        if (actionId === 'force-start') return this._postWithFallback('/api/v2/torrents/setForceStart', '/api/v2/torrents/setForceStart', { hashes: hash, value: 'true' });
        if (actionId === 'recheck') return this._postWithFallback('/api/v2/torrents/recheck', '/api/v2/torrents/recheck', { hashes: hash });
        if (actionId === 'open-folder') {
            const target = item.extra.contentPath || item.extra.savePath;
            if (target) {
                await API.appAPI.openPath(target);
                return true;
            }
        }
        if (actionId === 'metadata') {
            await API.appAPI.showFileMetadata({
                ...item,
                name: `${item.name}.json`,
                extra: { ...(item.extra || {}), virtualText: true }
            });
            return true;
        }
        if (actionId === 'delete') return this._postWithFallback('/api/v2/torrents/delete', '/api/v2/torrents/delete', { hashes: hash, deleteFiles: 'false' });
        if (actionId === 'delete-data') return this._postWithFallback('/api/v2/torrents/delete', '/api/v2/torrents/delete', { hashes: hash, deleteFiles: 'true' });
        return false;
    },

    getCommands() {
        return [
            { id: 'qbittorrent.credentials', label: 'qBittorrent: Credentials', shortLabel: 'Credentials', icon: 'key', execute: async () => API.appAPI.showDialog(id) },
            {
                id: 'qbittorrent.open',
                label: 'qBittorrent: Open Monitor',
                icon: 'download',
                execute: async () => API.appAPI.navigate('qbit://')
            },
            {
                id: 'qbittorrent.clearCache',
                label: 'qBittorrent: Clear Cache',
                icon: 'database',
                execute: async () => {
                    this._cache.clear();
                    API.appAPI.showProgress('qBittorrent cache cleared', 100);
                }
            },
            {
                id: 'qbittorrent.startLiveRefresh',
                label: 'qBittorrent: Start Live Refresh',
                icon: 'play',
                execute: async () => {
                    if (this._liveRefreshTimer) clearInterval(this._liveRefreshTimer);
                    if (this._liveTaskId) API.appAPI.finishBackgroundTask(this._liveTaskId);
                    this._stopLiveTorrentTasks();
                    const seconds = Math.max(2, Number(this._configValue('liveRefreshSeconds', 5)) || 5);
                    this._liveTaskId = null;
                    this._cache.clear();
                    API.appAPI.refresh();
                    this._updateLiveRefreshTask(await this._syncLiveTorrentTasks(), seconds);
                    this._liveRefreshTimer = setInterval(async () => {
                        try {
                            this._cache.clear();
                            API.appAPI.refresh();
                            this._updateLiveRefreshTask(await this._syncLiveTorrentTasks(), seconds);
                        } catch (err) {
                            API.error('qBittorrent live refresh failed', err);
                        }
                    }, seconds * 1000);
                    API.appAPI.showProgress(`qBittorrent live refresh every ${seconds}s`, 100);
                }
            },
            {
                id: 'qbittorrent.stopLiveRefresh',
                label: 'qBittorrent: Stop Live Refresh',
                icon: 'warning',
                execute: async () => {
                    if (this._liveRefreshTimer) clearInterval(this._liveRefreshTimer);
                    this._liveRefreshTimer = null;
                    if (this._liveTaskId) API.appAPI.finishBackgroundTask(this._liveTaskId);
                    this._liveTaskId = null;
                    this._stopLiveTorrentTasks();
                    API.appAPI.showProgress('qBittorrent live refresh stopped', 100);
                }
            }
        ];
    }
};

API.log('qBittorrent Monitor Plugin Initializing...');
self.provider = provider;
return provider;
