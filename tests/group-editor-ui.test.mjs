import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { build, stop } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';

// The real group editor (Accounts → «Modifica tutti») in jsdom, with synthetic accounts
// and the window's callbacks recorded: what it would send to `items`.
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('./fixtures/group-editor-harness.tsx', import.meta.url))],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'Harness',
  platform: 'browser',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"development"' },
  logLevel: 'silent',
});
const code = `${bundle.outputFiles[0].text}\nwindow.Harness = Harness;`;
const windows = [];
after(() => {
  windows.forEach((w) => w.close());
  stop();
});

const KEY = 'web:vecchio.test';
const MEMBERS = [
  {
    id: 'a1',
    type: 'login',
    title: 'Principale',
    folder: 'f1',
    gk: KEY,
    src: 'web',
    f: { url: 'https://vecchio.test', username: 'uno@posta.test' },
    has: ['password'],
  },
  {
    id: 'a2',
    type: 'login',
    title: 'Secondario',
    folder: 'f1',
    gk: KEY,
    src: 'web',
    f: { url: 'https://vecchio.test/login', username: 'due@posta.test' },
    has: ['password'],
  },
];
const VAULT = { items: MEMBERS, groups: { [KEY]: { name: 'Vecchio', icon: '' } }, settings: {} };

async function setup({ members = MEMBERS, lang = 'it' } = {}) {
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const w = dom.window;
  windows.push(w);
  w.setImmediate = setImmediate;
  w.clearImmediate = clearImmediate;
  w.MessageChannel = class {
    constructor() {
      const port1 = { onmessage: null },
        port2 = { onmessage: null };
      port1.postMessage = (data) => setImmediate(() => port2.onmessage?.({ data }));
      port2.postMessage = (data) => setImmediate(() => port1.onmessage?.({ data }));
      this.port1 = port1;
      this.port2 = port2;
    }
  };
  w.IS_REACT_ACT_ENVIRONMENT = true;
  if (!w.crypto.randomUUID) w.crypto.randomUUID = () => Math.random().toString(16).slice(2);
  const calls = { save: [], reveal: [], closed: 0, opened: [] };
  w.eval(code);
  const H = w.Harness;
  // Plain data is copied into the page realm.
  const data = (v) => w.JSON.parse(JSON.stringify(v));
  // Applied at once; saving it needs the Tauri backend, absent here.
  await H.setLanguage(lang).catch(() => {});
  await H.mount(w.document.getElementById('root'), {
    groupKey: KEY,
    label: 'Vecchio',
    members: data(members),
    vault: data(VAULT),
    save: async (items, webKeys) => {
      calls.save.push({ items: JSON.parse(JSON.stringify(items)), webKeys: [...webKeys] });
      return true;
    },
    reveal: async (id) => {
      calls.reveal.push(id);
      return 'password-salvata-' + id;
    },
    copy: async () => {},
    copySecret: async () => {},
    generate: async () => 'GenerataSintetica!42',
    confirm: async () => true,
    openItem: (it) => calls.opened.push(it.id),
    onClose: () => calls.closed++,
  });
  const $ = (s) => w.document.querySelector(s);
  const $$ = (s) => [...w.document.querySelectorAll(s)];
  const flush = () => H.act(() => new Promise((r) => setTimeout(r, 0)));
  const type = async (el, value) => {
    await H.act(async () => {
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(el, value);
      el.dispatchEvent(new w.Event('input', { bubbles: true }));
    });
  };
  const click = async (el) => {
    assert.ok(el, 'element to click not found');
    await H.act(async () => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })));
    await flush();
  };
  const button = (label) => $$('button').find((b) => b.textContent.trim().startsWith(label));
  const rows = () => $$('.group-editor-row');
  const field = (row, label) =>
    [...row.querySelectorAll('.group-editor-field')]
      .find((f) => f.querySelector('span').textContent === label)
      .querySelector('input');
  return { w, calls, $, $$, type, click, button, rows, field };
}

test('lists every account of the group with its own fields', async () => {
  const d = await setup();
  assert.equal(d.rows().length, 2);
  assert.deepEqual(
    d.$$('.group-editor-name').map((i) => i.value),
    ['Principale', 'Secondario'],
  );
  assert.equal(d.field(d.rows()[1], 'Utente').value, 'due@posta.test');
  // Different sites: the shared field starts empty.
  assert.equal(d.$('.group-editor-site input').value, '');
  assert.equal(d.button('Nessuna modifica').disabled, true);
});

