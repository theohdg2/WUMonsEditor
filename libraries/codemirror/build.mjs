// Run from the directory containing the locked dependencies.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const exportsSource = `
export {basicSetup} from 'codemirror';
export {EditorState, Compartment, Prec} from '@codemirror/state';
export {EditorView, keymap} from '@codemirror/view';
export {indentMore, indentLess, toggleComment} from '@codemirror/commands';
export {indentUnit, StreamLanguage} from '@codemirror/language';
export {openSearchPanel} from '@codemirror/search';
export {acceptCompletion, completeAnyWord, autocompletion} from '@codemirror/autocomplete';
export {oneDark} from '@codemirror/theme-one-dark';
export {python} from '@codemirror/lang-python';
export {json} from '@codemirror/lang-json';
export {markdown} from '@codemirror/lang-markdown';
export {toml} from '@codemirror/legacy-modes/mode/toml';
`;

const result = await build({
    stdin: { contents: exportsSource, resolveDir: process.cwd() },
    bundle: true, globalName: 'CM', outfile: 'codemirror.js', metafile: true
});

// Include the license of every package in the browser bundle.
const packages = new Set();
for (const path of Object.keys(result.metafile.inputs)) {
    const match = path.match(/^node_modules\/(?:@[^/]+\/)?[^/]+/);
    if (match) packages.add(match[0]);
}
let licenses = '';
for (const path of Array.from(packages).sort()) {
    const info = JSON.parse(readFileSync(path + '/package.json', 'utf8'));
    const license = readdirSync(path).find(name => /^license/i.test(name));
    licenses += info.name + ' ' + info.version + '\n\n';
    licenses += readFileSync(path + '/' + license, 'utf8').trim() + '\n\n';
}
writeFileSync('LICENSE', licenses.trimEnd() + '\n');
