/**
 * Jellyfin Plugin for Max Commander
 * 
 * Provides a read-only filesystem view of a Jellyfin server.
 * Authentication: config.serverUrl + config.apiKey
 */

const provider = {
        id: 'jellyfin',
        scheme: 'jellyfin',
        type: 'filesystem',
        name: 'Jellyfin',
        version: '2.0.0',
        icon: 'video',

        capabilities: {
            readonly: true,
            no_stream: false,  // Media can be streamed via URLs
            preferredViewMode: 'thumbnails',  // Auto-switch to thumbnail view
            description: "Browse and stream from Jellyfin Media Server"
        },

        config: {
            serverUrl: "http://localhost:8096",
            apiKey: "",
            userId: "" // Will be auto-detected when empty
        },

        i18n: {
            en: {
                "columns.jellyfin_year": "Year",
                "columns.jellyfin_rating": "Rating",
                "columns.jellyfin_mediaType": "Type"
            },
            fr: {
                "columns.jellyfin_year": "Année",
                "columns.jellyfin_rating": "Note",
                "columns.jellyfin_mediaType": "Type"
            },
            de: {
                "columns.jellyfin_year": "Jahr",
                "columns.jellyfin_rating": "Bewertung",
                "columns.jellyfin_mediaType": "Typ"
            },
            es: {
                "columns.jellyfin_year": "Año",
                "columns.jellyfin_rating": "Valoración",
                "columns.jellyfin_mediaType": "Tipo"
            },
            "es-419": {
                "columns.jellyfin_year": "Año",
                "columns.jellyfin_rating": "Valoración",
                "columns.jellyfin_mediaType": "Tipo"
            },
            it: {
                "columns.jellyfin_year": "Anno",
                "columns.jellyfin_rating": "Voto",
                "columns.jellyfin_mediaType": "Tipo"
            },
            ru: {
                "columns.jellyfin_year": "Год",
                "columns.jellyfin_rating": "Рейтинг",
                "columns.jellyfin_mediaType": "Тип"
            }
        },

        // Custom columns for media metadata
        customColumns: {
            jellyfin_year: { label: 'Year', width: 60, type: 'number' },
            jellyfin_rating: { label: 'Rating', width: 50, type: 'string' },
            jellyfin_mediaType: { label: 'Type', width: 80, type: 'string' }
        },

        // --- V2 Capabilities ---

        getConfigSchema() {
            return [
                { id: 'serverUrl', type: 'string', label: 'Server URL', description: 'Address of your Jellyfin server (e.g. http://localhost:8096)', required: true, defaultValue: 'http://localhost:8096' },
                { id: 'apiKey', type: 'password', label: 'API Key', description: 'API Key generated from Jellyfin Administrator Dashboard', required: true },
                { id: 'userId', type: 'string', label: 'User ID or Username', description: 'Specific User GUID or Username. Leave blank to auto-detect.' }
            ];
        },

        async executeItem(item) {
            if (item && item.extra && item.extra.streamUrl) {
                const mediaType = item.extra.mediaType;
                if (mediaType === 'Video') {
                    API.appAPI.openVideoPlayer(item.extra.streamUrl);
                    return true;
                }
            }
            return false;
        },

        getCommands() {
            return [
                {
                    id: 'jellyfin.refresh',
                    label: 'Jellyfin: Refresh Library Cache',
                    execute: async () => {
                        this._nameCache = {};
                        this._collectionTypes = {};
                        API.appAPI.showProgress("Jellyfin cache cleared.", 100);
                    }
                }
            ];
        },

        // Helper to fetch from Jellyfin
        async _fetch(path, params = {}) {
            const url = new URL(path, this.config.serverUrl);
            if (this.config.apiKey) {
                url.searchParams.set('api_key', this.config.apiKey);
            }

            for (const [k, v] of Object.entries(params)) {
                url.searchParams.set(k, v);
            }

            API.log("Fetching:", url.toString());

            const response = await fetch(url.toString(), {
                headers: { 'Accept': 'application/json' }
            });

            if (!response.ok) {
                throw new Error(`Jellyfin API Error: ${response.status} ${response.statusText}`);
            }
            return response.json();
        },

        // Get or detect user ID (must be a GUID, not username)
        async _getUserId() {
            // Check if already resolved to a valid GUID
            if (this._resolvedUserId) return this._resolvedUserId;

            try {
                const users = await this._fetch('/Users');
                if (!users || users.length === 0) {
                    API.error("No users found");
                    return null;
                }

                // If config has userId, try to match by name or ID
                if (this.config.userId) {
                    const configVal = this.config.userId;
                    // Check if it's already a GUID (contains dashes and is long)
                    const isGuid = configVal.length > 20 && configVal.includes('-');

                    if (isGuid) {
                        // Verify this GUID exists
                        const found = users.find(u => u.Id === configVal);
                        if (found) {
                            this._resolvedUserId = configVal;
                            return configVal;
                        }
                    }

                    // Try matching by username (case-insensitive)
                    const byName = users.find(u => u.Name.toLowerCase() === configVal.toLowerCase());
                    if (byName) {
                        this._resolvedUserId = byName.Id;
                        API.log("Resolved username to userId:", byName.Name, "->", byName.Id);
                        return byName.Id;
                    }
                }

                // Fallback to first user
                this._resolvedUserId = users[0].Id;
                API.log("Using first user:", users[0].Name, "->", users[0].Id);
                return this._resolvedUserId;
            } catch (e) {
                API.error("Failed to get users:", e);
            }
            return null;
        },

        // Parse path: jellyfin:\{guid}\{guid}\... -> extract GUIDs
        _parsePath(path) {
            const cleanPath = path.replace(/^jellyfin:[\/\\]*/i, '').replace(/\\/g, '/');
            const rawParts = cleanPath.split('/').filter(Boolean);
            const resolved = [];
            for (const part of rawParts) {
                if (part === '..') {
                    resolved.pop();
                } else {
                    resolved.push(part);
                }
            }
            return resolved;
        },

        async readDir(path) {
            try {
                const parts = this._parsePath(path);

                const userId = await this._getUserId();
                if (!userId) {
                    API.error("No userId available");
                    return [];
                }

                // 1. Root: List libraries (Views)
                if (parts.length === 0) {
                    // Use /Views endpoint which returns all user-visible libraries
                    const views = await this._fetch(`/Users/${userId}/Views`);

                    API.log("Views count:", views.Items.length);

                    // Cache names for breadcrumb resolution
                    this._nameCache = this._nameCache || {};
                    this._collectionTypes = this._collectionTypes || {};

                    views.Items.forEach(item => {
                        this._nameCache[item.Id] = item.Name;
                        if (item.CollectionType) {
                            this._collectionTypes[item.Id] = item.CollectionType;
                        }
                    });

                    return views.Items.map(item => ({
                        name: item.Name,
                        path: item.Id,
                        is_dir: true,
                        size: 0,
                        modified: item.DateCreated || new Date().toISOString(),
                        attributes: '',
                        extra: {
                            jellyfinId: item.Id,  // Fallback for navigation
                            type: item.Type,
                            collectionType: item.CollectionType
                        }
                    }));
                }

                // 2. Navigate into a library/folder
                const parentId = parts[parts.length - 1];
                API.log("Loading children of:", parentId);

                // Check if parent is a known library type for smarter querying
                let collectionType = this._collectionTypes?.[parentId];

                // If not cached and we're at depth 1, fetch the library info
                if (!collectionType && parts.length === 1) {
                    try {
                        const libraryInfo = await this._fetch(`/Users/${userId}/Items/${parentId}`);
                        collectionType = libraryInfo.CollectionType;
                        if (collectionType) {
                            this._collectionTypes = this._collectionTypes || {};
                            this._collectionTypes[parentId] = collectionType;
                        }
                        API.log("Fetched collectionType:", collectionType);
                    } catch (e) {
                        API.log("Could not fetch library info:", e);
                    }
                }

                // Build query params
                const params = {
                    ParentId: parentId,
                    SortBy: 'SortName',
                    SortOrder: 'Ascending',
                    Fields: 'PrimaryImageAspectRatio,ProductionYear,CommunityRating,Container,MediaType,Path,CollectionType'
                    // No Limit - get all items
                };

                // For movie/music libraries at depth 1, use recursive to skip folder structure
                API.log("collectionType:", collectionType, "depth:", parts.length);
                if (parts.length === 1 && collectionType) {
                    if (collectionType === 'movies') {
                        params.IncludeItemTypes = 'Movie';
                        params.Recursive = true;
                        API.log("Using Movie filter with Recursive");
                    } else if (collectionType === 'tvshows') {
                        params.IncludeItemTypes = 'Series';
                        params.Recursive = true;
                    } else if (collectionType === 'music') {
                        params.IncludeItemTypes = 'MusicAlbum,MusicArtist';
                        params.Recursive = true;
                    }
                }

                const children = await this._fetch(`/Users/${userId}/Items`, params);

                API.log("Children count:", children.Items.length);

                return children.Items.map(item => {
                    const isFolder = item.IsFolder ||
                        ['Folder', 'Series', 'Season', 'BoxSet', 'MusicAlbum', 'MusicArtist', 'CollectionFolder'].includes(item.Type);

                    // Cache names and collection types
                    this._nameCache = this._nameCache || {};
                    this._nameCache[item.Id] = item.Name;
                    if (item.CollectionType) {
                        this._collectionTypes = this._collectionTypes || {};
                        this._collectionTypes[item.Id] = item.CollectionType;
                    }

                    // Pre-calculate thumbnail URL
                    const thumbUrl = new URL(`/Items/${item.Id}/Images/Primary`, this.config.serverUrl);
                    thumbUrl.searchParams.set('maxHeight', '300');
                    thumbUrl.searchParams.set('maxWidth', '200');
                    thumbUrl.searchParams.set('quality', '90');
                    if (this.config.apiKey) thumbUrl.searchParams.set('api_key', this.config.apiKey);

                    // Pre-calculate streaming URL for media items
                    let streamUrl = null;
                    if (item.MediaType === 'Video' || item.MediaType === 'Audio') {
                        const container = item.Container || (item.MediaType === 'Video' ? 'mp4' : 'mp3');
                        const streamPath = item.MediaType === 'Video'
                            ? `/Videos/${item.Id}/stream.${container}`
                            : `/Audio/${item.Id}/stream.${container}`;
                        const sUrl = new URL(streamPath, this.config.serverUrl);
                        sUrl.searchParams.set('Static', 'true');
                        if (this.config.apiKey) sUrl.searchParams.set('api_key', this.config.apiKey);
                        streamUrl = sUrl.toString();
                    } else if (item.MediaType === 'Photo' || item.Type === 'Photo') {
                        // For photos, the "stream" URL is just the image itself
                        const sUrl = new URL(`/Items/${item.Id}/Images/Primary`, this.config.serverUrl);
                        if (this.config.apiKey) sUrl.searchParams.set('api_key', this.config.apiKey);
                        streamUrl = sUrl.toString();
                    }

                    return {
                        name: item.Name,
                        path: item.Id,
                        is_dir: isFolder,
                        size: item.RunTimeTicks ? Math.round(item.RunTimeTicks / 10000000) : 0,
                        modified: item.DateCreated || item.PremiereDate || new Date().toISOString(),
                        attributes: '',
                        extra: {
                            jellyfinId: item.Id,  // Fallback for navigation
                            type: item.Type,
                            jellyfin_year: item.ProductionYear,
                            jellyfin_rating: item.CommunityRating ? item.CommunityRating.toFixed(1) : '',
                            jellyfin_mediaType: item.MediaType || item.Type,
                            container: item.Container,
                            thumbnailUrl: thumbUrl.toString(),
                            streamUrl: streamUrl
                        }
                    };
                });
            } catch (err) {
                API.error("Jellyfin readDir failed", err);
                return [];
            }
        },

        async getStat(path) {
            return { size: 0, isDir: true, modified: new Date().toISOString() };
        },

        /**
         * Resolve a path to breadcrumbs with display names.
         * Returns array of { name, path } for each segment.
         */
        async resolvePath(path) {
            const parts = this._parsePath(path);
            const userId = await this._getUserId();
            const breadcrumbs = [{ name: 'Jellyfin', path: 'jellyfin:\\' }];

            for (let i = 0; i < parts.length; i++) {
                const id = parts[i];
                let name = this._nameCache?.[id];

                // If not cached, fetch from API
                if (!name && userId) {
                    try {
                        const item = await this._fetch(`/Users/${userId}/Items/${id}`);
                        name = item.Name;
                        this._nameCache = this._nameCache || {};
                        this._nameCache[id] = name;
                    } catch (e) {
                        name = id; // Fallback to GUID if fetch fails
                    }
                }

                const pathSoFar = 'jellyfin:\\' + parts.slice(0, i + 1).join('\\') + '\\';
                breadcrumbs.push({ name: name || id, path: pathSoFar });
            }

            return breadcrumbs;
        },

        async readFile(path) {
            throw new Error("Direct file reading not supported. Use Streaming.");
        },

        async getFolderSize(path) {
            return 0;
        },

        async getThumbnail(path) {
            const parts = this._parsePath(path);
            if (parts.length === 0) return undefined;

            const itemId = parts[parts.length - 1];
            const url = new URL(`/Items/${itemId}/Images/Primary`, this.config.serverUrl);
            url.searchParams.set('maxHeight', '300');
            url.searchParams.set('maxWidth', '200');
            url.searchParams.set('quality', '90');
            if (this.config.apiKey) url.searchParams.set('api_key', this.config.apiKey);
            return url.toString();
        },

        async getMetadata(path) {
            const parts = this._parsePath(path);
            if (parts.length === 0) return undefined;

            const itemId = parts[parts.length - 1];
            const userId = await this._getUserId();

            const item = await this._fetch(`/Users/${userId}/Items/${itemId}`);

            if (item.MediaType !== 'Video' && item.MediaType !== 'Audio') {
                return undefined;
            }

            let mimeType = 'application/octet-stream';
            let streamPath = '';

            if (item.MediaType === 'Audio') {
                mimeType = 'audio/' + (item.Container || 'mp3');
                streamPath = `/Audio/${itemId}/stream.` + (item.Container || 'mp3');
            } else if (item.MediaType === 'Video') {
                const container = item.Container || 'mp4';
                mimeType = 'video/' + container;
                streamPath = `/Videos/${itemId}/stream.` + container;
            }

            const streamUrl = new URL(streamPath, this.config.serverUrl);
            streamUrl.searchParams.set('Static', 'true');
            if (this.config.apiKey) streamUrl.searchParams.set('api_key', this.config.apiKey);

            return {
                encapsulation: 'url',
                url: streamUrl.toString(),
                mimeType: mimeType,
                mediaType: item.MediaType,
                title: item.Name,
                album: item.Album,
                artist: item.AlbumArtist || (item.Artists && item.Artists[0]),
                year: item.ProductionYear,
                overview: item.Overview
            };
        }
};

API.log("Jellyfin Plugin Initializing...");
globalThis.provider = provider;
return provider;
