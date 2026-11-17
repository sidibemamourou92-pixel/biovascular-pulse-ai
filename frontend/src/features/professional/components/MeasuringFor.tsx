import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { SelectField } from '@/components/ui/Field'

import { hasActiveConsent, listParticipants, PARTICIPANTS_KEY, type Participant } from '../api'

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
  const participants = useQuery({ queryKey: PARTICIPANTS_KEY, queryFn: listParticipants })
  const eligible = (participants.data ?? []).filter(hasActiveConsent)
  const selected = eligible.find((p) => p.id === value)
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface px-5 py-4">
      <div className="w-full max-w-xs">
        <SelectField
          label="Measuring for"
          value={selected ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          <option value="">Myself</option>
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
          ? `Results can be saved to ${selected.pseudonymous_code}'s record under their own consent. Make sure ${
              selected.display_name ?? 'the participant'
            } is the person in front of the camera.`
          : eligible.length === 0 && !participants.isPending
            ? 'Participants appear here once they have given consent. '
            : 'Only participants who have given consent are listed.'}
        {!selected && (
          <Link to="/app/participants" className="text-cyan hover:underline">
            Manage participants
          </Link>
        )}
      </p>
    </div>
  )
}
