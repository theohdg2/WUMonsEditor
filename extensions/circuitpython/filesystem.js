/**
 * @fileoverview Select CIRCUITPY and write code.py.
 */
'use strict';

const driveOptions = { mode: 'readwrite' };
let circuitDrive = null;
let uploading = false;

async function checkDrive(directory) {
    let permission = await directory.queryPermission(driveOptions);
    if (permission != 'granted') {
        permission = await directory.requestPermission(driveOptions);
    }
    if (permission != 'granted') {
        throw new DOMException('Drive access denied', 'NotAllowedError');
    }
    // Never create the marker file.
    await directory.getFileHandle('boot_out.txt');
}

function driveError(error, writing) {
    let message = 'Cannot access the drive. Select CIRCUITPY again.';
    if (writing) {
        message = 'Cannot write code.py. Check the drive and free space.';
    } else if (error.name == 'NotFoundError' || error.name == 'TypeMismatchError') {
        message = 'Cannot find boot_out.txt. Select the CIRCUITPY drive.';
    }
    if (error.name == 'NotAllowedError' || error.name == 'SecurityError') {
        message = 'Drive access denied. Allow reading and writing.';
    } else if (error.name == 'QuotaExceededError') {
        message = 'Not enough space on the drive.';
    }
    circuitDrive = null;
    setConnection('drive', 'error');
    showMessage(message, 'error');
}

async function toggleDrive() {
    if (circuitDrive) {
        circuitDrive = null;
        setConnection('drive', 'disconnected');
        showMessage('Drive disconnected', 'info');
        return;
    }

    setConnection('drive', 'busy');
    let directory;
    try {
        directory = await window.showDirectoryPicker(driveOptions);
        await checkDrive(directory);
        circuitDrive = directory;
        setConnection('drive', 'connected');
        showMessage('CIRCUITPY selected', 'success');
    } catch (error) {
        if (!directory && error.name == 'AbortError') {
            setConnection('drive', 'disconnected');
            showMessage('Drive selection cancelled.', 'warning');
        } else {
            driveError(error, false);
        }
    }
}

async function uploadCode() {
    if (uploading || !circuitDrive) return;
    let code;
    try {
        code = getPythonCode();
    } catch (error) {
        showMessage('Cannot generate Python. Check the blocks.', 'error');
        return;
    }
    if (!code.trim()) {
        showMessage('No Python code to upload.', 'warning');
        return;
    }

    uploading = true;
    setConnection('drive', 'busy');
    showMessage('Uploading code.py...', 'info');
    let writing = false;
    let stream;
    try {
        // The drive may have been removed since selection.
        await checkDrive(circuitDrive);
        writing = true;
        const file = await circuitDrive.getFileHandle('code.py', { create: true });
        stream = await file.createWritable();
        await stream.write(code);
        await stream.close();
        setConnection('drive', 'connected');
        showMessage('Upload successful', 'success');
    } catch (error) {
        if (stream) {
            try {
                await stream.abort();
            } catch (abortError) {
                // A failed write may already have closed the stream.
            }
        }
        driveError(error, writing);
    } finally {
        uploading = false;
    }
}
