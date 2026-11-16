import { Mail, MessageSquare, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox, SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { ApiError, api, errorMessage } from '@/lib/api'
import type { ContactTopic, MessageResponse } from '@/types/api'

import { Section, SectionHeading } from '../shared'

const TOPICS: { value: ContactTopic; label: string }[] = [
  { value: 'GENERAL', label: 'General question' },
  { value: 'SALES', label: 'Enterprise & sales' },
  { value: 'RESEARCH', label: 'Research collaboration' },
  { value: 'SUPPORT', label: 'Account support' },
  { value: 'PRIVACY', label: 'Privacy & data request' },
]

type Errors = Partial<Record<'name' | 'email' | 'message' | 'consent', string>>

export function Contact() {
  const [params] = useSearchParams()
  const initialTopic = TOPICS.find((t) => t.value === params.get('topic'))?.value ?? 'GENERAL'
  const [form, setForm] = useState({
    name: '',
    email: '',
    organization: '',
    topic: initialTopic as ContactTopic,
    message: '',
    consent: false,
  })
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const next: Errors = {}
    if (!form.name.trim()) next.name = 'Enter your name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (form.message.trim().length < 10) next.message = 'Please write at least 10 characters.'
    if (!form.consent) next.consent = 'Please consent so we can process your message.'
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return

    setSubmitting(true)
    try {
      const response = await api.post<MessageResponse>(
        '/contact',
        {
          ...form,
          name: form.name.trim(),
          email: form.email.trim(),
          organization: form.organization.trim() || null,
          message: form.message.trim(),
        },
        { auth: false },
      )
      setSent(response.message)
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length) setErrors(error.fieldErrors as Errors)
      else setFormError(errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Section id="contact">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-8">
          <SectionHeading
            id="contact"
            eyebrow="Contact"
            title="Talk to the team"
            description="Questions about the technology, research collaborations, enterprise deployments or your data — we read every message."
            align="left"
          />
          <ul className="space-y-4 text-sm text-muted">
            <li className="flex gap-3">
              <MessageSquare className="h-5 w-5 shrink-0 text-cyan" aria-hidden="true" />
              We reply by email, usually within two business days.
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-cyan" aria-hidden="true" />
              <span>
                Your message is used only to answer you. See our{' '}
                <Link to="/legal/privacy" className="text-cyan hover:underline">
                  privacy policy
                </Link>
                .
              </span>
            </li>
            <li className="flex gap-3">
              <Mail className="h-5 w-5 shrink-0 text-cyan" aria-hidden="true" />
              For data-protection requests, choose “Privacy &amp; data request”.
            </li>
          </ul>
        </div>

        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          {sent ? (
            <Alert tone="success" title="Message sent">
              {sent}
            </Alert>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-5">
              {formError && <Alert tone="danger">{formError}</Alert>}
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  label="Name"
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  error={errors.name}
                  required
                />
                <TextField
                  label="Email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  error={errors.email}
                  required
                />
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  label="Organization (optional)"
                  autoComplete="organization"
                  value={form.organization}
                  onChange={(e) => update('organization', e.target.value)}
                />
                <SelectField
                  label="Topic"
                  value={form.topic}
                  onChange={(e) => update('topic', e.target.value as ContactTopic)}
                >
                  {TOPICS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </SelectField>
              </div>
              <TextAreaField
                label="Message"
                value={form.message}
                onChange={(e) => update('message', e.target.value)}
                error={errors.message}
                maxLength={5000}
                required
              />
              <Checkbox
                checked={form.consent}
                onChange={(e) => update('consent', e.target.checked)}
                error={errors.consent}
                label="I agree that BioVascular Pulse AI may store and use my message and contact details to respond to my request."
              />
              <Button type="submit" size="lg" loading={submitting} className="w-full sm:w-auto">
                Send message
              </Button>
            </form>
          )}
        </div>
      </div>
    </Section>
  )
}
