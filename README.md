To minify the editor tools: https://minify-js.com/

To run the editor :  https://philippefortemps.github.io/WUMonsEditor    

To load the code into the wukong : https://urfdvw.github.io/circuitpython-online-ide-2/

## CircuitPython

Open the editor over HTTPS in desktop Chrome or Edge. Connect a Pico,
Pico H or WuKong 2040 running CircuitPython with a USB data cable.
Serial and Drive work independently. If the browser lacks either API,
the corresponding controls are disabled and Blockly remains available.

- **SAVE** (Ctrl+S or Cmd+S) downloads the Blockly project as XML.
  Use **LOAD** to reopen it. **COPY** copies the generated Python.
- **Serial** opens the port picker. Choose the board's USB serial port
  to read its output at 115200 baud. Click **Serial** again to disconnect.
- **Drive** opens the folder picker. Select the root of CIRCUITPY
  containing `boot_out.txt` and grant read and write access.
  Click **Drive** again to release the selection.
- **UPLOAD** replaces `code.py` without a backup. CircuitPython handles
  reloading. Install any required libraries separately.
- The read-only **Serial terminal** shows the last 1000 lines with local
  timestamps. Scroll up to pause automatic scrolling. **Clear** removes
  messages. The chevron hides the terminal without stopping reception.
  Drag the dividers to resize the panels.

## BLOCKS and EDITOR

**BLOCKS** is the default. The XML project and the Python documents
are independent. Switching modes keeps the blocks, open tabs and serial
messages. Editing Python never changes the blocks.

**EDITOR** requires a writable CIRCUITPY drive. Click **EDITOR** to select
it if needed. Serial is optional. The first visit opens the existing
`code.py` when available. **Import from blocks** puts the generated Python
in that tab after confirmation if it already contains text. It writes
nothing until you save. A BLOCKS upload asks before replacing different
code and keeps any unsaved editor text in memory.

### Working with files

- Click a folder to expand it or a file to open it. Right-click a file,
  folder or the background of the tree for file operations. Use the
  folder tree icon to hide or restore the explorer. Refresh the tree
  after external changes. Close and reopen a saved tab to reread it.
- Edit UTF-8 files ending in `.py`, `.txt`, `.toml`, `.json`, `.csv` or
  `.md`. **LOAD** copies a local file into the drive root. **Upload file**
  copies into the selected folder. **Download** retrieves the on-drive
  version. Binary files can be transferred without opening them as text.
- Hover over a tab to see its path. A white dot marks unsaved changes.
  Closing a modified tab offers Save, Discard or Cancel. **COPY** copies
  the active document. **SAVE** writes it to its original path.
- **SAVE ALL** writes modified tabs one by one, with root `code.py` last.
  Each write may trigger CircuitPython auto-reload. Check the terminal
  for individual results. Failed saves stay marked. If the file changed
  on the drive, confirm before overwriting or use Save As with a new path.
- Renaming can require space for a second copy. If native rename is
  unavailable, the editor compares the copies byte by byte before
  removing the source. Check both paths after an interruption.
  Keep `boot_out.txt` at the root for drive validation.

Drive access is checked periodically and before writing. If access is
lost, the editor becomes read-only. Keep the page open and click **Drive**
to reconnect manually. Unsaved text exists only in this page's memory.
Reconnect **Serial** separately if needed.

### Keyboard shortcuts

| EDITOR shortcut | Action |
| --- | --- |
| Ctrl+S | Save active file |
| Ctrl+Shift+S | Save As, e.g. `lib/helpers.py` in an existing folder |
| Ctrl+F / Ctrl+H | Search / replace in the search panel |
| Ctrl+Space | Show suggestions |
| Ctrl+/ | Toggle line comments |
| Ctrl+Z / Ctrl+Y or Ctrl+Shift+Z | Undo / redo |
| Tab / Shift+Tab | Indent / unindent |
| F2 / Delete | Rename / delete the focused explorer item |
| Escape | Close the active menu or suggestions |

Use Cmd for common shortcuts on macOS. In Python files, try typing
`time.` or `wumons.`. Use the arrows and Enter or Tab to accept a
suggestion. These local lists include Python names, document words,
CircuitPython modules and WUMONS components. Hardware support depends
on the board and installed libraries.

### CodeMirror 6

The static site includes [CodeMirror](https://codemirror.net/) under
the MIT license. [Bundled notices](libraries/codemirror/LICENSE) list
the included packages and licenses. No build is needed to use the editor.

For maintainers only, copy `build.mjs`, `package.json` and
`package-lock.json` from `libraries/codemirror/` to an empty temporary
directory. With Node.js and npm installed, run there

```sh
npm ci --ignore-scripts
node build.mjs
```

Copy only the resulting `codemirror.js` and `LICENSE` back into
`libraries/codemirror/`. The lockfile pins the dependencies including
esbuild. Editor components are local. Blockly, Prettify and Font Awesome
still use the original CDNs.
