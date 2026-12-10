/**
 * @fileoverview Accessible Google Charts wrapper supporting LineChart and ColumnChart
 * with ResizeObserver auto-fitting for mobile viewports, responsive SVG fallback when
 * offline/in jsdom tests, and a mandatory WCAG 2.1 AA "View Data Table" toggle.
 */

import { useEffect, useId, useRef, useState } from 'react';

export interface ChartSeriesColumn {
  label: string;
  color: string;
  dashed?: boolean;
}

export interface ChartDataRow {
  category: string;
  values: number[];
}

export interface AccessibleGoogleChartProps {
  title: string;
  subtitle?: string;
  ariaLabel: string;
  chartType: 'line' | 'bar';
  xAxisLabel: string;
  yAxisLabel: string;
  series: ChartSeriesColumn[];
  rows: ChartDataRow[];
  height?: number;
}

interface GoogleChartsNamespace {
  charts: {
    load: (version: string, settings: { packages: string[] }) => void;
    setOnLoadCallback: (callback: () => void) => void;
  };
  visualization?: {
    arrayToDataTable: (data: Array<Array<string | number>>) => unknown;
    LineChart: new (element: HTMLElement) => {
      draw: (data: unknown, options: Record<string, unknown>) => void;
    };
    ColumnChart: new (element: HTMLElement) => {
      draw: (data: unknown, options: Record<string, unknown>) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleChartsNamespace;
  }
}

let googleChartsReadyPromise: Promise<boolean> | null = null;

function loadGoogleCharts(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.google?.charts) {
    return Promise.resolve(false);
  }
  if (window.google.visualization) {
    return Promise.resolve(true);
  }
  if (!googleChartsReadyPromise) {
    googleChartsReadyPromise = new Promise<boolean>((resolve) => {
      try {
        window.google?.charts.load('current', { packages: ['corechart'] });
        window.google?.charts.setOnLoadCallback(() => {
          resolve(Boolean(window.google?.visualization));
        });
        window.setTimeout(() => {
          resolve(Boolean(window.google?.visualization));
        }, 2500);
      } catch {
        resolve(false);
      }
    });
  }
  return googleChartsReadyPromise;
}

/**
 * Renders a responsive Google Chart (Line or Column) that adapts cleanly to narrow
 * smartphone viewports via ResizeObserver, with a crisp SVG fallback and accessible
 * "View Data Table" toggle.
 */
