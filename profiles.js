// AOT84 local-game.js stores one database and one user.ltx per installation.
// Backups contain a SHA-256 digest, a length-prefixed UTF-8 manifest and raw files.
const prefix = 'Lithium/';
const validFolder = name => typeof name === 'string' && name !== '.' && name !== '..' &&
    /^[^/\\\0]+$/.test(name);
const validSave = name => typeof name === 'string' && /^[^/\\\0]+\.(sav|scop|dds)$/i.test(name);
const settingsKey = folder => prefix + folder + '/user.ltx';

export async function profiles() {
    const folders = new Set();
    for (const key of Object.keys(localStorage)) {
        const match = /^Lithium\/([^/]+)\/user\.ltx$/.exec(key);
        if (match && validFolder(match[1])) folders.add(match[1]);
    }
    if (indexedDB.databases) {
        for (const { name } of await indexedDB.databases()) {
            if (name?.startsWith(prefix) && validFolder(name.slice(prefix.length)))
                folders.add(name.slice(prefix.length));
        }
    }
    return [...folders].sort();
}

function open(folder, create) {
    if (!validFolder(folder)) throw new Error('Invalid profile name');
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(prefix + folder, 1);
        let missing = false;
        request.onupgradeneeded = () => {
            if (create) request.result.createObjectStore('savedgames');
            else {
                missing = true;
                request.transaction.abort();
            }
        };
        request.onerror = () => missing ? resolve(null) : reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}

function configBytes(value) {
    const array = JSON.parse(value);
    if (!Array.isArray(array) || !array.every(n => Number.isInteger(n) && n >= 0 && n <= 255))
        throw new Error('Invalid user.ltx');
    return new Uint8Array(array);
}

function checkEntry({ name, time, size }) {
    if (!validSave(name) || !Number.isSafeInteger(time) || !Number.isFinite(new Date(time).getTime()) ||
        !Number.isSafeInteger(size) || size < 0) throw new Error('Invalid save entry');
}

export async function backup(folder) {
    const config = localStorage.getItem(settingsKey(folder));
    const settings = config === null ? null : configBytes(config);
    const files = [];
    const chunks = [];
    const db = await open(folder, false);
    if (db) {
        try {
            await new Promise((resolve, reject) => {
                const tx = db.transaction('savedgames');
                const cursor = tx.objectStore('savedgames').openCursor();
                cursor.onsuccess = () => {
                    const entry = cursor.result;
                    if (!entry) return;
                    const { time, bytes } = entry.value;
                    if (!(bytes instanceof Uint8Array)) return tx.abort();
                    files.push({ name: entry.key, time, size: bytes.byteLength });
                    chunks.push(bytes);
                    entry.continue();
                };
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error ?? new Error('Invalid save data'));
            });
        } finally {
            db.close();
        }
    }
    if (!files.length && !settings) return false;
    files.forEach(checkEntry);
    const manifest = new TextEncoder().encode(JSON.stringify({
        format: 'Lithium/1', folder, config: settings?.length ?? null, files
    }));
    const length = new DataView(new ArrayBuffer(4));
    length.setUint32(0, manifest.length, true);
    const body = new Blob([length, manifest, settings ?? new Uint8Array(), ...chunks]);
    const hash = await crypto.subtle.digest('SHA-256', await body.arrayBuffer());
    return new Blob([hash, body], { type: 'application/octet-stream' });
}

export function download(folder, blob) {
    const link = document.createElement('a');
    link.download = 'Lithium-' + folder + '-' + new Date().toISOString().slice(0, 10) + '.lithium';
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
