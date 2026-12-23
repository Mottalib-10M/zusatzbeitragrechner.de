/**
 * Cas de référence recalculés à la main (sources : §§ 223, 226, 236, 240, 241, 243, 245, 247, 249, 249a SGB V ;
 * §§ 55, 58, 59 SGB XI ; § 20 Abs. 2a SGB IV ; § 175 Abs. 4 SGB V). Chaque montant attendu est écrit
 * avec son calcul en commentaire, à partir des taux de params-2026.json.
 */
import { describe, expect, it } from 'vitest';
import { J } from '../src/lib/engine/params';
import { angestellt, rentner, selbststaendig, student, familienversicherung, ersparnisJahr, pvZuAb, uebergangsbereich } from '../src/lib/engine/beitrag';
import { wechsel, renteAb } from '../src/lib/engine/wechsel';
import { KASSEN, rangliste, waehlbar, offen, statistik, kasse, rangIn, letzteSatzAenderung, gemeinsameLaender } from '../src/lib/engine/kassen';

const near = (a: number, b: number) => expect(Math.abs(a - b), `${a} ≠ ${b}`).toBeLessThanOrEqual(0.011);

describe('Rechengrößen', () => {
  it('2026 : BBG 5.812,50 €, Familiengrenze 565 €, Mindestbemessung 1.318,33 €, Freibetrag 197,75 €', () => {
    const w = J(2026);
    near(w.bbgKv, 5812.5); near(w.bbgPv, 5812.5); near(w.famGrenze, 565); near(w.mindestFreiwillig, 1318.33); near(w.vbFrei, 197.75); near(w.kvStudent, 10.22);
    expect(w.vorlaeufig).toBe(false);
  });
  it('2027 : BBG KV 6.375 €, PV nach § 55 Abs. 2 SGB XI 6.075 €, 590 €, 1.376,67 €, 206,50 €', () => {
    const w = J(2027);
    near(w.bbgKv, 6375); near(w.bbgPv, 6075); near(w.famGrenze, 590); near(w.mindestFreiwillig, 1376.67); near(w.vbFrei, 206.5);
    expect(w.vorlaeufig).toBe(true);
  });
  it('Faktor F 2026 = 28 / (18,6 + 3,6 + 2,6 + 14,6 + 2,9) auf vier Stellen', () => {
    const w = J(2026); near(w.faktor_f, Math.round((28 / (w.rv_satz + w.pv_satz + w.av_satz + w.kv_allgemein + w.zb_durchschnitt)) * 10000) / 10000);
  });
  it('Faktor F 2027 (vorläufig) = (14,6 + 2,9 + 15) / 42,3 = 0,7683 : neuer Zähler nach Art. 2 Nr. 1 GKV-Beitragssatzstabilisierungsgesetz', () => {
    const w = J(2027);
    near(w.faktor_f, Math.round(((w.kv_allgemein + w.zb_durchschnitt + w.rv_minijob_pauschale) / (w.rv_satz + w.pv_satz + w.av_satz + w.kv_allgemein + w.zb_durchschnitt)) * 10000) / 10000);
    near(w.faktor_f, 0.7683); expect(w.vorlaeufig).toBe(true);
  });
  it('Übergangsbereich 2027 (vorläufig), 1.200 € : BE gesamt 0,7683 × 633 + (2000/1367 − 633/1367 × 0,7683) × 567', () => {
    const r = angestellt({ brutto: 1200, zb: 2.9, jahr: 2027, eltern: 'k1' });
    near(r.weg.beGes, Math.round((0.7683 * 633 + (2000 / 1367 - (633 / 1367) * 0.7683) * 567) * 100) / 100);
    near(r.weg.beAn, Math.round((2000 / 1367) * 567 * 100) / 100);
  });
});

