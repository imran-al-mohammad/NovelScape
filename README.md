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
| **Google Gemini** | Best. Reads the passage and the character descriptions, and reuses each portrait so faces stay the same | About $0.034 a picture when checked in December 2026. Needs a key from <https://aistudio.google.com/apikey> with billing on |
| **Free picture service** (Pollinations) | Good on simple scenes. Faces can change between panels | Free, no account, can be slow or busy |
| **Built-in sketches** | Shows the kind of action only | Free, works offline |

With the first two, descriptions and short passages from the book are sent to that service. Up to 12 portraits are drawn when you add a book, and panels only as you reach them. Set a spending limit in Google Cloud if you use Gemini.

The Gemini key is stored only in your browser. Never put it in a file on GitHub.

**If a picture is wrong**
- **Cast > Edit > Appearance**: say what the person looks like. The portrait is redrawn, and later panels follow it.
- **Change picture**, under any panel: say what it should show.

## Install it

In Chrome or Edge use **Install app** in the bar or the address-bar icon. On iPhone and iPad use **Share > Add to Home Screen**. Books you have opened on a device can be read there offline.

## Drive folders

```
NovelScape/
  library.json              list of books and reading positions
  novels/<Title> (<id>)/
    source.<ext>            your file, unchanged
    novel.json              chapters, dialogue, cast, panels, credits
    state.json              your corrections and the list of pictures
    characters/  panels/    pictures
```

## Limits

- 50 MB per file. DRM-protected books cannot be opened. Scanned PDFs and old `.doc` files need Drive connected, because Google converts them.
- Dialogue and action detection is written for English. Speakers are a best guess; press a name to correct it.
- Clearing this site's data in the browser removes the copies on that device. Books already saved to Drive come back when you connect.

After changing any file, raise `VERSION` at the top of `sw.js`.
