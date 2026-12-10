import { Mail, MessageSquare, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox, SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Trans, useT } from '@/i18n'
import { ApiError, api, errorMessage } from '@/lib/api'
import type { ContactTopic, MessageResponse } from '@/types/api'

import { landingMessages } from '../i18n'
import { Section, SectionHeading } from '../shared'

const TOPICS = ['GENERAL', 'SALES', 'RESEARCH', 'SUPPORT', 'PRIVACY'] as const satisfies readonly ContactTopic[]

type Errors = Partial<Record<'name' | 'email' | 'message' | 'consent', string>>

export function Contact() {
  const t = useT(landingMessages)
  const [params] = useSearchParams()
  const initialTopic = TOPICS.find((topic) => topic === params.get('topic')) ?? 'GENERAL'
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
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const next: Errors = {}
    if (!form.name.trim()) next.name = t('contact.errors.name')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = t('contact.errors.email')
    if (form.message.trim().length < 10) next.message = t('contact.errors.message')
    if (!form.consent) next.consent = t('contact.errors.consent')
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return

    setSubmitting(true)
    try {
      await api.post<MessageResponse>(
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
      setSent(true)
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
            eyebrow={t('contact.eyebrow')}
            title={t('contact.title')}
            description={t('contact.description')}
            align="left"
          />
          <ul className="space-y-4 text-sm text-muted">
            <li className="flex gap-3">
              <MessageSquare className="h-5 w-5 shrink-0 text-cyan" aria-hidden="true" />
              {t('contact.reply')}
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-cyan" aria-hidden="true" />
              <span>
                <Trans
                  text={t('contact.privacyNote')}
                  tags={{
                    link: (chunk) => (
                      <Link to="/legal/privacy" className="text-cyan hover:underline">
                        {chunk}
                      </Link>
                    ),
                  }}
                />
              </span>
            </li>
            <li className="flex gap-3">
              <Mail className="h-5 w-5 shrink-0 text-cyan" aria-hidden="true" />
              {t('contact.dataRequests')}
            </li>
          </ul>
        </div>

        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          {sent ? (
            <Alert tone="success" title={t('contact.sentTitle')}>
              {t('contact.sentText')}
            </Alert>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-5">
              {formError && <Alert tone="danger">{formError}</Alert>}
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  label={t('contact.name')}
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  error={errors.name}
                  required
                />
                <TextField
                  label={t('contact.email')}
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
                  label={t('contact.organization')}
                  autoComplete="organization"
                  value={form.organization}
                  onChange={(e) => update('organization', e.target.value)}
                />
                <SelectField
                  label={t('contact.topic')}
                  value={form.topic}
                  onChange={(e) => update('topic', e.target.value as ContactTopic)}
                >
                  {TOPICS.map((topic) => (
                    <option key={topic} value={topic}>
                      {t(`contact.topics.${topic}`)}
                    </option>
                  ))}
                </SelectField>
              </div>
              <TextAreaField
                label={t('contact.message')}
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
                label={t('contact.consent')}
              />
              <Button type="submit" size="lg" loading={submitting} className="w-full sm:w-auto">
                {t('contact.send')}
              </Button>
            </form>
          )}
        </div>
      </div>
    </Section>
  )
}
