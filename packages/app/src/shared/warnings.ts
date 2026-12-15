// Texts of the warnings in the interface: each warning of core has a code and values; markdownlint warnings have
// their rule. Unknown codes fall back to the English message of core.
import type { Language, WarningInfo } from './types.js';

type Texts = Record<string, string>;

const en: Texts = {
  imageNotFound: '{0} image not found: {1}',
  imageUnreadable: 'Unreadable image (PNG, JPEG, GIF, WebP or SVG expected): {0}',
  footerImageAndNumber: 'Footer: the image and the page number are both on the {0}; the PDF is not made until this is fixed',
  footerImageHidesText: 'Footer: the image and a text are both on the {0}; the PDF is not made until this is fixed',
  footerNumberHidesText: 'Footer: the page number and a text are both on the {0}; the PDF is not made until this is fixed',
  blockContainsClose: 'The <!--bindmd block contains "-->", which closes the comment early: remove it from the values',
  invalidYaml: 'Invalid YAML: {0}',
  notAMap: 'The configuration must be a list of "key: value"; ignored',
  blockNotAtTop: 'The <!--bindmd block is ignored: it must be at the very top of the file',
  mustBeMap: '"{0}" must contain keys; default used',
  unknownKey: 'Unknown key "{0}", ignored',
  mustBeBoolean: '"{0}" must be true or false; default used',
  mustBeNumber: '"{0}" must be a number; default used',
  unknownPageSize: 'Unknown page size "{0}"; A4 used',
  badOrientation: '"page.orientation" must be portrait or landscape; portrait used',
  badPageNumber: '"footer.pageNumber" must be left, center, right or off; center used',
  badImagePosition: '"footer.imagePosition" must be left, center or right; left used',
  badExcludeZone: '"excludeZone.start" and "excludeZone.stop" must differ and neither may contain the other; zones disabled',
  zoneNotClosed: '{0} without {1}: excluded up to the end of the block',
  pandoc: 'Pandoc: {0}',
  headingPagesMissing: 'Page not found for {0} headings of the table of contents',
  noFiles: 'No Markdown files to export',
  configMisaligned: 'The settings differ between {0}',
  filesNoMatch: '"files": no Markdown file matches "{0}"',
  filesNotMarkdown: '"files": "{0}" is not a Markdown (.md) or text (.txt) file; ignored',
  filesNotFound: '"files": "{0}" not found',
  linkFileMissing: 'Link to a file that does not exist: {0}',
  linkAnchorMissing: 'Link to "#{0}": no heading with this anchor in {1}',
  linkNotExported: 'Link to {0}, which is not in the PDF: it becomes plain text',
  imageMissing: 'Image not found: {0}',
  detailsBlankAfterOpen: 'Collapsible section: a blank line is needed above this line, otherwise it is not read as Markdown (asterisks, lists, … are printed as they are)',
  detailsBlankAfterClose: 'A blank line is needed after </details>, otherwise this line is not read as Markdown',
  detailsNotClosed: '<details> without </details>: the section goes on to the end of the file',
  mergeConflict: 'Conflict to solve: both versions are in the text, from <<<<<<< to >>>>>>> (keep the right lines and delete the markers)',
  markdownlintFile: '{0} not read: {1}',
  'slot.left': 'left', 'slot.center': 'center', 'slot.right': 'right', 'image.header': 'Logo', 'image.footer': 'Footer',
};

