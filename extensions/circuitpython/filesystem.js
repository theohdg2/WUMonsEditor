/**
 * @fileoverview Shared CIRCUITPY file operations for both modes.
 */
'use strict';

const driveOptions = { mode: 'readwrite' };
const driveCheckDelay = 3000;
let circuitDrive = null;
let driveBusy = false;
let checkingDrive = false;

async function checkDrive(directory) {
    let permission = await directory.queryPermission(driveOptions);
    if (permission !== 'granted' && directory !== circuitDrive) {
        permission = await directory.requestPermission(driveOptions);
    }
    if (permission !== 'granted') {
        throw new DOMException('Drive access denied', 'NotAllowedError');
    }
    await directory.getFileHandle('boot_out.txt');
}

function disconnectDrive(message) {
    circuitDrive = null;
    if (terminal.hidden) toggleTerminal();
    setConnection('drive', 'error');
    updateEditorAccess();
    showMessage(message + ' Select Drive to reconnect. Open documents are kept in memory.', 'error');
}

// Removable drives have no reliable browser disconnect event.
async function monitorDrive() {
    if (!circuitDrive || driveBusy || checkingDrive) return;
    const directory = circuitDrive;
    checkingDrive = true;
    try {
        await checkDrive(directory);
    } catch (error) {
        if (directory === circuitDrive && !driveBusy) {
            disconnectDrive('CIRCUITPY is no longer accessible.');
        }
    } finally {
        checkingDrive = false;
    }
}

function fileError(error, path) {
    if (terminal.hidden) toggleTerminal();
    let message = error.message;
    if (error.name === 'QuotaExceededError') {
        message = 'Not enough space on CIRCUITPY.';
    } else if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
        message = 'Allow read and write access to CIRCUITPY.';
    } else if (error.name === 'NotFoundError') {
        message = 'File or folder missing. Refresh the explorer.';
    } else if (error.name === 'NotReadableError' || error.name === 'UnknownError') {
        message = 'Check the drive, file permissions and free space.';
    }
    showMessage(path + ' — ' + message, 'error');
}

// Run one user operation at a time, including all steps of Save All.
async function runDrive(action) {
    if (driveBusy || !circuitDrive) return false;
    driveBusy = true;
    setConnection('drive', 'busy');
    updateEditorAccess();
    try {
        await checkDrive(circuitDrive);
        return await action();
    } catch (error) {
        fileError(error, 'CIRCUITPY');
        return false;
    } finally {
        // Keep writes locked until the drive has been checked after the operation.
        try {
            await checkDrive(circuitDrive);
            setConnection('drive', 'connected');
        } catch (error) {
            disconnectDrive('CIRCUITPY is no longer accessible.');
        }
        driveBusy = false;
        updateEditorAccess();
    }
}

async function toggleDrive() {
    if (driveBusy) return;
    if (circuitDrive) {
        circuitDrive = null;
        setConnection('drive', 'disconnected');
        updateEditorAccess();
        showMessage('Drive disconnected. Open documents are read-only.', 'info');
        return;
    }

    driveBusy = true;
    setConnection('drive', 'busy');
    let directory;
    try {
        directory = await window.showDirectoryPicker(driveOptions);
        await checkDrive(directory);
        if (!await acceptDrive(directory)) {
            setConnection('drive', 'disconnected');
            return;
        }
        circuitDrive = directory;
        setConnection('drive', 'connected');
        showMessage('CIRCUITPY selected', 'success');
    } catch (error) {
        if (!directory && error.name === 'AbortError') {
            setConnection('drive', 'disconnected');
            showMessage('Drive selection cancelled.', 'warning');
        } else {
            setConnection('drive', 'error');
            fileError(error, 'Select the CIRCUITPY root containing boot_out.txt');
        }
    } finally {
        driveBusy = false;
        updateEditorAccess();
    }
    if (editorMode && circuitDrive) await runDrive(loadEditorDrive);
}

function fileName(path) {
    return path.split('/').pop();
}

function parentPath(path) {
    return path.substring(0, path.lastIndexOf('/'));
}

function childPath(folder, name) {
    if (!folder) return name;
    return folder + '/' + name;
}

function insidePath(candidate, path) {
    const name = candidate.toLowerCase();
    const root = path.toLowerCase();
    return name === root || name.startsWith(root + '/');
}

function checkName(name) {
    if (!name || name !== name.trim() || /[\\/:*?"<>|\x00-\x1f]|[.]$/.test(name) ||
        /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) || name.length > 255) {
        throw new Error('Invalid file or folder name.');
    }
}

async function getFolder(path) {
    let folder = circuitDrive;
    if (path) {
        for (const name of path.split('/')) {
            checkName(name);
            folder = await folder.getDirectoryHandle(name);
        }
    }
    return folder;
}

async function listFolder(path) {
    const folder = await getFolder(path);
    const entries = [];
    for await (const entry of folder.values()) {
        entries.push({name: entry.name, kind: entry.kind});
    }
    return entries;
}