describe('Beschäftigte', () => {
  it('4.000 € brutto, Zusatzbeitrag 2,69 %, ein Kind : KV 4.000 × 8,645 % = 345,80 €, PV 4.000 × 1,8 % = 72 €', () => {
    const r = angestellt({ brutto: 4000, zb: 2.69, jahr: 2026, eltern: 'k1' });
    near(r.kv.mitglied, 345.8); near(r.kv.andere, 345.8); near(r.pv.mitglied, 72); near(r.pv.andere, 72); near(r.selbst, 417.8);
    near(r.zbSelbst, 53.8); // 4.000 × 1,345 %
  });
  it('kinderlos ab 23 : PV-Anteil 4.000 × (1,8 + 0,6) % = 96 €, Arbeitgeber unverändert 72 €', () => {
    const r = angestellt({ brutto: 4000, zb: 2.69, jahr: 2026, eltern: 'kinderlos' });
    near(r.pv.mitglied, 96); near(r.pv.andere, 72);
  });
  it('drei Kinder unter 25 : Abschlag 2 × 0,25 Punkte, PV 4.000 × 1,3 % = 52 €', () => {
    near(pvZuAb('k3', J(2026)), -0.5);
    near(angestellt({ brutto: 4000, zb: 2.69, jahr: 2026, eltern: 'k3' }).pv.mitglied, 52);
    near(pvZuAb('k5', J(2026)), -1); near(pvZuAb('unter23', J(2026)), 0);
  });
  it('Sachsen : Beschäftigte tragen 2,3 %, Arbeitgeber 1,3 % (§ 58 Abs. 3 SGB XI)', () => {
    const r = angestellt({ brutto: 4000, zb: 2.69, jahr: 2026, sachsen: true, eltern: 'k1' });
    near(r.pv.mitglied, 92); near(r.pv.andere, 52); expect(r.hinweise).toContain('sachsen');
  });
  it('über der BBG 2026 : 7.000 € zählen mit 5.812,50 €, KV 502,49 €', () => {
    const r = angestellt({ brutto: 7000, zb: 2.69, jahr: 2026, eltern: 'k1' });
    near(r.basisKv, 5812.5); near(r.kv.mitglied, 502.49); expect(r.hinweise).toContain('ueberBbgKv');
  });
  it('2027 : KV bis 6.375 € (551,12 €), PV nur bis 6.075 € (109,35 €)', () => {
    const r = angestellt({ brutto: 7000, zb: 2.69, jahr: 2027, eltern: 'k1' });
    near(r.kv.mitglied, 551.12); near(r.pv.mitglied, 109.35); expect(r.hinweise).toContain('pvBbg2027'); expect(r.hinweise).toContain('vorlaeufig');
  });
  it('Übergangsbereich 2026, 1.200 € : BE 1.083,25 € gesamt, 854,69 € für den Arbeitnehmeranteil', () => {
    const r = angestellt({ brutto: 1200, zb: 2.9, jahr: 2026, eltern: 'k1' });
    near(r.weg.beGes, 1083.25); near(r.weg.beAn, 854.69);
    near(r.kv.gesamt, 189.58); near(r.kv.mitglied, 74.78); near(r.kv.andere, 114.8); // allgemeiner Beitrag und Zusatzbeitrag je getrennt gerundet (Rundschreiben 16.08.2022, Ziffer 4.3.3.1)
    near(r.pv.gesamt, 39); near(r.pv.mitglied, 15.38);
  });
  it('Übergangsbereich 2026, 1.000 €, 3,0 % : 854,06 / 568,36 €, KV 150,32 € davon 50,02 € Arbeitnehmer, PV 30,74 € davon 10,23 € (Beispiel lohn-info.de, nachgerechnet)', () => {
    const r = angestellt({ brutto: 1000, zb: 3.0, jahr: 2026, eltern: 'k1' });
    near(r.weg.beGes, 854.06); near(r.weg.beAn, 568.36); near(r.kv.gesamt, 150.32); near(r.kv.mitglied, 50.02); near(r.kv.andere, 100.3);
    near(r.pv.gesamt, 30.74); near(r.pv.mitglied, 10.23); near(r.pv.andere, 20.51);
  });
  it('amtliches Beispiel 9 des Gemeinsamen Rundschreibens vom 16.08.2022 (Sachsen, kinderlos, 1.100 €, F 0,7009, PV 3,05 % + 0,35 %) : 31,36 / 17,40 / 13,96 / Zuschlag 3,60 €', () => {
    const u = uebergangsbereich({ ae: 1100, G: 520, O: 1600, F: 0.7009, kvSatz: 14.6, zb: 1.5, pvSatz: 3.05, pvZuAb: 0.35, sachsenMehr: 0.5 });
    near(u.beGes, 1027.99); near(u.beAn, 859.26);
    near(u.pv.gesamt - u.pvZuschlag, 31.36); near(u.pv.mitglied - u.pvZuschlag, 17.4); near(u.pv.andere, 13.96); near(u.pvZuschlag, 3.6);
  });
  it('amtliches Beispiel des GKV-Spitzenverbandes vom 31.03.2025 (zwei Kinder, 950 €, F 0,6683) : 29,38 €, Arbeitgeber 19,56 €, Abschlag 1,36 €, Arbeitnehmer 8,46 €', () => {
    const u = uebergangsbereich({ ae: 950, G: 556, O: 2000, F: 0.6683, kvSatz: 14.6, zb: 2.5, pvSatz: 3.6, pvZuAb: -0.25, sachsenMehr: 0 });
    near(u.beGes, 815.9); near(u.beAn, 545.71); near(u.pv.andere, 19.56); near(u.pvAbschlag, 1.36); near(u.pv.mitglied, 8.46);
  });
  it('Sachsen im Übergangsbereich 2026, 1.200 €, ein Kind : PV 39,00 €, Beschäftigter 854,69 × 2,3 % = 19,66 €, Arbeitgeber 19,34 €', () => {
    const r = angestellt({ brutto: 1200, zb: 2.9, jahr: 2026, sachsen: true, eltern: 'k1' });
    near(r.pv.gesamt, 39); near(r.pv.mitglied, 19.66); near(r.pv.andere, 19.34); expect(r.hinweise).toContain('sachsenUebergang');
  });
  it('Sachsen im Übergangsbereich 2026, 1.200 €, kinderlos : Zuschlag 1.083,25 × 0,6 % = 6,50 € allein, Beschäftigter 26,16 €, Arbeitgeber 19,34 €', () => {
    const r = angestellt({ brutto: 1200, zb: 2.9, jahr: 2026, sachsen: true, eltern: 'kinderlos' });
    near(r.pv.mitglied, 26.16); near(r.pv.andere, 19.34); near(r.pv.gesamt, 45.5);
  });
  it('Sachsen im Übergangsbereich 2026, 1.200 €, drei Kinder : Abschlag 854,69 × 0,5 % = 4,27 €, Beschäftigter 15,39 €, Arbeitgeber unverändert 19,34 €', () => {
    const r = angestellt({ brutto: 1200, zb: 2.9, jahr: 2026, sachsen: true, eltern: 'k3' });
    near(r.pv.mitglied, 15.39); near(r.pv.andere, 19.34);
  });
  it('kinderlos im Übergangsbereich 2026, 1.200 € : Zuschlag auf BE gesamt (6,50 €), nicht auf BE Arbeitnehmer (§ 2 Abs. 2 Satz 6 BVV)', () => {
    const r = angestellt({ brutto: 1200, zb: 2.9, jahr: 2026, eltern: 'kinderlos' });
    near(r.pv.mitglied, 21.88); near(r.pv.andere, 23.62);
  });
  it('Übergangsbereich, obere Grenze 2.000 € : keine Ermäßigung mehr, halber Satz auf 2.000 €', () => {
    const r = angestellt({ brutto: 2000, zb: 2.9, jahr: 2026, eltern: 'k1' });
    near(r.kv.mitglied, 175); near(r.kv.andere, 175);
  });
  it('Minijob 603 € : kein Beitrag des Beschäftigten, Pauschale 13 % 2026 und 17,5 % 2027', () => {
    const a = angestellt({ brutto: 603, zb: 2.9, jahr: 2026, eltern: 'k1' });
    near(a.selbst, 0); near(a.kv.andere, 78.39); expect(a.hinweise).toContain('minijob');
    near(angestellt({ brutto: 600, zb: 2.9, jahr: 2027, eltern: 'k1' }).kv.andere, 105);
  });
  it('über der Versicherungspflichtgrenze 2026 (77.400 €/Jahr) : Hinweis, gleicher Beitrag', () => {
    expect(angestellt({ brutto: 6500, zb: 2.9, jahr: 2026, eltern: 'k1' }).hinweise).toContain('ueberJaeg');
    expect(angestellt({ brutto: 6400, zb: 2.9, jahr: 2026, eltern: 'k1' }).hinweise).not.toContain('ueberJaeg');
  });
});

