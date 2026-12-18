/**
 * @fileoverview One CodeMirror view, with a separate state for each file.
 */
'use strict';

const textFormats = {py: 'Python', txt: 'Text', toml: 'TOML', json: 'JSON', csv: 'CSV', md: 'Markdown'};
const tabs = [];
let editorView = null;
let activeTab = null;
let accessSetting;
let languageSetting;
let closingTab = null;

function fileLanguage(path) {
    const name = fileName(path);
    if (!name.includes('.')) return '';
    const extension = name.split('.').pop().toLowerCase();
    if (Object.hasOwn(textFormats, extension)) return textFormats[extension];
    return '';
}

function languageExtensions(path) {
    const language = fileLanguage(path);
    if (language === 'Python') {
        return [CM.python(), CM.autocompletion({override: [pythonSuggestions]})];
    }
    if (language === 'JSON') return CM.json();
    if (language === 'Markdown') return CM.markdown();
    if (language === 'TOML') return CM.StreamLanguage.define(CM.toml);
    return [];
}

function initEditor() {
    accessSetting = new CM.Compartment();
    languageSetting = new CM.Compartment();
    editorView = new CM.EditorView({
        parent: document.getElementById('editorHost'),
        state: newEditorState('', '')
    });
    document.getElementById('closeDialog').addEventListener('close', finishClose);
    window.addEventListener('beforeunload', warnBeforeLeaving);
}

function indentSelection(view) {
    if (CM.acceptCompletion(view)) return true;
    if (view.state.readOnly) return true;
    if (!view.state.selection.main.empty) return CM.indentMore(view);
    view.dispatch(view.state.replaceSelection('    '));
    return true;
}

function newEditorState(path, text) {
    const shortcuts = [
        {key: 'Tab', run: indentSelection},
        {key: 'Shift-Tab', run: CM.indentLess},
        {key: 'Mod-h', run: CM.openSearchPanel},
        {key: 'Mod-/', run: CM.toggleComment}
    ];
    return CM.EditorState.create({
        doc: text,
        extensions: [
            CM.basicSetup, CM.oneDark,
            CM.indentUnit.of('    '), CM.EditorState.tabSize.of(4),
            CM.Prec.highest(CM.keymap.of(shortcuts)),
            languageSetting.of(languageExtensions(path)),
            accessSetting.of(CM.EditorState.readOnly.of(!path || !circuitDrive || driveBusy)),
            CM.EditorView.updateListener.of(editorChanged)
        ]
    });
}

function editorChanged(update) {
    if (!activeTab) return;
    activeTab.state = update.state;
    if (update.docChanged) {
        const changed = activeTab.forceSave || !update.state.doc.eq(activeTab.savedDoc);
        if (changed !== activeTab.modified) {
            activeTab.modified = changed;
            renderTabs();
        }
    }
    updateStatus();
}

function updateStatus() {
    const status = document.getElementById('editorStatus');
    status.replaceChildren();
    if (!circuitDrive) {
        status.textContent = 'Read-only — select Drive to reconnect';
        return;
    }
    if (!activeTab) {
        status.textContent = 'Open a text file or import from blocks';
        return;
    }
    const state = activeTab.state;
    const cursor = state.selection.main.head;
    const line = state.doc.lineAt(cursor);
    const position = 'Ln ' + line.number + ', Col ' + (cursor - line.from + 1);
    let saved = 'Saved';
    if (activeTab.modified) saved = 'Modified';
    for (const text of [fileLanguage(activeTab.path), position, 'Spaces: 4', saved]) {
        const part = document.createElement('span');
        part.textContent = text;
        status.appendChild(part);
    }
}

function findTab(path) {
    for (const tab of tabs) {
        if (tab.path.toLowerCase() === path.toLowerCase()) return tab;
    }
    return null;
}

function warnBeforeLeaving(event) {
    for (const tab of tabs) {
        if (tab.modified) {
            event.preventDefault();
            event.returnValue = true;
            return;
        }
    }
}

function renderTabs() {
    const bar = document.getElementById('tabBar');
    bar.replaceChildren();
    for (const tab of tabs) {
        const group = document.createElement('div');
        const name = document.createElement('button');
        const close = document.createElement('button');
        name.textContent = fileName(tab.path);
        name.title = tab.path;
        name.classList.toggle('modified', tab.modified);
        name.onclick = function() { selectTab(tab); };
        close.textContent = '×';
        close.title = 'Close ' + tab.path;
        close.onclick = function() { closeTab(tab); };
        group.classList.toggle('active', tab === activeTab);
        group.append(name, close);
        bar.appendChild(group);
    }
    highlightFile();
}

