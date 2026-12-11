// Test harness: run the YesPlayMusic Bodian plugin under Node with a
// stubbed `host`, against the live API (the parts that need no login).
//
//   node --test tests/smoke.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const pluginDir = fileURLToPath(new URL("..", import.meta.url));

// Node reads a lone .js as CommonJS, and the plugin is an ES module. Copy it
// as .mjs into a scratch dir and import that; nothing is written into the
// folder that gets installed.
const workDir = mkdtempSync(`${tmpdir()}bodian-`);
copyFileSync(`${pluginDir}index.js`, `${workDir}index.mjs`);

// --- host stub -------------------------------------------------------------

const zh = JSON.parse(readFileSync(`${pluginDir}locales/zh-CN.json`, "utf8"));
const store = new Map();

globalThis.host = {
  platform: "win32",
  arch: "x64",
  dir: pluginDir,
  dataDir: `${pluginDir}data`,
  pid: process.pid,
  storage: {
    get: (k) => (store.has(k) ? store.get(k) : null),
    set: (k, v) => store.set(k, v),
    remove: (k) => store.delete(k),
  },
  setting: () => "",
  language: () => "zh-CN",
  t: (text) => zh[text] || text,
  cache: { invalidate: () => {} },
  files: {
    write: () => null,
    read: () => null,
    readText: () => null,
    url: () => null,
    remove: () => {},
  },
  openURL: (url) => console.log(`[openURL] ${url}`),
  crypto: {
    md5: () => "0",
    aesEcbEncrypt: () => "0",
  },
  signInPrompt: ({ qr, text }) => console.log(`[signInPrompt] ${text} ${qr ? "(QR)" : ""}`),
  webSignIn: () => Promise.reject(new Error("not in test")),
  spawn: () => { throw new Error("not in test"); },
  ipc: { connect: () => Promise.reject(new Error("not in test")) },
  player: { current: () => Promise.resolve({}), lyrics: () => Promise.resolve({}) },
  ui: { toast: (m) => console.log(`[toast] ${m}`), dialog: () => Promise.resolve(false) },
};

import { pathToFileURL } from "node:url";

const plugin = await import(pathToFileURL(`${workDir}index.mjs`).href);

const expectTracks = (tracks, min) => {
  assert.ok(Array.isArray(tracks), "tracks must be an array");
  assert.ok(tracks.length >= min, `expected >= ${min} tracks, got ${tracks.length}`);
  for (const t of tracks) {
    assert.ok(t.id && t.name, `track has id/name: ${JSON.stringify(t).slice(0, 120)}`);
    assert.ok(!t.duration || typeof t.duration === "number", "duration is ms number");
    assert.ok(t.album === undefined || typeof t.album === "object");
  }
};

const FREE_MUSIC_ID = "290230401"; // 起风了 — free, no FLAC

test("export surface is YesPlayMusic's", () => {
  const names = Object.keys(plugin);
  const want = [
    "account", "signIn", "signOut", "profile", "testConnection",
    "home", "browse", "search", "suggest", "hotSearches",
    "liked", "isLiked", "like", "savedAlbums", "saveAlbum", "followArtist", "recent", "played",
    "album", "artist", "playlists", "playlist", "savePlaylist", "createPlaylist",
    "renamePlaylist", "deletePlaylist", "addToPlaylist", "removeFromPlaylist",
    "stream", "lyrics", "similar", "station",
    "comments", "postComment", "likeComment",
    "trackMenu", "menuAction",
  ];
  for (const name of want) assert.ok(names.includes(name), `missing export: ${name}`);
  // MyGo's names must not leak through.
  for (const name of ["stationNext", "stations"]) assert.ok(!names.includes(name), `unexpected export: ${name}`);
  console.log(`exports: ${names.length}`);
});

test("hotSearches / suggest", async () => {
  const hot = await plugin.hotSearches();
  assert.ok(Array.isArray(hot) && hot.length > 0, "hot searches");
  const tips = await plugin.suggest({ query: "周" });
  assert.ok(Array.isArray(tips), "suggest returns strings");
});

