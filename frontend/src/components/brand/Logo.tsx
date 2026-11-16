import { useId } from 'react'

import { cn } from '@/lib/cn'

/**
 * Brand mark: a pulse waveform inside a rounded sensor frame, with two
 * emission arcs signalling contactless (camera-based) sensing.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  const gradientId = useId()
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('h-8 w-8 shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={gradientId} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00D4FF" />
          <stop offset="1" stopColor="#20D6A1" />
        </linearGradient>
      </defs>
      <rect
        x="1.25"
        y="1.25"
        width="29.5"
        height="29.5"
        rx="9"
        fill="#0D1F35"
        stroke={`url(#${gradientId})`}
        strokeWidth="1.5"
      />
      <path
        d="M5.5 17.5h4.3l2.1-5.2 3.4 10.4 2.9-8.2 1.7 3h6.6"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.6 7.4a3.6 3.6 0 0 1 3 3M21.8 4.6a6.4 6.4 0 0 1 5.6 5.6"
        fill="none"
        stroke="#00D4FF"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  )
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {compact ? (
        <span className="sr-only">BioVascular Pulse AI</span>
      ) : (
        <span className="font-display text-[1.05rem] leading-none font-semibold tracking-tight text-ink">
          BioVascular <span className="text-cyan">Pulse</span> AI
        </span>
      )}
    </span>
  )
}
