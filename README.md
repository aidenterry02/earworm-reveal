# Earworm reveal

A song-reveal effect that runs in a phone's browser. You secretly choose the song a spectator names. When someone taps the ordinary-looking screen, that song opens in the YouTube app, one minute in.

There is no server. Settings, outs and the optional API key stay in the browser's `localStorage`.

## Performing

| Do this | What happens |
| --- | --- |
| Triple-tap the top left corner, or hold the clock or bottom bar for 1.5 seconds | Opens the hidden song search |
| Tap a result or an out | Queues the song and returns to the decoy |
| Look at the bar at the bottom edge | Bright means a song is ready |
| Double-tap the middle, swipe up, or tap Play on the blank player | Opens the song in YouTube |

Once YouTube opens, the queue empties, so another tap does nothing. **Queue the last song again** in the hidden search brings it back.

Before a show:

- Use **Open a test song** in Settings on the phone you'll perform with.
- On iPhone, **YouTube app** can bring up an "Open in YouTube?" prompt. Try **Web link** if you see it.
- Dictation can play a start sound on some phones, which gives the method away. Check yours, or type.
- Set your outs' start times by ear. They all start at 60 seconds.

## How songs are found

1. The YouTube Data API, if you add a key in Settings. Restrict the key to your Pages address in Google Cloud.
2. Public Piped and Invidious servers. Volunteers run them and they come and go, so the app also reads two community lists of the ones that are up (`src/services/instances.ts`).
3. A pasted YouTube link, or YouTube's own search page.

## Develop

Needs Node 20.19+ or 22.12+.

```bash
npm install
npm run dev
npm test
npm run build
```

## Deploy to GitHub Pages

1. In **Settings → General → Danger Zone**, make the repository public. Free accounts need this for Pages.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. In **Actions → Deploy to GitHub Pages**, choose **Run workflow**.

Every later push to `main` deploys by itself.
