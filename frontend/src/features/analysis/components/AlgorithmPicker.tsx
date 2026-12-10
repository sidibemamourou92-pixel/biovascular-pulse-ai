import { useT } from '@/i18n'
import { cn } from '@/lib/cn'

import { analysisMessages } from '../i18n'
import { ALGORITHM_IDS, type AlgorithmId } from '../signal/algorithms'

export function AlgorithmPicker({
  value,
  onChange,
  label,
}: {
  value: AlgorithmId
  onChange: (id: AlgorithmId) => void
  label?: string
}) {
  const t = useT(analysisMessages)
  return (
    <div
      role="radiogroup"
      aria-label={label ?? t('algorithm.label')}
      className="inline-flex rounded-xl border border-line bg-canvas p-1"
      dir="ltr"
    >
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
