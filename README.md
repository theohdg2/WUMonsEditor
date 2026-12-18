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

After unplugging, select the port again. Drive access is checked again
on upload, so the drive indicator can remain green until then.
