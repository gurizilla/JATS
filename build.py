"""Build the standalone (Firebase) page from the Claude version.

    python3 build.py

Reads claude/index.html (the app as published on Claude) and writes index.html
for GitHub Pages / Firebase Hosting. Edit the app in claude/index.html, then rebuild.
"""
from pathlib import Path

ROOT = Path(__file__).parent
src = (ROOT / "claude" / "index.html").read_text(encoding="utf-8")

HEAD = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="JATS: a private job application tracker with weekly targets, follow-ups and spreadsheet import.">
"""

STANDALONE_CSS = """<style>
body { margin: 0; }
.signin { position: fixed; inset: 0; z-index: 30; background: var(--bg); display: grid; place-items: center; padding: 16px; overflow-y: auto; }
.signin-card { width: min(440px, 100%); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 28px 24px; display: grid; gap: 14px; }
.signin-card h1 { font-size: 2.4rem; }
.signin-card p { margin: 0; }
.signin-card .primary { justify-self: start; padding: 10px 18px; font-size: 0.95rem; }
.signin-card .fine { font-size: 0.8rem; }
</style>
"""

SIGNIN = """<div class="signin" id="signin">
  <div class="signin-card">
    <span class="eyebrow">Job application tracking system</span>
    <h1>JATS</h1>
    <p class="muted" id="signinText">Track every application, follow-up and conversation in one place, with weekly targets that keep your search moving.</p>
    <button type="button" class="primary" id="signinBtn" disabled>Checking sign-in…</button>
    <p class="note" id="signinError" hidden></p>
    <p class="muted fine">Your tracker is private to your Google account. Nobody else can see it.</p>
  </div>
</div>
<script>
  // The app asks for its storage, user and download services through window.claude.use(),
  // as it does inside Claude. Here they come from firebase-adapter.js once you're signed in.
  window.__jatsReady = new Promise((resolve) => { window.__jatsResolve = resolve; });
  window.claude = { use: async (name) => (await window.__jatsReady)[name] ?? null };
</script>
<script type="module" src="firebase-adapter.js"></script>
"""

REPLACEMENTS = [
    # Storage path: users/{uid} in Firestore (see firestore.rules).
    ('base = db.doc("data/users/" + me.id + "/profile");', 'base = db.doc("users/" + me.id);'),
    # Messages that only make sense inside Claude.
    ('else if (code === "invalid_argument") toast("Your account can\'t save here yet. Ask the person who shared JATS to give you Contributor or Editor access.");',
     'else if (code === "invalid_argument" || code === "permission-denied") toast("Saving was refused. Sign out, sign in again and retry.");'),
    ('n.textContent = "Saving isn\'t available in this view, so entries will be lost when you close it. Open JATS from your Claude account to keep your data.";',
     'n.textContent = "Couldn\'t connect to the database. Reload the page to try again.";'),
    ("Other people using JATS can't see them, and neither can the person who shared it with you.",
     "Nobody else using JATS can see them."),
]

out = src
for old, new in REPLACEMENTS:
    if old not in out:
        raise SystemExit(f"build.py: expected text not found, update REPLACEMENTS:\n{old}")
    out = out.replace(old, new)

marker = "<script>\nconst STAGES"
if marker not in out:
    raise SystemExit("build.py: app script marker not found")
out = out.replace(marker, SIGNIN + marker, 1)
style_end = out.index("</style>") + len("</style>")
out = out[:style_end] + "\n" + STANDALONE_CSS + out[style_end:]

(ROOT / "index.html").write_text(HEAD + out + "\n</html>\n", encoding="utf-8")
print("Wrote index.html")