const it: Texts = {
  imageNotFound: 'Immagine {0} non trovata: {1}',
  imageUnreadable: 'Immagine illeggibile (servono PNG, JPEG, GIF, WebP o SVG): {0}',
  footerImageAndNumber: 'Piè di pagina: immagine e numero di pagina sono entrambi a {0}; il PDF non viene generato finché non è corretto',
  footerImageHidesText: "Piè di pagina: l'immagine e un testo sono entrambi a {0}; il PDF non viene generato finché non è corretto",
  footerNumberHidesText: 'Piè di pagina: il numero di pagina e un testo sono entrambi a {0}; il PDF non viene generato finché non è corretto',
  blockContainsClose: 'Il blocco <!--bindmd contiene "-->", che chiude il commento in anticipo: toglilo dai valori',
  invalidYaml: 'YAML non valido: {0}',
  notAMap: 'La configurazione deve essere un elenco di "chiave: valore"; ignorata',
  blockNotAtTop: 'Il blocco <!--bindmd è ignorato: deve stare in cima al file',
  mustBeMap: '"{0}" deve contenere delle chiavi; usato il valore predefinito',
  unknownKey: 'Chiave sconosciuta "{0}", ignorata',
  mustBeBoolean: '"{0}" deve essere true o false; usato il valore predefinito',
  mustBeNumber: '"{0}" deve essere un numero; usato il valore predefinito',
  unknownPageSize: 'Formato di pagina "{0}" sconosciuto; usato A4',
  badOrientation: '"page.orientation" deve essere portrait o landscape; usato portrait',
  badPageNumber: '"footer.pageNumber" deve essere left, center, right o off; usato center',
  badImagePosition: '"footer.imagePosition" deve essere left, center o right; usato left',
  badExcludeZone: '"excludeZone.start" e "excludeZone.stop" devono essere diversi e nessuno dei due può contenere l\'altro; zone disattivate',
  zoneNotClosed: '{0} senza {1}: escluso fino alla fine del blocco',
  pandoc: 'Pandoc: {0}',
  headingPagesMissing: "Pagina non trovata per {0} titoli dell'indice",
  noFiles: 'Nessun file Markdown da esportare',
  configMisaligned: 'Le impostazioni sono diverse tra {0}',
  filesNoMatch: '"files": nessun file Markdown corrisponde a "{0}"',
  filesNotMarkdown: '"files": "{0}" non è un file Markdown (.md) o di testo (.txt); ignorato',
  filesNotFound: '"files": "{0}" non trovato',
  linkFileMissing: 'Link a un file che non esiste: {0}',
  linkAnchorMissing: 'Link a "#{0}": nessun titolo con questa ancora in {1}',
  linkNotExported: 'Link a {0}, che non è nel PDF: lì diventa testo semplice',
  imageMissing: 'Immagine non trovata: {0}',
  detailsBlankAfterOpen: 'Sezione comprimibile: serve una riga vuota sopra questa riga, altrimenti non è letta come Markdown (asterischi, elenchi, … sono stampati così come sono)',
  detailsBlankAfterClose: 'Serve una riga vuota dopo </details>, altrimenti questa riga non è letta come Markdown',
  detailsNotClosed: '<details> senza </details>: la sezione continua fino alla fine del file',
  mergeConflict: 'Conflitto da risolvere: nel testo ci sono le due versioni, da <<<<<<< a >>>>>>> (tieni le righe giuste e cancella i segni)',
  markdownlintFile: '{0} non letto: {1}',
  'slot.left': 'sinistra', 'slot.center': 'centro', 'slot.right': 'destra', 'image.header': 'del logo', 'image.footer': 'del piè di pagina',
};

/** Italian descriptions of the markdownlint rules (the English ones come from markdownlint itself) */
const RULES_IT: Texts = {
  MD001: 'I livelli dei titoli devono salire di uno alla volta',
  MD003: 'Stile dei titoli',
  MD004: 'Stile degli elenchi puntati (usa "-")',
  MD005: 'Rientro diverso tra voci dello stesso livello',
  MD007: 'Rientro degli elenchi puntati',
  MD009: 'Spazi in fondo alla riga',
  MD010: 'Tabulazioni',
  MD011: 'Link scritto al contrario: (testo)[indirizzo]',
  MD012: 'Più righe vuote consecutive',
  MD013: 'Riga troppo lunga',
  MD014: 'Comandi preceduti da $ senza mostrarne il risultato',
  MD018: 'Manca lo spazio dopo # nel titolo',
  MD019: 'Più spazi dopo # nel titolo',
  MD020: 'Manca lo spazio dentro i # del titolo chiuso',
  MD021: 'Più spazi dentro i # del titolo chiuso',
  MD022: 'I titoli devono avere una riga vuota sopra e sotto',
  MD023: 'I titoli devono iniziare a inizio riga',
  MD024: 'Più titoli con lo stesso testo',
  MD025: 'Più titoli di primo livello nello stesso documento',
  MD026: 'Punteggiatura in fondo al titolo',
  MD027: 'Più spazi dopo > nella citazione',
  MD028: 'Riga vuota dentro la citazione',
  MD029: 'Numerazione dell\'elenco numerato',
  MD030: 'Spazi dopo il segno dell\'elenco',
  MD031: 'I blocchi di codice devono avere una riga vuota sopra e sotto',
  MD032: 'Gli elenchi devono avere una riga vuota sopra e sotto',
  MD033: 'HTML nel testo',
  MD034: 'Indirizzo web senza <> o link',
  MD035: 'Stile della linea orizzontale',
  MD036: 'Enfasi usata al posto di un titolo',
  MD037: 'Spazi dentro i segni di enfasi',
  MD038: 'Spazi dentro il codice `…`',
  MD039: 'Spazi dentro il testo del link',
  MD040: 'Il blocco di codice dovrebbe indicare il linguaggio',
  MD041: 'La prima riga dovrebbe essere un titolo di primo livello',
  MD042: 'Link vuoto',
  MD043: 'Struttura dei titoli richiesta',
  MD044: 'Maiuscole dei nomi propri',
  MD045: 'Le immagini dovrebbero avere un testo alternativo',
  MD046: 'Stile dei blocchi di codice',
  MD047: 'Il file deve finire con una sola riga vuota',
  MD048: 'Stile dei recinti dei blocchi di codice',
  MD049: 'Stile del corsivo (usa _…_)',
  MD050: 'Stile del grassetto (usa **…**)',
  MD051: 'Ancora del link non valida',
  MD052: 'Link o immagine con un riferimento non definito',
  MD053: 'Definizione di riferimento non usata',
  MD054: 'Stile di link e immagini',
  MD055: 'Stile delle barre | della tabella',
  MD056: 'Numero di colonne della tabella',
  MD058: 'Le tabelle devono avere una riga vuota sopra e sotto',
  MD059: 'Il testo del link dovrebbe essere descrittivo',
  MD060: 'Stile delle colonne della tabella (| a | b |)',
};

