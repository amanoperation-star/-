import React from 'react';
import { AMAN_BRAND_COLORS, PresentationSlide, SlideChartData } from '../../types/presentation';
import { AMAN_LOGO_SVG, RAYA_TRIANGLE_SVG } from '../../utils/brandAssets';

interface SlideCanvasPreviewProps {
  slide: PresentationSlide;
  compact?: boolean;
}

const MiniSvgChart: React.FC<{ chart: SlideChartData; compact?: boolean }> = ({ chart, compact }) => {
  const maxVal = Math.max(1, ...chart.series.flatMap((s) => s.values));

  if (chart.chartType === 'column') {
    const svgW = 540;
    const svgH = compact ? 160 : 220;
    const padL = 42;
    const padR = 20;
    const padT = 32;
    const padB = 42;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const cats = chart.categories;
    const groupW = plotW / Math.max(1, cats.length);
    const barW = Math.min(34, (groupW * 0.62) / Math.max(1, chart.series.length));

    return (
      <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-full">
        <text x={svgW / 2} y={18} textAnchor="middle" fill="#595959" fontSize="13" fontWeight="600">
          {chart.chartTitle}
        </text>
        {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
          const y = padT + plotH - plotH * frac;
          const val = Math.round(maxVal * frac);
          return (
            <g key={idx}>
              <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#D9D9D9" strokeWidth="1" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fill="#64748B" fontSize="9">
                {val}
              </text>
            </g>
          );
        })}
        {cats.map((cat, cIdx) => {
          const gx = padL + cIdx * groupW + (groupW - barW * chart.series.length) / 2;
          return (
            <g key={cIdx}>
              {chart.series.map((ser, sIdx) => {
                const v = ser.values[cIdx] || 0;
                const bh = (v / maxVal) * plotH;
                const bx = gx + sIdx * barW;
                const by = padT + plotH - bh;
                return (
                  <g key={sIdx}>
                    <rect x={bx} y={by} width={Math.max(4, barW - 2)} height={bh} fill={ser.color} />
                    <text x={bx + (barW - 2) / 2} y={by - 4} textAnchor="middle" fill="#1E293B" fontSize="9.5" fontWeight="700">
                      {v}
                    </text>
                  </g>
                );
              })}
              <text x={padL + cIdx * groupW + groupW / 2} y={padT + plotH + 14} textAnchor="middle" fill="#475569" fontSize="9">
                {cat.length > 18 ? cat.slice(0, 16) + '..' : cat}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // Horizontal bar chart matching Pages 7, 9, 10, 12
  const svgW = 860;
  const svgH = compact ? 220 : 280;
  const labelW = 220;
  const padR = 45;
  const padT = 30;
  const padB = 26;
  const plotW = svgW - labelW - padR;
  const plotH = svgH - padT - padB;
  const cats = chart.categories;
  const rowH = plotH / Math.max(1, cats.length);
  const barH = Math.min(18, rowH * 0.56);

  return (
    <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-full">
      <text x={svgW / 2} y={18} textAnchor="middle" fill="#595959" fontSize="14" fontWeight="600">
        {chart.chartTitle}
      </text>
      {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
        const x = labelW + plotW * frac;
        const val = Math.round(maxVal * frac);
        return (
          <g key={idx}>
            <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#D9D9D9" strokeWidth="1" />
            <text x={x} y={padT + plotH + 14} textAnchor="middle" fill="#64748B" fontSize="9.5">
              {val}
            </text>
          </g>
        );
      })}
      {cats.map((cat, cIdx) => {
        const cy = padT + cIdx * rowH + rowH / 2;
        const val = chart.series[0]?.values[cIdx] || 0;
        const bw = (val / maxVal) * plotW;
        return (
          <g key={cIdx}>
            <text x={labelW - 10} y={cy + 3.5} textAnchor="end" fill="#334155" fontSize="10.5">
              {cat.length > 30 ? cat.slice(0, 28) + '..' : cat}
            </text>
            <rect
              x={labelW}
              y={cy - barH / 2}
              width={bw}
              height={barH}
              fill={chart.series[0]?.color || AMAN_BRAND_COLORS.chartBlue}
            />
            <text x={labelW + bw + 6} y={cy + 3.5} textAnchor="start" fill="#1E293B" fontSize="10.5" fontWeight="700">
              {val}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const SlideCanvasPreview: React.FC<SlideCanvasPreviewProps> = ({ slide, compact = false }) => {
  const isDark = slide.layout === 'cover' || slide.layout === 'divider' || slide.layout === 'closing';

  return (
    <div
      dir="ltr"
      className="relative w-full aspect-video overflow-hidden select-none shadow-md"
      style={{
        backgroundColor: isDark ? AMAN_BRAND_COLORS.navy : AMAN_BRAND_COLORS.white,
        fontFamily: "'Inter', 'Plus Jakarta Sans', Arial, sans-serif",
      }}
    >
      {/* Signature Turquoise Right-Side Geometric Arch on Dark Slides (matches c.jpg) */}
      {isDark && (
        <svg
          viewBox="0 0 1333 750"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <circle cx={1161} cy={495} r={281} fill={AMAN_BRAND_COLORS.turquoise} />
          <rect x={1160} y={214} width={175} height={538} fill={AMAN_BRAND_COLORS.turquoise} />
          <circle cx={1199} cy={534} r={135} fill={AMAN_BRAND_COLORS.navy} />
          <rect x={1198} y={399} width={138} height={270} fill={AMAN_BRAND_COLORS.navy} />
        </svg>
      )}

      {/* Top-Right RAYA Orange Triangle Logo */}
      <div
        className="absolute pointer-events-none"
        style={{ right: '3.6%', top: isDark ? '3.2%' : '2.2%', width: '5.1%', height: '11.3%' }}
        dangerouslySetInnerHTML={{ __html: RAYA_TRIANGLE_SVG }}
      />

      {/* Bottom-Left AMAN Wordmark Logo */}
      <div
        className="absolute pointer-events-none"
        style={{ left: '4.6%', bottom: isDark ? '6.6%' : '4.2%', width: '7.9%', height: '4.5%' }}
        dangerouslySetInnerHTML={{ __html: AMAN_LOGO_SVG }}
      />

      {/* COVER / DIVIDER CONTENT */}
      {(slide.layout === 'cover' || slide.layout === 'divider') && (
        <div className="relative z-10 h-full flex flex-col justify-center" style={{ paddingLeft: '5.1%', paddingRight: '38%' }}>
          <h2
            className="font-bold text-white leading-tight tracking-tight"
            style={{ fontSize: compact ? '13px' : 'clamp(20px, 3vw, 38px)' }}
          >
            {slide.title}
          </h2>
          <div
            className="bg-white/90"
            style={{
              width: '56%',
              height: compact ? '1px' : '1.5px',
              marginTop: compact ? '6px' : '14px',
              marginBottom: compact ? '5px' : '12px',
            }}
          />
          {slide.subtitle && (
            <p
              className="font-semibold"
              style={{
                color: slide.layout === 'cover' ? '#DCE4F7' : '#FFFFFF',
                fontSize: compact ? '7px' : 'clamp(10px, 1.25vw, 16px)',
              }}
            >
              {slide.subtitle}
            </p>
          )}
          {slide.slideNumberLabel && (
            <span
              className="absolute font-bold text-white"
              style={{
                right: '4.2%',
                bottom: '4.8%',
                fontSize: compact ? '7px' : '12px',
              }}
            >
              {slide.slideNumberLabel}
            </span>
          )}
        </div>
      )}

      {/* CLOSING SLIDE CONTENT (Matches Page 16) */}
      {slide.layout === 'closing' && (
        <div className="relative z-10 h-full">
          <div
            className="absolute font-medium"
            style={{
              left: '5.1%',
              top: '7.5%',
              color: AMAN_BRAND_COLORS.turquoise,
              fontSize: compact ? '6.5px' : '12px',
            }}
          >
            {slide.footerContact?.subsidiaryLabel || 'AMAN | Subsidiary'}
          </div>

          <div
            className="absolute font-bold text-white whitespace-pre-line leading-none"
            style={{
              left: '5.1%',
              top: '30%',
              fontSize: compact ? '16px' : 'clamp(28px, 4.2vw, 56px)',
            }}
          >
            {slide.title || 'THANK\nYOU'}
          </div>

          {slide.subtitle && (
            <div
              className="absolute"
              style={{
                left: '5.1%',
                top: '62%',
                color: '#DCE4F7',
                fontSize: compact ? '6px' : '13px',
              }}
            >
              {slide.subtitle}
            </div>
          )}

          {!compact && (
            <div
              className="absolute flex gap-6 text-[9.5px] leading-snug"
              style={{ left: '16%', bottom: '5.2%', color: '#DCE4F7' }}
            >
              <div>
                <div>{slide.footerContact?.phone || '+20 33 070 470'}</div>
                <div>{slide.footerContact?.website || 'www.aman.eg'}</div>
                <div>{slide.footerContact?.email || 'info@aman.eg'}</div>
              </div>
              <div>
                <div className="font-bold text-white">{slide.footerContact?.officeTitle || 'Cairo Office'}</div>
                <div>{slide.footerContact?.officeAddressLine1 || 'Head Office | AMAN Holding HQ – Plot 688, Block 20,'}</div>
                <div>{slide.footerContact?.officeAddressLine2 || "Hawd Swaris,EL Qamar El Sena'i – Degla – Maadi – Cairo"}</div>
              </div>
            </div>
          )}

          {slide.slideNumberLabel && (
            <span
              className="absolute font-bold text-white"
              style={{ right: '4.2%', bottom: '4.8%', fontSize: compact ? '7px' : '12px' }}
            >
              {slide.slideNumberLabel}
            </span>
          )}
        </div>
      )}

      {/* WHITE CONTENT SLIDES */}
      {!isDark && (
        <div className="relative z-10 h-full flex flex-col" style={{ padding: compact ? '3% 2.5% 9% 2.5%' : '2.6% 2.2% 8.5% 2.2%' }}>
          {/* Split-weight Header */}
          <div
            className="truncate pr-12"
            style={{
              color: AMAN_BRAND_COLORS.navy,
              fontSize: compact ? '9px' : 'clamp(14px, 1.75vw, 23px)',
              marginBottom: compact ? '4px' : '12px',
            }}
          >
            {slide.titlePrefix && <span className="font-normal">{slide.titlePrefix}</span>}
            <span className="font-bold">{slide.title}</span>
          </div>

          {/* Executive Summary Layout */}
          {slide.layout === 'executive_summary' && (
            <div className="flex-1 flex flex-col gap-2 overflow-hidden">
              {slide.kpiCards && (
                <div className="grid grid-cols-6 gap-1.5">
                  {slide.kpiCards.map((k, idx) => (
                    <div
                      key={idx}
                      className="text-center border relative"
                      style={{
                        backgroundColor: AMAN_BRAND_COLORS.tableRowAltIce,
                        borderColor: AMAN_BRAND_COLORS.tableHeaderNavy,
                        padding: compact ? '2px' : '6px 4px',
                      }}
                    >
                      <div style={{ backgroundColor: k.accentColor, height: compact ? '2px' : '4px' }} className="w-full absolute top-0 left-0" />
                      <div
                        className="font-bold tabular-nums"
                        style={{ color: AMAN_BRAND_COLORS.navy, fontSize: compact ? '9px' : '20px', marginTop: compact ? '1px' : '3px' }}
                      >
                        {k.value}
                      </div>
                      <div
                        className="font-bold truncate"
                        style={{ color: '#334155', fontSize: compact ? '4.5px' : '9.5px' }}
                      >
                        {k.label}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {slide.bullets && slide.bullets.length > 0 && !compact && (
                <div className="bg-slate-50 border border-slate-300 px-3 py-2 space-y-1">
                  {slide.bullets.map((b, i) => (
                    <div key={i} className="text-[10.5px] text-slate-900 leading-snug flex items-start gap-2">
                      <span className="text-[#062A46] font-bold">▪</span>
                      <span dir="auto">{b}</span>
                    </div>
                  ))}
                </div>
              )}

              {slide.tableHeaders && slide.tableRows && !compact && (
                <div className="overflow-hidden">
                  <table className="w-full border-collapse text-center">
                    <thead>
                      <tr>
                        {slide.tableHeaders.map((h, hi) => (
                          <th
                            key={hi}
                            className="text-white font-bold border px-1.5 py-1 text-[10px]"
                            style={{
                              backgroundColor: AMAN_BRAND_COLORS.tableHeaderNavy,
                              borderColor: AMAN_BRAND_COLORS.tableHeaderNavy,
                              width: slide.tableColumnWidths ? `${slide.tableColumnWidths[hi]}%` : undefined,
                            }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {slide.tableRows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td
                              key={ci}
                              dir="auto"
                              className="font-semibold text-slate-900 border px-1.5 py-1 text-[9.5px]"
                              style={{
                                backgroundColor: ri % 2 === 0 ? AMAN_BRAND_COLORS.tableRowIce : AMAN_BRAND_COLORS.tableRowAltIce,
                                borderColor: AMAN_BRAND_COLORS.tableHeaderNavy,
                              }}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Data Table Layout (Matches Pages 3, 4, 5) */}
          {slide.layout === 'table' && slide.tableHeaders && slide.tableRows && (
            <div className="flex-1 overflow-hidden">
              <table className="w-full border-collapse text-center table-fixed">
                <thead>
                  <tr>
                    {slide.tableHeaders.map((h, hi) => (
                      <th
                        key={hi}
                        className="text-white font-bold border px-1 py-1"
                        style={{
                          backgroundColor: AMAN_BRAND_COLORS.tableHeaderNavy,
                          borderColor: AMAN_BRAND_COLORS.tableHeaderNavy,
                          fontSize: compact ? '4.8px' : '10.5px',
                          width: slide.tableColumnWidths ? `${slide.tableColumnWidths[hi]}%` : undefined,
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {slide.tableRows.slice(0, compact ? 5 : undefined).map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          dir="auto"
                          className="font-semibold text-slate-900 border px-1 py-1 align-middle break-words"
                          style={{
                            backgroundColor: ri % 2 === 0 ? AMAN_BRAND_COLORS.tableRowIce : AMAN_BRAND_COLORS.tableRowAltIce,
                            borderColor: AMAN_BRAND_COLORS.tableHeaderNavy,
                            fontSize: compact ? '4.2px' : slide.tableRows!.length > 6 ? '9px' : '10px',
                            lineHeight: compact ? '1.1' : '1.25',
                          }}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Chart Layout (Matches Pages 7, 9, 10, 12, 14) */}
          {slide.layout === 'chart' && slide.chart && (
            <div className="flex-1 flex flex-col gap-1 overflow-hidden">
              {slide.secondaryChart && (
                <div className="h-[36%] w-[46%]">
                  <MiniSvgChart chart={slide.secondaryChart} compact={compact} />
                </div>
              )}
              <div className={slide.secondaryChart ? 'h-[64%] w-full' : 'h-full w-full'}>
                <MiniSvgChart chart={slide.chart} compact={compact} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
