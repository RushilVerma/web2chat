# web2chat

A browser extension that gives clumsy web pages a clean interface. Click the toolbar button to
optimise the page, and use **Original** to get the untouched page back. Chat is planned but not built yet.

## Try it

You need Node.js and Chrome 120 or later.

```bash
npm install
npm run build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick the `extension` folder.
3. Open a page and click **web2chat** in the extensions (puzzle) menu.

After a code change, build again, press reload on the extension card, and refresh the page.

## Tests

```bash
npm test            # sample pages, no internet needed
npm run test:live   # FoSCoS and Wikipedia; submits nothing
```

Both drive the installed Chrome with throwaway profiles in `.profile/`. Screenshots go to
`tests/output/`. Set `CHROME_PATH` if Chrome is not in the default Windows folder.

## How it works

| Folder | Job |
| --- | --- |
| `extension/src/reader/` | Turns the page into plain data: fields, rows, notes or article sections |
| `extension/src/runner/` | Does one action on the original page, waits, and reports what really changed |
| `extension/src/ui/` | Draws the optimised layer from that data |

## Limits

- Forms and long articles only. Other pages get a message and stay as they are.
- Following a link loads a new page, so click the toolbar button again there.
- Passwords, OTPs, card and ID numbers, and files are left to the original page.
- Embedded frames are not read.
