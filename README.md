# NovelScape on GitHub Pages

A static site. It reads your novels in the browser, keeps them on your device, and copies them to your own Google Drive. There is no server.

## 1. Put it on GitHub Pages

1. Create a new **public** repository on GitHub, for example `novelscape`. (Private repositories need a paid plan for Pages.)
2. Choose **uploading an existing file**, then drag in everything from this folder, including the `css`, `js`, `vendor`, `fonts` and `icons` folders. `index.html` must sit at the top level. Commit.
3. Open **Settings > Pages**. Under **Branch** pick `main` and `/ (root)`, then **Save**.
4. After a minute or two your site is at `https://YOUR-NAME.github.io/novelscape/`.

It already works at this point. Books are kept on the device until you connect Drive.

Your books and pictures never go to GitHub.

## 2. Connect Google Drive (once, about 10 minutes, free)

Google needs to know which site is asking for access.

1. Open <https://console.cloud.google.com> and create a project named NovelScape.
2. **APIs & Services > Library**: find **Google Drive API** and press **Enable**.
3. Open **Google Auth Platform** and press **Get started**. App name NovelScape, your email, audience **External**.
4. Under **Audience**, add your own Gmail address as a **test user**. Add anyone else who will use the site.
5. Under **Clients**, press **Create client**, type **Web application**. In **Authorized JavaScript origins** add `https://YOUR-NAME.github.io`, with no path and no slash at the end. Create it.
6. Copy the **Client ID**. It ends with `.apps.googleusercontent.com`. You do not need the client secret.
7. In your GitHub repository open `js/config.js`, press the pencil, and paste the ID between the quotes. Commit.
8. Reload the site and press **Connect Drive**.

The site asks only for files it creates itself. It cannot see the rest of your Drive. Google sign-in lasts about an hour; after that the button says **Reconnect Drive** when something is waiting to be saved. Nothing is lost in between.

## 3. Choose how pictures are drawn

The site asks when you add your first book. Change it later in **Settings > Pictures**.

| Choice | Match to the text | Cost |
| --- | --- | --- |
| **Cloudflare** (FLUX.2 klein 4B) | Good. Follows the passage and the character descriptions, and uses each portrait so faces stay similar | Free, about 90 requests a day (an estimate), each with up to 4 pictures. Needs a free account and the setup below |
| **Google Gemini** | Best. Reads the passage and the character descriptions, and reuses each portrait so faces stay the same | About $0.034 a picture when checked in December 2026. Needs a key from <https://aistudio.google.com/apikey> with billing on |
| **Comic cast** | Everyone gets a ready-drawn cartoon character. Faces change with what is said. Matches gender, hair, age, beard and glasses roughly, and shows the kind of action, without weapons | Free, no limit, works offline after a 3 MB download |
| **Built-in sketches** | Shows the kind of action only | Free, works offline |

With the first two, descriptions and short passages from the book are sent to that service, along with the portraits of the people in each panel. Up to 12 portraits are drawn when you add a book, and panels only as you reach them. Set a spending limit in Google Cloud if you use Gemini.

The Gemini key and the Worker password are stored only in your browser. Never put them in a file on GitHub.

### Set up Cloudflare (once, about 10 minutes, free)

Pictures and the optional pronoun check use a small relay, called a Worker, in your own Cloudflare account.

1. Create a free account at <https://dash.cloudflare.com/sign-up>. Stay on the free plan: requests past the daily limit then fail instead of being charged.
2. Open **Workers & Pages** and create a Worker from **Hello World**. Name it, for example, `novelscape`, and deploy it.
3. Press **Edit code**. Replace everything there with the contents of `cloudflare/worker.js`, then press **Deploy**.
4. Under **Bindings**, add **Workers AI** and name it `AI`.
5. Under **Settings > Variables and Secrets**, add a **Secret** named `PASSWORD`. Make up a long password of plain letters and numbers, used nowhere else. Press **Deploy**.
6. Copy the Worker's address. It ends with `.workers.dev`.
7. In NovelScape open **Settings > Pictures > Change**, choose **Cloudflare**, and enter the address and the password. The site checks both before it saves them.

**Making the allowance last.** Cloudflare charges for at least one megapixel per request (104 of the 10,000 free neurons a day when checked in December 2026), however small the picture. So NovelScape draws several pictures in one request and cuts them apart:

- New portraits are drawn four at a time.
- Fight panels are drawn two at a time. **Settings > Pictures > Change > Fight panels per request** changes this to 1 (most detail) or 4 (least use, less detail).
- **Draw again** under **Change picture** always draws that one panel by itself. If a shared request is refused, each picture in it is tried alone.

The Worker does not need to be changed for this.