test('the account count uses the singular for one account', async () => {
  const count = async (lang, members) =>
    (await setup({ lang, members })).$('.group-editor-title small').textContent;
  const one = { it: '1 account', en: '1 account', es: '1 cuenta', fr: '1 compte', de: '1 Konto', pt: '1 conta' };
  for (const [lang, text] of Object.entries(one))
    assert.equal(await count(lang, MEMBERS.slice(0, 1)), text);
  assert.equal(await count('en', MEMBERS), '2 accounts');
});

test('one site for all the accounts: only the site is sent, in one request', async () => {
  const d = await setup();
  await d.type(d.$('.group-editor-site input'), 'https://nuovo.test');
  await d.click(d.button('Applica a tutti'));
  assert.equal(d.field(d.rows()[0], 'Sito web').value, 'https://nuovo.test');
  assert.match(d.w.document.body.textContent, /passeranno al gruppo di quel sito/);
  await d.click(d.button('Salva modifiche (2)'));
  assert.equal(d.calls.save.length, 1);
  const { items, webKeys } = d.calls.save[0];
  assert.deepEqual(
    items.map((i) => [i.id, i.f, i.group.key, i.title]),
    [
      ['a1', { url: 'https://nuovo.test' }, 'web:nuovo.test', undefined],
      ['a2', { url: 'https://nuovo.test' }, 'web:nuovo.test', undefined],
    ],
  );
  assert.deepEqual(webKeys, ['web:nuovo.test']);
  assert.equal(d.calls.closed, 1);
});

test('passwords: unchanged unless typed, shown on request, never cleared by mistake', async () => {
  const d = await setup();
  const [first, second] = d.rows();
  // Shown: read from the backend once, and showing it is not a change.
  await d.click(first.querySelector('[aria-label="Mostra password"]'));
  assert.deepEqual(d.calls.reveal, ['a1']);
  assert.equal(d.field(first, 'Password').value, 'password-salvata-a1');
  assert.equal(d.button('Nessuna modifica').disabled, true);
  // Typed and then erased without showing it: still unchanged.
  await d.type(d.field(second, 'Password'), 'x');
  await d.type(d.field(second, 'Password'), '');
  assert.equal(d.button('Nessuna modifica').disabled, true);
  // A generated password for the second account only.
  await d.click(second.querySelector('[aria-label="Genera una nuova password"]'));
  await d.click(d.button('Salva modifiche (1)'));
  const { items } = d.calls.save[0];
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'a2');
  assert.deepEqual(items[0].f, { password: 'GenerataSintetica!42' });
});

test('a new account joins the group; every account needs a name', async () => {
  const d = await setup();
  await d.click(d.button('Aggiungi un account a questo gruppo'));
  assert.equal(d.rows().length, 3);
  const added = d.rows()[2];
  await d.type(d.field(added, 'Utente'), 'tre@posta.test');
  await d.click(d.button('Salva modifiche (1)'));
  assert.equal(d.calls.save.length, 0, 'not saved without a name');
  assert.ok(d.$('[role="alert"]'));
  await d.type(added.querySelector('.group-editor-name'), 'Terzo');
  await d.click(d.button('Salva modifiche (1)'));
  const [item] = d.calls.save[0].items;
  assert.equal(item.id, undefined);
  assert.equal(item.type, 'login');
  assert.equal(item.title, 'Terzo');
  assert.equal(item.folder, 'f1');
  assert.equal(item.f.username, 'tre@posta.test');
  // No shared site: the new account has none, so it gets its email's group.
  assert.equal(item.group.key, 'web:posta.test');
});

test('full details of one account: only when nothing is pending here', async () => {
  const d = await setup();
  const open = d.rows()[0].querySelector('[aria-label^="Apri tutti i dettagli"]');
  await d.type(d.rows()[1].querySelector('.group-editor-name'), 'Rinominato');
  assert.equal(open.disabled, true);
  await d.type(d.rows()[1].querySelector('.group-editor-name'), 'Secondario');
  assert.equal(open.disabled, false);
  await d.click(open);
  assert.deepEqual(d.calls.opened, ['a1']);
  assert.equal(d.calls.closed, 1);
});
