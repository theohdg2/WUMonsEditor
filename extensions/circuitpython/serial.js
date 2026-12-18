/**
 * @fileoverview Read the CircuitPython USB serial port.
 */
'use strict';

const serialBaudRate = 115200;
let serialReader = null;
let serialStopping = false;
let serialUnplugged = false;

async function stopSerial() {
    setConnection('serial', 'busy');
    serialStopping = true;
    try {
        await serialReader.cancel();
    } catch (error) {
        serialUnplugged = true;
    }
}

function unplugSerial() {
    serialUnplugged = true;
    if (serialReader && !serialStopping) {
        stopSerial();
    }
}

async function toggleSerial() {
    if (serialReader) {
        await stopSerial();
        return;
    }

    setConnection('serial', 'busy');
    let port;
    try {
        port = await navigator.serial.requestPort();
        await port.open({ baudRate: serialBaudRate });
    } catch (error) {
        if (error.name === 'NotFoundError') {
            setConnection('serial', 'disconnected');
            showMessage('Serial selection cancelled.', 'warning');
        } else {
            setConnection('serial', 'error');
            if (error.name === 'SecurityError' || error.name === 'NotAllowedError') {
                showMessage('Serial access denied.', 'error');
            } else {
                showMessage('Cannot open port. Check the cable or close other serial apps.', 'error');
            }
        }
        return;
    }

    serialStopping = false;
    serialUnplugged = false;
    port.addEventListener('disconnect', unplugSerial);
    const decoder = new TextDecoder();
    try {
        serialReader = port.readable.getReader();
        setConnection('serial', 'connected');
        showMessage('Serial port connected', 'success');
        while (!serialStopping) {
            const result = await serialReader.read();
            if (result.done) break;
            showSerialData(decoder.decode(result.value, { stream: true }));
        }
        showSerialData(decoder.decode());
    } catch (error) {
        serialUnplugged = true;
    } finally {
        // Only the read loop releases the lock and closes the port.
        setConnection('serial', 'busy');
        if (serialReader) {
            serialReader.releaseLock();
            serialReader = null;
        }
        port.removeEventListener('disconnect', unplugSerial);
        try {
            await port.close();
        } catch (error) {
            serialUnplugged = true;
        }
        endSerialLine();
        if (serialUnplugged || !serialStopping) {
            setConnection('serial', 'error');
            showMessage('Board unplugged or serial communication interrupted.', 'error');
        } else {
            setConnection('serial', 'disconnected');
            showMessage('Serial port disconnected', 'info');
        }
    }
}