async function checkNewPath(path) {
    const name = fileName(path);
    checkName(name);
    const entries = await listFolder(parentPath(path));
    for (const entry of entries) {
        if (entry.name.toLowerCase() === name.toLowerCase()) {
            throw new Error(path + ' already exists.');
        }
    }
    for (const tab of tabs) {
        if (insidePath(tab.path, path)) throw new Error(path + ' is already open.');
    }
}

async function readFile(path, optional = false) {
    const folder = await getFolder(parentPath(path));
    try {
        const handle = await folder.getFileHandle(fileName(path));
        return await handle.getFile();
    } catch (error) {
        if (optional && error.name === 'NotFoundError') return null;
        throw error;
    }
}

async function readText(path, optional = false) {
    const file = await readFile(path, optional);
    if (!file) return null;
    const bytes = await file.arrayBuffer();
    let text;
    try {
        const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
        text = decoder.decode(bytes);
    } catch (error) {
        throw new Error(path + ' is not UTF-8 text.');
    }
    if (text.includes('\0')) throw new Error(path + ' contains binary data.');
    return text;
}

// Share the same close and error handling for text and binary files.
async function writeFile(path, data, create) {
    await checkDrive(circuitDrive);
    const folder = await getFolder(parentPath(path));
    const file = await folder.getFileHandle(fileName(path), {create: create});
    const stream = await file.createWritable();
    try {
        await stream.write(data);
        await stream.close();
    } catch (error) {
        try {
            await stream.abort();
        } catch (abortError) {
            // The browser may already have closed the stream.
        }
        throw error;
    }
}

async function createEntry(path, folder, data = '') {
    await checkNewPath(path);
    if (folder) {
        await checkDrive(circuitDrive);
        const parent = await getFolder(parentPath(path));
        await parent.getDirectoryHandle(fileName(path), {create: true});
    } else {
        await writeFile(path, data, true);
    }
}

async function removeEntry(path, recursive) {
    if (!path) throw new Error('Cannot remove the drive.');
    await checkDrive(circuitDrive);
    const folder = await getFolder(parentPath(path));
    await folder.removeEntry(fileName(path), {recursive: recursive});
}

// Compare bytes, including binary files. Never remove the source on a failed copy.
async function copyEntry(source, target, folder) {
    if (folder) {
        const entries = await listFolder(source);
        await createEntry(target, true);
        for (const entry of entries) {
            await copyEntry(childPath(source, entry.name), childPath(target, entry.name),
                            entry.kind === 'directory');
        }
    } else {
        const original = await readFile(source);
        await createEntry(target, false, original);
    }
}

async function verifyCopy(source, target, folder) {
    if (folder) {
        const entries = await listFolder(source);
        const copies = await listFolder(target);
        if (entries.length !== copies.length) throw new Error('Folder contents changed.');
        for (const entry of entries) {
            await verifyCopy(childPath(source, entry.name), childPath(target, entry.name),
                             entry.kind === 'directory');
        }
        return;
    }
    const original = await readFile(source);
    const copy = await readFile(target);
    if (original.size !== copy.size) throw new Error('Incomplete file copy.');
    const bytes = new Uint8Array(await original.arrayBuffer());
    const copied = new Uint8Array(await copy.arrayBuffer());
    for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] !== copied[i]) throw new Error('File verification failed.');
    }
}

async function renameEntry(source, target, folder) {
    await checkNewPath(target);
    const parent = await getFolder(parentPath(source));
    let entry;
    if (folder) entry = await getFolder(source);
    else entry = await parent.getFileHandle(fileName(source));

    if (entry.move) {
        try {
            await checkDrive(circuitDrive);
            await entry.move(fileName(target));
            return;
        } catch (error) {
            if (error.name !== 'NotSupportedError') throw error;
        }
    }
    try {
        await copyEntry(source, target, folder);
        await verifyCopy(source, target, folder);
        await removeEntry(source, folder);
    } catch (error) {
        showMessage('Rename interrupted. Check both paths before removing any copies.', 'warning');
        throw error;
    }
}

async function uploadCode() {
    return runDrive(uploadBlocks);
}

async function uploadBlocks() {
    const code = getPythonCode();
    if (!code.trim()) {
        showMessage('No Python code to upload.', 'warning');
        return;
    }
    const tab = findTab('code.py');
    const current = await readText('code.py', true);
    if (tab && tab.modified) {
        if (!confirm('Replace code.py on CIRCUITPY with blocks? Your unsaved editor text will stay open.')) return;
    }
    if (current !== null && current !== code && (!tab || !tab.modified)) {
        if (!confirm('Replace the existing code.py on CIRCUITPY with the generated program?')) return;
    }
    showMessage('Uploading code.py...', 'info');
    await writeFile('code.py', code, current === null);
    syncUpload(tab, code);
    showMessage('Upload successful', 'success');
}
