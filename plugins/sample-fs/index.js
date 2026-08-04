const provider = {
    name: 'Sample FileSystem Plugin',
    scheme: 'sample',
    type: 'filesystem',
    icon: 'database',
    
    capabilities: { 
        readonly: true,
        preferredViewMode: 'thumbnails'
    },
    preferredLocation: 'settings',

    customColumns: {
        'rating': {
            label: 'i18n:columns.rating',
            width: 100,
            type: 'number'
        }
    },

    i18n: {
        en: { "columns.rating": "Rating" },
        es: { "columns.rating": "Calificación" },
        "es-419": { "columns.rating": "Calificación" },
        fr: { "columns.rating": "Note" },
        de: { "columns.rating": "Bewertung" },
        it: { "columns.rating": "Valutazione" },
        ru: { "columns.rating": "Рейтинг" }
    },
    
    _parsePath(path) {
        // Handle both sample://path and sample:path and sample:///path
        let cleanPath = path.replace(/^[a-zA-Z0-9_-]+:[\\/]+/i, '');
        // Normalize slashes to forward slashes and remove trailing
        cleanPath = cleanPath.replace(/\\/g, '/').replace(/\/+$/, '');
        // Ensure it starts with / for relative matching
        if (!cleanPath.startsWith('/')) cleanPath = '/' + cleanPath;
        return cleanPath;
    },
    
    readDir: async (path) => {
        const cleanPath = provider._parsePath(path);
        console.log('[SampleFS] readDir cleaned path:', cleanPath);

        if (cleanPath === '' || cleanPath === '/') {
            return [
                { name: 'Docs', path: '/docs', is_dir: true, modified: new Date().toISOString() },
                { name: 'Media', path: '/media', is_dir: true, modified: new Date().toISOString() },
                { name: 'config.json', path: '/config.json', is_dir: false, size: 512, modified: new Date().toISOString(), extra: { rating: 5 } }
            ];
        }
        if (cleanPath === '/docs' || cleanPath === 'docs' || cleanPath === '/Docs' || cleanPath === 'Docs') {
            return [
                { name: 'README.md', path: '/docs/README.md', is_dir: false, size: 2048, modified: new Date().toISOString(), extra: { rating: 4 } }
            ];
        }
        if (cleanPath === '/media' || cleanPath === 'media') {
            return [
                { name: 'Photo.jpg', path: '/media/photo.jpg', is_dir: false, size: 1024 * 512, modified: new Date().toISOString(), extra: { rating: 5 } },
                { name: 'Video.mp4', path: '/media/video.mp4', is_dir: false, size: 1024 * 1024 * 10, modified: new Date().toISOString(), extra: { rating: 3, streamUrl: 'https://sample-videos.com/video123.mp4' } }
            ];
        }
        return [];
    },

    getStat: async (path) => {
        const cleanPath = provider._parsePath(path);
        return {
            size: cleanPath.includes('.') ? 1024 : 0,
            is_dir: !cleanPath.includes('.'),
            modified: new Date().toISOString()
        };
    },

    getFolderSize: async (path) => {
        const cleanPath = provider._parsePath(path);
        if (cleanPath === '/media') return (1024 * 512) + (1024 * 1024 * 10);
        if (cleanPath === '/docs') return 2048;
        return (1024 * 512) + (1024 * 1024 * 10) + 2048 + 512;
    },

    readFile: async (path) => {
        const cleanPath = provider._parsePath(path);
        if (cleanPath.endsWith('.jpg')) {
            // Return a small Blue Square as binary data
            const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADAQH/4vS7iAAAAABJRU5ErkJggg==';
            const binaryString = atob(base64);
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
            }
            return bytes;
        }
        return `Content of ${cleanPath}\nThis is a sample virtual file created by the Sample FileSystem Plugin.`;
    },

    getThumbnail: async (path) => {
        const cleanPath = provider._parsePath(path);
        if (cleanPath.endsWith('.jpg')) {
            // Return a small Blue Square as mock base64 thumbnail
            return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADAQH/4vS7iAAAAABJRU5ErkJggg==';
        }
    },

    resolvePath: async (path) => {
        const cleanPath = provider._parsePath(path);
        const parts = cleanPath.split('/').filter(Boolean);
        const segments = [{ name: '🏠 Sample Root', path: '/' }];
        let currentPath = '';
        for (const p of parts) {
            currentPath += '/' + p;
            segments.push({ name: '📁 ' + p.charAt(0).toUpperCase() + p.slice(1), path: currentPath });
        }
        return segments;
    },

    getConfigSchema: async () => [
        { id: 'apiKey', type: 'password', label: 'API Key', description: 'Enter your simulated API key' },
        { id: 'showHidden', type: 'boolean', label: 'Show Virtual Hidden Files', defaultValue: false },
        { id: 'refreshInterval', type: 'number', label: 'Refresh Interval (ms)', defaultValue: 5000 }
    ],

    getUI: async () => [
        { type: 'header', id: 'h1', title: 'Sample FS Dashboard', subtitle: 'Simulated cloud storage metrics' },
        { 
            type: 'group', 
            id: 'g1', 
            children: [
                { type: 'text', id: 't1', content: 'Connection Status: Online', style: 'hint' },
                { type: 'progress', id: 'p1', label: 'Storage Used', value: 45, max: 100 }
            ]
        },
        { type: 'button', id: 'b1', label: 'Sync Now', actionId: 'sync', variant: 'primary' },
        { type: 'input', id: 'i1', label: 'Search Virtual Files', placeholder: 'Enter filename...', actionId: 'search' }
    ],

    handleUIAction: async (actionId, data) => {
        API.log(`Action handled: ${actionId} with data: ${JSON.stringify(data)}`);
        if (actionId === 'sync') {
            await new Promise(r => setTimeout(r, 1000));
            API.appAPI.showProgress("Sync Complete", 100);
        }
    }
};

API.log("Sample FS Plugin Initializing...");
self.provider = provider;
return provider;
