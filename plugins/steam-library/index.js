const provider = {
    id: 'steam-library',
    name: 'Steam Library',
    scheme: 'steam',
    type: 'filesystem',
    icon: 'steam',
    capabilities: {
        readonly: true,
        no_stream: true,
        preferredViewMode: 'thumbnails',
        description: 'Browse installed Steam games and local library metadata.'
    },
    customColumns: {
        steam_appid: { label: 'AppID', width: 90, type: 'string' },
        steam_location: { label: 'Install Location', width: 260, type: 'string' },
        steam_last_played: { label: 'Last Played', width: 150, type: 'date' }
    },
    i18n: {
        en: {
            'columns.steam_appid': 'AppID',
            'columns.steam_location': 'Install Location',
            'columns.steam_last_played': 'Last Played'
        }
    },

    getConfigSchema() {
        return [
            {
                id: 'steamPath',
                type: 'string',
                label: 'Steam root path',
                description: 'Optional. Example: C:\\Program Files (x86)\\Steam'
            }
        ];
    },

    _cache: null,
    _cacheAt: 0,

    _parsePath(path) {
        if (!/^steam:/i.test(String(path || 'steam://'))) throw new Error('[NOT_FOUND] Unsupported Steam path.');
        let clean = String(path || '').replace(/^steam:[/\\]*/i, '').replace(/\\/g, '/');
        clean = clean.replace(/^\/+/, '').replace(/\/+$/, '');
        let parts;
        try { parts = clean ? clean.split('/').filter(Boolean).map(decodeURIComponent) : []; }
        catch (_) { throw new Error('[NOT_FOUND] Invalid Steam path encoding.'); }
        if (parts.some(part => part.split(/[/\\]/).some(segment => segment === '.' || segment === '..') || /[\x00-\x1f]/.test(part))) throw new Error('[NOT_FOUND] Invalid Steam path.');
        return parts;
    },

    _join(...parts) {
        return parts.filter(Boolean).join('\\').replace(/\\+/g, '\\');
    },

    _formatDate(epochSeconds) {
        const n = Number(epochSeconds || 0);
        if (!n) return '';
        return new Date(n * 1000).toISOString();
    },

    _classifyApp(app) {
        const haystack = `${app.name} ${app.installPath}`.toLowerCase();
        if (haystack.includes('soundtrack') || haystack.includes(' ost')) return 'soundtrack';
        if (
            haystack.includes('server') ||
            haystack.includes('sdk') ||
            haystack.includes('tool') ||
            haystack.includes('benchmark') ||
            haystack.includes('editor')
        ) {
            return 'tool';
        }
        return 'game';
    },

    _parseKeyValues(content) {
        const values = {};
        const re = /"([^"]+)"\s+"([^"]*)"/g;
        let match;
        while ((match = re.exec(content))) {
            values[match[1]] = match[2].replace(/\\\\/g, '\\');
        }
        return values;
    },

    _parseLibraryFolders(content, fallbackRoot) {
        const libraries = new Set();
        if (fallbackRoot) libraries.add(fallbackRoot);

        const pathRe = /"path"\s+"([^"]+)"/g;
        let match;
        while ((match = pathRe.exec(content))) {
            libraries.add(match[1].replace(/\\\\/g, '\\'));
        }

        return Array.from(libraries);
    },

    async _firstExistingPath(paths) {
        for (const path of paths) {
            if (!path) continue;
            try {
                if (await API.appAPI.pathExists(path)) return path;
            } catch (_) {
                // Keep scanning likely candidates.
            }
        }
        return null;
    },

    async _findSteamRoot() {
        const configured = config?.steamPath;
        return this._firstExistingPath([
            configured,
            'C:\\Program Files (x86)\\Steam',
            'C:\\Program Files\\Steam'
        ]);
    },

    async _findArtwork(steamRoot, appid) {
        const cacheDir = this._join(steamRoot, 'appcache', 'librarycache');
        const appCacheDir = this._join(cacheDir, appid);
        const imageNameScore = (name) => {
            const lower = String(name || '').toLowerCase();
            if (lower.includes('library_600x900')) return 1000;
            if (lower.includes('library_capsule')) return 920;
            if (lower.includes('portrait')) return 900;
            if (lower.includes('boxart')) return 880;
            if (lower.includes('cover')) return 860;
            if (lower.includes('capsule')) return 780;
            if (lower.includes('header')) return 260;
            if (lower.includes('hero') && !lower.includes('blur')) return 180;
            if (lower.includes('logo')) return 80;
            if (lower.includes('icon')) return 20;
            if (/\.(png|jpe?g)$/i.test(lower)) return 10;
            return 0;
        };
        const imageDimensionScore = async (path) => {
            try {
                const dimensions = await API.appAPI.getImageDimensions(path);
                const width = Number(dimensions?.width || 0);
                const height = Number(dimensions?.height || 0);
                if (!width || !height) return 0;
                const aspect = width / height;
                const area = width * height;
                const posterDistance = Math.abs(aspect - (2 / 3));
                const posterBonus = Math.max(0, 420 - posterDistance * 700);
                const largeBonus = Math.min(160, area / 3500);
                const widePenalty = aspect > 1.05 ? 520 + (aspect - 1.05) * 160 : 0;
                const tinyPenalty = width <= 64 && height <= 64 ? 900 : 0;
                return posterBonus + largeBonus - widePenalty - tinyPenalty;
            } catch (_) {
                return 0;
            }
        };
        const normalizeImageEntry = (entry, parentPath) => {
            if (!entry || entry.is_dir || !/\.(png|jpe?g)$/i.test(entry.name) || /blur/i.test(entry.name)) return null;
            const path = entry.path || this._join(parentPath, entry.name);
            return { name: entry.name, path };
        };
        const addCandidate = (candidates, path) => {
            if (!path || !/\.(png|jpe?g)$/i.test(path) || /blur/i.test(path)) return;
            const normalized = path.toLowerCase();
            if (candidates.some(candidate => candidate.path.toLowerCase() === normalized)) return;
            const name = path.split(/[\\/]/).pop() || path;
            candidates.push({ name, path });
        };
        const bestImageEntry = async (entries) => {
            const scored = [];
            for (const entry of entries) {
                const nameScore = imageNameScore(entry.name);
                const hashBonus = /[\\/][a-f0-9]{40}[\\/]/i.test(entry.path) ? 20 : 0;
                const dimensionsScore = await imageDimensionScore(entry.path);
                scored.push({
                    ...entry,
                    _score: nameScore + hashBonus + dimensionsScore
                });
            }
            return scored.sort((a, b) => b._score - a._score)[0];
        };
        const candidates = [];
        [
            this._join(appCacheDir, 'library_600x900.jpg'),
            this._join(appCacheDir, 'library_600x900.png'),
            this._join(appCacheDir, 'library_capsule.jpg'),
            this._join(appCacheDir, 'library_capsule.png'),
            this._join(appCacheDir, 'portrait.jpg'),
            this._join(appCacheDir, 'portrait.png'),
            this._join(appCacheDir, 'header.jpg'),
            this._join(appCacheDir, 'header.png'),
            this._join(appCacheDir, 'library_header.jpg'),
            this._join(appCacheDir, 'library_header.png'),
            this._join(appCacheDir, 'hero.jpg'),
            this._join(appCacheDir, 'hero.png'),
            this._join(appCacheDir, 'library_hero.jpg'),
            this._join(appCacheDir, 'library_hero.png'),
            this._join(appCacheDir, 'icon.jpg'),
            this._join(appCacheDir, 'icon.png'),
            this._join(appCacheDir, 'logo.png'),
            this._join(cacheDir, `${appid}`, 'library_600x900.jpg'),
            this._join(cacheDir, `${appid}`, 'library_capsule.jpg'),
            `${appid}_library_600x900.jpg`,
            `${appid}_library_600x900.png`,
            `${appid}_header.jpg`,
            `${appid}_header.png`,
            `${appid}_icon.jpg`,
            `${appid}_icon.png`,
            `${appid}.jpg`
        ]
            .map(candidate => candidate.includes('\\') ? candidate : this._join(cacheDir, candidate))
            .forEach(path => addCandidate(candidates, path));

        for (const candidate of [...candidates]) {
            try {
                if (!(await API.appAPI.pathExists(candidate.path))) {
                    const index = candidates.findIndex(existing => existing.path === candidate.path);
                    if (index >= 0) candidates.splice(index, 1);
                }
            } catch (_) {
                const index = candidates.findIndex(existing => existing.path === candidate.path);
                if (index >= 0) candidates.splice(index, 1);
            }
        }

        try {
            const nested = await API.appAPI.readDirectory(appCacheDir);
            const childDirs = nested.filter(entry => entry.is_dir).slice(0, 30);
            for (const child of childDirs) {
                try {
                    const childPath = child.path || this._join(appCacheDir, child.name);
                    const childEntries = await API.appAPI.readDirectory(childPath);
                    for (const entry of childEntries) {
                        const candidate = normalizeImageEntry(entry, childPath);
                        if (candidate) addCandidate(candidates, candidate.path);
                    }
                } catch (_) {
                    // Ignore inaccessible hashed artwork folders.
                }
            }

            for (const entry of nested) {
                const candidate = normalizeImageEntry(entry, appCacheDir);
                if (candidate) addCandidate(candidates, candidate.path);
            }
        } catch (_) {
            // Fall back to a broader flat cache scan.
        }

        try {
            const rootEntries = await API.appAPI.readDirectory(appCacheDir);
            for (const entry of rootEntries) {
                const candidate = normalizeImageEntry(entry, appCacheDir);
                if (candidate) addCandidate(candidates, candidate.path);
            }
        } catch (_) {
            // Ignore.
        }

        try {
            const flat = await API.appAPI.readDirectory(cacheDir);
            for (const entry of flat) {
                if (!entry.name.includes(String(appid))) continue;
                const candidate = normalizeImageEntry(entry, cacheDir);
                if (candidate) addCandidate(candidates, candidate.path);
            }
        } catch (_) {
            // No artwork available.
        }

        const best = await bestImageEntry(candidates);
        if (best?.path) {
            return {
                path: best.path,
                url: await API.appAPI.toAssetUrl(best.path)
            };
        }

        return { path: null, url: null };
    },

    async _scan(force = false) {
        const now = Date.now();
        if (!force && this._cache && now - this._cacheAt < 30000) return this._cache;

        const steamRoot = await this._findSteamRoot();
        if (!steamRoot) {
            throw new Error('[NOT_FOUND] Steam was not found. Set Steam root path in plugin settings.');
        }

        let libraryRoots = [steamRoot];
        const libraryVdf = this._join(steamRoot, 'steamapps', 'libraryfolders.vdf');
        try {
            const content = await API.appAPI.readTextFile(libraryVdf);
            libraryRoots = this._parseLibraryFolders(content, steamRoot);
        } catch (err) {
            API.error('Unable to read Steam libraryfolders.vdf', err);
        }

        const apps = [];
        const libraries = [];
        const workshop = [];

        for (const root of libraryRoots) {
            const steamapps = this._join(root, 'steamapps');
            let entries = [];
            try {
                entries = await API.appAPI.readDirectory(steamapps);
            } catch (_) {
                continue;
            }

            const libraryApps = [];
            for (const entry of entries) {
                if (entry.is_dir || !/^appmanifest_\d+\.acf$/i.test(entry.name)) continue;

                try {
                    const content = await API.appAPI.readTextFile(entry.path || this._join(steamapps, entry.name));
                    const values = this._parseKeyValues(content);
                    const appid = values.appid || entry.name.match(/\d+/)?.[0];
                    if (!appid || !values.name) continue;

                    const installPath = this._join(steamapps, 'common', values.installdir || values.name);
                    const workshopPath = this._join(steamapps, 'workshop', 'content', appid);
                    const hasWorkshop = await API.appAPI.pathExists(workshopPath).catch(() => false);
                    const artwork = await this._findArtwork(steamRoot, appid);
                    const app = {
                        appid,
                        name: values.name,
                        installDir: values.installdir || '',
                        installPath,
                        libraryPath: root,
                        size: Number(values.SizeOnDisk || values.sizeondisk || 0),
                        lastPlayed: Number(values.LastPlayed || values.lastplayed || 0),
                        lastUpdated: Number(values.LastUpdated || values.lastupdated || 0),
                        workshopPath: hasWorkshop ? workshopPath : null,
                        artworkPath: artwork.path,
                        thumbnailUrl: artwork.url
                    };
                    app.kind = this._classifyApp(app);
                    apps.push(app);
                    libraryApps.push(app.appid);

                    if (hasWorkshop) {
                        workshop.push({
                            appid: app.appid,
                            name: `${app.name} Workshop`,
                            path: workshopPath,
                            size: 0
                        });
                    }
                } catch (err) {
                    API.error('Unable to parse Steam app manifest', entry.name, err);
                }
            }

            libraries.push({
                path: root,
                name: root,
                appCount: libraryApps.length,
                size: apps.filter(app => app.libraryPath === root).reduce((total, app) => total + app.size, 0)
            });
        }

        apps.sort((a, b) => a.name.localeCompare(b.name));
        this._cache = { steamRoot, libraries, apps, workshop };
        this._cacheAt = now;
        return this._cache;
    },

    _categoryItem(name, path, attributes) {
        return {
            name,
            path,
            is_dir: true,
            size: 0,
            modified: new Date().toISOString(),
            attributes
        };
    },

    _appItem(app) {
        return {
            name: app.name,
            path: `steam://app/${encodeURIComponent(app.appid)}`,
            is_dir: false,
            size: new TextEncoder().encode(JSON.stringify(app, null, 2)).length,
            modified: this._formatDate(app.lastUpdated) || new Date().toISOString(),
            attributes: app.kind,
            extra: {
                steam_appid: app.appid,
                steam_location: app.installPath,
                steam_last_played: this._formatDate(app.lastPlayed),
                appid: app.appid,
                installPath: app.installPath,
                libraryPath: app.libraryPath,
                workshopPath: app.workshopPath,
                artworkPath: app.artworkPath,
                thumbnailUrl: app.thumbnailUrl,
                kind: app.kind
            }
        };
    },

    async readDir(path) {
        const parts = this._parsePath(path);
        const data = await this._scan();

        if (parts.length === 0) {
            return [
                this._categoryItem('Installed Games', 'steam://installed', 'games'),
                this._categoryItem('Tools / Utilities', 'steam://tools', 'tools'),
                this._categoryItem('Soundtracks', 'steam://soundtracks', 'audio'),
                this._categoryItem('Workshop Content', 'steam://workshop', 'workshop'),
                this._categoryItem('Multiple Library Drives', 'steam://libraries', 'drives')
            ];
        }

        const section = parts[0];
        if (section === 'installed') {
            return data.apps.filter(app => app.kind === 'game').map(app => this._appItem(app));
        }
        if (section === 'tools') {
            return data.apps.filter(app => app.kind === 'tool').map(app => this._appItem(app));
        }
        if (section === 'soundtracks') {
            return data.apps.filter(app => app.kind === 'soundtrack').map(app => this._appItem(app));
        }
        if (section === 'workshop') {
            return data.workshop.map(item => ({
                name: item.name,
                path: `steam://workshop/${encodeURIComponent(item.appid)}`,
                is_dir: false,
                size: item.size,
                modified: new Date().toISOString(),
                attributes: 'workshop',
                extra: { steam_appid: item.appid, steam_location: item.path, fullPath: item.path }
            }));
        }
        if (section === 'libraries') {
            return data.libraries.map((library, index) => ({
                name: library.name,
                path: `steam://libraries/${encodeURIComponent(library.path)}`,
                is_dir: false,
                size: 0,
                modified: new Date().toISOString(),
                attributes: `${library.appCount} apps`,
                extra: { steam_location: library.path, fullPath: library.path }
            }));
        }

        throw new Error('[NOT_FOUND] Steam folder does not exist.');
    },

    async getStat(path) {
        const parts = this._parsePath(path);
        if (parts[0] === 'app') {
            const data = await this._scan();
            const app = data.apps.find(candidate => candidate.appid === parts[1]);
            if (!app) throw new Error('[NOT_FOUND] Installed Steam app was not found.');
            return this._appItem(app);
        }
        if (parts.length > 1) {
            const target = await this._localTarget(parts);
            return { size: 0, is_dir: false, modified: '1970-01-01T00:00:00.000Z', path, name: target };
        }
        if (parts.length && !['installed','tools','soundtracks','workshop','libraries'].includes(parts[0])) throw new Error('[NOT_FOUND] Steam folder does not exist.');
        return { size: 0, is_dir: true, modified: new Date().toISOString() };
    },

    async getFolderSize(path) {
        const parts = this._parsePath(path);
        if (parts.length > 1) { await this.getStat(path); return 0; }
        if (parts.length && !['installed','tools','soundtracks','workshop','libraries'].includes(parts[0])) throw new Error('[NOT_FOUND] Steam folder does not exist.');
        const data = await this._scan();
        if (parts[0] === 'installed') return data.apps.filter(app => app.kind === 'game').reduce((total, app) => total + app.size, 0);
        if (parts[0] === 'tools') return data.apps.filter(app => app.kind === 'tool').reduce((total, app) => total + app.size, 0);
        if (parts[0] === 'soundtracks') return data.apps.filter(app => app.kind === 'soundtrack').reduce((total, app) => total + app.size, 0);
        return data.apps.reduce((total, app) => total + app.size, 0);
    },

    async readFile(path) {
        const parts = this._parsePath(path);
        if (parts[0] !== 'app') throw new Error('[UNSUPPORTED] Use Open folder for local Steam locations.');

        const data = await this._scan();
        const app = data.apps.find(candidate => candidate.appid === parts[1]);
        if (!app) throw new Error('[NOT_FOUND] Installed Steam app was not found.');
        return JSON.stringify(app, null, 2);
    },

    async getThumbnail(path) {
        const parts = this._parsePath(path);
        if (parts[0] !== 'app') return undefined;
        const data = await this._scan();
        return data.apps.find(candidate => candidate.appid === parts[1])?.thumbnailUrl;
    },

    async getMetadata(path) {
        const parts = this._parsePath(path);
        if (parts[0] !== 'app') return undefined;
        const data = await this._scan();
        const app = data.apps.find(candidate => candidate.appid === parts[1]);
        if (!app) return undefined;
        return {
            appid: app.appid,
            title: app.name,
            type: app.kind,
            installPath: app.installPath,
            libraryPath: app.libraryPath,
            sizeOnDisk: app.size,
            lastPlayed: this._formatDate(app.lastPlayed),
            lastUpdated: this._formatDate(app.lastUpdated),
            workshopPath: app.workshopPath
        };
    },

    async resolvePath(path) {
        const parts = this._parsePath(path);
        const crumbs = [{ name: 'Steam Library', path: 'steam://' }];
        const labels = {
            installed: 'Installed Games',
            tools: 'Tools / Utilities',
            soundtracks: 'Soundtracks',
            workshop: 'Workshop Content',
            libraries: 'Multiple Library Drives',
            app: 'Game Metadata'
        };
        if (parts[0]) crumbs.push({ name: labels[parts[0]] || parts[0], path: `steam://${parts[0]}` });
        return crumbs;
    },

    async executeItem(item) {
        const parts = this._parsePath(item?.path);
        if (parts.length === 2 && ['libraries','workshop'].includes(parts[0])) {
            await API.appAPI.openPath(await this._localTarget(parts)); return true;
        }
        const appid = item?.extra?.appid;
        if (!appid || !/^\d+$/.test(appid)) return false;
        await API.appAPI.openUrl(`steam://run/${appid}`);
        return true;
    },

    async getItemActions(item) {
        const parts = this._parsePath(item?.path);
        if (parts.length === 2 && ['libraries','workshop'].includes(parts[0])) return [{ id: 'steam.open-local', label: 'Open folder', icon: 'folder' }];
        const appid = item?.extra?.appid;
        if (!appid) return [];

        const actions = [
            { id: 'launch', label: 'Launch Game', icon: 'play', primary: true },
            { id: 'open-folder', label: 'Open Install Folder', icon: 'folder' },
            { id: 'open-client', label: 'Open in Steam Client', icon: 'external' },
            { id: 'metadata', label: 'View Game Metadata', icon: 'info' }
        ];

        if (item.extra?.workshopPath) {
            actions.push({ id: 'browse-workshop', label: 'Browse Workshop Content', icon: 'folder' });
        }

        return actions;
    },

    async executeItemAction(actionId, item) {
        if (actionId === 'steam.open-local') { await API.appAPI.openPath(await this._localTarget(this._parsePath(item?.path))); return true; }
        const appid = item?.extra?.appid;
        if (!appid || !/^\d+$/.test(appid)) return false;

        if (actionId === 'launch') {
            await API.appAPI.openUrl(`steam://run/${appid}`);
            return true;
        }
        if (actionId === 'open-folder' && item.extra?.installPath) {
            await API.appAPI.openPath(item.extra.installPath);
            return true;
        }
        if (actionId === 'open-client') {
            await API.appAPI.openUrl(`steam://nav/games/details/${appid}`);
            return true;
        }
        if (actionId === 'metadata') {
            await API.appAPI.showFileMetadata({
                ...item,
                name: `${item.name}.json`,
                path: `steam://app/${encodeURIComponent(appid)}`,
                extra: {
                    ...(item.extra || {}),
                    virtualText: true
                }
            });
            return true;
        }
        if (actionId === 'browse-workshop' && item.extra?.workshopPath) {
            await API.appAPI.openPath(item.extra.workshopPath);
            return true;
        }

        return false;
    },
    async _localTarget(parts) {
        const data = await this._scan();
        const target = parts.length === 2 && parts[0] === 'libraries' ? data.libraries.find(item => item.path === parts[1])?.path
            : parts.length === 2 && parts[0] === 'workshop' ? data.workshop.find(item => item.appid === parts[1])?.path : null;
        if (!target) throw new Error('[NOT_FOUND] Steam location was not found.');
        return target;
    }
};

API.log('Steam Library Plugin Initializing...');
self.provider = provider;
return provider;
