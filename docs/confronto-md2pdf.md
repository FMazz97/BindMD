# Confronto BindMD / md2pdf (fase 1)

Progetto: [`dual-framework-library-guide`](https://github.com/FMazz97/dual-framework-library-guide) al tag 1.1.0 (`npm run fetch-test-projects` lo scarica in `test/external/` insieme al PDF di riferimento della release), con la stessa configurazione dell'esecuzione originale (`test/fixtures/dual-framework.yaml`: versione 1.1.0, file `README.md`, `chapters/*.md`, `appendices/*.md`).

Comando:

```text
npx electron packages/app --export test/external/dual-framework-library-guide --config test/fixtures/dual-framework.yaml -o .build-test/new.pdf
node scripts/compare-pdf.mjs .build-test/new.pdf test/external/Dual-Framework_Library_Guide_1.1.0.pdf
```

## Risultato

| Controllo | md2pdf | BindMD |
| --- | --- | --- |
| Pagine | 77 | 80 |
| Voci dell'indice | 135 | 135, identiche |
| Voci che portano alla pagina giusta | n.d. | 135 su 135 |
| Sezioni nell'intestazione | 16 | le stesse 16, nello stesso ordine |
| Link interni / esterni | 273 / 109 | 272 / 110 |
| Segnalibri del PDF | nessuno | 15 voci di primo livello con sottovoci |
| Tempo | non misurato (Pandoc, Node e Chrome separati) | 5,4 s |

## Differenze attese

- **Font:** Noto Sans è più largo di Segoe UI, quindi il testo occupa più spazio: 3 pagine in più e titoli spostati da 0 a 4 pagine. È la conseguenza voluta dei font incorporati (stesso risultato su ogni computer).
- **Intestazione e piè di pagina:** ora usano Noto Sans invece di Helvetica e Arial; posizione e dimensioni sono le stesse.
- **Legature "fi" e "fl":** Noto Sans le usa. Nel testo estratto da pdf.js compaiono come pezzi separati: lo script di confronto ignora gli spazi per questo motivo.
- **Un link conteggiato in modo diverso** (272/110 contro 273/109): un indirizzo interpretato da Pandoc come link esterno invece che interno. Da controllare nella fase 5 con il controllo dei link.

## Verifiche visive

Copertina, indice (pagina 2), pagine con codice CMake, JSON, ini e alert controllate a occhio con `scripts/render-pages`: impaginazione, colori del codice, alert ed emoji a colori corrispondono al riferimento.

Funzioni nuove provate sui progetti di `test/fixtures/`:

- `letterhead/`: blocco `<!--bindmd` nel README, logo in `bindmd/header.svg` (intestazione abbassata a 26,5 mm), immagine in `bindmd/footer.svg` a sinistra, testo al centro con segnaposto, numero di pagina a destra, titoli degli alert e dell'indice in italiano, ordine naturale dei file (`2-due` prima di `10-dieci`), `arduino` colorato;
- `single/nota.md`: file singolo, A5 orizzontale, senza copertina né indice, codice senza colori.
