import { cn } from '@/lib/cn'

import { ALGORITHM_IDS, type AlgorithmId } from '../signal/algorithms'

export function AlgorithmPicker({
  value,
  onChange,
  label = 'Algorithm',
}: {
  value: AlgorithmId
  onChange: (id: AlgorithmId) => void
  label?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-canvas p-1">
      {ALGORITHM_IDS.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={cn(
            'rounded-lg px-2.5 py-1 text-xs font-semibold tracking-wide transition-colors',
            value === id ? 'bg-raised text-cyan' : 'text-muted hover:text-ink',
          )}
        >
          {id}
        </button>
      ))}
    </div>
  )
}
