const provider = {
    id: 'yts',
    name: 'YTS',
    scheme: 'yts',
    type: 'filesystem',
    icon: 'video',
    capabilities: {
        readonly: true,
        no_stream: true,
        preferredViewMode: 'thumbnails',
        description: 'Browse YTS movie torrents with posters, metadata, and magnet actions.'
    },

    customColumns: {
        yts_year: { label: 'i18n:columns.yts_year', width: 70, type: 'number' },
        yts_rating: { label: 'i18n:columns.yts_rating', width: 70, type: 'number' },
        yts_runtime: { label: 'i18n:columns.yts_runtime', width: 90, type: 'number' },
        yts_quality: { label: 'i18n:columns.yts_quality', width: 90, type: 'string' },
        yts_codec: { label: 'i18n:columns.yts_codec', width: 90, type: 'string' },
        yts_torrent_size: { label: 'i18n:columns.yts_torrent_size', width: 95, type: 'string' },
        yts_seeds: { label: 'i18n:columns.yts_seeds', width: 70, type: 'number' },
        yts_peers: { label: 'i18n:columns.yts_peers', width: 70, type: 'number' },
        yts_genres: { label: 'i18n:columns.yts_genres', width: 180, type: 'string' }
    },

    i18n: {
        en: {
            'columns.yts_year': 'Year',
            'columns.yts_rating': 'Rating',
            'columns.yts_runtime': 'Runtime',
            'columns.yts_quality': 'Quality',
            'columns.yts_codec': 'Codec',
            'columns.yts_torrent_size': 'Torrent Size',
            'columns.yts_seeds': 'Seeds',
            'columns.yts_peers': 'Peers',
            'columns.yts_genres': 'Genres'
        },
        es: {
            'columns.yts_year': 'Ano',
            'columns.yts_rating': 'Puntaje',
            'columns.yts_runtime': 'Duracion',
            'columns.yts_quality': 'Calidad',
            'columns.yts_codec': 'Codec',
            'columns.yts_torrent_size': 'Tamano',
            'columns.yts_seeds': 'Semillas',
            'columns.yts_peers': 'Pares',
            'columns.yts_genres': 'Generos'
        }
    },

    _cache: new Map(),
    _movieCache: new Map(),
    _cacheSeq: 0,
    _qbCookie: '',

    _categories: {
        'last-additions': {
            name: 'Last Additions',
            path: 'yts://last-additions@1',
            params: { sort_by: 'date_added', order_by: 'desc' }
        },
        'last-4k': {
            name: 'Last 4K',
            path: 'yts://last-4k@1',
            params: { quality: '2160p', sort_by: 'date_added', order_by: 'desc' }
        },
        trending: {
            name: 'Trending',
            path: 'yts://trending@1',
            params: { sort_by: 'download_count', order_by: 'desc' }
        },
        'most-seeded': {
            name: 'Most Seeded',
            path: 'yts://most-seeded@1',
            params: { sort_by: 'seeds', order_by: 'desc' }
        },
        search: {
            name: 'Search Results',
            path: 'yts://search',
            params: { sort_by: 'date_added', order_by: 'desc' }
        }
    },

    _trackers: [
        'udp://tracker.opentrackr.org:1337/announce',
        'udp://tracker.torrent.eu.org:451/announce',
        'udp://tracker.dler.org:6969/announce',
        'udp://open.stealth.si:80/announce',
        'udp://open.demonii.com:1337/announce',
        'https://tracker.moeblog.cn:443/announce',
        'udp://open.dstud.io:6969/announce',
        'udp://tracker.srv00.com:6969/announce',
        'https://tracker.zhuqiy.com:443/announce',
        'https://tracker.pmman.tech:443/announce'
    ],

    getConfigSchema() {
        return [
            {
                id: 'apiBaseUrl',
                type: 'string',
                label: 'API base URL',
                description: 'YTS-compatible API v2 base URL.',
                defaultValue: 'https://movies-api.accel.li/api/v2/'
            },
            {
                id: 'pageSize',
                type: 'number',
                label: 'Page size',
                description: 'Results per page. YTS supports 1 to 50.',
                defaultValue: 50
            },
            {
                id: 'cacheTtlMinutes',
                type: 'number',
                label: 'List cache minutes',
                description: 'How long category/list responses stay cached.',
                defaultValue: 15
            },
            {
                id: 'minimumRating',
                type: 'number',
                label: 'Minimum rating',
                description: 'Optional minimum IMDb rating filter for category folders.',
                defaultValue: 0
            },
            {
                id: 'qbittorrentUrl',
                type: 'string',
                label: 'qBittorrent URL',
                description: 'WebUI address, usually http://localhost:8080.',
                defaultValue: 'http://localhost:8080'
            },
            {
                id: 'qbittorrentUsername',
                type: 'string',
                label: 'qBittorrent username',
                description: 'Optional. Leave blank if WebUI auth is bypassed for localhost.'
            },
            {
                id: 'qbittorrentPassword',
                type: 'password',
                label: 'qBittorrent password',
                description: 'Optional WebUI password.'
            },
            {
                id: 'qbittorrentCategory',
                type: 'string',
                label: 'qBittorrent category',
                description: 'Optional category applied when adding torrents.',
                defaultValue: 'movies'
            },
            {
                id: 'qbittorrentTags',
                type: 'string',
                label: 'qBittorrent tags',
                description: 'Comma-separated tags.',
                defaultValue: 'yts,max-commander'
            },
            {
                id: 'qbittorrentSavePath',
                type: 'string',
                label: 'qBittorrent save path',
                description: 'Optional download folder on the qBittorrent machine.'
            },
            {
                id: 'addPaused',
                type: 'boolean',
                label: 'Add paused',
                description: 'Add torrents in a stopped/paused state.',
                defaultValue: false
            },
            {
                id: 'sequentialDownload',
                type: 'boolean',
                label: 'Sequential download',
                description: 'Ask qBittorrent to download pieces sequentially.',
                defaultValue: false
            },
            {
                id: 'firstLastPiecePriority',
                type: 'boolean',
                label: 'Prioritize first and last pieces',
                description: 'Useful for quicker metadata/playback probing.',
                defaultValue: false
            },
            {
                id: 'fallbackOpenMagnet',
                type: 'boolean',
                label: 'Open magnet if WebUI add fails',
                description: 'Fallback to the OS magnet handler when direct qBittorrent add is blocked.',
                defaultValue: true
            }
        ];
    },

    _configValue(key, fallback) {
        const value = config && Object.prototype.hasOwnProperty.call(config, key) ? config[key] : undefined;
        if (value === undefined || value === null || value === '') return fallback;
        return value;
    },

    _apiBase() {
        const value = String(this._configValue('apiBaseUrl', 'https://movies-api.accel.li/api/v2/')).trim();
        return value.endsWith('/') ? value : `${value}/`;
    },

    _pageSize() {
        const raw = Number(this._configValue('pageSize', 50));
        if (!Number.isFinite(raw)) return 50;
        return Math.max(1, Math.min(50, Math.floor(raw)));
    },

    _listTtlMs() {
        const minutes = Number(this._configValue('cacheTtlMinutes', 15));
        const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : 15;
        return safe * 60 * 1000;
    },

    _parsePath(path) {
        let clean = String(path || '').replace(/^yts:[/\\]*/i, '').replace(/\\/g, '/');
        clean = clean.replace(/^\/+/, '').replace(/\/+$/, '');
        return clean ? clean.split('/').filter(Boolean).map(decodeURIComponent) : [];
    },

    _parsePageSegment(segment) {
        const match = String(segment || '').match(/^([a-z0-9-]+)@(\d+)$/i);
        if (!match) return null;
        return {
            categoryId: match[1],
            page: Math.max(1, Number(match[2] || 1))
        };
    },

    _parseRoute(parts) {
        const first = String(parts[0] || '');
        if (first === 'search') {
            const movieIndex = parts.findIndex(part => String(part).startsWith('movie-'));
            const end = movieIndex >= 0 ? movieIndex : parts.length;
            const queryParts = parts.slice(1, end);
            let page = 1;

            if (queryParts.length) {
                const last = String(queryParts[queryParts.length - 1] || '');
                const match = last.match(/^(.*)@(\d+)$/);
                if (match) {
                    queryParts[queryParts.length - 1] = match[1];
                    page = Math.max(1, Number(match[2] || 1));
                }
            }

            const query = queryParts
                .filter(Boolean)
                .join(' ')
                .replace(/\s+/g, ' ')
                .trim();

            return {
                categoryId: 'search',
                page,
                query,
                movieIndex: movieIndex >= 0 ? movieIndex : end
            };
        }

        const pageRoute = this._parsePageSegment(first);
        if (pageRoute) {
            return { ...pageRoute, query: '', movieIndex: 1 };
        }

        if (this._categories[first]) {
            const pageIndex = parts.indexOf('page');
            const page = pageIndex >= 0 ? Math.max(1, Number(parts[pageIndex + 1] || 1)) : 1;
            return { categoryId: first, page, query: '', movieIndex: 1 };
        }

        return null;
    },

    _categoryPagePath(categoryId, page, query = '') {
        if (categoryId === 'search') {
            const cleanQuery = String(query || '').replace(/\s+/g, ' ').trim();
            return cleanQuery
                ? `yts://search/${encodeURIComponent(cleanQuery)}@${Math.max(1, Number(page || 1))}`
                : 'yts://search';
        }
        return `yts://${categoryId}@${Math.max(1, Number(page || 1))}`;
    },

    _moviePath(categoryId, page, movieId, query = '') {
        return `${this._categoryPagePath(categoryId, page, query)}/movie-${encodeURIComponent(movieId)}`;
    },

    _torrentPath(categoryId, page, movieId, hash, query = '') {
        return `${this._moviePath(categoryId, page, movieId, query)}/torrent-${encodeURIComponent(hash)}`;
    },

    _suggestionsPath(movieId) {
        return `yts://suggestions-${encodeURIComponent(movieId)}@1`;
    },

    _url(endpoint, params = {}) {
        const url = new URL(endpoint, this._apiBase());
        const sorted = Object.entries(params)
            .filter(([, value]) => value !== undefined && value !== null && value !== '')
            .sort(([a], [b]) => a.localeCompare(b));
        for (const [key, value] of sorted) {
            url.searchParams.set(key, String(value));
        }
        return url;
    },

    _cacheGet(key) {
        const entry = this._cache.get(key);
        if (!entry) return undefined;
        if (entry.expiresAt <= Date.now()) {
            this._cache.delete(key);
            return undefined;
        }
        entry.seq = ++this._cacheSeq;
        return entry.value;
    },

    _cacheSet(key, value, ttlMs) {
        this._cache.set(key, {
            value,
            expiresAt: Date.now() + ttlMs,
            seq: ++this._cacheSeq
        });
        this._trimCache();
    },

    _trimCache() {
        const max = 200;
        if (this._cache.size <= max) return;
        const entries = Array.from(this._cache.entries()).sort((a, b) => a[1].seq - b[1].seq);
        for (const [key] of entries.slice(0, this._cache.size - max)) {
            this._cache.delete(key);
        }
    },

    async _fetchJson(endpoint, params = {}, ttlMs = this._listTtlMs()) {
        const url = this._url(endpoint, params);
        const key = url.toString();
        const cached = this._cacheGet(key);
        if (cached !== undefined) return cached;

        API.log('YTS fetch', key);
        const response = await fetch(key, { headers: { Accept: 'application/json' } });
        if (!response.ok) {
            throw new Error(`YTS API error: ${response.status} ${response.statusText}`);
        }
        const data = await response.json();
        if (data && data.status && data.status !== 'ok') {
            throw new Error(data.status_message || 'YTS API returned an error');
        }
        this._cacheSet(key, data, ttlMs);
        return data;
    },

    _categoryItem(id) {
        const category = this._categories[id];
        return {
            name: category.name,
            path: category.path,
            is_dir: true,
            size: 0,
            modified: new Date().toISOString(),
            attributes: 'category',
            extra: {
                yts_category: id
            }
        };
    },

    _movieTitle(movie) {
        if (!movie) return 'Movie';
        const title = movie.title_long || movie.title || 'Untitled';
        if (movie.year && !String(title).includes(String(movie.year))) {
            return `${title} (${movie.year})`;
        }
        return title;
    },

    _qualitySummary(movie) {
        const qualities = (movie.torrents || []).map(torrent => torrent.quality).filter(Boolean);
        return Array.from(new Set(qualities)).join(' / ');
    },

    _bestTorrent(movie) {
        const torrents = Array.isArray(movie?.torrents) ? movie.torrents : [];
        if (!torrents.length) return null;
        return torrents.slice().sort((a, b) => {
            const seedDelta = Number(b.seeds || 0) - Number(a.seeds || 0);
            if (seedDelta) return seedDelta;
            return this._parseSizeBytes(b.size) - this._parseSizeBytes(a.size);
        })[0];
    },

    _movieItem(movie, categoryId, page = 1, query = '') {
        this._rememberMovie(movie);
        const best = this._bestTorrent(movie);
        return {
            name: this._movieTitle(movie),
            path: this._moviePath(categoryId, page, movie.id, query),
            is_dir: true,
            size: best ? this._parseSizeBytes(best.size) : 0,
            modified: movie.date_uploaded || (movie.date_uploaded_unix ? new Date(movie.date_uploaded_unix * 1000).toISOString() : new Date().toISOString()),
            attributes: this._qualitySummary(movie) || 'movie',
            extra: {
                yts_id: movie.id,
                yts_category: categoryId,
                yts_page: page,
                yts_query: query,
                yts_year: movie.year || '',
                yts_rating: movie.rating || '',
                yts_runtime: movie.runtime || '',
                yts_quality: this._qualitySummary(movie),
                yts_codec: best?.video_codec || best?.type || '',
                yts_torrent_size: best?.size || '',
                yts_seeds: best?.seeds || '',
                yts_peers: best?.peers || '',
                yts_genres: Array.isArray(movie.genres) ? movie.genres.join(', ') : '',
                imdb_code: movie.imdb_code,
                slug: movie.slug,
                url: movie.url,
                summary: movie.summary || movie.description_full || '',
                language: movie.language,
                mpa_rating: movie.mpa_rating,
                yt_trailer_code: movie.yt_trailer_code,
                thumbnailUrl: movie.large_cover_image || movie.medium_cover_image || movie.background_image,
                background_image: movie.background_image,
                medium_cover_image: movie.medium_cover_image,
                large_cover_image: movie.large_cover_image,
                torrents: movie.torrents || []
            }
        };
    },

    _torrentItem(movie, torrent, categoryId = 'last-additions', page = 1, query = '') {
        const magnetUrl = this._magnet(movie, torrent);
        const nameParts = [
            torrent.quality,
            torrent.type,
            torrent.video_codec,
            torrent.size
        ].filter(Boolean);

        return {
            name: `${nameParts.join(' ')}.torrent`,
            path: this._torrentPath(categoryId, page, movie.id, torrent.hash, query),
            is_dir: false,
            size: this._parseSizeBytes(torrent.size),
            modified: torrent.date_uploaded || (torrent.date_uploaded_unix ? new Date(torrent.date_uploaded_unix * 1000).toISOString() : new Date().toISOString()),
            attributes: `${torrent.seeds || 0}/${torrent.peers || 0}`,
            extra: {
                yts_id: movie.id,
                yts_category: categoryId,
                yts_page: page,
                yts_query: query,
                imdb_code: movie.imdb_code,
                movieTitle: this._movieTitle(movie),
                yts_year: movie.year || '',
                yts_rating: movie.rating || '',
                yts_runtime: movie.runtime || '',
                yts_quality: torrent.quality || '',
                yts_codec: torrent.video_codec || torrent.type || '',
                yts_torrent_size: torrent.size || '',
                yts_seeds: torrent.seeds || 0,
                yts_peers: torrent.peers || 0,
                yts_genres: Array.isArray(movie.genres) ? movie.genres.join(', ') : '',
                hash: torrent.hash,
                magnetUrl,
                torrentUrl: torrent.url,
                thumbnailUrl: movie.large_cover_image || movie.medium_cover_image || movie.background_image,
                movie,
                torrent
            }
        };
    },

    _pageItem(label, categoryId, page, query = '') {
        return {
            name: label,
            path: this._categoryPagePath(categoryId, page, query),
            is_dir: true,
            size: 0,
            modified: new Date().toISOString(),
            attributes: 'paging',
            extra: { yts_category: categoryId, page, query, sortPriority: label === 'Previous Page' ? -2000 : -1990 }
        };
    },

    _rememberMovie(movie) {
        if (!movie || !movie.id) return;
        this._movieCache.set(String(movie.id), movie);
        if (this._movieCache.size > 500) {
            const firstKey = this._movieCache.keys().next().value;
            if (firstKey) this._movieCache.delete(firstKey);
        }
    },

    async _getMovie(movieId) {
        const id = String(movieId || '');
        const cached = this._movieCache.get(id);
        if (cached && cached.torrents) return cached;

        const data = await this._fetchJson('movie_details.json', {
            movie_id: id,
            with_images: true,
            with_cast: true
        }, 24 * 60 * 60 * 1000);
        const movie = data?.data?.movie;
        if (!movie) throw new Error(`Movie not found: ${id}`);
        this._rememberMovie(movie);
        return movie;
    },

    _categoryParams(categoryId, page, query = '') {
        const category = this._categories[categoryId];
        if (!category) throw new Error(`Unknown YTS category: ${categoryId}`);

        const params = {
            ...category.params,
            limit: this._pageSize(),
            page
        };

        const minRating = Number(this._configValue('minimumRating', 0));
        if (Number.isFinite(minRating) && minRating > 0) params.minimum_rating = Math.max(0, Math.min(9, Math.floor(minRating)));

        if (categoryId === 'search') {
            const term = String(query || '').trim();
            if (term) params.query_term = term;
        }

        return params;
    },

    async _readCategory(categoryId, page, query = '') {
        const params = this._categoryParams(categoryId, page, query);
        const result = await this._fetchJson('list_movies.json', params, this._listTtlMs());
        const data = result?.data || {};
        const movies = Array.isArray(data.movies) ? data.movies : [];
        const items = [];

        if (page > 1) {
            items.push(this._pageItem('Previous Page', categoryId, page - 1, query));
        }

        for (const movie of movies) {
            items.push(this._movieItem(movie, categoryId, page, query));
        }

        const count = Number(data.movie_count || 0);
        const limit = Number(data.limit || params.limit || this._pageSize());
        const pageNumber = Number(data.page_number || page);
        if (pageNumber * limit < count) {
            items.push(this._pageItem('Next Page', categoryId, page + 1, query));
        }

        if (!items.length && categoryId === 'search' && !params.query_term) {
            items.push({
                name: 'Type a Search in the Path',
                path: 'yts://search-help',
                is_dir: false,
                size: 0,
                modified: new Date().toISOString(),
                attributes: 'hint',
                extra: {
                    virtualText: true,
                    title: 'YTS Search',
                    body: 'Edit the path to search. Example: yts://search/blade runner@1. Spaces are supported; extra slash segments are folded into the query.'
                }
            });
        }

        return items;
    },

    async readDir(path) {
        const parts = this._parsePath(path);
        if (parts.length === 0) {
            return [
                this._categoryItem('last-additions'),
                this._categoryItem('last-4k'),
                this._categoryItem('trending'),
                this._categoryItem('most-seeded'),
                this._categoryItem('search')
            ];
        }

        const route = this._parseRoute(parts);
        if (route && this._categories[route.categoryId] && parts[route.movieIndex]?.startsWith('movie-')) {
            const movieId = parts[route.movieIndex].replace(/^movie-/i, '');
            const movie = await this._getMovie(movieId);
            const torrents = Array.isArray(movie.torrents) ? movie.torrents : [];
            return torrents.map(torrent => this._torrentItem(movie, torrent, route.categoryId, route.page, route.query));
        }

        const suggestionMatch = String(parts[0] || '').match(/^suggestions-(.+)@(\d+)$/i);
        if (suggestionMatch) {
            const data = await this._fetchJson('movie_suggestions.json', { movie_id: suggestionMatch[1] }, 24 * 60 * 60 * 1000);
            const movies = Array.isArray(data?.data?.movies) ? data.data.movies : [];
            return movies.map(movie => this._movieItem(movie, 'suggestions', Number(suggestionMatch[2] || 1)));
        }

        if (route && this._categories[route.categoryId]) {
            return this._readCategory(route.categoryId, route.page, route.query);
        }

        return [];
    },

    async getStat(path) {
        const parts = this._parsePath(path);
        const route = this._parseRoute(parts);
        if (route && parts[route.movieIndex]?.startsWith('movie-') && parts[route.movieIndex + 1]?.startsWith('torrent-')) {
            const movieId = parts[route.movieIndex].replace(/^movie-/i, '');
            const hash = parts[route.movieIndex + 1].replace(/^torrent-/i, '');
            const torrent = await this._findTorrent(movieId, hash);
            return {
                size: this._parseSizeBytes(torrent?.size),
                is_dir: false,
                modified: torrent?.date_uploaded || new Date().toISOString()
            };
        }
        return { size: 0, is_dir: true, modified: new Date().toISOString() };
    },

    async getFolderSize() {
        return 0;
    },

    async readFile(path) {
        const parts = this._parsePath(path);
        if (parts[0] === 'search-help') {
            return 'YTS Search\n\nEdit the path to search.\n\nExamples:\n- yts://search/blade runner@1\n- yts://search/interstellar\n\nIf the path has extra slash segments, the plugin folds them into the search query.';
        }

        const route = this._parseRoute(parts);
        if (route && parts[route.movieIndex]?.startsWith('movie-')) {
            const movieId = parts[route.movieIndex].replace(/^movie-/i, '');
            const movie = await this._getMovie(movieId);
            if (parts[route.movieIndex + 1]?.startsWith('torrent-')) {
                const hash = parts[route.movieIndex + 1].replace(/^torrent-/i, '');
                const torrent = (movie.torrents || []).find(candidate => String(candidate.hash).toLowerCase() === String(hash).toLowerCase());
                return this._formatTorrentMetadata(movie, torrent);
            }
            return this._formatMovieMetadata(movie);
        }

        return 'YTS';
    },

    async getThumbnail(path) {
        const parts = this._parsePath(path);
        const route = this._parseRoute(parts);
        if (route && parts[route.movieIndex]?.startsWith('movie-')) {
            const movie = await this._getMovie(parts[route.movieIndex].replace(/^movie-/i, ''));
            return movie.large_cover_image || movie.medium_cover_image || movie.background_image;
        }
        return undefined;
    },

    async getMetadata(path) {
        const parts = this._parsePath(path);
        const route = this._parseRoute(parts);
        if (!route || !parts[route.movieIndex]?.startsWith('movie-')) return undefined;
        const movie = await this._getMovie(parts[route.movieIndex].replace(/^movie-/i, ''));
        if (parts[route.movieIndex + 1]?.startsWith('torrent-')) {
            const hash = parts[route.movieIndex + 1].replace(/^torrent-/i, '');
            const torrent = (movie.torrents || []).find(candidate => String(candidate.hash).toLowerCase() === String(hash).toLowerCase());
            return {
                title: this._movieTitle(movie),
                quality: torrent?.quality,
                type: torrent?.type,
                codec: torrent?.video_codec,
                size: torrent?.size,
                seeds: torrent?.seeds,
                peers: torrent?.peers,
                hash: torrent?.hash,
                magnetUrl: torrent ? this._magnet(movie, torrent) : undefined,
                torrentUrl: torrent?.url
            };
        }
        return {
            title: this._movieTitle(movie),
            year: movie.year,
            rating: movie.rating,
            runtime: movie.runtime,
            genres: Array.isArray(movie.genres) ? movie.genres.join(', ') : '',
            imdbCode: movie.imdb_code,
            url: movie.url,
            summary: movie.description_full || movie.summary
        };
    },

    async resolvePath(path) {
        const parts = this._parsePath(path);
        const crumbs = [{ name: 'YTS', path: 'yts://' }];
        if (!parts.length) return crumbs;

        const route = this._parseRoute(parts);
        if (route && this._categories[route.categoryId]) {
            crumbs.push({ name: this._categories[route.categoryId].name, path: route.categoryId === 'search' ? 'yts://search' : this._categoryPagePath(route.categoryId, 1) });
            if (route.categoryId === 'search' && route.query) {
                crumbs.push({ name: route.query, path: this._categoryPagePath('search', route.page, route.query) });
            }
            crumbs.push({ name: `Page ${route.page}`, path: this._categoryPagePath(route.categoryId, route.page, route.query) });
            if (parts[route.movieIndex]?.startsWith('movie-')) {
                try {
                    const movie = await this._getMovie(parts[route.movieIndex].replace(/^movie-/i, ''));
                    crumbs.push({ name: this._movieTitle(movie), path: `${this._categoryPagePath(route.categoryId, route.page, route.query)}/${parts[route.movieIndex]}` });
                    if (parts[route.movieIndex + 1]?.startsWith('torrent-')) crumbs.push({ name: 'Torrent', path });
                } catch (_) {
                    crumbs.push({ name: parts[route.movieIndex], path });
                }
            }
            return crumbs;
        }

        if (String(parts[0] || '').startsWith('suggestions-')) {
            crumbs.push({ name: 'Suggestions', path });
            return crumbs;
        }

        return crumbs;
    },

    async executeItem(item) {
        if (item?.extra?.magnetUrl) {
            return this._addOrOpenMagnet(item);
        }
        if (item?.extra?.url) {
            await API.appAPI.openUrl(item.extra.url);
            return true;
        }
        return false;
    },

    async getItemActions(item) {
        const actions = [];
        if (item?.extra?.yts_category === 'search') {
            actions.push({ id: 'search-dialog', label: 'Search YTS', icon: 'search', primary: true });
        }
        if (item?.extra?.magnetUrl) {
            actions.push({ id: 'add-qbit', label: 'Add Magnet to qBittorrent', icon: 'play', primary: true });
            actions.push({ id: 'open-magnet', label: 'Open Magnet Link', icon: 'external' });
        }
        if (item?.extra?.torrentUrl) {
            actions.push({ id: 'download-torrent', label: 'Download Torrent', icon: 'external' });
        }
        if (item?.extra?.url) {
            actions.push({ id: 'open-yts-page', label: 'Open YTS Page', icon: 'external' });
        }
        if (item?.extra?.yt_trailer_code) {
            actions.push({ id: 'open-trailer', label: 'Open Trailer', icon: 'play' });
        }
        if (item?.extra?.yts_id) {
            actions.push({ id: 'suggestions', label: 'Related Movies', icon: 'folder' });
            actions.push({ id: 'metadata', label: 'View Metadata', icon: 'info' });
        }
        return actions;
    },

    async executeItemAction(actionId, item) {
        if (actionId === 'search-dialog') {
            await API.appAPI.showDialog(this.id, { mode: 'search', item });
            return true;
        }
        if (actionId === 'add-qbit') return this._addOrOpenMagnet(item);
        if (actionId === 'open-magnet' && item?.extra?.magnetUrl) {
            await API.appAPI.openUrl(item.extra.magnetUrl);
            return true;
        }
        if (actionId === 'download-torrent' && item?.extra?.torrentUrl) {
            await API.appAPI.openUrl(item.extra.torrentUrl);
            return true;
        }
        if (actionId === 'open-yts-page' && item?.extra?.url) {
            await API.appAPI.openUrl(item.extra.url);
            return true;
        }
        if (actionId === 'open-trailer' && item?.extra?.yt_trailer_code) {
            await API.appAPI.openUrl(`https://www.youtube.com/watch?v=${encodeURIComponent(item.extra.yt_trailer_code)}`);
            return true;
        }
        if (actionId === 'suggestions' && item?.extra?.yts_id) {
            await API.appAPI.navigate(this._suggestionsPath(item.extra.yts_id));
            return true;
        }
        if (actionId === 'metadata') {
            await API.appAPI.showFileMetadata({
                ...item,
                name: `${item.name}.json`,
                path: item.path,
                extra: {
                    ...(item.extra || {}),
                    virtualText: true
                }
            });
            return true;
        }
        return false;
    },

    async getUI(context = {}) {
        const mode = context.mode || 'search';
        if (mode !== 'search') {
            return [
                { type: 'header', id: 'header', title: 'YTS', subtitle: 'Movie torrent catalog' },
                {
                    type: 'list',
                    id: 'quick-links',
                    label: 'Browse',
                    items: [
                        { id: 'last-additions', title: 'Last Additions', subtitle: 'Newest YTS entries', actionId: 'open-path', data: { path: 'yts://last-additions@1' } },
                        { id: 'trending', title: 'Trending', subtitle: 'Most downloaded movies', actionId: 'open-path', data: { path: 'yts://trending@1' } },
                        { id: 'last-4k', title: 'Last 4K', subtitle: 'Newest 2160p entries', actionId: 'open-path', data: { path: 'yts://last-4k@1' } },
                        { id: 'search', title: 'Search', subtitle: 'Open the YTS search form', actionId: 'show-search', data: {} }
                    ]
                }
            ];
        }

        return [
            { type: 'header', id: 'header', title: 'Search YTS', subtitle: 'Find movies and open results as a virtual folder' },
            {
                type: 'form',
                id: 'yts-search-form',
                actionId: 'run-search',
                submitLabel: 'Search',
                closeOnSubmit: true,
                fields: [
                    { id: 'query', type: 'text', label: 'Movie title', placeholder: 'blade runner', required: true }
                ],
                initialValues: {
                    query: context.data?.query || ''
                }
            },
            {
                type: 'notice',
                id: 'search-path-hint',
                tone: 'info',
                title: 'Filesystem path',
                content: 'Search opens a normal YTS path, so paging, thumbnails, columns, metadata, and torrent actions keep working.'
            }
        ];
    },

    async handleUIAction(actionId, data) {
        if (actionId === 'show-search') {
            await API.appAPI.showDialog(this.id, { mode: 'search' });
            return;
        }
        if (actionId === 'open-path' && data?.path) {
            await API.appAPI.navigate(data.path);
            return;
        }
        if (actionId === 'run-search') {
            const query = String(data?.query || '').replace(/\s+/g, ' ').trim();
            if (!query) return;
            await API.appAPI.navigate(this._categoryPagePath('search', 1, query));
        }
    },

    getCommands() {
        return [
            {
                id: 'yts.search',
                label: 'YTS: Search Movies',
                shortLabel: 'Search',
                icon: 'search',
                execute: async () => {
                    API.appAPI.showDialog(this.id, { mode: 'search' });
                }
            },
            {
                id: 'yts.clearCache',
                label: 'YTS: Clear Cache',
                shortLabel: 'Clear Cache',
                icon: 'database',
                execute: async () => {
                    this._cache.clear();
                    this._movieCache.clear();
                    API.appAPI.showProgress('YTS cache cleared', 100);
                }
            },
            {
                id: 'yts.openLastAdditions',
                label: 'YTS: Open Last Additions',
                icon: 'video',
                execute: async () => {
                    API.appAPI.navigate('yts://last-additions@1');
                }
            },
            {
                id: 'yts.openTrending',
                label: 'YTS: Open Trending',
                icon: 'video',
                execute: async () => {
                    API.appAPI.navigate('yts://trending@1');
                }
            }
        ];
    },

    async _findTorrent(movieId, hash) {
        const movie = await this._getMovie(movieId);
        return (movie.torrents || []).find(candidate => String(candidate.hash).toLowerCase() === String(hash || '').toLowerCase());
    },

    _magnet(movie, torrent) {
        const dn = encodeURIComponent(`${this._movieTitle(movie)} ${torrent.quality || ''}`.trim()).replace(/%20/g, '+');
        const trackers = this._trackers.map(tracker => `&tr=${encodeURIComponent(tracker)}`).join('');
        return `magnet:?xt=urn:btih:${torrent.hash}&dn=${dn}${trackers}`;
    },

    async _addOrOpenMagnet(item) {
        const magnetUrl = item?.extra?.magnetUrl;
        if (!magnetUrl) return false;

        try {
            const added = await this._addToQbittorrent(magnetUrl);
            if (added) {
                API.appAPI.showProgress('Added to qBittorrent', 100);
                return true;
            }
        } catch (err) {
            API.error('qBittorrent add failed', err);
        }

        if (this._configValue('fallbackOpenMagnet', true)) {
            await API.appAPI.openUrl(magnetUrl);
            return true;
        }
        return false;
    },

    async _addToQbittorrent(url) {
        const base = String(this._configValue('qbittorrentUrl', 'http://localhost:8080')).replace(/\/+$/, '');
        if (!base) return false;

        const username = String(this._configValue('qbittorrentUsername', '')).trim();
        const password = String(this._configValue('qbittorrentPassword', '')).trim();

        if (username || password) {
            const loginBody = new URLSearchParams();
            loginBody.set('username', username);
            loginBody.set('password', password);
            const loginResponse = await API.appAPI.localHttpRequest({
                method: 'POST',
                url: `${base}/api/v2/auth/login`,
                body: loginBody.toString(),
                timeoutMs: 15000,
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });
            const setCookie = loginResponse?.headers?.['set-cookie'];
            if (setCookie) {
                this._qbCookie = String(setCookie).split(';')[0];
            }
            if (!loginResponse?.ok) {
                throw new Error(`qBittorrent login failed: ${loginResponse?.status || 'unknown'}`);
            }
        }

        const form = new URLSearchParams();
        form.set('urls', url);

        const category = String(this._configValue('qbittorrentCategory', '')).trim();
        if (category) form.set('category', category);

        const tags = String(this._configValue('qbittorrentTags', '')).trim();
        if (tags) form.set('tags', tags);

        const savePath = String(this._configValue('qbittorrentSavePath', '')).trim();
        if (savePath) form.set('savepath', savePath);

        if (this._configValue('addPaused', false)) {
            form.set('paused', 'true');
            form.set('stopped', 'true');
        }
        if (this._configValue('sequentialDownload', false)) form.set('sequentialDownload', 'true');
        if (this._configValue('firstLastPiecePriority', false)) form.set('firstLastPiecePrio', 'true');

        const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
        if (this._qbCookie) headers.Cookie = this._qbCookie;

        const response = await API.appAPI.localHttpRequest({
            method: 'POST',
            url: `${base}/api/v2/torrents/add`,
            body: form.toString(),
            timeoutMs: 15000,
            headers
        });
        const text = response?.body || '';
        if (!response?.ok) throw new Error(`qBittorrent ${response?.status || 'unknown'}: ${text}`);
        return !/fails\./i.test(text);
    },

    _formatMovieMetadata(movie) {
        const payload = {
            title: this._movieTitle(movie),
            year: movie.year,
            rating: movie.rating,
            runtimeMinutes: movie.runtime,
            genres: movie.genres,
            imdbCode: movie.imdb_code,
            language: movie.language,
            mpaRating: movie.mpa_rating,
            ytsUrl: movie.url,
            trailer: movie.yt_trailer_code ? `https://www.youtube.com/watch?v=${movie.yt_trailer_code}` : null,
            summary: movie.description_full || movie.summary,
            torrents: movie.torrents || []
        };
        return JSON.stringify(payload, null, 2);
    },

    _formatTorrentMetadata(movie, torrent) {
        const payload = {
            movie: this._movieTitle(movie),
            year: movie.year,
            torrent,
            magnetUrl: torrent ? this._magnet(movie, torrent) : null,
            torrentUrl: torrent?.url || null
        };
        return JSON.stringify(payload, null, 2);
    },

    _parseSizeBytes(size) {
        if (typeof size === 'number') return size;
        const match = String(size || '').trim().match(/^([\d.]+)\s*([KMGT]?i?B|[KMGT]?B)$/i);
        if (!match) return 0;
        const value = Number(match[1]);
        if (!Number.isFinite(value)) return 0;
        const unit = match[2].toUpperCase();
        const powers = {
            B: 0,
            KB: 1,
            KIB: 1,
            MB: 2,
            MIB: 2,
            GB: 3,
            GIB: 3,
            TB: 4,
            TIB: 4
        };
        return Math.round(value * Math.pow(1024, powers[unit] ?? 0));
    }
};

API.log('YTS Plugin Initializing...');
globalThis.provider = provider;
return provider;
