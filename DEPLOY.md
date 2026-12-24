# Publishing Infinite Breaker on GitHub Pages

The game is plain HTML + JavaScript, so GitHub Pages can serve it straight from your repository — no build step, no server.

## One-time setup

1. **The project is already in your repository folder** (`infinite-breaker-source`, which is your git clone).
   Claude updates it there directly. Hidden files matter: `.nojekyll` tells GitHub not to process the site
   (on Windows, enable *View → Show → Hidden items* in File Explorer to see it).
   *Optional — automatic tests on every push:* create the folders `.github\workflows\` in the repo and move
   `tools\github-tests-workflow.yml` into it as `tests.yml` (Claude is not allowed to write inside `.github`).

2. **(Optional) set your own cheat-menu passphrase before the first push.**
   ```
   python tools/set_cheat_pass.py "your secret phrase"
   ```
   Only a SHA-256 hash of the phrase goes into `js/cheats.js`, so the phrase itself is never in the repo.

3. **Commit and push.**
   ```
   git add -A
   git commit -m "Infinite Breaker"
   git push
   ```

4. **Turn on Pages.** On github.com open your repository → **Settings** → **Pages** (left sidebar).
   - *Build and deployment → Source*: **Deploy from a branch**
   - *Branch*: **main** (or whatever your default branch is) and folder **/ (root)** → **Save**

5. **Wait a minute or two**, then refresh the Pages settings page: it shows *“Your site is live at …”*.
   The address is `https://<your-user-name>.github.io/<repository-name>/`.

The repository must be **public** for free GitHub Pages (private repos need a paid plan).

## Updating the game later

Whenever the project folder is updated, copy the files into your repo again and run:
```
git add -A
git commit -m "Update"
git push
```
Pages republishes automatically within a minute or two. The **Actions** tab shows the test run for each push (green tick = all tests passed).

## Things to know

- **Saves are per website.** Progress lives in the browser's storage for the site it is played on, so your Claude-artifact save does not appear on GitHub Pages automatically.
  Move it with *Settings → Save → Export save code* (on the old site) and *Import save code* (on the new one).
- **Which file is served:** `index.html` in the root (it loads the scripts in `js/`). `dist/index.html` is the same game bundled into one file — handy for sharing as a single file.
- **Custom domain (optional):** *Settings → Pages → Custom domain*. Follow GitHub's DNS instructions.
- **Cheat menu:** unlock it once per device/browser in any of these ways: *Settings → Developer* → type the passphrase; or open the game with `?dev=YOUR-PASSPHRASE` added to the address (e.g. `https://you.github.io/repo/?dev=brick-wizard-2026`) — handy on a phone. After that a 🛠 button appears in the top bar (and <kbd>`</kbd> opens it on a keyboard). To go back to fair play on a device use *Turn off cheats & reset save* (cheat menu or Settings → Developer): it locks the menu again and resets progress to a fresh save, keeping only your settings. A save that used cheats always keeps cheat mode, even when exported and imported elsewhere. Anyone can still read client-side code, so this keeps casual players out rather than being real security. Saves that used cheats are flagged in Records.
