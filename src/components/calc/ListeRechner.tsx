/** Die ganze Liste des GKV-Spitzenverbands: filtern nach Land und Kassenart, sortieren, Beitrag in Euro für Ihr Brutto. */
import { useEffect, useMemo, useRef, useState } from 'react';
import NumberField from '../ui/NumberField';
import SelectField from '../ui/SelectField';
import Toggle from '../ui/Toggle';
import { tx, fm, rahmen, type L } from './kit';
import { KASSEN, LAND_NAME, LAENDER, STAND, ANGEKUENDIGT_2027, sortiert, letzteSatzAenderung, gemeinsameLaender, type Land, type Kassenart } from '../../lib/engine/kassen';
import { displayDate } from '../../lib/format';
import { angestellt } from '../../lib/engine/beitrag';
import { landOpt, jahrOpt, janeinOpt } from './opts';
import { jahrAm, type Jahr } from '../../lib/engine/params';
import { readParams, num, str, updateURL } from '../../lib/url-state';

declare const __BUILD_DAY__: string;

interface Props { lang: L; kassenHref?: Record<string, string>; preset?: { land?: Land } }
const ARTEN: Kassenart[] = ['AOK', 'BKK', 'EK', 'IKK', 'KBS'];
const ARTNAME = (l: L): Record<Kassenart, string> => ({ AOK: 'AOK', BKK: tx(l, 'Betriebskrankenkassen', 'company funds (BKK)'), EK: tx(l, 'Ersatzkassen', 'substitute funds'), IKK: tx(l, 'Innungskrankenkassen', 'guild funds (IKK)'), KBS: 'KNAPPSCHAFT', LKK: 'SVLFG' });

