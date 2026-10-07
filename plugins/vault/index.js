const CATEGORIES = ['Login', 'Key', 'Server', 'Other'];
const INDEX_KEY = 'index';

const nowIso = () => new Date().toISOString();
const newId = () => `secret-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function slug(value) {
    return String(value || '')
        .trim()
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, ' ')
        .slice(0, 80) || 'Untitled Secret';
}

function normalizePath(path) {
    const input = String(path || 'vault://');
    if (!/^vault:/i.test(input)) throw new Error('[INVALID_PATH] Path must belong to Vault.');
    let clean = input.replace(/^vault:(\/\/)?/i, '');
    clean = clean.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    let parts;
    try { parts = clean ? clean.split('/').map(decodeURIComponent) : []; }
    catch (_) { throw new Error('[INVALID_PATH] Invalid Vault path encoding.'); }
    if (parts.some(part => part.split(/[/\\]/).some(segment => segment === '.' || segment === '..') || /[\x00-\x1f]/.test(part))) throw new Error('[INVALID_PATH] Unsafe Vault path.');
    return parts;
}

function itemKey(id) {
    return `item:${id}`;
}

async function status() {
    return API.appAPI.secureVault.status();
}

async function loadIndex() {
    const raw = await API.appAPI.secureVault.load(INDEX_KEY);
    if (!raw) return { version: 1, items: [] };
    try {
        const parsed = JSON.parse(raw);
        return {
            version: parsed.version || 1,
            items: Array.isArray(parsed.items) ? parsed.items : [],
        };
    } catch {
        return { version: 1, items: [] };
    }
}

async function saveIndex(index) {
    await API.appAPI.secureVault.store(INDEX_KEY, JSON.stringify(index, null, 2));
}

async function loadSecret(id) {
    const raw = await API.appAPI.secureVault.load(itemKey(id));
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

async function saveSecret(record) {
    await API.appAPI.secureVault.store(itemKey(record.id), JSON.stringify(record, null, 2));
    const index = await loadIndex();
    const metadata = {
        id: record.id,
        category: record.category,
        title: record.title,
        username: record.username || '',
        updatedAt: record.updatedAt,
    };
    const existing = index.items.findIndex(item => item.id === record.id);
    if (existing >= 0) index.items[existing] = metadata;
    else index.items.unshift(metadata);
    await saveIndex(index);
}

async function deleteSecret(id) {
    await API.appAPI.secureVault.delete(itemKey(id));
    const index = await loadIndex();
    index.items = index.items.filter(item => item.id !== id);
    await saveIndex(index);
}

async function getRecordFromPath(path) {
    const parts = normalizePath(path);
    if (parts.length < 2) return null;
    const index = await loadIndex();
    const category = parts[0];
    const fileName = parts.slice(1).join('/');
    const id = fileName.replace(/\.secret$/i, '').split('--').pop();
    const indexed = index.items.find(item => item.id === id && item.category === category);
    if (!indexed) return null;
    return loadSecret(indexed.id);
}

function filePathFor(item) {
    return `vault://${encodeURIComponent(item.category)}/${encodeURIComponent(`${slug(item.title)}--${item.id}.secret`)}`;
}

function categoryPath(category) {
    return `vault://${encodeURIComponent(category)}`;
}

function newSecretPath(category) {
    return `vault://${encodeURIComponent(category)}/+ New Secret.action`;
}

