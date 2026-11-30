/**
 * Liste déroulante de la trame. Le choix affiché se lit EN ENTIER (« selbstständig, freiwillig versichert »,
 * « AOK Baden-Württemberg (2,99 %) » étaient coupés par le <select> natif) : le libellé choisi s'affiche dans un
 * bloc qui passe à la ligne ; le vrai <select>, transparent, le recouvre exactement (clavier, lecteur d'écran,
 * liste native du téléphone inchangés).
 */
interface Option { value: string; label: string }
interface Props { id: string; label: string; value: string; onChange: (v: string) => void; options: Option[]; help?: string; className?: string }

export default function SelectField({ id, label, value, onChange, options, help, className = '' }: Props) {
  const choisi = options.find((o) => o.value === value)?.label ?? '';
  return (
    <div className={`grid grid-rows-subgrid row-span-3 content-start gap-y-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-navy-700">{label}</label>
      <div className="relative self-start rounded-lg border border-navy-300 bg-white text-navy-900 has-[select:focus-visible]:border-accent-500 has-[select:focus-visible]:ring-2 has-[select:focus-visible]:ring-accent-500/40">
        <span aria-hidden="true" data-choix className="flex min-h-[calc(3rem-2px)] items-center py-0.5 pl-3 pr-10 text-[0.9rem] leading-[1.2] [overflow-wrap:anywhere]">{choisi}</span>
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={help ? `${id}-help` : undefined}
          className="absolute -inset-px w-[calc(100%+2px)] cursor-pointer appearance-none rounded-lg bg-transparent pl-3 pr-10 opacity-0 focus:outline-none">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <svg className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-500" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
      {help && <p id={`${id}-help`} className="mt-1 text-xs text-navy-600">{help}</p>}
    </div>
  );
}
