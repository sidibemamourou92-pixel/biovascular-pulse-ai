import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { SelectField } from '@/components/ui/Field'
import { useT } from '@/i18n'

import { hasActiveConsent, listParticipants, PARTICIPANTS_KEY, type Participant } from '../api'
import { professionalMessages } from '../i18n'

/** Professional accounts choose who the session is for: themselves or a participant with active consent. */
export function MeasuringFor({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (id: string) => void
  disabled?: boolean
}) {
  const t = useT(professionalMessages)
  const participants = useQuery({ queryKey: PARTICIPANTS_KEY, queryFn: listParticipants })
  const eligible = (participants.data ?? []).filter(hasActiveConsent)
  const selected = eligible.find((p) => p.id === value)
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface px-5 py-4">
      <div className="w-full max-w-xs">
        <SelectField
          label={t('measuringFor.label')}
          value={selected ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          <option value="">{t('measuringFor.myself')}</option>
          {eligible.map((p: Participant) => (
            <option key={p.id} value={p.id}>
              {p.pseudonymous_code}
              {p.display_name ? ` · ${p.display_name}` : ''}
            </option>
          ))}
        </SelectField>
      </div>
      <p className="flex-1 text-sm text-muted">
        {selected
          ? t('measuringFor.selected', {
              code: selected.pseudonymous_code,
              name: selected.display_name ?? t('measuringFor.theParticipant'),
            })
          : eligible.length === 0 && !participants.isPending
            ? `${t('measuringFor.none')} `
            : `${t('measuringFor.onlyConsented')} `}
        {!selected && (
          <Link to="/app/participants" className="text-cyan hover:underline">
            {t('measuringFor.manage')}
          </Link>
        )}
      </p>
    </div>
  )
}
