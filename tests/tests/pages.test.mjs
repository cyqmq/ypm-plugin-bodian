// Second harness file: the browse pages and the home page, which reach the
// module, chart, category, topic and calendar endpoints.
//
//   node --test tests/pages.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, copyFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const pluginDir = fileURLToPath(new URL("..", import.meta.url));
const workDir = mkdtempSync(`${tmpdir()}bodian-`);
copyFileSync(`${pluginDir}index.js`, `${workDir}index.mjs`);

const zh = JSON.parse(readFileSync(`${pluginDir}locales/zh-CN.json`, "utf8"));
const store = new Map();
globalThis.host = {
  platform: "win32", arch: "x64", dir: pluginDir, dataDir: `${pluginDir}data`, pid: 1,
  storage: {
    get: (k) => (store.has(k) ? store.get(k) : null),
    set: (k, v) => store.set(k, v),
    remove: (k) => store.delete(k),
  },
  setting: () => "",
  language: () => "zh-CN",
  t: (text) => zh[text] || text,
  cache: { invalidate: () => {} },
  files: { write: () => null, read: () => null, readText: () => null, url: () => null, remove: () => {} },
  openURL: () => {},
  crypto: { md5: () => "0", aesEcbEncrypt: () => "0" },
  signInPrompt: () => {},
  spawn: () => { throw new Error("not in test"); },
  ipc: { connect: () => Promise.reject(new Error("not in test")) },
  player: { current: () => Promise.resolve({}), lyrics: () => Promise.resolve({}) },
  ui: { toast: () => {}, dialog: () => Promise.resolve(false) },
};

const plugin = await import(pathToFileURL(`${workDir}index.mjs`).href);

const checkBrowse = (name, browse) => {
  assert.ok(Array.isArray(browse.sections), `${name}: sections is an array`);
  if (browse.tabs) {
    assert.ok(browse.tabs.length > 0, `${name}: tabs`);
    for (const tab of browse.tabs) assert.ok(tab.title && typeof tab.page === "string", `${name}: tab shape`);
    assert.ok(browse.tabs.some((tab) => tab.selected), `${name}: one tab is selected`);
  }
  if (browse.filters) {
    assert.ok(Array.isArray(browse.filters), `${name}: filters is a list of rows`);
    for (const row of browse.filters) {
      assert.ok(Array.isArray(row), `${name}: a filter row is an array`);
      for (const choice of row) assert.ok(choice.title, `${name}: a chip has a title`);
    }
  }
};

test({ name: "home answers modes and sections", timeout: 60000 }, async () => {
  const home = await plugin.home();
  assert.ok(Array.isArray(home.sections));
  assert.ok(home.sections.length > 0, "the home page shows something");
  const modes = home.sections.find((s) => s.style === "modes");
  assert.ok(modes && modes.modes.length > 0, "the home page offers a station");
  for (const mode of modes.modes) {
    assert.ok(mode.title, "a mode is named");
    assert.ok(mode.station, "a mode names its station");
  }
  for (const section of home.sections) {
    if (section.style === "charts" || section.style === "grid") {
      assert.ok(Array.isArray(section.playlists), "a card section lists playlists");
    }
  }
});

test({ name: "the discover page and its channels", timeout: 90000 }, async () => {
  const discover = await plugin.browse({ page: "" });
  checkBrowse("discover", discover);
  assert.ok(discover.sections.length > 0, "discover gathers the channels");
  console.log(`discover sections: ${discover.sections.map((s) => s.title).join(", ")}`);
});

test({ name: "charts page", timeout: 90000 }, async () => {
  const page = await plugin.browse({ page: "charts" });
  checkBrowse("charts", page);
  const cards = page.sections[0].playlists;
  assert.ok(cards.length > 0, "the charts page lists charts");
  for (const card of cards) {
    assert.ok(/^bang-\d+$/.test(card.id), "a chart id opens");
    assert.ok(Array.isArray(card.tracks), "a chart shows its top songs");
  }
  // A chart opens as a playlist page with its songs.
  const opened = await plugin.playlist({ id: cards[0].id });
  assert.ok(opened.tracks.length > 0, "a chart opens with songs");
});

test({ name: "playlist square, its pages and its categories", timeout: 120000 }, async () => {
  const square = await plugin.browse({ page: "square" });
  checkBrowse("square", square);
  assert.ok(square.sections[0].playlists.length > 0, "the square lists playlists");

  const cat = await plugin.browse({ page: "cat" });
  const row = cat.filters && cat.filters[0];
  assert.ok(row && row.length > 0, "the category page offers groups");
  const first = row.find((c) => Array.isArray(c.groups)) || row[0];
  const option = first.groups ? first.groups[0].options[0] : first;
  assert.ok(option.page.startsWith("cat-"), "a category chip names a page");

  const leaf = await plugin.browse({ page: option.page });
  checkBrowse("cat leaf", leaf);
  assert.ok(Array.isArray(leaf.sections[0].playlists), "a category lists its playlists");
  assert.ok(leaf.filters.length > 0, "a category offers its next page");
});

test({ name: "topics and the music calendar, and a calendar card opens", timeout: 120000 }, async () => {
  const topics = await plugin.browse({ page: "topics" });
  checkBrowse("topics", topics);
  assert.ok(topics.sections[0].playlists.length > 0, "topics list topic playlists");
  const openedTopic = await plugin.playlist({ id: topics.sections[0].playlists[0].id });
  assert.ok(openedTopic.tracks.length > 0, "a topic opens with songs");

  const calendar = await plugin.browse({ page: "calendar" });
  checkBrowse("calendar", calendar);
  const cards = calendar.sections[0].playlists;
  assert.ok(cards.length > 0, "the calendar lists its days");
  assert.ok(/^cal-\d+-\d+$/.test(cards[0].id), "a calendar card is a calendar page");
  const openedDay = await plugin.playlist({ id: cards[0].id });
  assert.ok(openedDay.tracks.length >= 1, "a day opens with its song");
});

test({ name: "recent and recent-less pages behave", }, async () => {
  const recent = await plugin.recent();
  assert.ok(Array.isArray(recent), "recent answers a list");
  const page = await plugin.browse({ page: "recent" });
  checkBrowse("recent", page);
  await assert.rejects(() => plugin.browse({ page: "nope" }), (e) => e.code === "unsupported");
});

test({ name: "scenes answer without a login", timeout: 60000 }, async () => {
  const page = await plugin.station({ id: "scene-110" });
  assert.ok(Array.isArray(page.tracks) && page.tracks.length > 0, "a scene radio plays");
  for (const t of page.tracks) assert.ok(t.id, "its songs are named");
});
