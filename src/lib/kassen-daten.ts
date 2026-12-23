/**
 * Kennzahlen für Kassen- und Länderseiten, alle aus der Kassenliste und dem Motor. Inhaltsdateien lesen nur
 * hier und schreiben keine Zahl von Hand (RECETTE §17.4): ändert sich ein Satz, ändern sich Texte und Tabellen.
 */
import { kasse, offen, rangliste, waehlbar, statistik, LAENDER, LAND_NAME, STAND, HISTORIE, ANGEKUENDIGT_OFFEN, type Land, type Kasse } from './engine/kassen';
import { angestellt, rentner, selbststaendig, student } from './engine/beitrag';
import { J } from './engine/params';
import type { Helpers } from './guide-types';

const w26 = J(2026);
/** Beispiel-Einkommen der Seiten: mittlerer Lohn, Rente, Gewinn. Hier einmal festgelegt, nie im Text. */
export const BSP = { lohn: 3800, lohnNiedrig: 2500, rente: 1600, gewinn: 3000 };

const an = (zb: number, brutto = BSP.lohn) => angestellt({ brutto, zb, jahr: 2026, eltern: 'k1' }).selbst;
const jahrDiff = (a: number, b: number, brutto = BSP.lohn) => Math.round((an(a, brutto) - an(b, brutto)) * 12);

export function profil(id: string) {
  const k = kasse(id);
  const zb = k.zb!;
  const alle = offen();
  const st = statistik(alle);
  const rangBund = alle.filter((x) => x.zb! < zb).length + 1;
  const billigste = alle[0];
  const teuerste = alle[alle.length - 1];
  const laender = k.laender;
  const raengeLand = laender.map((l) => ({ l, rang: rangliste(l).filter((x) => x.zb! < zb).length + 1, n: rangliste(l).length }));
  return {
    k, zb, rangBund, nBund: alle.length, st, billigste, teuerste, laender, raengeLand,
    unterDurchschnitt: zb < w26.zb_durchschnitt,
    abstandDurchschnitt: Math.round((zb - w26.zb_durchschnitt) * 100) / 100,
    abstandBilligste: Math.round((zb - billigste.zb!) * 100) / 100,
    /** Monatsbeitrag (eigener Anteil, KV + PV, ein Kind) in typischen Lagen 2026. */
    lohn: an(zb), lohnNiedrig: an(zb, BSP.lohnNiedrig), lohnBbg: an(zb, w26.bbgKv),
    rente: rentner({ rente: BSP.rente, zb, jahr: 2026, eltern: 'k1' }).selbst,
    selbst: selbststaendig({ einkommen: BSP.gewinn, zb, jahr: 2026, krankengeld: false, eltern: 'k1' }).selbst,
    student: student({ zb, jahr: 2026, eltern: 'unter23' }).selbst,
    /** Jahresunterschied zum Durchschnittssatz und zur günstigsten Kasse, bei BSP.lohn. */
    proJahrVsDurchschnitt: jahrDiff(zb, w26.zb_durchschnitt),
    proJahrVsBilligste: jahrDiff(zb, billigste.zb!),
    proJahrVsBilligsteBbg: jahrDiff(zb, billigste.zb!, w26.bbgKv),
  };
}

/** Nachbarn im Preis: die zwei Kassen direkt darunter und darüber unter allen frei wählbaren. */
export function nachbarn(id: string, n = 2): Kasse[] {
  const alle = offen(); const i = alle.findIndex((x) => x.id === id);
  return alle.slice(Math.max(0, i - n), i).concat(alle.slice(i + 1, i + 1 + n));
}

/** Kosten in typischen Lagen für eine Liste von Kassen (Tabellenzeilen). */
export function kostenZeile(k: Kasse) {
  return { k, lohn: an(k.zb!), rente: rentner({ rente: BSP.rente, zb: k.zb!, jahr: 2026, eltern: 'k1' }).selbst };
}

export function landProfil(l: Land) {
  const r = rangliste(l);
  const aok = r.find((k) => k.kassenart === 'AOK') ?? null;
  const regional = r.filter((k) => k.art === 'regional');
  const bund = r.filter((k) => k.art === 'bundesweit');
  const st = statistik(r);
  const billig = r[0], teuer = r[r.length - 1];
  const nurHier = r.filter((k) => k.art === 'regional' && k.laender.length === 1);
  return {
    l, name: LAND_NAME[l], r, n: r.length, aok, regional, bund, st, billig, teuer, nurHier,
    sachsen: l === 'SN',
    /** Spanne in Euro im Jahr zwischen günstigster und teuerster wählbarer Kasse, beim Beispiellohn. */
    spanneJahr: jahrDiff(teuer.zb!, billig.zb!),
    spanneJahrBbg: jahrDiff(teuer.zb!, billig.zb!, w26.bbgKv),
    aokVsBillig: aok ? jahrDiff(aok.zb!, billig.zb!) : 0,
    aokRang: aok ? r.filter((x) => x.zb! < aok.zb!).length + 1 : 0,
    lohnBillig: an(billig.zb!), lohnTeuer: an(teuer.zb!),
  };
}

/** Rang eines Landes nach dem Satz seiner günstigsten wählbaren Kasse (1 = günstigste), und nach der Zahl wählbarer Kassen. */
export function laenderVergleich() {
  return LAENDER.map((l) => ({ l, billig: rangliste(l)[0].zb!, n: waehlbar(l).length }));
}
export { BSP as BEISPIEL };