describe('Rentner, Selbstständige, Studierende', () => {
  it('Rente 1.500 €, 2,69 %, kinderlos : KV 1.500 × 8,645 % = 129,68 €, PV 1.500 × 4,2 % = 63 €', () => {
    const r = rentner({ rente: 1500, zb: 2.69, jahr: 2026, eltern: 'kinderlos' });
    near(r.kv.mitglied, 129.68); near(r.kv.andere, 129.68); near(r.pv.mitglied, 63); expect(r.pv.andere).toBe(0);
  });
  it('Betriebsrente 400 € : KV auf 400 − 197,75 = 202,25 € mit 17,29 % = 34,97 €, PV auf volle 400 € = 16,80 €', () => {
    const r = rentner({ rente: 1500, betriebsrente: 400, zb: 2.69, jahr: 2026, eltern: 'kinderlos' });
    near(r.kv.mitglied, 129.68 + 34.97); near(r.pv.mitglied, 63 + 16.8);
  });
  it('Betriebsrente 190 € unter der Freigrenze : beitragsfrei', () => {
    const r = rentner({ rente: 1500, betriebsrente: 190, zb: 2.69, jahr: 2026, eltern: 'k1' });
    near(r.kv.mitglied, 129.68); near(r.pv.mitglied, 54); expect(r.hinweise).toContain('vbFrei'); // Rentner tragen die Pflege allein : 1.500 × 3,6 %
  });
  it('Selbstständig 3.000 € Gewinn, 2,9 %, ohne Krankengeld : KV 3.000 × 16,9 % = 507 €, PV 108 €', () => {
    const r = selbststaendig({ einkommen: 3000, zb: 2.9, jahr: 2026, krankengeld: false, eltern: 'k1' });
    near(r.kv.mitglied, 507); near(r.pv.mitglied, 108);
  });
  it('Selbstständig mit Krankengeld : 3.000 × 17,5 % = 525 €', () => {
    near(selbststaendig({ einkommen: 3000, zb: 2.9, jahr: 2026, krankengeld: true, eltern: 'k1' }).kv.mitglied, 525);
  });
  it('Selbstständig 800 € : Mindestbemessung 1.318,33 € → KV 222,80 €, PV 47,46 €', () => {
    const r = selbststaendig({ einkommen: 800, zb: 2.9, jahr: 2026, krankengeld: false, eltern: 'k1' });
    near(r.basisKv, 1318.33); near(r.kv.mitglied, 222.8); near(r.pv.mitglied, 47.46); expect(r.hinweise).toContain('mindest');
  });
  it('Student, 2,69 % : 855 × 12,91 % = 110,38 €, PV 855 × 3,6 % = 30,78 € (unter 23)', () => {
    const r = student({ zb: 2.69, jahr: 2026, eltern: 'unter23' });
    near(r.kv.mitglied, 110.38); near(r.pv.mitglied, 30.78);
    near(student({ zb: 2.69, jahr: 2026, eltern: 'kinderlos' }).pv.mitglied, 35.91);
  });
});