export function AccessibleGoogleChart({
  title,
  subtitle,
  ariaLabel,
  chartType,
  xAxisLabel,
  yAxisLabel,
  series,
  rows,
  height = 280,
}: AccessibleGoogleChartProps) {
  const [showTable, setShowTable] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const headingId = useId();

  useEffect(() => {
    let active = true;
    void loadGoogleCharts().then((ready) => {
      if (active) setGoogleReady(ready);
    });
    return () => {
      active = false;
    };
  }, []);

  // Track container width changes so Google Charts redraw cleanly on mobile/portrait/landscape
  useEffect(() => {
    const node = wrapperRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;

    let timer: number | undefined;
    const observer = new ResizeObserver((entries) => {
      const nextWidth = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (nextWidth <= 0) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setContainerWidth((prev) => (Math.abs(prev - nextWidth) > 4 ? nextWidth : prev));
      }, 100);
    });
    observer.observe(node);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const isCompact = containerWidth > 0 && containerWidth < 500;
  const effectiveHeight = isCompact ? Math.min(height, 240) : height;

  useEffect(() => {
    if (!googleReady || showTable || !containerRef.current || !window.google?.visualization) {
      return;
    }
    if (rows.length === 0) return;

    const header: Array<string | number> = [xAxisLabel, ...series.map((s) => s.label)];
    const tableArray: Array<Array<string | number>> = [
      header,
      ...rows.map((r) => [r.category, ...r.values]),
    ];

    try {
      const dataTable = window.google.visualization.arrayToDataTable(tableArray);
      const chartOptions: Record<string, unknown> = {
        width: containerWidth > 0 ? containerWidth : '100%',
        height: effectiveHeight,
        backgroundColor: '#FFFFFF',
        fontName: 'Roboto',
        fontSize: isCompact ? 10 : 12,
        colors: series.map((s) => s.color),
        chartArea: {
          left: isCompact ? 42 : 56,
          right: isCompact ? 12 : 20,
          top: isCompact ? 28 : 24,
          bottom: isCompact ? 44 : 52,
          width: '100%',
        },
        legend: {
          position: 'top',
          alignment: 'start',
          maxLines: 2,
          textStyle: { color: '#334155', fontSize: isCompact ? 10 : 12 },
        },
        hAxis: {
          title: isCompact ? '' : xAxisLabel,
          textStyle: { color: '#334155', fontSize: isCompact ? 10 : 11 },
          titleTextStyle: { color: '#334155', italic: false, fontSize: 12 },
          gridlines: { color: '#E2E8F0' },
        },
        vAxis: {
          title: isCompact ? '' : yAxisLabel,
          minValue: 0,
          textStyle: { color: '#334155', fontSize: isCompact ? 10 : 11 },
          titleTextStyle: { color: '#334155', italic: false, fontSize: 12 },
          gridlines: { color: '#E2E8F0' },
        },
        lineWidth: 2.5,
        series: series.reduce<Record<number, Record<string, unknown>>>((acc, s, idx) => {
          if (s.dashed) {
            acc[idx] = { lineDashStyle: [6, 4], lineWidth: 2 };
          }
          return acc;
        }, {}),
      };

      const ChartCtor =
        chartType === 'line'
          ? window.google.visualization.LineChart
          : window.google.visualization.ColumnChart;
      const chart = new ChartCtor(containerRef.current);
      chart.draw(dataTable, chartOptions);
    } catch (err: unknown) {
      console.error('Google Charts draw fallback triggered:', err);
      setGoogleReady(false);
    }
  }, [
    googleReady,
    showTable,
    chartType,
    xAxisLabel,
    yAxisLabel,
    series,
    rows,
    effectiveHeight,
    containerWidth,
    isCompact,
  ]);

  // Compute bounds for built-in SVG fallback
  const maxVal = Math.max(1, ...rows.flatMap((r) => r.values));
  const svgWidth = 680;
  const svgHeight = effectiveHeight;
  const pad = { top: 24, right: 20, bottom: 42, left: 52 };
  const plotW = svgWidth - pad.left - pad.right;
  const plotH = svgHeight - pad.top - pad.bottom;

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 id={headingId} className="text-sm font-bold text-[#0F172A] sm:text-base">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs leading-relaxed text-[#475569] sm:text-sm">
              {subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          aria-pressed={showTable}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#E2E8F0] whitespace-nowrap shrink-0 sm:w-auto"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {showTable ? 'show_chart' : 'table_chart'}
          </span>
          <span>{showTable ? 'View Chart' : 'View Data Table'}</span>
        </button>
      </div>

      {showTable ? (
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <caption className="mb-2 text-left text-xs font-medium text-[#475569]">
              {ariaLabel}
            </caption>
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                <th scope="col" className="px-2.5 py-2 sm:px-3 sm:py-2.5">
                  {xAxisLabel}
                </th>
                {series.map((col) => (
                  <th
                    key={col.label}
                    scope="col"
                    className="px-2.5 py-2 text-right sm:px-3 sm:py-2.5"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.category}
                  className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]"
                >
                  <td className="px-2.5 py-2 font-medium text-[#0F172A] sm:px-3">
                    {row.category}
                  </td>
                  {row.values.map((val, idx) => (
                    <td
                      key={`${row.category}-${series[idx]?.label ?? idx}`}
                      className="px-2.5 py-2 text-right font-mono-tabular text-[#0F172A] sm:px-3"
                    >
                      {val.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={wrapperRef} role="img" aria-label={ariaLabel} className="w-full min-w-0">
          {googleReady ? (
            <div
              ref={containerRef}
              className="w-full max-w-full overflow-hidden"
              style={{ minHeight: `${effectiveHeight}px` }}
            />
          ) : (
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
                      <text
                        x={pad.left - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#475569"
                        fontSize={11}
                      >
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
                      ? pad.left +
                        (rows.length > 1 ? (rIdx / (rows.length - 1)) * plotW : plotW / 2)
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
          )}
        </div>
      )}
    </section>
  );
}
