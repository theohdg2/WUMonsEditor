/**
 * @fileoverview Keep Blockly, CodeMirror and the serial terminal alive between modes.
 */
'use strict';

let editorMode = false;
let editorDrive = null;
let firstVisit = true;
let blocksTerminalHidden = false;

function initModes() {
    document.getElementById('blocks-mode').onclick = showBlocks;
    document.getElementById('editor-mode').onclick = showEditor;
    document.getElementById('import-blocks').onclick = function() { runDrive(importBlocks); };
    document.getElementById('copy-code-button').onclick = copyCurrent;
    document.getElementById('save-blocks-button').onclick = saveCurrent;
    document.getElementById('load-blocks-button').onclick = loadCurrent;
    document.getElementById('save-all').onclick = function() { runDrive(saveAll); };
    document.addEventListener('keydown', saveShortcut, true);
    initExplorer();
    setInterval(monitorDrive, driveCheckDelay);
    updateEditorAccess();
}

async function copyCurrent() {
    if (!editorMode) return myCopyFunction();
    if (!activeTab) return;
    try {
        await navigator.clipboard.writeText(activeTab.state.doc.toString());
    } catch (error) {
        showMessage('Cannot copy. Allow clipboard access.', 'error');
    }
}

function saveCurrent() {
    if (!editorMode) return saveBlocks();
    return runDrive(saveDocument.bind(null, activeTab));
}

function loadCurrent() {
    if (editorMode) chooseLocalFile('');
    else document.getElementById('file-input').click();
}

function updateEditorAccess() {
    const locked = !circuitDrive || driveBusy;
    document.getElementById('editor-mode').disabled = driveBusy;
    document.getElementById('blocks-mode').disabled = driveBusy;
    document.getElementById('copy-code-button').disabled = editorMode && !activeTab;
    document.getElementById('save-blocks-button').disabled = editorMode && (locked || !activeTab);
    document.getElementById('load-blocks-button').disabled = editorMode && locked;
    for (const id of ['new-file', 'new-folder', 'refresh-tree', 'import-blocks', 'save-all']) {
        document.getElementById(id).disabled = locked;
    }
    document.getElementById('fileTree').inert = !circuitDrive;
    if (!editorView) return;
    const readOnly = locked || !activeTab;
    if (editorView.state.readOnly !== readOnly) {
        editorView.dispatch({effects: accessSetting.reconfigure(CM.EditorState.readOnly.of(readOnly))});
    }
    updateStatus();
}

// Do not associate open buffers with a different drive without permission.
async function acceptDrive(directory) {
    if (!editorDrive) return true;
    try {
        if (await directory.isSameEntry(editorDrive)) return true;
    } catch (error) {
        // Some drives lose their previous handle when unplugged.
    }
    if (tabs.length && !confirm('Different drive. Keep open documents and use this new drive for future saves?')) {
        return false;
    }
    expandedFolders.clear();
    editorDrive = directory;
    firstVisit = tabs.length === 0;
    return true;
}

async function loadEditorDrive() {
    editorDrive = circuitDrive;
    const entries = await refreshTree();
    if (firstVisit) {
        firstVisit = false;
        for (const entry of entries) {
            if (entry.name.toLowerCase() === 'code.py' && entry.kind === 'file') {
                await openFile(entry.name);
                return;
            }
        }
        showMessage('No code.py found. Open a file or use Import from blocks.', 'info');
    }
}

function setMode(editing) {
    const follow = atTerminalEnd();
    editorMode = editing;
    hideMenu();
    document.body.classList.toggle('editing', editing);
    document.getElementById('blocks-mode').setAttribute('aria-pressed', !editing);
    document.getElementById('editor-mode').setAttribute('aria-pressed', editing);
    updateEditorAccess();
    if (follow) terminal.scrollTop = terminal.scrollHeight;
}

async function showEditor() {
    if (driveBusy) return;
    if (!window.showDirectoryPicker || typeof CM === 'undefined') {
        if (terminal.hidden) toggleTerminal();
        showMessage('EDITOR requires CodeMirror and browser support for drive access.', 'warning');
        return;
    }
    if (!circuitDrive) {
        await toggleDrive();
        if (!circuitDrive) return;
    }
    if (editorMode) return;
    await runDrive(async function() {
        if (!editorView) initEditor();
        blocksTerminalHidden = terminal.hidden;
        if (terminal.hidden) toggleTerminal();
        setMode(true);
        editorView.requestMeasure();
        await loadEditorDrive();
    });
}

function showBlocks() {
    if (!editorMode || driveBusy) return;
    setMode(false);
    if (terminal.hidden !== blocksTerminalHidden) toggleTerminal();
    Blockly.svgResize(Blockly.getMainWorkspace());
}

async function importBlocks() {
    const code = getPythonCode();
    if (!code.trim()) {
        showMessage('No Python code to import.', 'warning');
        return;
    }
    const tab = await openFile('code.py', true);
    if (tab.state.doc.length && !confirm('Replace the editor contents of code.py with blocks?')) return;
    tab.forceSave = true;
    editorView.dispatch({changes: {from: 0, to: tab.state.doc.length, insert: code}});
    showMessage('Imported from blocks. Save to write code.py.', 'info');
}

function syncUpload(tab, code) {
    if (!tab) return;
    if (tab.modified) {
        // Undoing a local edit must not mark the old disk version as saved.
        tab.forceSave = true;
        showMessage('Editor changes kept. Saving them will replace the uploaded program.', 'warning');
        return;
    }
    const replace = {from: 0, to: tab.state.doc.length, insert: code};
    tab.state = tab.state.update({changes: replace}).state;
    tab.scroll = null;
    if (activeTab === tab) editorView.setState(tab.state);
    markSaved(tab, code);
}