test("search all kinds", async () => {
  const r = await plugin.search({ query: "周杰伦", kind: "tracks", offset: 0 });
  expectTracks(r.tracks, 1);
  assert.ok(typeof r.more === "boolean");
  const artists = await plugin.search({ query: "周杰伦", kind: "artists", offset: 0 });
  assert.ok(Array.isArray(artists.artists) && artists.artists.length > 0);
  const albums = await plugin.search({ query: "周杰伦", kind: "albums", offset: 0 });
  assert.ok(Array.isArray(albums.albums));
  const pls = await plugin.search({ query: "华语", kind: "playlists", offset: 0 });
  assert.ok(Array.isArray(pls.playlists));
});

test("stream answers an http url with a quality ladder", async () => {
  for (const quality of ["standard", "high", "lossless"]) {
    const s = await plugin.stream({ id: FREE_MUSIC_ID, quality });
    assert.match(s.url, /^https:\/\//, `url for ${quality}`);
    assert.ok(s.type === "mp3" || s.type === "flac");
    assert.ok(["standard", "high", "lossless"].includes(s.quality));
    assert.ok(s.headers["User-Agent"], "carries the UA the stream needs");
  }
});

test("lyrics answers an LRC", async () => {
  const l = await plugin.lyrics({ id: FREE_MUSIC_ID });
  assert.ok(typeof l.lrc === "string");
  assert.ok(l.lrc.includes("[") , "LRC carries timing tags");
});

test("album and artist detail", async () => {
  const s = await plugin.search({ query: "周杰伦", kind: "albums", offset: 0 });
  assert.ok(s.albums.length > 0, "an album to open");
  const id = s.albums[0].id;
  const detail = await plugin.album({ id });
  assert.ok(detail.album && detail.album.id === id);
  expectTracks(detail.tracks, 0);

  const arts = await plugin.search({ query: "周杰伦", kind: "artists", offset: 0 });
  const ad = await plugin.artist({ id: arts.artists[0].id });
  assert.ok(ad.artist.id === arts.artists[0].id);
  assert.ok(Array.isArray(ad.albums) && Array.isArray(ad.tracks) && Array.isArray(ad.related));
});

test("comments map to YesPlayMusic's shape", async () => {
  const page = await plugin.comments({ id: FREE_MUSIC_ID, sort: "hot", offset: 0 });
  assert.ok(Array.isArray(page.comments));
  for (const c of page.comments) {
    assert.ok(typeof c.id === "string");
    assert.ok(typeof c.text === "string");
    assert.ok(c.user && typeof c.user.name === "string", "comment user is YPM's shape");
    assert.ok(typeof c.likes === "number");
  }
  const newest = await plugin.comments({ id: FREE_MUSIC_ID, sort: "new", offset: 0 });
  assert.ok(Array.isArray(newest.comments));
});

test("station hands over tracks without a login", async () => {
  const page = await plugin.station({ id: "guess" });
  expectTracks(page.tracks, 1);
  assert.equal(page.more, true);
});

test("similar and trackMenu", async () => {
  const s = await plugin.similar({ id: FREE_MUSIC_ID });
  assert.ok(Array.isArray(s));
  const menu = plugin.trackMenu({ track: { id: "1", name: "x", url: "https://www.kuwo.cn/play_detail/1" } });
  assert.ok(menu.items.length === 1 && menu.items[0].id === "open-bodian");
});

test("unsigned-out reads are safe", async () => {
  assert.equal(await plugin.account(), null);
  assert.deepEqual(await plugin.playlists(), []);
  assert.deepEqual(await plugin.isLiked({ ids: ["1", "2"] }), { "1": false, "2": false });
});

test("savedAlbums answers a bare list, the shape the app's library casts to", async () => {
  // The app reads a streaming source's savedAlbums as a plain array (`v as List?`
  // in state.dart); returning {albums, more} fails the cast and the tab errors.
  store.set("session", { uid: "1", token: "test" });
  try {
    const out = await plugin.savedAlbums({ offset: 0 });
    assert.ok(Array.isArray(out), "savedAlbums returns an array");
    for (const a of out) {
      assert.ok(a.id && a.name, "each saved album has id/name");
      assert.ok(a.artists === undefined || Array.isArray(a.artists), "album.artists is an array");
    }
  } finally {
    store.delete("session");
  }
});

test("testConnection", async () => {
  const out = await plugin.testConnection();
  assert.ok(out === "" || typeof out === "object");
});

test("profile and library guard with a sign-in error", async () => {
  for (const call of [() => plugin.profile(), () => plugin.liked({ offset: 0 })]) {
    await assert.rejects(call, (e) => e.code === "signIn");
  }
});