Do step 7 on every device you read on. When the day's pictures are used up, the site says when more are available and shows simple sketches until then. The allowance starts again at 00:00 UTC.

**If a picture is wrong**
- **Cast > Edit > Other names and nicknames**: add one name per line so dialogue tags using those names identify the same person. Clear introductions such as “Robert, also known as Bob” are learned automatically. If two people share an alias, dialogue stays unattributed until it is clarified.
- **Cast > Edit > Appearance**: say what the person looks like. The portrait is redrawn, and later panels follow it.
- **Change picture**, under any panel: say what it should show.

**Webtoon view**
- Press **Webtoon** in the reader bar or choose **Aa > Presentation > Webtoon** for vertical-scroll panels, dialogue cards and the discovery layout on five-beat action scenes.
- Webtoon artwork uses the supplied Base style with bright color and cel shading. It is saved separately from Novel view artwork, so switching views does not replace existing pictures. Panels are drawn as you reach them using the configured image service.

**Proofread a book**
- In the reader, open **Aa > Proofreading > Proofread this book**. There are two separate checks.
- **Check spelling and grammar** runs on your device with [Harper](https://writewithharper.com). Nothing is sent anywhere and it uses no Cloudflare allowance. The checker (10 to 20 MB) is downloaded the first time and then works offline. It is for English only and leaves alone names, sound effects and unusual words the book uses more than twice.
- **Check with Cloudflare** is optional. It looks only for wrong pronouns and unclear sentences, which Harper cannot judge. The text of the novel is sent to your Worker and uses the allowance shared with pictures. NovelScape shows an approximate cost first. Deploy the current `cloudflare/worker.js` once to use the shorter instructions.
- Every change waits for your review. The original imported file stays unchanged.

## Add a series or more chapters

Choose several files together when adding a novel to keep the volumes in one series entry. Each volume keeps a label, and the volumes share one cast and the same character portraits and panel references. Volume files are ordered by name, with numbers sorted naturally.

In the library, press **Add chapters** on a book or series to add a file later. Your place, corrections and pictures stay as they are.

- Chapters are put in order by number. When the numbers start again, as in a second volume, they go at the end.
- A chapter that is already there word for word is skipped. If the text differs, the site asks which one to use.
- Choosing one file makes a separate book.

## Install it

In Chrome or Edge use **Install app** in the bar or the address-bar icon. On iPhone and iPad use **Share > Add to Home Screen**. Books you have opened on a device can be read there offline.

## Drive folders

```
NovelScape/
  library.json              list of books and reading positions
  novels/<Title> (<id>)/
    source.<ext>            your file, unchanged (source-2, source-3 for chapters added later)
    novel.json              chapters, dialogue, cast, panels, credits
    state.json              your corrections and the list of pictures
    characters/  panels/    pictures
```

## Limits

- 50 MB per file. DRM-protected books cannot be opened. Scanned PDFs and old `.doc` files need Drive connected, because Google converts them.
- Dialogue and action detection is written for English. Speakers are a best guess; press a name to correct it.
- Clearing this site's data in the browser removes the copies on that device. Books already saved to Drive come back when you connect.

After changing any file, raise `VERSION` at the top of `sw.js`.

## Harper

`vendor/harper` holds Harper 3.4.0 (Apache License 2.0, see `vendor/harper/LICENSE`), built from its [source code](https://github.com/automattic/harper). To build a newer version, download the source and, with Rust, `wasm-bindgen` (the version in Harper's `Cargo.lock`) and `wasm-opt` installed, run this in the Harper folder:

```
cargo build --locked --release --target wasm32-unknown-unknown -p harper-wasm --no-default-features --features context-ranking
wasm-bindgen --target no-modules --no-typescript --out-dir pkg target/wasm32-unknown-unknown/release/harper_wasm.wasm
wasm-opt -O2 --mvp-features --enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals --enable-reference-types --enable-multivalue -o pkg/harper_wasm_bg.wasm pkg/harper_wasm_bg.wasm
```

Copy `harper_wasm.js` and `harper_wasm_bg.wasm` from `pkg` to `vendor/harper`, then raise `BIG` in `sw.js`.

## Comic cast and shared pictures

- `vendor/comic` holds 16 characters and 4 backdrops drawn by Jim Woodring for Microsoft Comic Chat (MIT License, © Microsoft Corporation), prepared by [Sans Comic](https://github.com/Manaiakalani/sans-comic) (MIT License, © 2026 Maximilian Stein). `js/comic.js` adapts its pose code. See `vendor/comic/LICENSE`.
- The Webtoon art style, the discovery layout and the idea of drawing several panels in one picture come from [agent-comic-kit](https://github.com/Saeyeon-developer/agent-comic-kit) (Apache License 2.0).
