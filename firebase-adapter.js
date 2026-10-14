// Connects JATS to Firebase: Google sign-in (Authentication) and storage (Firestore).
// It provides the same small interface the app uses inside Claude — window.claude.use("db" | "user" | "downloads") —
// so index.html's app code is identical in both versions.
import { firebaseConfig } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const $ = (id) => document.getElementById(id);

function showSignin({ text, button = true, busy = false, error = "" } = {}) {
  $("signin").hidden = false;
  if (text) $("signinText").textContent = text;
  const b = $("signinBtn");
  b.hidden = !button;
  b.disabled = busy;
  b.textContent = busy ? "Checking sign-in…" : "Sign in with Google";
  const e = $("signinError");
  e.textContent = error;
  e.hidden = !error;
}

function dbError(e) {
  const n = $("note");
  n.hidden = false;
  n.textContent = e && e.code === "permission-denied"
    ? "The database refused access. In the Firebase console, open Firestore → Rules, paste the rules from firestore.rules and publish them."
    : "Couldn't load your data" + (e && e.code ? ` (${e.code})` : "") + ". If you just set up Firebase, check that the Firestore database exists and its rules are published.";
}

function initialsAvatar(name) {
  const initials = (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#1F6B57"/><text x="32" y="41" font-family="system-ui,sans-serif" font-size="26" fill="#fff" text-anchor="middle">${initials}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const configured = firebaseConfig && firebaseConfig.apiKey && !/^PASTE/.test(firebaseConfig.apiKey);
if (!configured) {
  showSignin({
    text: "Almost there: Firebase isn't connected yet. Paste your Firebase web app config into firebase-config.js and reload. The README has the steps.",
    button: false,
  });
} else {
  start().catch((e) => {
    console.error(e);
    showSignin({ button: false, error: "JATS couldn't load Firebase. Check your connection and reload the page." });
  });
}

async function start() {
  showSignin({ busy: true });
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true });

  // ---- db: the subset of the Claude db API the app uses, on Firestore ----
  const wrapDoc = (s) => ({
    id: s.id,
    exists: s.exists(),
    data: () => s.data(),
    metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites },
  });
  const onErr = (cb) => (e) => { dbError(e); if (cb) cb({ code: e.code, message: e.message }); };
  const wrapWrite = (p) => p.catch((e) => { throw { code: e.code, message: e.message }; });
  function docRef(path) {
    const r = F.doc(fs, path);
    return {
      id: r.id,
      path,
      get: async () => wrapDoc(await F.getDoc(r)),
      set: (d) => wrapWrite(F.setDoc(r, d)),
      update: (d) => wrapWrite(F.updateDoc(r, d)),
      delete: () => wrapWrite(F.deleteDoc(r)),
      onSnapshot: (next, err) => F.onSnapshot(r, (s) => next(wrapDoc(s)), onErr(err)),
      collection: (c) => colRef(path + "/" + c),
    };
  }
  function colRef(path) {
    const c = F.collection(fs, path);
    return {
      path,
      doc: (id) => docRef(id ? path + "/" + id : F.doc(c).path),
      add: async (d) => docRef((await wrapWrite(F.addDoc(c, d))).path),
      onSnapshot: (next, err) => F.onSnapshot(c, (s) => next({
        docs: s.docs.map(wrapDoc), size: s.size, empty: s.empty, docChanges: () => [], metadata: s.metadata,
      }), onErr(err)),
    };
  }
  const db = { doc: docRef, collection: colRef };

  // ---- downloads: save a generated file in the browser ----
  const downloads = {
    save: async ({ filename, data }) => {
      const blob = new Blob(["﻿", data], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return {};
    },
  };

  // ---- sign-in ----
  $("signinBtn").onclick = async () => {
    showSignin({ busy: true });
    try {
      await A.signInWithPopup(auth, new A.GoogleAuthProvider());
    } catch (e) {
      const host = location.hostname;
      const msg = {
        "auth/popup-closed-by-user": "",
        "auth/cancelled-popup-request": "",
        "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.",
        "auth/unauthorized-domain": `This address isn't allowed to sign in yet. In the Firebase console, open Authentication → Settings → Authorized domains and add ${host}.`,
        "auth/operation-not-allowed": "Google sign-in isn't turned on yet. In the Firebase console, open Authentication → Sign-in method and enable Google.",
        "auth/configuration-not-found": "Google sign-in isn't turned on yet. In the Firebase console, open Authentication → Sign-in method and enable Google.",
        "auth/network-request-failed": "Couldn't reach Google. Check your connection and try again.",
      }[e.code];
      showSignin({ error: msg ?? `Sign-in didn't complete (${e.code || "unknown error"}). Try again.` });
    }
  };

  let resolved = false;
  A.onAuthStateChanged(auth, (u) => {
    if (!u) {
      if (resolved) { location.reload(); return; }
      showSignin({});
      return;
    }
    if (resolved) return;
    resolved = true;
    $("signin").hidden = true;
    const me = {
      id: u.uid,
      name: u.displayName || "",
      avatarUrl: u.photoURL || initialsAvatar(u.displayName || u.email),
      color: "#1F6B57",
      email: u.email,
      isOwner: false,
      canEdit: false,
    };
    const user = { me: async () => me, id: async () => me.id };
    const out = document.createElement("button");
    out.type = "button";
    out.id = "signoutBtn";
    out.textContent = "Sign out";
    out.onclick = () => A.signOut(auth).then(() => location.reload());
    $("meBtn").after(out);
    window.__jatsResolve({ db, user, downloads });
  });
}
