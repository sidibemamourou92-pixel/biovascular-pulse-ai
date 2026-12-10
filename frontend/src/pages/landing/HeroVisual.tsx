/**
 * Illustrative visual of the measurement concept: face-positioning frame,
 * skin regions of interest and a stylised pulse waveform. It is explicitly
 * labelled as an illustration and contains no physiological values.
 */

import { useT } from '@/i18n'

import { landingMessages } from './i18n'

function pulseWavePath(cycles: number, width: number, baseline: number, amplitude: number): string {
  const w = width / cycles
  let d = `M0 ${baseline}`
  for (let i = 0; i < cycles; i++) {
    const x = i * w
    d +=
      ` C${x + w * 0.12} ${baseline} ${x + w * 0.14} ${baseline - amplitude} ${x + w * 0.24} ${baseline - amplitude}` +
      ` C${x + w * 0.32} ${baseline - amplitude} ${x + w * 0.36} ${baseline - amplitude * 0.35} ${x + w * 0.44} ${baseline - amplitude * 0.38}` +
      ` C${x + w * 0.5} ${baseline - amplitude * 0.42} ${x + w * 0.54} ${baseline - amplitude * 0.5} ${x + w * 0.6} ${baseline - amplitude * 0.42}` +
      ` C${x + w * 0.72} ${baseline - amplitude * 0.25} ${x + w * 0.85} ${baseline} ${x + w} ${baseline}`
  }
  return d
}

const FACE_LANDMARKS = Array.from({ length: 28 }, (_, i) => {
  const t = (i / 28) * Math.PI * 2
  return { x: 200 + Math.cos(t) * 86, y: 160 + Math.sin(t) * 110 }
})

export function HeroVisual() {
  const t = useT(landingMessages)
  const wave = pulseWavePath(5, 600, 44, 30)
  return (
    <figure className="glass relative overflow-hidden rounded-3xl p-5 shadow-[0_30px_80px_-30px_rgb(0_212_255/0.35)] sm:p-6">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-2 font-medium text-ink">
          <span className="h-2 w-2 rounded-full bg-cyan" aria-hidden="true" />
          {t('visual.concept')}
        </span>
        <span className="rounded-full border border-line-strong px-2 py-0.5 text-muted">{t('visual.illustration')}</span>
      </div>

      <svg viewBox="0 0 400 320" className="mt-4 w-full" role="img" aria-labelledby="hero-visual-title">
        <title id="hero-visual-title">{t('visual.svgTitle')}</title>
        <defs>
          <linearGradient id="roi" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#00D4FF" stopOpacity="0.32" />
            <stop offset="1" stopColor="#20D6A1" stopOpacity="0.18" />
          </linearGradient>
          <radialGradient id="glow" cx="0.5" cy="0.45" r="0.6">
            <stop offset="0" stopColor="#00D4FF" stopOpacity="0.12" />
            <stop offset="1" stopColor="#00D4FF" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="400" height="320" fill="url(#glow)" />
        {/* Positioning frame corners */}
        <g stroke="#00D4FF" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M92 52V30h24M308 52V30h-24M92 268v22h24M308 268v22h-24" />
        </g>
        {/* Face contour as landmark points */}
        <ellipse cx="200" cy="160" rx="86" ry="110" fill="none" stroke="#91A4B7" strokeOpacity="0.25" />
        {FACE_LANDMARKS.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="1.8" fill="#91A4B7" opacity="0.7" />
        ))}
        {/* Features */}
        <g fill="none" stroke="#91A4B7" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round">
          <path d="M152 126q18-9 36 0M212 126q18-9 36 0" />
          <ellipse cx="170" cy="142" rx="13" ry="6" />
          <ellipse cx="230" cy="142" rx="13" ry="6" />
          <path d="M200 148v32l-9 8M187 214q13 8 26 0" />
        </g>
        {/* Regions of interest */}
        <g fill="url(#roi)" stroke="#00D4FF" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M160 72q40-14 80 0l-6 38q-34-8-68 0z" />
          <path d="M132 168l38-6 6 40-32 10q-10-20-12-44z" />
          <path d="M268 168l-38-6-6 40 32 10q10-20 12-44z" />
        </g>
        <g fill="#FFFFFF" fontSize="11" fontFamily="Inter Variable, sans-serif" opacity="0.85">
          <text x="200" y="42" textAnchor="middle">
            {t('visual.forehead')}
          </text>
          <text x="58" y="190" textAnchor="middle">
            {t('visual.cheek')}
          </text>
          <text x="342" y="190" textAnchor="middle">
            {t('visual.cheek')}
          </text>
        </g>
        {/* Leader lines from labels to the regions they name */}
        <g stroke="#91A4B7" strokeOpacity="0.5" strokeWidth="1">
          <path d="M84 186h48M316 186h-48" />
        </g>
      </svg>

      <div className="mt-2 rounded-2xl border border-line bg-canvas/60 p-3">
        <div className="mb-1 flex items-center justify-between text-xs text-muted">
          <span>{t('visual.waveform')}</span>
          <span>{t('visual.noData')}</span>
        </div>
        <svg viewBox="0 0 600 56" className="h-14 w-full" preserveAspectRatio="none" aria-hidden="true">
          <path d={wave} fill="none" stroke="#1E3553" strokeWidth="2" />
          <path
            d={wave}
            fill="none"
            stroke="#00D4FF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="600"
            className="animate-trace"
          />
        </svg>
      </div>
      <figcaption className="mt-3 text-xs text-muted">{t('visual.caption')}</figcaption>
    </figure>
  )
}
