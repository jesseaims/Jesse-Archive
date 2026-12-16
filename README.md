# Jesse's Archive

Password manager per Windows. Conserva account, carte, note, dati personali, passkey e dati crypto in un file cifrato sul tuo PC, senza account online e senza un servizio cloud proprio.

**Stato:** versione stabile dalla 2.0.0 (28 novembre 2026). L'ultima versione è nelle [release](https://github.com/jesseaims/Jesse-Archive/releases/latest), il sito è [jessearchive.it](https://jessearchive.it). Il progetto non ha ancora avuto un audit di sicurezza indipendente.

## Installazione

Serve Windows 10 o 11 a 64 bit.

1. Scarica `JesseArchive-Setup.exe` dall'[ultima release](https://github.com/jesseaims/Jesse-Archive/releases/latest) e avvialo. Il setup include WebView2, quindi l'installazione non richiede altri download.
2. Crea il vault con una password principale e conserva il codice di recupero fuori dal PC. Senza la password e senza il codice i dati non si possono recuperare.
3. Per usare gli account nei siti, installa l'estensione dal [Chrome Web Store](https://chromewebstore.google.com/detail/odgnlpapinmknnmibaiogdmbcamlajgf) (Chrome, Edge, Brave, Opera, Vivaldi) o da [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/jesse-archive/). La procedura è in [BROWSER-INTEGRATION.md](BROWSER-INTEGRATION.md).

Il setup non è firmato con Authenticode, quindi Windows SmartScreen può mostrare un avviso. Per verificare il file, confronta il risultato di `Get-FileHash .\JesseArchive-Setup.exe` con lo SHA-256 che GitHub mostra accanto al file nella release.

L'app controlla se ci sono nuove versioni e le installa solo dopo la tua conferma. Il controllo si può disattivare nelle Impostazioni.

## Funzioni principali

- **Archivio:** sei tipi di schede, cartelle, preferiti, cestino, gruppi per sito e cronologia delle password.
- **Ricerca rapida:** `Ctrl+Shift+Spazio` apre da qualsiasi programma una finestra per cercare un account e copiarne i dati.
- **Inserimento nei siti:** `Ctrl+Alt+J` mostra gli account del sito aperto e compila quello scelto. Il modulo non viene mai inviato da solo.
- **Sicurezza delle password:** generatore, segnalazione di password deboli, riutilizzate o vecchie, e controllo di quelle violate con Have I Been Pwned.
- **Codici temporanei:** TOTP a sei cifre ogni 30 secondi.
- **Importazione:** dai principali password manager e browser, con anteprima prima di salvare.
- **Interfaccia:** dashboard personalizzabile, otto temi e dieci lingue.

L'elenco completo, con i limiti di ogni funzione, è in [docs/FEATURES.md](docs/FEATURES.md).

## Limiti da conoscere

- **Cartella sincronizzata (OneDrive, Google Drive…):** è sperimentale e non è stata ancora provata con due PC reali. Se la usi, tieni una copia di sicurezza separata.
- **Passkey e salvataggio degli account dal browser:** sono presenti, ma ancora da provare su molti siti reali. Le passkey usano solo l'algoritmo ES256.
- **Programmi desktop:** la compilazione automatica funziona nei browser, non negli altri programmi.

## Dati e copie di sicurezza

- Un nuovo vault si trova in `%LOCALAPPDATA%\JesseArchive\jesse_archive.vault`. La posizione si può cambiare dalle Impostazioni: l'app copia il file, verifica la copia e lascia l'originale dov'era.
- Le impostazioni del dispositivo sono in `%APPDATA%\JesseArchive\config.json`.
- A ogni salvataggio resta la versione precedente in un file `.bak`. L'app conserva inoltre una copia cifrata al giorno, per le ultime 14 giornate, da cui si possono recuperare singoli elementi.
- Queste copie restano sullo stesso PC. Per proteggerti da un guasto del disco, salva ogni tanto una copia del vault altrove.
- I vault creati con la vecchia versione Python si aprono senza conversione con **Collega vault esistente**. Prima di collegarne uno, fanne una copia: l'app aggiorna il file che apre.