/** Kassen mit eigener Seite (tests/planned-ids.json, Gruppe kassen). Nur diese werden verlinkt. */
import planned from '../../tests/planned-ids.json';
export const KASSEN_SEITEN = new Set((planned as Array<{ id: string; group: string }>).filter((x) => x.group === 'kassen').map((x) => x.id));
/** Name einer Kasse, verlinkt, wenn sie eine eigene Seite hat. */
export const kLink = (h: { a: (id: string, t: string) => string }, k: Kasse) => (KASSEN_SEITEN.has(k.id) ? h.a(k.id, k.kurz) : k.kurz);

/**
 * Satz einer Kasse im Zeitverlauf (Pilot auf fünf Kassenseiten, 2026-12-20): nur, was belegt ist. Beginn der eigenen
 * Aufzeichnung, jede seither in der amtlichen Liste erschienene Änderung, der von der Kasse selbst veröffentlichte Satz
 * für 2027 (mit Quelle) und der heutige Stand. Frühere Jahre stehen hier nicht: sie sind nicht aufgezeichnet.
 */
export function chronik(h: Helpers, id: string): string {
  const de = h.lang === 'de', k = kasse(id);
  const alle = HISTORIE.ereignisse as Array<{ datum: string; art: string; id?: string; alt?: number; neu?: number }>;
  const start = alle.find((e) => e.art === 'start')?.datum ?? STAND;
  const satz = alle.filter((e) => e.art === 'satz' && e.id === id).sort((a, b) => a.datum.localeCompare(b.datum));
  const a27 = ANGEKUENDIGT_OFFEN.find((a) => a.id === id);
  const gkv = h.src('gkvListe', de ? 'Liste des GKV-Spitzenverbands' : 'GKV-Spitzenverband list');
  const rows: string[][] = [
    [h.date(start), de ? 'Beginn unserer Aufzeichnung' : 'Our recording begins', h.pk(satz.length ? satz[0].alt! : k.zb!), gkv],
    ...satz.map((e) => [h.date(e.datum), de ? 'neuer Satz in der amtlichen Liste, gilt ab diesem Tag' : 'new rate in the official list, effective that day', `${h.pk(e.alt!)} → ${h.pk(e.neu!)}`, gkv]),
    [h.date(STAND), de ? 'Stand der amtlichen Liste' : 'Official list as of', h.pk(k.zb!), gkv],
    ...(a27 ? [[de ? `ab ${h.date('2027-01-01')}` : `from ${h.date('2027-01-01')}`, de ? `${a27.status === 'beschlossen' ? 'beschlossen' : 'vorgeschlagen'} am ${h.date(a27.datum)}, noch nicht in der amtlichen Liste` : `${a27.status === 'beschlossen' ? 'decided' : 'proposed'} on ${h.date(a27.datum)}, not yet in the official list`, h.pk(a27.zb_2027), `<a href="${a27.quelle_url}" target="_blank" rel="nofollow noopener noreferrer">${de ? 'Mitteilung der Kasse' : 'the fund’s announcement'}</a>`]] : []),
  ];
  return de
    ? `<h2>${k.kurz}: Zusatzbeitrag im Zeitverlauf</h2>
<p>Wir lesen die amtliche Liste jeden Tag und halten jede Änderung mit dem Tag fest, an dem sie dort erscheint; ein neuer Satz steht in der Liste erst ab dem Tag, ab dem er gilt. ${satz.length ? `Seit Beginn der Aufzeichnung hat sich der Satz der ${k.kurz} ${satz.length === 1 ? 'einmal' : `${satz.length}-mal`} geändert.` : `Seit Beginn der Aufzeichnung am ${h.date(start)} ist der Satz der ${k.kurz} unverändert.`} ${a27 ? 'Der Satz für 2027 stammt aus der Mitteilung der Kasse und ist in keiner Rechnung dieser Seite enthalten, solange er nicht in der amtlichen Liste steht.' : 'Einen Satz für 2027 nennen wir erst, wenn die Kasse ihn selbst veröffentlicht hat oder er in der amtlichen Liste steht.'} Sätze aus der Zeit vor der Aufzeichnung führen wir nicht, weil wir sie nicht selbst an der Quelle gelesen haben.</p>
${h.table(['Datum', 'Ereignis', 'Zusatzbeitrag', 'Quelle'], rows, `${k.kurz}: aufgezeichnete Sätze`, ['l', 'l', 'r', 'l'])}`
    : `<h2>${k.kurz}: additional rate over time</h2>
<p>We read the official list every day and record each change with the day it appears there; a new rate enters the list only on the day it takes effect. ${satz.length ? `Since recording began, the ${k.kurz} rate has changed ${satz.length === 1 ? 'once' : `${satz.length} times`}.` : `Since recording began on ${h.date(start)}, the ${k.kurz} rate has not changed.`} ${a27 ? 'The 2027 rate comes from the fund’s own announcement and is not used in any figure on this page until it appears in the official list.' : 'We state a 2027 rate only once the fund has published it itself or it appears in the official list.'} We do not show rates from before our recording, because we did not read them at the source ourselves.</p>
${h.table(['Date', 'Event', 'Additional rate', 'Source'], rows, `${k.kurz}: recorded rates`, ['l', 'l', 'r', 'l'])}`;
}
