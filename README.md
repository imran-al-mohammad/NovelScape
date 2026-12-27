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
| **Cloudflare** (FLUX.2 klein 4B) | Good. Follows the passage and the character descriptions, and uses each portrait so faces stay similar | Free, about 60 to 90 pictures a day (an estimate). Needs a free account and the setup below |
| **Google Gemini** | Best. Reads the passage and the character descriptions, and reuses each portrait so faces stay the same | About $0.034 a picture when checked in December 2026. Needs a key from <https://aistudio.google.com/apikey> with billing on |
| **Built-in sketches** | Shows the kind of action only | Free, works offline |

With the first two, descriptions and short passages from the book are sent to that service, along with the portraits of the people in each panel. Up to 12 portraits are drawn when you add a book, and panels only as you reach them. Set a spending limit in Google Cloud if you use Gemini.

The Gemini key and the Worker password are stored only in your browser. Never put them in a file on GitHub.

### Set up Cloudflare (once, about 10 minutes, free)

Pictures are drawn through a small relay, called a Worker, in your own Cloudflare account.

1. Create a free account at <https://dash.cloudflare.com/sign-up>. Stay on the free plan: requests past the daily limit then fail instead of being charged.
2. Open **Workers & Pages** and create a Worker from **Hello World**. Name it, for example, `novelscape`, and deploy it.
3. Press **Edit code**. Replace everything there with the contents of `cloudflare/worker.js`, then press **Deploy**.
4. Under **Bindings**, add **Workers AI** and name it `AI`.
5. Under **Settings > Variables and Secrets**, add a **Secret** named `PASSWORD`. Make up a long password of plain letters and numbers, used nowhere else. Press **Deploy**.
6. Copy the Worker's address. It ends with `.workers.dev`.
7. In NovelScape open **Settings > Pictures > Change**, choose **Cloudflare**, and enter the address and the password. The site checks both before it saves them.

Do step 7 on every device you read on. When the day's pictures are used up, the site says when more are available and shows simple sketches until then. The allowance starts again at 00:00 UTC.

**If a picture is wrong**
- **Cast > Edit > Appearance**: say what the person looks like. The portrait is redrawn, and later panels follow it.
- **Change picture**, under any panel: say what it should show.

## Add more chapters

In the library, press **Add chapters** on the book and choose a file that holds the new ones. Your place, corrections and pictures stay as they are.

- Chapters are put in order by number. When the numbers start again, as in a second volume, they go at the end.
- A chapter that is already there word for word is skipped. If the text differs, the site asks which one to use.
- **Choose a file** always makes a separate book.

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