describe('Ersparnis und Familienversicherung', () => {
  it('Wechsel von 3,29 % zu 2,69 % bei 4.000 € : 4.000 × 0,3 % × 12 = 144 € im Jahr', () => {
    near(ersparnisJahr({ status: 'angestellt', einkommen: 4000, eltern: 'k1', jahr: 2026 }, 3.29, 2.69), 144);
  });
  it('Selbstständige sparen den vollen Unterschied : 3.000 × 0,6 % × 12 = 216 €', () => {
    near(ersparnisJahr({ status: 'selbststaendig', einkommen: 3000, eltern: 'k1', jahr: 2026 }, 3.29, 2.69), 216);
  });
  it('Familienversicherung 2026 : 560 € ja, 570 € nein, Minijob 600 € ja', () => {
    expect(familienversicherung({ einkommen: 560, minijob: false, jahr: 2026 }).moeglich).toBe(true);
    expect(familienversicherung({ einkommen: 570, minijob: false, jahr: 2026 }).moeglich).toBe(false);
    expect(familienversicherung({ einkommen: 600, minijob: true, jahr: 2026 }).moeglich).toBe(true);
  });
});

describe('Fristen § 175 Abs. 4 SGB V', () => {
  it('Erklärung im November, lange Mitglied : letzter Monat Januar, neue Kasse ab Februar', () => {
    const w = wechsel({ y: 2026, m: 11 }, { y: 2020, m: 1 }, null);
    expect(w.moeglich).toBe(true); expect(w.letzterMonat).toEqual({ y: 2027, m: 1 }); expect(w.beginn).toEqual({ y: 2027, m: 2 });
  });
  it('Sonderkündigung : seit Juni 2026 Mitglied, Erhöhung Januar 2027, Erklärung im Januar → neue Kasse ab April, drei Monate erhöht', () => {
    const w = wechsel({ y: 2027, m: 1 }, { y: 2026, m: 6 }, { y: 2027, m: 1 });
    expect(w.grund).toBe('sonder'); expect(w.beginn).toEqual({ y: 2027, m: 4 }); expect(w.monateErhoeht).toBe(3);
  });
  it('Erklärung schon im Dezember : neue Kasse ab März, zwei Monate erhöht', () => {
    const w = wechsel({ y: 2026, m: 12 }, { y: 2026, m: 6 }, { y: 2027, m: 1 });
    expect(w.beginn).toEqual({ y: 2027, m: 3 }); expect(w.monateErhoeht).toBe(2);
  });
  it('Bindung nicht erfüllt, keine Erhöhung : frühestens März 2027 erklären, Ende Mai 2027', () => {
    const w = wechsel({ y: 2026, m: 11 }, { y: 2026, m: 6 }, null);
    expect(w.moeglich).toBe(false); expect(w.fruehestens).toEqual({ y: 2027, m: 3 }); expect(w.letzterMonat).toEqual({ y: 2027, m: 5 });
  });
  it('Rente : Erhöhung zum Januar gilt ab März (§ 247 Satz 3)', () => { expect(renteAb({ y: 2027, m: 1 })).toEqual({ y: 2027, m: 3 }); });
});

