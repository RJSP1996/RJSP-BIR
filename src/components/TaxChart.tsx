/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { formatPhp } from '../../shared/birForms';

interface ChartPoint {
  label: string;
  period: string;
  formCode: string;
  taxDue: number;
  amountPaid: number;
  dateFiled: string;
}

interface TaxChartProps {
  data: ChartPoint[];
  currencySymbol: string;
}

export function TaxChart({ data, currencySymbol }: TaxChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
        Filed returns will populate the tax timeline once synced.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.taxDue, d.amountPaid])
  );
  // Nice rounded top gridline
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil(maxVal / magnitude) * magnitude;

  const width = 680;
  const height = 220;
  const padLeft = 64;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 42;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const groupW = innerW / data.length;
  const barW = Math.min(24, Math.max(8, (groupW - 14) / 2));

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4 text-[var(--text-secondary)]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#52525e]" />
            Tax Due
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            Amount Paid
          </span>
        </div>
        {hovered ? (
          <div className="font-mono-num text-[11px] text-[var(--text-primary)]">
            <span>{hovered.label}</span>
            <span className="mx-1.5 text-[var(--text-muted)]">·</span>
            <span>Due {formatPhp(hovered.taxDue, currencySymbol)}</span>
            <span className="mx-1.5 text-[var(--text-muted)]">·</span>
            <span>Paid {formatPhp(hovered.amountPaid, currencySymbol)}</span>
          </div>
        ) : (
          <span className="text-[11px] text-[var(--text-muted)]">
            Hover a bar to inspect filing values
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full overflow-visible"
        role="img"
        aria-label="Tax due versus amount paid across filed BIR returns"
      >
        {/* Horizontal gridlines */}
        {gridTicks.map((t) => {
          const y = padTop + innerH - t * innerH;
          const val = niceMax * t;
          const label =
            val >= 1000 ? `${currencySymbol}${Math.round(val / 1000)}k` : `${currencySymbol}${Math.round(val)}`;
          return (
            <g key={t}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#2e2e36"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill="#8a8a98"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
              >
                {label}
              </text>
            </g>
          );
        })}

        {/* Bars */}
        {data.map((d, i) => {
          const cx = padLeft + i * groupW + groupW / 2;
          const dueH = Math.max(2, (d.taxDue / niceMax) * innerH);
          const paidH = Math.max(2, (d.amountPaid / niceMax) * innerH);
          const isActive = hoverIdx === i;

          return (
            <g
              key={`${d.label}-${d.dateFiled}-${i}`}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              {isActive && (
                <rect
                  x={padLeft + i * groupW + 2}
                  y={padTop}
                  width={Math.max(0, groupW - 4)}
                  height={innerH}
                  rx="4"
                  fill="rgba(255,255,255,0.04)"
                />
              )}
              <rect
                x={cx - barW - 2}
                y={padTop + innerH - dueH}
                width={barW}
                height={dueH}
                rx="2"
                fill={isActive ? '#71717f' : '#52525e'}
              />
              <rect
                x={cx + 2}
                y={padTop + innerH - paidH}
                width={barW}
                height={paidH}
                rx="2"
                fill="var(--accent)"
                opacity={isActive ? 1 : 0.88}
              />
              <text
                x={cx}
                y={padTop + innerH + 15}
                textAnchor="middle"
                fill={isActive ? '#f4f4f6' : '#b5b5c0'}
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
              >
                {d.formCode}
              </text>
              <text
                x={cx}
                y={padTop + innerH + 28}
                textAnchor="middle"
                fill="#8a8a98"
                fontSize="9.5"
                fontFamily="DM Sans, sans-serif"
              >
                {d.period}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
