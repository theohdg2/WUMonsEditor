/**
 * @fileoverview CircuitPython controls and serial terminal.
 */
'use strict';

const maxTerminalLines = 1000;
let terminal;
let serialLine = null;
let previousReturn = false;
let followTerminal = true;

function initCircuitPython(workspace) {
    terminal = document.getElementById('terminalDiv');
    document.getElementById('clear-button').addEventListener('click', clearTerminal);
    document.getElementById('toggle-button').addEventListener('click', toggleTerminal);
    initDividers(workspace);

    if (navigator.serial && typeof toggleSerial == 'function') {
        document.getElementById('serial-button').addEventListener('click', toggleSerial);
        setConnection('serial', 'disconnected');
    } else {
        showMessage('Web Serial is unavailable in this browser.', 'warning');
    }

    if (window.showDirectoryPicker && typeof toggleDrive == 'function') {
        document.getElementById('drive-button').addEventListener('click', toggleDrive);
        document.getElementById('upload-button').addEventListener('click', uploadCode);
        setConnection('drive', 'disconnected');
    } else {
        showMessage('Drive access is unavailable in this browser.', 'warning');
    }
}

function setConnection(name, state) {
    const button = document.getElementById(name + '-button');
    button.dataset.state = state;
    button.title = button.textContent.trim() + ' (' + state + ')';
    button.setAttribute('aria-label', button.title);
    button.disabled = state === 'busy';
    if (name === 'drive') {
        document.getElementById('upload-button').disabled = state !== 'connected';
    }
}

function addTerminalLine(type) {
    const line = document.createElement('div');
    const time = document.createElement('span');
    time.textContent = '[' + new Date().toTimeString().slice(0, 8) + '] ';
    line.appendChild(time);
    line.className = type;
    terminal.appendChild(line);
    if (terminal.childElementCount > maxTerminalLines) {
        if (terminal.firstChild === serialLine) {
            serialLine = null;
        }
        terminal.firstChild.remove();
    }
    return line;
}

function atTerminalEnd() {
    if (terminal.hidden) {
        return followTerminal;
    }
    return terminal.scrollHeight - terminal.scrollTop - terminal.clientHeight < 2;
}

function showMessage(message, type) {
    const follow = atTerminalEnd();
    const line = addTerminalLine(type);
    line.appendChild(document.createTextNode(message));
    if (follow) {
        terminal.scrollTop = terminal.scrollHeight;
    }
}

// A line and even a CR/LF pair may arrive in separate reads.
function showSerialData(text) {
    if (!text) return;
    const follow = atTerminalEnd();
    if (previousReturn && text.startsWith('\n')) {
        text = text.slice(1);
    }
    previousReturn = text.endsWith('\r');
    const parts = text.split(/\r\n|\r|\n/);
    for (let i = 0; i < parts.length; i++) {
        const last = i === parts.length - 1;
        if (last && parts[i] === '') break;
        if (!serialLine) {
            serialLine = addTerminalLine('data');
            serialLine.appendChild(document.createTextNode(''));
        }
        serialLine.lastChild.appendData(parts[i]);
        if (!last) {
            serialLine = null;
        }
    }
    if (follow) {
        terminal.scrollTop = terminal.scrollHeight;
    }
}

function endSerialLine() {
    serialLine = null;
    previousReturn = false;
}

function clearTerminal() {
    terminal.textContent = '';
    endSerialLine();
    followTerminal = true;
}

function toggleTerminal() {
    const button = document.getElementById('toggle-button');
    followTerminal = atTerminalEnd();
    terminal.hidden = !terminal.hidden;
    document.getElementById('horizontalDivider').hidden = terminal.hidden;
    button.setAttribute('aria-expanded', !terminal.hidden);
    button.firstChild.classList.toggle('fa-chevron-down', !terminal.hidden);
    button.firstChild.classList.toggle('fa-chevron-up', terminal.hidden);
    if (followTerminal && !terminal.hidden) {
        terminal.scrollTop = terminal.scrollHeight;
    }
}

function initDividers(workspace) {
    const output = document.getElementById('outputDiv');
    const vertical = document.getElementById('verticalDivider');
    const horizontal = document.getElementById('horizontalDivider');
    vertical.addEventListener('mousedown', startResize);
    const explorer = document.getElementById('explorerDiv');
    const left = document.getElementById('explorerDivider');
    left.addEventListener('mousedown', startResize);
    horizontal.addEventListener('mousedown', startResize);

    function startResize(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        const divider = event.currentTarget;
        const startWidth = output.offsetWidth;
        const explorerWidth = explorer.offsetWidth;
        const startHeight = terminal.offsetHeight;
        const follow = atTerminalEnd();

        function resize(move) {
            if (divider === vertical) {
                const width = startWidth + event.clientX - move.clientX;
                output.style.width = Math.max(0, width) + 'px';
                if (!editorMode) Blockly.svgResize(workspace);
            } else if (divider === left) {
                const width = explorerWidth + move.clientX - event.clientX;
                explorer.style.width = Math.max(0, width) + 'px';
            } else {
                const height = startHeight + event.clientY - move.clientY;
                terminal.style.height = Math.max(0, height) + 'px';
            }
            if (editorMode && editorView) editorView.requestMeasure();
            if (follow) {
                terminal.scrollTop = terminal.scrollHeight;
            }
        }

        function stopResize() {
            window.removeEventListener('mousemove', resize);
            window.removeEventListener('mouseup', stopResize);
            window.removeEventListener('blur', stopResize);
        }

        window.addEventListener('mousemove', resize);
        window.addEventListener('mouseup', stopResize);
        window.addEventListener('blur', stopResize);
    }
}
