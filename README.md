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

### Hands-free

1. In the hidden search, tap **Listen for the song**. The decoy comes back once it's listening.
2. Lay the phone face down. The screen goes black.
3. Have the song written down, then ask "What's the song?" and stay quiet until they've said it.
4. Turn the phone over. The song plays from your start time.

Settings has three choices for what happens when it hears the song. **Play when turned over** and **Play right away** play the video inside this page, because phones only let a page open the YouTube app after a touch. **Wait for a touch** opens the app on the first tap anywhere.

- It listens for the question, so talk before it is ignored. You can add your own question in Settings.
- It understands English. It checks against the 629 well-known songs in `src/data/songs.txt` and searches YouTube for anything else. Add songs you hear often to that file.
- Speech is recognized on the phone and never uploaded. Only the song name is sent, to the search service.
- The first use downloads about 45 MB. Do it on Wi-Fi before the show.
- Turn the media volume up. Phones show a small microphone mark while it listens, and it goes away once the song is heard.
- **Practice** in the hidden search shows a sound meter, each thing it hears and the song it picks.
- On the decoy, the bar at the bottom edge is short while it listens and long and bright once it has the song.

Before a show:

- Use **Open a test song** in Settings on the phone you'll perform with.
- On iPhone, **YouTube app** can bring up an "Open in YouTube?" prompt. Try **Web link** if you see it.
- Dictation can play a start sound on some phones, which gives the method away. Check yours, or type.
- Set your outs' start times by ear. They all start at 60 seconds.

## How songs are found

1. The YouTube Data API, if you add a key in Settings. Restrict the key to your Pages address in Google Cloud.
2. Public Piped and Invidious servers. Volunteers run them and they come and go, so the app also reads two community lists of the ones that are up (`src/services/instances.ts`).
3. A pasted YouTube link, or YouTube's own search page.

## Speech model

`public/models` holds the English [Moonshine](https://github.com/moonshine-ai/moonshine-js) tiny model, under the MIT license in that folder. It runs in a web worker with ONNX Runtime.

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
