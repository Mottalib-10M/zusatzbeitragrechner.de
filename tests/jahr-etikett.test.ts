/**
 * Jedes Zahlenbeispiel, das von der Beitragsbemessungsgrenze oder der Bezugsgröße abhängt, trägt sein Jahr.
 * Mechanisch: die Seiten werden ein zweites Mal mit verschobenen Grenzen EINES Jahres gerechnet; jeder Textblock
 * (Absatz, Listenpunkt, Tabelle samt Unterschrift, FAQ-Antwort, Einleitung), dessen Zahlen sich dadurch ändern,
 * muss dieses Jahr sichtbar nennen. So bleibt am 1. Januar kein Beispiel ohne Jahr stehen.
 */
import { describe, expect, it, vi } from 'vitest';
import { readdirSync } from 'node:fs';
import raw from '../src/data/params-2026.json';
import type { Helpers, Lang, PageDef } from '../src/lib/guide-types';

const DATEIEN = ['rechner', 'wissen', 'kassen'].flatMap((d) =>
  readdirSync(new URL(`../src/content/${d}/`, import.meta.url)).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));

const text = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** Blöcke des Körpers: Absatz, Listenpunkt, ganze Tabelle, Überschrift. */
const bloecke = (html: string) => html.split(/(?<=<\/(?:p|li|table|h[2-4])>)/).map(text).filter(Boolean);

async function lade(jahr?: '2026' | '2027'): Promise<Record<string, string[]>> {
  vi.resetModules();
  const p = structuredClone(raw) as typeof raw;
  if (jahr) { const w = p.jahre[jahr]; w.bbg_kv_jahr += 6000; w.bbg_pv_jahr += 6000; w.bezugsgroesse_monat += 140; w.jaeg_jahr += 6000; w.geringfuegigkeit += 17; w.faktor_f += 0.0311; w.minijob_ag_kv += 1.5; }
  vi.doMock('../src/data/params-2026.json', () => ({ default: p }));
  const { DE, EN } = await import('../src/lib/fmt');
  const h = (lang: Lang): Helpers => {
    const f = lang === 'de' ? DE : EN;
    return {
      lang, P: p, a: (_id, t) => t, eur: f.eur, num: f.num, pz: f.pz, pk: f.pk, date: f.datum, src: (_k, t) => t ?? '',
      table: (hd, rows, cap) => `<table>${cap ?? ''} | ${hd.join(' | ')} | ${rows.map((r) => r.join(' | ')).join(' | ')}</table>`,
    };
  };
  const out: Record<string, string[]> = {};
  const seiten: Array<[string, Record<Lang, any>]> = [];
  for (const f of DATEIEN) { const g = (await import(`../src/content/${f}`)).default as PageDef; seiten.push([f, g]); }
  seiten.push(['home.ts', (await import('../src/content/home')).HOME]);
  for (const [f, g] of seiten) for (const l of ['de', 'en'] as const) {
    const t = g[l], hh = h(l), fn = (x: any) => (typeof x === 'function' ? x(hh) : x);
    out[`${f} ${l}`] = [
      `[card] ${t.card ?? ''}`, `[intro] ${t.intro}`, `[resume] ${text(fn(t.resume))}`,
      ...(fn(t.faqs) as Array<{ q: string; a: string }>).map((q) => `[faq] ${q.q} ${text(q.a)}`),
      ...bloecke(t.body(hh)),
    ];
  }
  return out;
}

describe('Jahr an jedem Beispiel, das von BBG oder Bezugsgröße abhängt', async () => {
  const basis = await lade();
  for (const jahr of ['2026', '2027'] as const) {
    const anders = await lade(jahr);
    it(`Blöcke, die von den Grenzen ${jahr} abhängen, nennen ${jahr}`, () => {
      const fehlt: string[] = [];
      for (const [k, bl] of Object.entries(basis)) {
        expect(anders[k].length, k).toBe(bl.length);
        bl.forEach((b, i) => {
          if (b === anders[k][i] || b.includes(jahr)) return;
          let d = 0; while (b[d] === anders[k][i][d]) d++; // Stelle der ersten abhängigen Zahl
          fehlt.push(`${k}: …${b.slice(Math.max(0, d - 110), d)}▶${b.slice(d, d + 50)}…`);
        });
      }
      expect(fehlt, `\n${fehlt.join('\n')}\n`).toEqual([]);
    });
  }
});

describe('Mini-Rechner rechnen mit dem laufenden Jahr', () => {
  it('2026 bis Silvester, 2027 ab dem 1. Januar (Pflege über der Grenze: 6.075 € statt 5.812,50 €)', async () => {
    vi.resetModules(); vi.doUnmock('../src/data/params-2026.json');
    const { getSpec } = await import('../src/lib/mini-specs');
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
      const a = getSpec('pflege', 'de').run({ b: 7000, e: 0 });
      vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
      const b = getSpec('pflege', 'de').run({ b: 7000, e: 0 });
      expect(a.note).toContain('2026'); expect(a.head[1]).toContain('105'); // 5.812,50 × 1,8 %
      expect(b.note).toContain('2027'); expect(b.head[1]).toContain('109'); // 6.075 × 1,8 %
      expect(getSpec('pflege', 'de').run({ b: 7000, e: 0, jahr: 2026 }).note).toContain('2026'); // von MiniSim durchgereichtes Jahr geht vor
    } finally { vi.useRealTimers(); }
  });
});
