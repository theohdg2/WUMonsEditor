/**
 * @fileoverview Local Python suggestions. Pin names refer to the Pico.
 */
'use strict';

const pythonKeywords = 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield';
const pythonBuiltins = 'abs all any bool bytes bytearray chr dict dir enumerate float getattr hasattr hex int isinstance len list max min open ord pow print range repr reversed round set sorted str sum tuple type zip';
const picoPins = 'GP0 GP1 GP2 GP3 GP4 GP5 GP6 GP7 GP8 GP9 GP10 GP11 GP12 GP13 GP14 GP15 GP16 GP17 GP18 GP19 GP20 GP21 GP22 GP26 GP27 GP28';
const pythonModules = {
    time: 'sleep monotonic monotonic_ns localtime time struct_time',
    board: picoPins,
    digitalio: 'DigitalInOut Direction DriveMode Pull',
    analogio: 'AnalogIn AnalogOut',
    pwmio: 'PWMOut',
    busio: 'I2C SPI UART',
    math: 'pi e sqrt sin cos tan asin acos atan atan2 radians degrees floor ceil log exp fabs',
    random: 'random randint randrange choice uniform seed',
    os: 'listdir mkdir remove rename rmdir stat statvfs getcwd chdir getenv uname',
    sys: 'version implementation platform path modules stdin stdout stderr exit',
    // Components used by toolbox_wukong.js.
    wumons: 'DCMotor Servo Sensor DigitalButton NeoPixel Music board i2c',
    'wumons.board': picoPins
};

function addSuggestions(options, words, type, detail = '') {
    for (const word of words.split(' ')) {
        options.push({label: word, type: type, detail: detail});
    }
}

function pythonSuggestions(context) {
    const member = context.matchBefore(/[\w.]+\.\w*/);
    const word = context.matchBefore(/\w*/);
    const options = [];
    if (member) {
        const module = member.text.substring(0, member.text.lastIndexOf('.'));
        if (!Object.hasOwn(pythonModules, module)) return null;
        let detail = module;
        if (module === 'board' || module === 'wumons.board') detail = 'Pico';
        if (module === 'analogio') detail = 'board dependent';
        addSuggestions(options, pythonModules[module], 'property', detail);
    } else {
        if (!word.text && !context.explicit) return null;
        addSuggestions(options, pythonKeywords, 'keyword');
        addSuggestions(options, pythonBuiltins, 'function');
        for (const module in pythonModules) {
            if (!module.includes('.')) options.push({label: module, type: 'namespace'});
        }
        const local = CM.completeAnyWord(context);
        if (local) {
            for (const item of local.options) options.push(item);
        }
    }
    return {from: word.from, options: options, validFor: /^\w*$/};
}