describe('Kassenliste', () => {
  it('liest alle Kassen der Liste, Länder gültig, Sätze plausibel', () => {
    expect(KASSEN.length).toBeGreaterThanOrEqual(80);
    for (const k of KASSEN) if (k.zb !== null) { expect(k.zb).toBeGreaterThan(0); expect(k.zb).toBeLessThan(8); }
    expect(kasse('techniker-krankenkasse').art).toBe('bundesweit');
  });
  it('Bayern : AOK Bayern wählbar, AOK Hessen nicht, Betriebskassen nie', () => {
    const ids = waehlbar('BY').map((k) => k.id);
    expect(ids).toContain('aok-bayern-die-gesundheitskasse'); expect(ids).not.toContain('aok-die-gesundheitskasse-in-hessen');
    expect(waehlbar('BY').every((k) => k.art !== 'betrieblich')).toBe(true);
  });
  it('Rangliste aufsteigend, Rang 1 = günstigster Satz', () => {
    for (const l of ['BY', 'SN', 'HB'] as const) { const r = rangliste(l); for (let i = 1; i < r.length; i++) expect(r[i].zb!).toBeGreaterThanOrEqual(r[i - 1].zb!); expect(rangIn(r[0].id, l)).toBe(1); }
    const s = statistik(offen()); expect(s.min).toBeLessThanOrEqual(s.median); expect(s.median).toBeLessThanOrEqual(s.max);
  });
});

describe('Rechenjahr der Liste (Vorgabe nach Datum, Sachsen)', () => {
  it('bis 31.12.2026 wird 2026 gerechnet, ab 1.1.2027 das Jahr 2027', async () => {
    const { jahrAm } = await import('../src/lib/engine/params');
    expect(jahrAm('2026-12-31')).toBe(2026); expect(jahrAm('2027-01-01')).toBe(2027);
  });
  it('7.000 € brutto, 3,50 %: 2026 gedeckelt bei 5.812,50 €, 2027 bei 6.375 € (KV) und 6.075 € (PV)', () => {
    const a = angestellt({ brutto: 7000, zb: 3.5, jahr: 2026, eltern: 'k1' }).selbst;
    const b = angestellt({ brutto: 7000, zb: 3.5, jahr: 2027, eltern: 'k1' }).selbst;
    near(a, 630.66); near(b, 686.29);
  });
  it('Arbeitsort Sachsen, 4.000 €: 20 € mehr im Monat (0,5 Punkte Pflege)', () => {
    const o = { brutto: 4000, zb: 3.5, jahr: 2026 as const, eltern: 'k1' as const };
    near(angestellt({ ...o, sachsen: true }).selbst - angestellt(o).selbst, 20);
  });
});

