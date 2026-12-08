# Riga di comando

[← Torna al README](../../README-it.md) · [English](../en/command-line.md)

Con l'opzione dell'installer **Aggiungi BindMD al PATH** (attiva di serie), il comando `bindmd` funziona in ogni **nuova** finestra del terminale (Prompt dei comandi, PowerShell, Terminale di Windows).

## Aprire file e cartelle

```text
bindmd <cartella|file>
```

Apre la cartella o il file in BindMD, nella finestra già aperta se c'è. Il terminale non resta bloccato.

## Esportare un PDF senza finestra

```text
bindmd --export [<cartella|file>] [-o <file.pdf>] [--config <file.yaml>] [--as-project] [--keep] [--open]
```

| Opzione | Significato |
| --- | --- |
| `<cartella\|file>` | Cosa esportare. Se manca = la cartella corrente |
| `-o`, `--output <file.pdf>` | Dove scrivere il PDF. Se manca = cartella del PDF del progetto, con il nome predefinito |
| `--config <file.yaml>` | Usa questa configurazione al posto di quelle del progetto (che vengono ignorate; non viene scritto nulla) |
| `--as-project` | Con un file `.md`, esporta tutta la sua cartella come progetto |
| `--keep` | Conserva l'HTML intermedio e ne stampa la cartella (utile per indagare sull'impaginazione) |
| `--open` | Apre il PDF alla fine |

Il comando aspetta che il PDF sia pronto e stampa l'avanzamento con i tempi, titolo, versione e numero di file del progetto, gli eventuali avvisi e il percorso finale con il numero di pagine.

La lingua del documento segue `lang` della configurazione; se è vuota, la lingua delle impostazioni dell'app (o del sistema).

### Codice di uscita

- `0`: PDF creato;
- `1`: errore. Le sovrapposizioni nel piè di pagina vengono elencate una per riga sull'output di errore.

Così `bindmd --export` si può usare in script e attività pianificate.

### Esempi

```text
:: PDF del progetto nella cartella corrente
bindmd --export

:: PDF di una cartella in un file preciso, poi aperto
bindmd --export "D:\Documenti\Manuale" -o "D:\Uscita\Manuale.pdf" --open

:: Una nota esportata con una configurazione aziendale condivisa
bindmd --export nota.md --config "\\server\modelli\carta-intestata.yaml"
```

Esempio PowerShell che esporta ogni sottocartella di `Documenti`:

```powershell
Get-ChildItem D:\Documenti -Directory | ForEach-Object {
  bindmd --export $_.FullName
  if ($LASTEXITCODE -ne 0) { Write-Warning "Non riuscito: $($_.Name)" }
}
```

## Note

- La modifica al PATH vale per i terminali aperti **dopo** l'installazione.
- L'esportazione funziona anche con la finestra di BindMD aperta: usa un suo profilo temporaneo del browser.
- Senza installer (dai sorgenti), le stesse opzioni funzionano con `npx electron packages/app --export …` (vedi [Sviluppo](sviluppo.md)).

---

Indietro: [Scorciatoie da tastiera](scorciatoie.md) · Avanti: [Risoluzione dei problemi](risoluzione-problemi.md)
