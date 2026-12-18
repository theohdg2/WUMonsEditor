/**
 * @fileoverview CIRCUITPY file tree and context menu.
 */
'use strict';

const expandedFolders = new Set();
let uploadFolder = '';
let uploadDrive = null;

function initExplorer() {
    document.getElementById('toggle-tree').onclick = function() {
        document.body.classList.toggle('treeHidden');
        editorView.requestMeasure();
    };
    document.getElementById('refresh-tree').onclick = function() { runDrive(refreshTree); };
    document.getElementById('new-file').onclick = function() { explorerAction('New file'); };
    document.getElementById('new-folder').onclick = function() { explorerAction('New folder'); };
    document.getElementById('local-file').onchange = uploadLocalFile;
    document.getElementById('explorerDiv').oncontextmenu = showMenu;
    document.getElementById('fileTree').onkeydown = explorerShortcut;
    document.addEventListener('click', hideMenu);
    document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape') hideMenu();
    });
}

function compareEntries(a, b) {
    if (a.kind === b.kind) return a.name.localeCompare(b.name);
    if (a.kind === 'directory') return -1;
    return 1;
}

function treeButton(path, folder) {
    const button = document.createElement('button');
    const icon = document.createElement('i');
    button.dataset.path = path;
    button.dataset.folder = folder;
    button.title = path;
    icon.className = 'fa-solid fa-file';
    if (fileLanguage(path) === 'Python') icon.className = 'fa-brands fa-python';
    if (folder) {
        icon.className = 'fa-solid fa-folder';
        if (expandedFolders.has(path)) icon.className = 'fa-solid fa-folder-open';
        button.setAttribute('aria-expanded', expandedFolders.has(path));
    }
    button.append(icon, fileName(path));
    button.onclick = async function() {
        await explorerAction('Open', path, folder);
        // Keep F2 and Delete in the tree until the user enters the editor.
        for (const row of document.querySelectorAll('#fileTree button')) {
            if (row.dataset.path === path) row.focus();
        }
    };
    return button;
}

// Only visit expanded folders, particularly on boards with a large lib directory.
async function buildTree(parent, path, entries) {
    const list = document.createElement('ul');
    entries.sort(compareEntries);
    for (const entry of entries) {
        const child = childPath(path, entry.name);
        const folder = entry.kind === 'directory';
        const item = document.createElement('li');
        item.appendChild(treeButton(child, folder));
        if (folder && expandedFolders.has(child)) {
            await buildTree(item, child, await listFolder(child));
        }
        list.appendChild(item);
    }
    parent.appendChild(list);
}

async function refreshTree() {
    const entries = await listFolder('');
    const tree = document.getElementById('fileTree');
    const content = document.createDocumentFragment();
    await buildTree(content, '', entries);
    tree.replaceChildren(content);
    highlightFile();
    return entries;
}

function highlightFile() {
    for (const button of document.querySelectorAll('#fileTree button')) {
        button.classList.toggle('active', activeTab !== null && activeTab.path === button.dataset.path);
    }
}

function hideMenu() {
    document.getElementById('fileMenu').hidden = true;
}

function showMenu(event) {
    event.preventDefault();
    if (!circuitDrive || driveBusy) return;
    const button = event.target.closest('button[data-path]');
    let path = '';
    let folder = true;
    if (button) {
        path = button.dataset.path;
        folder = button.dataset.folder === 'true';
        button.focus();
    }
    let actions = ['New file', 'New folder', 'Upload file', 'Refresh'];
    if (!folder) actions = ['Open', 'Rename', 'Download', 'Delete'];
    else if (path) actions = ['New file', 'New folder', 'Upload file', 'Rename', 'Delete', 'Refresh'];

    const menu = document.getElementById('fileMenu');
    menu.replaceChildren();
    for (const action of actions) {
        const item = document.createElement('button');
        item.textContent = action;
        item.onclick = function() { explorerAction(action, path, folder); };
        menu.appendChild(item);
    }
    menu.hidden = false;
    menu.style.left = Math.min(event.clientX, window.innerWidth - menu.offsetWidth) + 'px';
    menu.style.top = Math.min(event.clientY, window.innerHeight - menu.offsetHeight) + 'px';
}

function explorerShortcut(event) {
    const button = event.target.closest('button[data-path]');
    if (!button || (event.key !== 'F2' && event.key !== 'Delete')) return;
    event.preventDefault();
    hideMenu();
    let action = 'Rename';
    if (event.key === 'Delete') action = 'Delete';
    explorerAction(action, button.dataset.path, button.dataset.folder === 'true');
}

function chooseLocalFile(folder) {
    if (!circuitDrive || driveBusy) return;
    uploadFolder = folder;
    uploadDrive = circuitDrive;
    const input = document.getElementById('local-file');
    input.value = '';
    input.click();
}

function uploadLocalFile(event) {
    const file = event.target.files[0];
    if (!file || uploadDrive !== circuitDrive) return;
    runDrive(async function() {
        const path = childPath(uploadFolder, file.name);
        await createEntry(path, false, file);
        if (uploadFolder) expandedFolders.add(uploadFolder);
        showMessage('Uploaded ' + path, 'success');
        await refreshTree();
    });
}

async function downloadFile(path) {
    const file = await readFile(path);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(function() { URL.revokeObjectURL(link.href); }, 1000);
}

async function renamePath(path, folder) {
    const name = prompt('New name', fileName(path));
    if (name === null || name === fileName(path)) return;
    checkName(name);
    const target = childPath(parentPath(path), name);
    if (!folder && findTab(path) && !fileLanguage(target)) {
        throw new Error('Close the tab before changing to an unsupported extension.');
    }
    await renameEntry(path, target, folder);
    for (const tab of tabs) {
        if (insidePath(tab.path, path)) changeTabPath(tab, target + tab.path.slice(path.length));
    }
    for (const old of Array.from(expandedFolders)) {
        if (insidePath(old, path)) {
            expandedFolders.delete(old);
            expandedFolders.add(target + old.slice(path.length));
        }
    }
    renderTabs();
}

async function deletePath(path, folder) {
    let question = 'Delete ' + path + '?';
    let recursive = false;
    if (folder) {
        const entries = await listFolder(path);
        recursive = entries.length > 0;
        if (recursive) question += ' This folder contains files or subfolders. Delete all contents?';
        else question += ' This folder is empty.';
    }
    for (const tab of tabs) {
        if (insidePath(tab.path, path) && tab.modified) {
            question += '\nDiscard unsaved changes in ' + tab.path + '?';
        }
    }
    if (!confirm(question)) return;
    await removeEntry(path, recursive);
    for (const tab of tabs.slice()) {
        if (insidePath(tab.path, path)) removeTab(tab);
    }
    expandedFolders.delete(path);
}

function explorerAction(action, path = '', folder = true) {
    if (action === 'Upload file') return chooseLocalFile(path);
    return runDrive(async function() {
        if (action === 'Open') {
            if (!folder) return openFile(path);
            if (expandedFolders.has(path)) expandedFolders.delete(path);
            else expandedFolders.add(path);
        } else if (action === 'New file' || action === 'New folder') {
            const name = prompt(action);
            if (name === null) return;
            checkName(name);
            const target = childPath(path, name);
            await createEntry(target, action === 'New folder');
            if (path) expandedFolders.add(path);
            if (action === 'New file' && fileLanguage(target)) await openFile(target);
        } else if (action === 'Download') {
            return downloadFile(path);
        } else if (path && action === 'Rename') {
            await renamePath(path, folder);
        } else if (path && action === 'Delete') {
            await deletePath(path, folder);
        }
        await refreshTree();
    });
}