/** Short English descriptions of the rules (settings list) */
const RULES_EN: Texts = {
  MD001: 'Heading levels go up one at a time', MD003: 'Heading style', MD004: 'Bullet list style ("-")',
  MD005: 'Different indentation of items of the same level', MD007: 'Indentation of bullet lists', MD009: 'Spaces at the end of the line',
  MD010: 'Tabs', MD011: 'Link written backwards: (text)[address]', MD012: 'Several blank lines in a row', MD013: 'Line too long',
  MD014: 'Commands preceded by $ without their output', MD018: 'No space after # in the heading', MD019: 'Several spaces after # in the heading',
  MD020: 'No space inside the # of a closed heading', MD021: 'Several spaces inside the # of a closed heading',
  MD022: 'Headings need a blank line above and below', MD023: 'Headings must start at the beginning of the line',
  MD024: 'Several headings with the same text', MD025: 'Several top-level headings in the same document', MD026: 'Punctuation at the end of the heading',
  MD027: 'Several spaces after > in a quote', MD028: 'Blank line inside a quote', MD029: 'Numbering of ordered lists',
  MD030: 'Spaces after the list marker', MD031: 'Code blocks need a blank line above and below', MD032: 'Lists need a blank line above and below',
  MD033: 'HTML in the text', MD034: 'Web address without <> or link', MD035: 'Horizontal rule style', MD036: 'Emphasis used instead of a heading',
  MD037: 'Spaces inside emphasis markers', MD038: 'Spaces inside code `…`', MD039: 'Spaces inside link text', MD040: 'Code blocks should name their language',
  MD041: 'The first line should be a top-level heading', MD042: 'Empty link', MD043: 'Required heading structure', MD044: 'Capitalization of proper names',
  MD045: 'Images should have alternate text', MD046: 'Code block style', MD047: 'Files must end with a single newline', MD048: 'Code fence style',
  MD049: 'Italic style (_…_)', MD050: 'Bold style (**…**)', MD051: 'Invalid link anchor', MD052: 'Link or image with an undefined reference',
  MD053: 'Unused reference definition', MD054: 'Link and image style', MD055: 'Table pipe style', MD056: 'Number of table columns',
  MD058: 'Tables need a blank line above and below', MD059: 'Link text should be descriptive', MD060: 'Table column style (| a | b |)',
};

/** Short description of a markdownlint rule in the interface language. */
export const ruleDescription = (lang: Language, rule: string): string => (lang === 'it' ? RULES_IT : RULES_EN)[rule] ?? rule;

const fill = (s: string, args: (string | number)[]) => s.replace(/\{(\d+)\}/g, (m, i) => (args[+i] !== undefined ? String(args[+i]) : m));

/** Text of a warning in the interface language. */
export function warningText(lang: Language, w: WarningInfo): string {
  if (w.code === 'lint' && w.rule) {
    const detail = w.args?.[0] ? ` (${w.args[0]})` : '';
    if (lang === 'it' && RULES_IT[w.rule]) return `${RULES_IT[w.rule]}${detail}`;
    return w.message.replace(/^MD\d+\/[^:]+:\s*/, '');
  }
  const texts = lang === 'it' ? it : en;
  if (!w.code || !texts[w.code]) return w.message;
  const args = (w.args ?? []).map((a) => {
    const s = String(a);
    if (w.code === 'imageNotFound' && (s === 'header' || s === 'footer')) return texts[`image.${s}`];
    return texts[`slot.${s}`] ?? s;
  });
  return fill(texts[w.code], args);
}