// State includes cursor, selections and undo history. Keep scroll separately.
function selectTab(tab) {
    if (activeTab === tab && tab) {
        editorView.focus();
        return;
    }
    if (activeTab) activeTab.scroll = editorView.scrollSnapshot();
    activeTab = tab;
    if (tab) {
        editorView.setState(tab.state);
        if (tab.scroll) editorView.dispatch({effects: tab.scroll});
    } else {
        editorView.setState(newEditorState('', ''));
    }
    renderTabs();
    updateEditorAccess();
    const selected = document.querySelector('#tabBar .active');
    if (selected) selected.scrollIntoView({block: 'nearest', inline: 'nearest'});
    if (tab && editorMode) editorView.focus();
}

async function openFile(path, allowMissing = false) {
    if (!fileLanguage(path)) {
        throw new Error('Unsupported file type. Use Download for binary files.');
    }
    let tab = findTab(path);
    if (!tab) {
        const saved = await readText(path, allowMissing);
        const state = newEditorState(path, saved || '');
        tab = {path, saved, state, savedDoc: state.doc, modified: false,
               forceSave: false, scroll: null};
        tabs.push(tab);
    }
    selectTab(tab);
    return tab;
}

function removeTab(tab) {
    const index = tabs.indexOf(tab);
    if (index < 0) return;
    tabs.splice(index, 1);
    if (activeTab === tab) selectTab(tabs[index] || tabs[index - 1] || null);
    else renderTabs();
}

function closeTab(tab) {
    if (driveBusy) return;
    if (!tab.modified) {
        removeTab(tab);
        return;
    }
    closingTab = tab;
    const dialog = document.getElementById('closeDialog');
    dialog.returnValue = 'cancel';
    dialog.querySelector('[value=save]').disabled = !circuitDrive;
    document.getElementById('closeQuestion').textContent = 'Save changes to ' + tab.path + '?';
    dialog.showModal();
}

async function finishClose() {
    const answer = document.getElementById('closeDialog').returnValue;
    const tab = closingTab;
    closingTab = null;
    if (answer === 'discard') removeTab(tab);
    if (answer === 'save' && await runDrive(saveDocument.bind(null, tab))) removeTab(tab);
}

function changeTabPath(tab, path) {
    tab.path = path;
    const language = languageSetting.reconfigure(languageExtensions(path));
    if (tab === activeTab) editorView.dispatch({effects: language});
    else tab.state = tab.state.update({effects: language}).state;
}

function markSaved(tab, text) {
    tab.saved = text;
    tab.savedDoc = tab.state.doc;
    tab.forceSave = false;
    tab.modified = false;
    renderTabs();
    updateStatus();
}

function documentText(tab) {
    let text = tab.state.doc.toString();
    if (tab.saved && tab.saved.includes('\r\n')) text = text.replaceAll('\n', '\r\n');
    return text;
}

// Compare the actual contents, as timestamps on a removable drive can be imprecise.
async function saveDocument(tab, saveAs = false) {
    if (!tab) return false;
    let path = tab.path;
    if (saveAs) {
        path = prompt('Save as (path relative to CIRCUITPY, e.g. lib/demo.py)', path);
        if (!path) return false;
        if (!fileLanguage(path)) throw new Error('Choose a supported text extension.');
        for (const part of path.split('/')) checkName(part);
    }
    const text = documentText(tab);
    let refresh = saveAs;
    if (path !== tab.path) {
        await createEntry(path, false, text);
        changeTabPath(tab, path);
    } else {
        const current = await readText(path, true);
        if (current !== tab.saved && current !== text) {
            let question = path + ' changed outside this tab. Overwrite it?';
            if (current === null) question = path + ' was deleted. Recreate it?';
            if (!confirm(question)) return false;
        }
        if (current === null) refresh = true;
        if (current !== text) await writeFile(path, text, current === null);
    }
    markSaved(tab, text);
    showMessage('Saved ' + path, 'success');
    if (refresh) await refreshTree();
    return true;
}

async function saveAll() {
    const pending = [];
    let main = null;
    for (const tab of tabs) {
        if (!tab.modified) continue;
        if (tab.path.toLowerCase() === 'code.py') main = tab;
        else pending.push(tab);
    }
    if (main) pending.push(main);

    for (const tab of pending) {
        try {
            if (!await saveDocument(tab)) showMessage('Skipped ' + tab.path, 'warning');
        } catch (error) {
            fileError(error, tab.path);
        }
    }
}

function saveShortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
    event.preventDefault();
    if (closingTab || event.repeat) return;
    if (editorMode) runDrive(saveDocument.bind(null, activeTab, event.shiftKey));
    else saveBlocks();
}