export default function ListeRechner({ lang, kassenHref = {}, preset = {} }: Props) {
  const f = fm(lang);
  const [land, setLand] = useState<string>(preset.land ?? 'alle');
  const [art, setArt] = useState('alle');
  const [sort, setSort] = useState('zb');
  const [brutto, setBrutto] = useState(3800);
  const [geschlossen, setGeschlossen] = useState('0');
  // Erster Render = Tag des Builds (RECETTE §17.4); das heutige Datum erst im useEffect.
  const [heute, setHeute] = useState(__BUILD_DAY__);
  const [jahr, setJahr] = useState<Jahr>(jahrAm(__BUILD_DAY__));
  // § 58 Abs. 3 SGB XI: maßgeblich ist der Arbeitsort; die Vorgabe folgt dem Länderfilter, bleibt aber wählbar.
  const [sachsen, setSachsen] = useState(preset.land === 'SN' ? '1' : '0');
  useEffect(() => {
    const u = readParams(window.location.search);
    const l = str(u, 'l', preset.land ?? 'alle'); if (l === 'alle' || (LAENDER as readonly string[]).includes(l)) setLand(l);
    setArt(str(u, 'a', 'alle')); setSort(str(u, 's', 'zb')); setBrutto(num(u, 'b', 3800)); setGeschlossen(str(u, 'g', '0'));
    const t = new Date().toISOString().slice(0, 10); setHeute(t);
    const j = num(u, 'j', jahrAm(t)); setJahr(j === 2026 || j === 2027 ? j : jahrAm(t));
    setSachsen(str(u, 'sn', l === 'SN' ? '1' : '0') === '1' ? '1' : '0');
  }, []);
  useEffect(() => { updateURL({ l: land, a: art, s: sort, b: brutto, g: geschlossen === '1' ? 1 : undefined, j: jahr, sn: sachsen === '1' ? 1 : undefined }); }, [land, art, sort, brutto, geschlossen, jahr, sachsen]);

  const rows = useMemo(() => {
    let ks = KASSEN.filter((k) => k.zb !== null);
    if (geschlossen !== '1') ks = ks.filter((k) => k.art !== 'betrieblich');
    if (land !== 'alle') ks = ks.filter((k) => k.laender.includes(land as Land) || (geschlossen === '1' && k.art === 'betrieblich'));
    if (art !== 'alle') ks = ks.filter((k) => k.kassenart === art);
    const s = sort === 'name' ? [...ks].sort((a, b) => a.kurz.localeCompare(b.kurz, 'de')) : sortiert(ks);
    return s.map((k) => ({ k, an: angestellt({ brutto, zb: k.zb!, jahr, sachsen: sachsen === '1', eltern: 'k1' }).selbst }));
  }, [land, art, sort, brutto, geschlossen, jahr, sachsen]);
  const n = rows.length;
  // Vergleich zweier Kassen: höchstens zwei, die dritte Wahl ersetzt die älteste. Die Auswahl wird nirgends gespeichert.
  const [wahl, setWahl] = useState<string[]>([]);
  const waehle = (id: string) => setWahl((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id].slice(-2)));
  const vgl = useMemo(() => wahl.map((id) => KASSEN.find((k) => k.id === id)!).map((k) => ({ k, an: angestellt({ brutto, zb: k.zb!, jahr, sachsen: sachsen === '1', eltern: 'k1' }).selbst })).sort((a, b) => a.an - b.an), [wahl, brutto, jahr, sachsen]);
  // Ein einziges Erfolgsereignis: beim ersten gültigen Vergleich je Sitzung, nur nach einem Klick, ohne Eingaben oder Beträge.
  const gemeldet = useRef(false);
  useEffect(() => {
    if (wahl.length !== 2 || gemeldet.current) return;
    gemeldet.current = true;
    try {
      if (sessionStorage.getItem('zbr-ok:liste')) return;
      sessionStorage.setItem('zbr-ok:liste', '1');
      (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.('event', 'calculation_done', { tool: 'liste_vergleich' });
    } catch { /* kein Speicher: kein Ereignis */ }
  }, [wahl]);
  const dat = (iso: string) => displayDate(iso, lang === 'de' ? 'de-DE' : 'en-GB');
  const laenderText = (k: (typeof KASSEN)[number]) => k.art === 'betrieblich' ? tx(lang, 'nur Beschäftigte des Betriebs', 'company staff only') : k.laender.map((x) => LAND_NAME[x][lang]).join(', ');
  // Hinweis, wenn die Auswahl nicht für jeden wählbar ist: Kasse im gefilterten Land nicht geöffnet, oder kein gemeinsames Land.
  const ortHinweis = (() => {
    const zu = land !== 'alle' ? vgl.filter((x) => !x.k.laender.includes(land as Land)) : [];
    if (zu.length) return zu.map((x) => tx(lang, `${x.k.kurz} ist in ${LAND_NAME[land as Land].de} nicht wählbar (geöffnet: ${laenderText(x.k)}).`, `${x.k.kurz} cannot be chosen in ${LAND_NAME[land as Land].en} (open in: ${laenderText(x.k)}).`)).join(' ');
    if (vgl.length === 2 && gemeinsameLaender(vgl[0].k, vgl[1].k).length === 0) return tx(lang, `Diese beiden Kassen sind in keinem Land gemeinsam wählbar (${vgl[0].k.kurz}: ${laenderText(vgl[0].k)}; ${vgl[1].k.kurz}: ${laenderText(vgl[1].k)}). Wählen dürfen Sie eine Kasse nur, wenn Sie in einem ihrer Länder wohnen oder arbeiten.`, `These two funds are not both open in any state (${vgl[0].k.kurz}: ${laenderText(vgl[0].k)}; ${vgl[1].k.kurz}: ${laenderText(vgl[1].k)}). You can only choose a fund if you live or work in one of its states.`);
    return '';
  })();
  const offen = (k: (typeof KASSEN)[number]) => k.art === 'bundesweit' ? tx(lang, 'bundesweit', 'nationwide') : k.art === 'betrieblich' ? tx(lang, 'nur Beschäftigte des Betriebs', 'company staff only') : k.laender.length > 4 ? tx(lang, `${k.laender.length} Länder`, `${k.laender.length} states`) : k.laender.map((x) => LAND_NAME[x][lang]).join(', ');

  return (
    <div className={`${rahmen} !overflow-clip`}>{/* clip statt hidden: die Vergleichsleiste (sticky) braucht den Seitenlauf als Bezug */}
      <form className="grid gap-x-4 gap-y-5 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
        <SelectField id="ll" label={tx(lang, 'Bundesland', 'State')} value={land} onChange={(v) => { setLand(v); setSachsen(v === 'SN' ? '1' : '0'); }} options={[{ value: 'alle', label: tx(lang, 'alle Länder', 'all states') }, ...landOpt(lang)]} />
        <SelectField id="la" label={tx(lang, 'Kassenart', 'Type of fund')} value={art} onChange={setArt} options={[{ value: 'alle', label: tx(lang, 'alle', 'all') }, ...ARTEN.map((a) => ({ value: a, label: ARTNAME(lang)[a] }))]} />
        <NumberField id="lb" lang={lang} label={tx(lang, 'Bruttolohn im Monat', 'Gross pay a month')} value={brutto} onChange={setBrutto} unit="€" max={1_000_000} />
        <SelectField id="ls" label={tx(lang, 'Sortieren', 'Sort')} value={sort} onChange={setSort} options={[{ value: 'zb', label: tx(lang, 'günstigste zuerst', 'cheapest first') }, { value: 'name', label: tx(lang, 'nach Name', 'by name') }]} />
        <SelectField id="lg" className="sm:col-span-2" label={tx(lang, 'Betriebskrankenkassen nur für Beschäftigte', 'Company-only funds')} value={geschlossen} onChange={setGeschlossen} options={[{ value: '0', label: tx(lang, 'ausblenden', 'hide') }, { value: '1', label: tx(lang, 'zeigen', 'show') }]} />
        <Toggle id="lj" label={tx(lang, 'Jahr der Berechnung', 'Year of calculation')} value={String(jahr)} onChange={(v) => setJahr(Number(v) as Jahr)} options={jahrOpt(lang)} />
        <SelectField id="lsn" label={tx(lang, 'Arbeitsort in Sachsen?', 'Workplace in Saxony?')} value={sachsen} onChange={setSachsen} options={janeinOpt(lang)} />
      </form>
      <div className="border-t border-navy-200 px-4 pb-5 pt-4 sm:px-6" data-resultat aria-live="polite">
        <p className="text-sm text-navy-700">{tx(lang, `${n} ${n === 1 ? 'Kasse' : 'Kassen'} · Ihr Anteil ${jahr} als Beschäftigte(r) mit einem Kind${sachsen === '1' ? ', Arbeitsort Sachsen (0,5 Punkte mehr Pflegebeitrag)' : ''}, Kranken- und Pflegeversicherung zusammen`, `${n} ${n === 1 ? 'fund' : 'funds'} · your ${jahr} share as an employee with one child${sachsen === '1' ? ', working in Saxony (0.5 points more care contribution)' : ''}, health and care insurance together`)}</p>
        {jahr === 2027 && heute < '2027' && <p className="mt-1 text-xs text-navy-600">{tx(lang, 'Die Kassen legen ihre Zusatzbeiträge für 2027 erst zum Jahreswechsel fest: gerechnet wird mit den Sätzen von heute und den Rechengrößen 2027.', 'Funds set their 2027 additional rates only around the turn of the year: this uses today’s rates with the 2027 thresholds.')}</p>}
        {jahr === 2026 && heute >= '2027' && <p className="mt-1 text-xs text-navy-600">{tx(lang, 'Rückblick: Rechengrößen 2026 mit den Kassensätzen von heute.', 'Looking back: 2026 thresholds with today’s fund rates.')}</p>}
        {n === 0 && <p className="mt-2 text-sm text-navy-800">{tx(lang, 'Keine Kasse passt zu dieser Auswahl. Wählen Sie „alle Länder“ oder eine andere Kassenart.', 'No fund matches this selection. Choose “all states” or another type of fund.')}</p>}
        <div className="mt-2 overflow-x-auto" data-indice-defilement="" hidden={n === 0}>
          <table className="journal w-full min-w-[36rem] text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wide text-navy-700">
              <th scope="col" className="py-2 pr-2">{tx(lang, 'Vergleich', 'Compare')}</th><th scope="col" className="py-2 pr-2">{tx(lang, 'Kasse', 'Fund')}</th><th scope="col" className="py-2 pr-2">{tx(lang, 'geöffnet', 'open in')}</th>
              <th scope="col" className="py-2 pr-2 text-right">{tx(lang, 'Zusatzbeitrag', 'Add. rate')}</th><th scope="col" className="py-2 text-right">{tx(lang, `Ihr Beitrag/Monat ${jahr}`, `You pay/month ${jahr}`)}</th>
            </tr></thead>
            <tbody>{rows.map(({ k, an }) => { const ae = letzteSatzAenderung(k.id), neu = heute < '2027' ? ANGEKUENDIGT_2027.find((a) => a.id === k.id) : undefined; return (
              <tr key={k.id} className={`border-t border-navy-100 ${wahl.includes(k.id) ? 'bg-accent-50' : ''}`}>
                <td className="py-1.5 pr-2"><input type="checkbox" className="h-5 w-5 align-middle accent-accent-700" checked={wahl.includes(k.id)} onChange={() => waehle(k.id)} aria-label={tx(lang, `${k.kurz} vergleichen`, `Compare ${k.kurz}`)} /></td>
                <td className="py-1.5 pr-2 text-navy-900">{kassenHref[k.id] ? <a className="underline" href={kassenHref[k.id]}>{k.kurz}</a> : k.kurz}
                  {ae && <span className="block text-xs text-navy-600">{tx(lang, `seit ${dat(ae.datum)}, vorher ${f.pz(ae.alt)}`, `since ${dat(ae.datum)}, previously ${f.pz(ae.alt)}`)}</span>}
                  {neu && <span className="block text-xs text-navy-600">{tx(lang, `ab 1. Januar 2027: ${f.pz(neu.zb_2027)}, ${neu.status === 'beschlossen' ? 'beschlossen' : 'vorgeschlagen'} am ${dat(neu.datum)}`, `from 1 January 2027: ${f.pz(neu.zb_2027)}, ${neu.status === 'beschlossen' ? 'decided' : 'proposed'} on ${dat(neu.datum)}`)} (<a className="underline" href={neu.quelle_url} target="_blank" rel="nofollow noopener noreferrer">{tx(lang, 'Quelle', 'source')}</a>)</span>}
                </td>
                <td className="py-1.5 pr-2 text-navy-700">{offen(k)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{f.pz(k.zb!)}</td>
                <td className="py-1.5 text-right tabular-nums">{f.eur(an)}</td>
              </tr>); })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-navy-600" hidden={n === 0}>{tx(lang, `Sätze: amtliche Liste des GKV-Spitzenverbands, Stand ${dat(STAND)}; ein neuer Satz erscheint dort am Tag, ab dem er gilt. ${heute < '2027' && ANGEKUENDIGT_2027.length ? 'Für 2027 angekündigte Sätze stehen getrennt unter dem Namen und sind nicht eingerechnet. ' : ''}`, `Rates: official list of the GKV-Spitzenverband as of ${dat(STAND)}; a new rate appears there on the day it takes effect. ${heute < '2027' && ANGEKUENDIGT_2027.length ? 'Rates announced for 2027 are shown separately under the name and are not used in the figures. ' : ''}`)}<a className="underline" href="https://www.gkv-spitzenverband.de/service/krankenkassenliste/krankenkassen.jsp" target="_blank" rel="nofollow noopener noreferrer">{tx(lang, 'Zur Liste des GKV-Spitzenverbands', 'GKV-Spitzenverband list')}</a></p>
        {vgl.length > 0 && (
          <div data-vergleich className="sticky bottom-0 z-10 -mx-4 mt-3 border-t-2 border-accent-600 bg-white px-4 py-3 text-sm text-navy-900 shadow-[0_-4px_10px_rgb(0_0_0/.08)] sm:-mx-6 sm:px-6">
            {vgl.length === 1
              ? <p>{tx(lang, `${vgl[0].k.kurz} gewählt (${f.eur(vgl[0].an)} im Monat). Kreuzen Sie eine zweite Kasse an, um den Unterschied zu sehen.`, `${vgl[0].k.kurz} selected (${f.eur(vgl[0].an)} a month). Tick a second fund to see the difference.`)}</p>
              : <p><strong>{vgl[1].an - vgl[0].an < 0.005
                  ? tx(lang, `${vgl[0].k.kurz} und ${vgl[1].k.kurz} kosten Sie gleich viel: ${f.eur(vgl[0].an)} im Monat.`, `${vgl[0].k.kurz} and ${vgl[1].k.kurz} cost you the same: ${f.eur(vgl[0].an)} a month.`)
                  : tx(lang, `${vgl[0].k.kurz} statt ${vgl[1].k.kurz}: ${f.eur2(vgl[1].an - vgl[0].an)} weniger im Monat, ${f.eur2((vgl[1].an - vgl[0].an) * 12)} im Jahr.`, `${vgl[0].k.kurz} instead of ${vgl[1].k.kurz}: ${f.eur2(vgl[1].an - vgl[0].an)} less a month, ${f.eur2((vgl[1].an - vgl[0].an) * 12)} a year.`)}</strong>{' '}
                {tx(lang, `Ihr Anteil ${jahr}: ${f.eur2(vgl[0].an)} gegenüber ${f.eur2(vgl[1].an)} im Monat (${f.pz(vgl[0].k.zb!)} und ${f.pz(vgl[1].k.zb!)} Zusatzbeitrag).`, `Your ${jahr} share: ${f.eur2(vgl[0].an)} against ${f.eur2(vgl[1].an)} a month (${f.pz(vgl[0].k.zb!)} and ${f.pz(vgl[1].k.zb!)} additional rate).`)}</p>}
            {ortHinweis && <p className="mt-1 text-xs text-navy-700">{ortHinweis}</p>}
            <button type="button" className="mt-2 rounded-md border border-navy-300 bg-white px-3 py-1.5 text-sm font-medium text-navy-800 hover:bg-navy-50" onClick={() => setWahl([])}>{tx(lang, 'Auswahl aufheben', 'Clear selection')}</button>
          </div>)}
      </div>
    </div>
  );
}
