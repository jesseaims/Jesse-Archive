import { useMemo, useState } from 'react';
import { ArrowRight, Copy, Eye, EyeOff, Plus, Trash2, Wand2, X } from 'lucide-react';
import GroupLogo from './GroupLogo';
import { savedGroupKey, sourceOf } from './groups';
import { t } from './i18n';
import { accountCount } from './plurals';
import type { Item, State } from './types';

/** One account of the group as edited here. `password` is undefined until the user
 * shows it or types a new one: the list (`state`) has no secrets. */
type Row = {
  id: string;
  title: string;
  username: string;
  url: string;
  password?: string;
  /** The saved password, once shown: typing the same value is not a change. */
  saved?: string;
  visible: boolean;
};
type Body = Record<string, unknown>;

const rowOf = (it: Item): Row => ({
  id: it.id,
  title: it.title,
  username: it.f?.username || '',
  url: it.f?.url || '',
  visible: false,
});

/**
 * Accounts → a group card → «Modifica tutti»: every account of a site/app group in one
 * window, to change names, usernames, passwords and sites together (for example the
 * site of all the accounts at once) and to add accounts to the group. Only the changed
 * fields are sent, all in one `items` request: every change is saved or none.
 */
export default function GroupEditor({
  groupKey,
  label,
  members,
  vault,
  save,
  reveal,
  copy,
  copySecret,
  generate,
  confirm,
  openItem,
  onClose,
}: {
  groupKey: string;
  label: string;
  /** The accounts of the group when the window opened (public items, no secrets). */
  members: Item[];
  vault: State;
  /** `items` through the window's `mutate`: false when it failed (error shown). */
  save: (items: Body[], webKeys: string[]) => Promise<boolean>;
  reveal: (id: string, field: string) => Promise<string | undefined>;
  copy: (v: string) => Promise<void>;
  copySecret: (id: string, field: string) => Promise<void>;
  generate: () => Promise<string | undefined>;
  confirm: (message: string) => Promise<boolean>;
  openItem: (it: Item) => void;
  onClose: () => void;
}) {
  const original = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const first = members[0];
  const commonUrl = members.every((m) => (m.f?.url || '') === (first?.f?.url || ''))
    ? first?.f?.url || ''
    : '';
  const [rows, setRows] = useState<Row[]>(() => members.map(rowOf));
  const [site, setSite] = useState(commonUrl);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const update = (id: string, change: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...change } : r)));

  /** The fields of a row that differ from the saved account (all of them for a new one). */
  const changes = (r: Row) => {
    const it = original.get(r.id);
    const f: Record<string, string> = {};
    if (!it || r.username !== (it.f?.username || '')) f.username = r.username;
    if (!it || r.url !== (it.f?.url || '')) f.url = r.url;
    // Clearing a password needs it shown first: an empty field that was never shown
    // only means "unchanged".
    if (r.password !== undefined && r.password !== r.saved && (r.password || r.saved !== undefined))
      f.password = r.password;
    const title = !it || r.title.trim() !== it.title ? r.title.trim() : undefined;
    return { f, title, changed: !it || title !== undefined || Object.keys(f).length > 0 };
  };
  const changed = rows.filter((r) => changes(r).changed);

  const close = async () => {
    if (changed.length && !(await confirm(t('Chiudere senza salvare le modifiche?')))) return;
    onClose();
  };

  const submit = async () => {
    if (rows.some((r) => !r.title.trim())) {
      setProblem(t('Dai un nome a ogni account'));
      return;
    }
    setProblem('');
    const webKeys = new Set<string>();
    const items = changed.map((r) => {
      const it = original.get(r.id);
      const { f, title } = changes(r);
      // Same rules as the single editor: the site (or the title of app/other accounts)
      // decides the group, so a new site moves the account to that site's group.
      const src = it ? sourceOf(it) : sourceOf(first ?? { type: 'login', title: label });
      const gk = it?.gk ?? (groupKey.startsWith('app:') ? groupKey : '');
      const key = savedGroupKey({
        type: 'login',
        title: r.title.trim(),
        gk,
        src,
        f: { url: r.url, username: r.username },
      });
      if (key.startsWith('web:') && !vault.groups?.[key]?.icon) webKeys.add(key);
      const group = {
        key,
        name:
          vault.groups?.[key]?.name ||
          (key.startsWith('web:') ? key.slice(4) : key === groupKey ? label : r.title.trim()),
        src,
        icon: '',
      };
      return it
        ? { id: it.id, ...(title !== undefined && { title }), f, group }
        : {
            type: 'login',
            title: r.title.trim(),
            folder: first?.folder ?? null,
            fav: false,
            notes: '',
            src,
            f,
            group,
          };
    });
    setBusy(true);
    const ok = await save(items, [...webKeys]);
    setBusy(false);
    if (ok) onClose();
  };

  const showPassword = async (r: Row) => {
    if (r.visible) return update(r.id, { visible: false });
    if (r.password === undefined && original.get(r.id)?.has?.includes('password')) {
      const value = await reveal(r.id, 'password');
      if (value === undefined) return;
      return update(r.id, { password: value, saved: value, visible: true });
    }
    update(r.id, { visible: true });
  };

  const moving = rows.some((r) => {
    if (!original.has(r.id) || !changes(r).changed) return false;
    const it = original.get(r.id)!;
    return (
      savedGroupKey({
        type: 'login',
        title: r.title.trim(),
        gk: it.gk,
        src: sourceOf(it),
        f: { url: r.url, username: r.username },
      }) !== groupKey
    );
  });

  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) void close();
      }}
    >
      <section
        className="modal group-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-editor-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !busy) {
            e.stopPropagation();
            void close();
          }
        }}
      >
        <div className="modal-head">
          <div className="group-editor-title">
            <GroupLogo icon={vault.groups?.[groupKey]?.icon} groupKey={groupKey} name={label} />
            <div>
              <h2 id="group-editor-title">{label}</h2>
              <small>{accountCount(rows.length)}</small>
            </div>
          </div>
          <button
            className="icon-button"
            aria-label={t('Chiudi')}
            disabled={busy}
            onClick={() => void close()}
          >
            <X size={20} />
          </button>
        </div>
        <div className="modal-content">
          <div className="group-editor-site">
            <label className="field">
              <span>{t('Sito web di tutti gli account')}</span>
              <input
                value={site}
                onChange={(e) => setSite(e.target.value)}
                placeholder={commonUrl ? '' : t('Gli account hanno siti diversi')}
                autoComplete="off"
              />
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!site.trim() || rows.every((r) => r.url === site.trim())}
              onClick={() => setRows((rs) => rs.map((r) => ({ ...r, url: site.trim() })))}
            >
              {t('Applica a tutti')}
            </button>
          </div>
          {moving && (
            <p className="helper">
              {t('Gli account con un sito diverso passeranno al gruppo di quel sito quando salvi.')}
            </p>
          )}
          <div className="group-editor-list">
            {rows.map((r) => {
              const it = original.get(r.id);
              const dirty = changes(r).changed;
              const hasSaved = !!it?.has?.includes('password');
              return (
                <div className={`group-editor-row ${dirty ? 'dirty' : ''}`} key={r.id}>
                  <div className="group-editor-row-head">
                    <input
                      className="group-editor-name"
                      value={r.title}
                      aria-label={t('Nome account')}
                      placeholder={t('Nome account')}
                      onChange={(e) => update(r.id, { title: e.target.value })}
                    />
                    {dirty && (
                      <span className="group-editor-badge">
                        {it ? t('Modificato') : t('Nuovo')}
                      </span>
                    )}
                    {it ? (
                      <button
                        type="button"
                        className="icon-button"
                        title={t('Apri tutti i dettagli (note, TOTP, cartella)')}
                        aria-label={t('Apri tutti i dettagli (note, TOTP, cartella)')}
                        // Leaving for the single editor would lose the changes made here.
                        disabled={changed.length > 0 || busy}
                        onClick={() => {
                          onClose();
                          openItem(it);
                        }}
                      >
                        <ArrowRight size={16} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="icon-button danger"
                        title={t('Rimuovi')}
                        aria-label={t('Rimuovi')}
                        onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  <label className="group-editor-field">
                    <span>{t('Utente')}</span>
                    <div className="field-control">
                      <input
                        value={r.username}
                        onChange={(e) => update(r.id, { username: e.target.value })}
                        autoComplete="off"
                      />
                      {r.username && (
                        <button
                          type="button"
                          className="icon-button"
                          title={t('Copia utente')}
                          aria-label={t('Copia utente')}
                          onClick={() => void copy(r.username)}
                        >
                          <Copy size={15} />
                        </button>
                      )}
                    </div>
                  </label>
                  <label className="group-editor-field">
                    <span>{t('Password')}</span>
                    <div className="field-control">
                      <input
                        type={r.visible ? 'text' : 'password'}
                        className="secret-input"
                        value={r.password ?? ''}
                        placeholder={
                          hasSaved && r.password === undefined
                            ? t('Invariata: scrivi per cambiarla')
                            : ''
                        }
                        onChange={(e) => update(r.id, { password: e.target.value })}
                        autoComplete="new-password"
                      />
                      {(hasSaved || r.password) && (
                        <button
                          type="button"
                          className="icon-button"
                          title={r.visible ? t('Nascondi password') : t('Mostra password')}
                          aria-label={r.visible ? t('Nascondi password') : t('Mostra password')}
                          aria-pressed={r.visible}
                          onClick={() => void showPassword(r)}
                        >
                          {r.visible ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      )}
                      {(hasSaved || r.password) && (
                        <button
                          type="button"
                          className="icon-button"
                          title={t('Copia password')}
                          aria-label={t('Copia password')}
                          onClick={() =>
                            void (r.password !== undefined
                              ? copy(r.password)
                              : copySecret(r.id, 'password'))
                          }
                        >
                          <Copy size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-button"
                        title={t('Genera una nuova password')}
                        aria-label={t('Genera una nuova password')}
                        onClick={async () => {
                          const value = await generate();
                          if (value) update(r.id, { password: value, visible: true });
                        }}
                      >
                        <Wand2 size={15} />
                      </button>
                    </div>
                  </label>
                  <label className="group-editor-field">
                    <span>{t('Sito web')}</span>
                    <div className="field-control">
                      <input
                        value={r.url}
                        onChange={(e) => update(r.id, { url: e.target.value })}
                        autoComplete="off"
                      />
                    </div>
                  </label>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="secondary group-editor-add"
            onClick={() =>
              setRows((rs) => [
                ...rs,
                {
                  id: `new:${crypto.randomUUID()}`,
                  title: '',
                  username: '',
                  url: site.trim() || commonUrl,
                  password: '',
                  visible: false,
                },
              ])
            }
          >
            <Plus size={16} /> {t('Aggiungi un account a questo gruppo')}
          </button>
          {problem && (
            <p className="helper error" role="alert">
              {problem}
            </p>
          )}
        </div>
        <div className="modal-foot">
          <button className="secondary" disabled={busy} onClick={() => void close()}>
            {t('Annulla')}
          </button>
          <button
            className="primary"
            disabled={!changed.length || busy}
            onClick={() => void submit()}
          >
            {changed.length
              ? t('Salva modifiche ({n})', { n: changed.length })
              : t('Nessuna modifica')}
          </button>
        </div>
      </section>
    </div>
  );
}