const provider = {
    name: 'Vault',
    scheme: 'vault',
    type: 'filesystem',
    icon: 'lock',
    pluginUiVersion: 2,
    capabilities: {
        readonly: true,
        no_stream: true,
        preferredViewMode: 'normal',
    },

    async readDir(path) {
        const currentStatus = await status();
        const parts = normalizePath(path);

        if (parts.length === 0) {
            return CATEGORIES.map(category => ({
                name: category,
                path: categoryPath(category),
                is_dir: true,
                size: 0,
                modified: nowIso(),
                extra: { vault_category: category },
            }));
        }

        const category = parts[0];
        if (!CATEGORIES.includes(category)) return [];

        if (!currentStatus.isConfigured || !currentStatus.isUnlocked) {
            return [{
                name: currentStatus.isConfigured ? 'Vault locked.txt' : 'Configure Secret Vault.txt',
                path: `vault://${encodeURIComponent(category)}/status.txt`,
                is_dir: false,
                size: 0,
                modified: nowIso(),
                extra: { vault_status: currentStatus.isConfigured ? 'locked' : 'unconfigured' },
            }];
        }

        const index = await loadIndex();
        const items = index.items
            .filter(item => item.category === category)
            .sort((a, b) => a.title.localeCompare(b.title))
            .map(item => ({
                name: `${item.title}.secret`,
                path: filePathFor(item),
                is_dir: false,
                size: 0,
                modified: item.updatedAt || nowIso(),
                extra: {
                    vault_id: item.id,
                    vault_category: item.category,
                    username: item.username,
                },
            }));

        return [
            {
                name: '+ New Secret.action',
                path: newSecretPath(category),
                is_dir: false,
                size: 0,
                modified: nowIso(),
                extra: { vault_action: 'create', vault_category: category, sortPriority: -100 },
            },
            ...items,
        ];
    },

    async getStat(path) {
        const parts = normalizePath(path);
        return {
            size: 0,
            is_dir: parts.length <= 1 && (parts.length === 0 || CATEGORIES.includes(parts[0])),
            modified: nowIso(),
        };
    },

    async getFolderSize() {
        return 0;
    },

    async readFile(path) {
        const currentStatus = await status();
        if (!currentStatus.isConfigured) {
            return 'The Max Commander Secret Vault is not configured. Open Settings > Security to create it.';
        }
        if (!currentStatus.isUnlocked) {
            return 'The Max Commander Secret Vault is locked. Open the Vault plugin dialog or Settings > Security to unlock it.';
        }

        const record = await getRecordFromPath(path);
        if (!record) {
            return 'Use Enter or the context menu to create a new secret in this category.';
        }

        return [
            `Title: ${record.title}`,
            `Category: ${record.category}`,
            record.username ? `Username: ${record.username}` : null,
            record.url ? `URL: ${record.url}` : null,
            '',
            'Secret: [hidden]',
            '',
            'Notes and secret history are available only in the Edit Secret form.',
        ].filter(line => line !== null).join('\n');
    },

    async getMetadata(path) {
        const record = await getRecordFromPath(path);
        if (!record) return undefined;
        return {
            title: record.title,
            category: record.category,
            username: record.username || '',
            url: record.url || '',
            updatedAt: record.updatedAt,
        };
    },

    async resolvePath(path) {
        const parts = normalizePath(path);
        const crumbs = [{ name: 'Vault', path: 'vault://' }];
        if (parts[0]) crumbs.push({ name: parts[0], path: categoryPath(parts[0]) });
        if (parts[1]) crumbs.push({ name: parts[1], path });
        return crumbs;
    },

    async executeItem(item) {
        if (item.extra?.vault_action === 'create') {
            await API.appAPI.showDialog(id, { mode: 'create', data: { category: item.extra.vault_category } });
            return true;
        }
        if (item.extra?.vault_id) {
            await API.appAPI.showDialog(id, { mode: 'edit', item });
            return true;
        }
        await API.appAPI.showDialog(id, { mode: 'dashboard' });
        return true;
    },

    getItemActions(item) {
        if (item.extra?.vault_action === 'create') {
            return [{ id: 'create', label: 'New Secret', icon: 'key', primary: true }];
        }
        if (!item.extra?.vault_id) {
            return [{ id: 'unlock', label: 'Open Vault', icon: 'lock', primary: true }];
        }
        return [
            { id: 'copy-secret', label: 'Copy Secret', icon: 'copy', primary: true },
            { id: 'edit-secret', label: 'Edit Secret', icon: 'key' },
            { id: 'delete-secret', label: 'Delete Secret', icon: 'warning', danger: true },
        ];
    },

    async executeItemAction(actionId, item) {
        if (actionId === 'create') {
            await API.appAPI.showDialog(id, { mode: 'create', data: { category: item.extra?.vault_category || 'Login' } });
            return true;
        }
        if (actionId === 'unlock') {
            await API.appAPI.showDialog(id, { mode: 'dashboard' });
            return true;
        }
        if (actionId === 'edit-secret') {
            await API.appAPI.showDialog(id, { mode: 'edit', item });
            return true;
        }
        if (actionId === 'copy-secret') {
            const record = await loadSecret(item.extra.vault_id);
            if (record?.secret) {
                await API.appAPI.writeClipboard(record.secret);
                API.appAPI.showProgress('Secret copied', 100);
            }
            return true;
        }
        if (actionId === 'delete-secret') {
            await API.appAPI.showDialog(id, { mode: 'confirm', item, data: { action: 'delete' } });
            return true;
        }
        return false;
    },

    getCommands: async () => [
        {
            id: 'vault.open',
            label: 'Vault: Open',
            icon: 'lock',
            execute: async () => API.appAPI.navigate('vault://'),
        },
        {
            id: 'vault.new-login',
            label: 'Vault: New Login Secret',
            icon: 'key',
            execute: async () => API.appAPI.showDialog(id, { mode: 'create', data: { category: 'Login' } }),
        },
    ],

    async getUI(context = {}) {
        const currentStatus = await status();
        if (!currentStatus.isConfigured) {
            return [
                { type: 'header', id: 'header', title: 'Vault', subtitle: 'Secure secrets as folders and files' },
                {
                    type: 'notice',
                    id: 'not-configured',
                    tone: 'warning',
                    title: 'Secret Vault is not configured',
                    content: 'Create the Max Commander Secret Vault in Settings > Security before storing plugin secrets.',
                },
            ];
        }

        if (!currentStatus.isUnlocked) {
            return [
                { type: 'header', id: 'header', title: 'Vault Locked', subtitle: 'Unlock to browse or edit secrets' },
                {
                    type: 'notice',
                    id: 'locked',
                    tone: 'warning',
                    title: 'Unlock required',
                    content: 'Unlock the Max Commander Secret Vault in Settings > Security. Plugins never receive your master password.',
                },
            ];
        }

        if (context.mode === 'create') {
            const category = context.data?.category || 'Login';
            return [
                { type: 'header', id: 'header', title: `New ${category} Secret`, subtitle: 'Stored in the Max Commander secure vault' },
                secretForm('save-secret', { category }, 'Create Secret'),
            ];
        }

        if (context.mode === 'edit' && context.item?.extra?.vault_id) {
            const record = await loadSecret(context.item.extra.vault_id);
            if (!record) {
                return [{ type: 'notice', id: 'missing', tone: 'warning', content: 'Secret not found.' }];
            }
            return [
                { type: 'header', id: 'header', title: `Edit ${record.title}`, subtitle: 'Changing the secret appends the previous value to notes.' },
                secretForm('save-secret', record, 'Save Secret'),
            ];
        }

        if (context.mode === 'confirm' && context.data?.action === 'delete' && context.item?.extra?.vault_id) {
            return [{
                type: 'confirm',
                id: 'delete-confirm',
                title: 'Delete Secret',
                content: `Delete ${context.item.name}? This cannot be undone.`,
                actionId: 'delete-secret',
                confirmLabel: 'Delete',
                danger: true,
                data: { id: context.item.extra.vault_id },
            }];
        }

        const index = await loadIndex();
        return [
            { type: 'header', id: 'header', title: 'Vault', subtitle: `${index.items.length} secrets stored` },
            {
                type: 'list',
                id: 'categories',
                label: 'Categories',
                items: CATEGORIES.map(category => ({
                    id: category,
                    title: category,
                    subtitle: `${index.items.filter(item => item.category === category).length} items`,
                    actionId: 'new-from-category',
                    data: { category },
                })),
            },
        ];
    },

    async handleUIAction(actionId, data, context = {}) {
        if (actionId === 'new-from-category') {
            await API.appAPI.showDialog(id, { mode: 'create', data });
            return;
        }
        if (actionId === 'delete-secret') {
            await deleteSecret(data.id);
            API.appAPI.refresh();
            return;
        }
        if (actionId === 'save-secret') {
            const existingId = context.mode === 'edit' ? context.item?.extra?.vault_id : data.id;
            const existing = existingId ? await loadSecret(existingId) : null;
            const category = data.category || existing?.category || context.data?.category || 'Login';
            const updatedAt = nowIso();
            let notes = data.notes || '';
            if (existing?.secret && data.secret && existing.secret !== data.secret) {
                const rotated = `Previous secret (${new Date(existing.updatedAt || Date.now()).toLocaleString()}): ${existing.secret}`;
                notes = notes ? `${notes}\n\n${rotated}` : rotated;
            }
            await saveSecret({
                id: existing?.id || newId(),
                category,
                title: data.title || 'Untitled Secret',
                username: data.username || '',
                url: data.url || '',
                extra: data.extra || '',
                secret: data.secret || existing?.secret || '',
                notes,
                updatedAt,
            });
            API.appAPI.refresh();
        }
    },
};

function secretForm(actionId, record, submitLabel) {
    return {
        type: 'form',
        id: 'secret-form',
        actionId,
        submitLabel,
        fields: [
            { id: 'category', type: 'select', label: 'Category', required: true, options: CATEGORIES.map(category => ({ value: category, label: category })) },
            { id: 'title', type: 'text', label: 'Name', required: true },
            { id: 'username', type: 'text', label: 'Username' },
            { id: 'secret', type: 'password', label: 'Secret', required: true, revealable: true, copyable: true },
            { id: 'url', type: 'url', label: 'URL' },
            { id: 'extra', type: 'text', label: 'Extra' },
            { id: 'notes', type: 'textarea', label: 'Notes' },
        ],
        initialValues: {
            category: record.category || 'Login',
            title: record.title || '',
            username: record.username || '',
            secret: record.secret || '',
            url: record.url || '',
            extra: record.extra || '',
            notes: record.notes || '',
        },
    };
}

self.provider = provider;
return provider;
