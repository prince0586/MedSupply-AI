/**
 * @fileoverview Responsive SVG fallback chart renderer used when Google Charts CDN
 * is unavailable (offline environments or jsdom unit tests).
 */

import type { ChartDataRow, ChartSeriesColumn } from './AccessibleGoogleChart.tsx';

interface ChartSvgFallbackProps {
  chartType: 'line' | 'bar';
  series: ChartSeriesColumn[];
  rows: ChartDataRow[];
  height: number;
}

export function ChartSvgFallback({
  chartType,
  series,
  rows,
  height,
}: ChartSvgFallbackProps) {
  const maxVal = Math.max(1, ...rows.flatMap((r) => r.values));
  const svgWidth = 680;
  const svgHeight = height;
  const pad = { top: 24, right: 20, bottom: 42, left: 52 };
  const plotW = svgWidth - pad.left - pad.right;
  const plotH = svgHeight - pad.top - pad.bottom;

  return (
    <div className="w-full max-w-full">
      <div className="mb-2 flex flex-wrap items-center gap-3 text-xs font-medium text-[#334155]">
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-4 rounded-sm"
              style={{
                backgroundColor: s.color,
                borderStyle: s.dashed ? 'dashed' : 'solid',
              }}
              aria-hidden="true"
            />
            <span>{s.label}</span>
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="h-auto w-full max-w-full"
        aria-hidden="true"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const y = pad.top + plotH * (1 - frac);
          const val = Math.round(maxVal * frac * 10) / 10;
          return (
            <g key={frac}>
              <line
                x1={pad.left}
                y1={y}
                x2={svgWidth - pad.right}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fill="#475569" fontSize={11}>
                {val}
              </text>
            </g>
          );
        })}

        {chartType === 'line' &&
          series.map((s, sIdx) => {
            const points = rows
              .map((row, rIdx) => {
                const x =
                  pad.left +
                  (rows.length > 1 ? (rIdx / (rows.length - 1)) * plotW : plotW / 2);
                const y = pad.top + plotH * (1 - (row.values[sIdx] ?? 0) / maxVal);
                return `${x},${y}`;
              })
              .join(' ');
            return (
              <g key={s.label}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2.5}
                  strokeDasharray={s.dashed ? '6 4' : undefined}
                  points={points}
                />
                {rows.map((row, rIdx) => {
                  const x =
                    pad.left +
                    (rows.length > 1 ? (rIdx / (rows.length - 1)) * plotW : plotW / 2);
                  const y = pad.top + plotH * (1 - (row.values[sIdx] ?? 0) / maxVal);
                  return (
                    <circle
                      key={`${s.label}-${row.category}`}
                      cx={x}
                      cy={y}
                      r={3}
                      fill={s.color}
                    />
                  );
                })}
              </g>
            );
          })}

        {chartType === 'bar' &&
          rows.map((row, rIdx) => {
            const groupW = plotW / Math.max(1, rows.length);
            const barW = Math.max(8, (groupW - 16) / Math.max(1, series.length));
            return (
              <g key={row.category}>
                {series.map((s, sIdx) => {
                  const val = row.values[sIdx] ?? 0;
                  const barH = (val / maxVal) * plotH;
                  const x = pad.left + rIdx * groupW + 8 + sIdx * barW;
                  const y = pad.top + plotH - barH;
                  return (
                    <rect
                      key={`${row.category}-${s.label}`}
                      x={x}
                      y={y}
                      width={Math.max(4, barW - 3)}
                      height={barH}
                      rx={2}
                      fill={s.color}
                    />
                  );
                })}
              </g>
            );
          })}

        {rows.map((row, rIdx) => {
          const step = Math.max(1, Math.ceil(rows.length / 7));
          if (rIdx % step !== 0 && rIdx !== rows.length - 1) return null;
          const x =
            chartType === 'line'
              ? pad.left + (rows.length > 1 ? (rIdx / (rows.length - 1)) * plotW : plotW / 2)
              : pad.left + (rIdx + 0.5) * (plotW / Math.max(1, rows.length));
          return (
            <text
              key={`lbl-${row.category}`}
              x={x}
              y={svgHeight - 14}
              textAnchor="middle"
              fill="#334155"
              fontSize={11}
            >
              {row.category}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
