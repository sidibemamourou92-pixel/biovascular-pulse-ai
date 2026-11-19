import { defineMessages, translate, type Vars } from '@/i18n/core'

import type { AcquisitionReason } from '../acquisition'
import type { Assessment, Indicator, LiveAssessments, Readiness } from '../quality'
import { en } from './en'

// Only English ships with the page; other languages are separate chunks loaded when first used.
export const analysisMessages = defineMessages(en, {
  fr: () => import('./fr').then((m) => m.fr),
  es: () => import('./es').then((m) => m.es),
  de: () => import('./de').then((m) => m.de),
  pt: () => import('./pt').then((m) => m.pt),
  it: () => import('./it').then((m) => m.it),
  nl: () => import('./nl').then((m) => m.nl),
  ar: () => import('./ar').then((m) => m.ar),
  zh: () => import('./zh').then((m) => m.zh),
  ja: () => import('./ja').then((m) => m.ja),
})

type Key = Parameters<typeof translate<typeof en>>[1]

function has(tree: object, key: string): boolean {
  return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], tree) !== undefined
}

/**
 * The live condition messages are computed in English by the quality module; render them from their
 * status code in the interface language (falling back to the English message for unknown codes).
 */
export function assessmentMessage(indicator: Indicator, assessment: Assessment): string {
  let status = assessment.status
  if (indicator === 'lighting' && status === 'unknown' && assessment.message.startsWith('Face too small')) status = 'small'
  const key = `quality.${indicator}.${status}`
  return has(en, key) ? translate(analysisMessages, key as Key, assessment.vars as Vars | undefined) : assessment.message
}

/** The single most useful instruction right now, in the interface language. */
export function readinessGuidance(readiness: Readiness, assessments: LiveAssessments): string {
  const source = readiness.guidanceSource
  if (source.kind === 'assessment') return assessmentMessage(source.indicator, assessments[source.indicator])
  if (source.kind === 'checking') return translate(analysisMessages, 'quality.checking')
  if (source.tip === 'lighting')
    return translate(analysisMessages, 'quality.readyTip', { tip: assessmentMessage('lighting', assessments.lighting) })
  if (source.tip === 'motion')
    return translate(analysisMessages, 'quality.readyNote', { note: assessmentMessage('motion', assessments.motion) })
  return translate(analysisMessages, 'quality.ready')
}

export function acquisitionReason(reason: AcquisitionReason): string {
  return translate(analysisMessages, `summary.reasons.${reason.code}`, reason.vars)
}
