/** Die ganze Liste des GKV-Spitzenverbands: filtern nach Land und Kassenart, sortieren, Beitrag in Euro für Ihr Brutto. */
import { useEffect, useMemo, useState } from 'react';
import NumberField from '../ui/NumberField';
import SelectField from '../ui/SelectField';
import Toggle from '../ui/Toggle';
import { tx, fm, rahmen, type L } from './kit';
import { KASSEN, LAND_NAME, LAENDER, sortiert, type Land, type Kassenart } from '../../lib/engine/kassen';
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
  const offen = (k: (typeof KASSEN)[number]) => k.art === 'bundesweit' ? tx(lang, 'bundesweit', 'nationwide') : k.art === 'betrieblich' ? tx(lang, 'nur Beschäftigte des Betriebs', 'company staff only') : k.laender.length > 4 ? tx(lang, `${k.laender.length} Länder`, `${k.laender.length} states`) : k.laender.map((x) => LAND_NAME[x][lang]).join(', ');

  return (
    <div className={rahmen}>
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
              <th scope="col" className="py-2 pr-2">{tx(lang, 'Kasse', 'Fund')}</th><th scope="col" className="py-2 pr-2">{tx(lang, 'geöffnet', 'open in')}</th>
              <th scope="col" className="py-2 pr-2 text-right">{tx(lang, 'Zusatzbeitrag', 'Add. rate')}</th><th scope="col" className="py-2 text-right">{tx(lang, `Ihr Beitrag/Monat ${jahr}`, `You pay/month ${jahr}`)}</th>
            </tr></thead>
            <tbody>{rows.map(({ k, an }) => (
              <tr key={k.id} className="border-t border-navy-100">
                <td className="py-1.5 pr-2 text-navy-900">{kassenHref[k.id] ? <a className="underline" href={kassenHref[k.id]}>{k.kurz}</a> : k.kurz}</td>
                <td className="py-1.5 pr-2 text-navy-700">{offen(k)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{f.pz(k.zb!)}</td>
                <td className="py-1.5 text-right tabular-nums">{f.eur(an)}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