describe('Liste: Satzänderungen und Vergleich zweier Kassen', () => {
  it('zwei Änderungen nacheinander: es zählt die jüngste, mit dem Satz unmittelbar davor', () => {
    const e = [
      { datum: '2026-11-01', id: 'x', art: 'satz', alt: 2.98, neu: 3.65 },
      { datum: '2027-01-01', id: 'x', art: 'satz', alt: 3.65, neu: 3.9 },
      { datum: '2026-12-01', id: 'y', art: 'satz', alt: 2.5, neu: 2.6 },
      { datum: '2027-02-01', id: 'x', art: 'oeffnung', alt: ['RP'], neu: ['RP', 'SH'] },
    ];
    expect(letzteSatzAenderung('x', e)).toMatchObject({ datum: '2027-01-01', alt: 3.65, neu: 3.9 });
    expect(letzteSatzAenderung('y', e)).toMatchObject({ datum: '2026-12-01', alt: 2.5 });
    expect(letzteSatzAenderung('z', e)).toBeUndefined();
    expect(letzteSatzAenderung('skd-bkk')).toMatchObject({ datum: '2026-11-01', alt: 2.98, neu: 3.65 }); // echtes Protokoll
  });
  it('regionale Kasse außerhalb ihrer Region: kein gemeinsames Land', () => {
    const by = kasse('aok-bayern-die-gesundheitskasse'), no = kasse('aok-nordost-die-gesundheitskasse'), tk = kasse('techniker-krankenkasse');
    expect(gemeinsameLaender(by, no)).toEqual([]);
    expect(gemeinsameLaender(by, tk)).toEqual(['BY']);
    expect(gemeinsameLaender(no, tk).sort()).toEqual(['BB', 'BE', 'MV']);
    expect(gemeinsameLaender(tk, KASSEN.find((k) => k.art === 'betrieblich')!)).toEqual([]);
  });
});

describe('Beitragsbemessungsgrenze auf den Cent, Kranken- und Pflegeversicherung getrennt (3,50 % Zusatzbeitrag, ein Kind)', () => {
  const r = (brutto: number, jahr: 2026 | 2027) => angestellt({ brutto, zb: 3.5, jahr, eltern: 'k1' });
  it('2026: eine Grenze für beide, 5.812,50 €', () => {
    near(r(5812.49, 2026).selbst, 630.65);
    for (const b of [5812.5, 5812.51]) { near(r(b, 2026).kv.mitglied, 526.03); near(r(b, 2026).pv.mitglied, 104.63); near(r(b, 2026).selbst, 630.66); }
  });
  it('2027: Pflege endet bei 6.075 €, Krankenversicherung erst bei 6.375 €', () => {
    near(r(6074.99, 2027).pv.mitglied, 109.35); near(r(6075, 2027).pv.mitglied, 109.35); near(r(6075.01, 2027).pv.mitglied, 109.35);
    near(r(6075.01, 2027).kv.mitglied, 549.79); // die Krankenversicherung wächst über 6.075 € weiter
    near(r(6374.99, 2027).kv.mitglied, 576.94); near(r(6375, 2027).kv.mitglied, 576.94); near(r(6375.01, 2027).kv.mitglied, 576.94);
    near(r(6375.01, 2027).selbst, 686.29);
  });
});

import { listeGelesenIn2027, ANGEKUENDIGT_OFFEN, ANGEKUENDIGT_2027, ABRUF } from '../src/lib/engine/kassen';
describe('Angekündigte Sätze 2027', () => {
  it('gelten als überholt, sobald die amtliche Liste im Jahr 2027 gelesen ist', () => {
    expect(listeGelesenIn2027('2026-12-31')).toBe(false);
    expect(listeGelesenIn2027('2027-01-01')).toBe(true);
    expect(ANGEKUENDIGT_OFFEN).toEqual(listeGelesenIn2027(ABRUF.abgerufen_am) ? [] : ANGEKUENDIGT_2027);
  });
});
