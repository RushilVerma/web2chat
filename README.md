# web2chat

A browser extension that gives clumsy web pages a clean interface. Click the toolbar button to
optimise the page, and use **Original** to get the untouched page back. A chat beside it can fill in
form choices or answer questions about an article, using a model on your own computer.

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

## Chat

Chat is optional; the rest works without it. You need [Ollama](https://ollama.com) and the model:

```bash
ollama pull qwen3.5:4b
npm run chat
```

Keep that running while you chat. It starts its own Ollama on port 11436 if none answers there.
Settings can go in a `.env` file:

| Setting | Default | Meaning |
| --- | --- | --- |
| `WEB2CHAT_MODEL` | `qwen3.5:4b` | Ollama model to use |
| `WEB2CHAT_CONTEXT` | `8192` | Context size; use `4096` on a 4 GB graphics card |
| `WEB2CHAT_OLLAMA_URL` | `http://127.0.0.1:11436` | Where Ollama listens |
| `OLLAMA_MODELS` | Ollama's own | Folder that holds the models; set it before `ollama pull` too |
| `OLLAMA_LLM_LIBRARY` | Ollama's choice | Try `vulkan` if the model hangs while loading |

The chat never presses buttons such as Proceed or Submit. You do that yourself.

## Tests

```bash
npm test            # sample pages, no internet needed
npm run test:live   # FoSCoS and Wikipedia; submits nothing
npm run test:model  # ten requests to the real model, several minutes; needs npm run chat
```

All three drive the installed Chrome with throwaway profiles in `.profile/`. Screenshots go to
`tests/output/`. Set `CHROME_PATH` if Chrome is not in the default Windows folder.

## How it works

| Folder | Job |
| --- | --- |
| `extension/src/reader/` | Turns the page into plain data: fields, rows, notes or article sections |
| `extension/src/runner/` | Does one action on the original page, waits, and reports what really changed |
| `extension/src/ui/` | Draws the optimised layer and the chat panel |
| `extension/src/chat/` | Describes the page to the chat server and turns its replies into actions |
| `server/` | Offers the model only the moves the page allows, and checks its reply |

## Limits

- Forms and long articles only. Other pages get a message and stay as they are.
- Following a link loads a new page, so click the toolbar button again there.
- Passwords, OTPs, card and ID numbers, and files are left to the original page.
- Embedded frames are not read.
- Chat is slow on a small graphics card, and a small model can misread a request. Check the form before you submit it.
- The conversation is not saved. It is gone when the page closes.