Il formato del file è descritto in [docs/DATABASE.md](docs/DATABASE.md).

## Privacy e sicurezza

- Il vault è cifrato con AES-256-GCM. La chiave che lo protegge deriva dalla password principale con scrypt (N=2^17; i vault più vecchi vengono aggiornati al primo sblocco con la password).
- L'app si collega a Internet solo per controllare gli aggiornamenti, per verificare le password violate quando lo chiedi tu e per scaricare le icone dei siti, se l'opzione è attiva.
- La verifica delle password violate invia solo i primi 5 caratteri dell'hash SHA-1, mai la password.
- Le esportazioni CSV e JSON sono **in chiaro**. I pacchetti `.jshare` sono cifrati con una password a parte.
- Quando mostri o modifichi un segreto, il suo valore passa dall'interfaccia: non si può garantire che venga cancellato subito dalla memoria.

Il modello di sicurezza completo è in [docs/SECURITY.md](docs/SECURITY.md), l'informativa in [PRIVACY.md](PRIVACY.md). Per segnalare una vulnerabilità in privato vedi [SECURITY.md](SECURITY.md).

## Sviluppo

L'app usa Rust e Tauri 2 per la parte nativa, React e TypeScript per l'interfaccia. Servono:

- Rust stabile MSVC, con Visual Studio Build Tools (C++) e Windows SDK;
- Node.js 24.15 o successivo della serie 24, oppure 26 o successivo, con npm;
- WebView2 Runtime, di solito già presente in Windows 11.

In PowerShell, dalla cartella del progetto:

```powershell
npm ci
npm run tauri -- dev

# Controlli principali
npx tsc --noEmit
npm run format:check
npm run test:i18n
cargo test --manifest-path src-tauri/Cargo.toml
```

Durante lo sviluppo usa un vault di prova: la variabile d'ambiente `JESSE_ARCHIVE_VAULT` indica all'app quale file aprire.

Il setup si crea con `Build-Setup-EXE.ps1`, che richiede anche Inno Setup 7. Procedura, test ed elenco completo dei controlli sono in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

| Percorso | Contenuto |
|---|---|
| `src/` | Interfaccia React e traduzioni |
| `src-tauri/src/` | Vault, cifratura, integrazione con Windows e con il browser |
| `browser-extension/` | Estensione per Chromium e Firefox |
| `installer/` | Setup Inno |
| `tests/`, `fixtures/` | Test e dati sintetici |
| `docs/` | Architettura, formato dei dati, sicurezza e funzioni |

Prima di proporre una modifica esegui `npm run format` e i controlli di [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). Usa solo dati sintetici: mai vault, password o chiavi reali. Le vulnerabilità si segnalano in privato, come spiegato in [SECURITY.md](SECURITY.md).

## Licenza

Copyright (C) 2026 jesseaims.

Jesse's Archive è software libero: puoi ridistribuirlo e/o modificarlo secondo i termini della GNU General Public License pubblicata dalla Free Software Foundation, versione 3 della licenza o (a tua scelta) qualsiasi versione successiva. È distribuito nella speranza che sia utile, ma SENZA ALCUNA GARANZIA. Il testo completo è nel file [LICENSE](LICENSE). Il nome e il logo non sono coperti dalla licenza: le regole per usarli sono in [TRADEMARKS.md](TRADEMARKS.md).

## Community

Domande, idee e supporto nel [server Discord Samware](https://discord.gg/7XBuDu9UYA) (italiano e inglese), con ticket privati in `#open-a-ticket`.

## Code signing policy

Come viene compilato e firmato il setup Windows, e chi approva le firme: [CODE_SIGNING.md](CODE_SIGNING.md). Il setup non è firmato con Authenticode: la domanda a SignPath Foundation non è stata approvata per ora (il programma gratuito richiede un progetto già noto) e verrà ripresentata più avanti. Lo SHA-256 del setup è indicato da GitHub accanto al file in ogni release.
