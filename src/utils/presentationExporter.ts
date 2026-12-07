import PptxGenJS from 'pptxgenjs';
import { jsPDF } from 'jspdf';
import {
  AMAN_BRAND_COLORS,
  PresentationSlide,
} from '../types/presentation';
import { getBrandLogoPngs } from './brandAssets';

const stripHash = (hex: string) => hex.replace(/^#/, '');

export interface SlideValidationReport {
  isValid: boolean;
  aspectRatio: '16:9';
  visibleSlideCount: number;
  warnings: string[];
}

export function validatePresentationSlides(slides: PresentationSlide[]): SlideValidationReport {
  const visible = slides.filter((s) => !s.hidden);
  const warnings: string[] = [];

  if (visible.length === 0) {
    warnings.push('No visible slides selected for export.');
  }

  visible.forEach((s, idx) => {
    if (!s.title?.trim()) {
      warnings.push(`Slide ${idx + 1}: Title is empty.`);
    }
    if (s.layout === 'table' && s.tableRows && s.tableRows.length > 9) {
      warnings.push(`Slide ${idx + 1} (${s.title}): Contains ${s.tableRows.length} rows; consider splitting to avoid crowding.`);
    }
  });

  return {
    isValid: visible.length > 0,
    aspectRatio: '16:9',
    visibleSlideCount: visible.length,
    warnings,
  };
}

export function buildExportFileBaseName(title: string, reportingPeriod: string): string {
  const safeTitle = (title || 'Operations_Review')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const safePeriod = (reportingPeriod || new Date().toISOString().slice(0, 10))
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${safeTitle}_${safePeriod}`;
}

function addDarkMotifShapes(pptx: PptxGenJS, slide: PptxGenJS.Slide) {
  const navy = stripHash(AMAN_BRAND_COLORS.navy);
  const teal = stripHash(AMAN_BRAND_COLORS.turquoise);

  // Outer turquoise geometric D-arch anchored on the right edge (matches c.jpg)
  slide.addShape(pptx.ShapeType.ellipse, {
    x: 8.80,
    y: 2.14,
    w: 5.62,
    h: 5.62,
    fill: { color: teal },
    line: { color: teal, width: 0 },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 11.60,
    y: 2.14,
    w: 1.75,
    h: 5.38,
    fill: { color: teal },
    line: { color: teal, width: 0 },
  });

  // Inner dark navy cutout
  slide.addShape(pptx.ShapeType.ellipse, {
    x: 10.64,
    y: 3.99,
    w: 2.70,
    h: 2.70,
    fill: { color: navy },
    line: { color: navy, width: 0 },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 11.98,
    y: 3.99,
    w: 1.38,
    h: 2.70,
    fill: { color: navy },
    line: { color: navy, width: 0 },
  });
}

function addLogosToSlide(
  slide: PptxGenJS.Slide,
  amanPng: string,
  rayaPng: string,
  isDark: boolean
) {
  if (rayaPng) {
    slide.addImage({
      data: rayaPng,
      x: 12.16,
      y: isDark ? 0.24 : 0.16,
      w: 0.68,
      h: 0.85,
    });
  }
  if (amanPng) {
    slide.addImage({
      data: amanPng,
      x: 0.62,
      y: isDark ? 6.66 : 6.84,
      w: 1.05,
      h: 0.34,
    });
  }
}

export async function exportPresentationToPptx(
  slides: PresentationSlide[],
  fileBaseName: string,
  presentationTitle: string
): Promise<void> {
  const visibleSlides = slides.filter((s) => !s.hidden);
  if (visibleSlides.length === 0) {
    throw new Error('لا توجد شرائح ظاهرة للتصدير');
  }

  const { amanPng, rayaPng } = await getBrandLogoPngs();
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 in x 7.5 in (16:9)
  pptx.title = presentationTitle || 'Operations Review';
  pptx.author = 'AMAN Operations Review Generator';

  const navy = stripHash(AMAN_BRAND_COLORS.navy);
  const teal = stripHash(AMAN_BRAND_COLORS.turquoise);
  const tableHdr = stripHash(AMAN_BRAND_COLORS.tableHeaderNavy);
  const tableRowA = stripHash(AMAN_BRAND_COLORS.tableRowIce);
  const tableRowB = stripHash(AMAN_BRAND_COLORS.tableRowAltIce);
  const white = 'FFFFFF';

  for (const s of visibleSlides) {
    const slide = pptx.addSlide();

    if (s.layout === 'cover' || s.layout === 'divider') {
      slide.background = { color: navy };
      addDarkMotifShapes(pptx, slide);
      addLogosToSlide(slide, amanPng, rayaPng, true);

      // Main white title
      slide.addText(s.title, {
        x: 0.68,
        y: 2.95,
        w: 7.4,
        h: 1.05,
        fontFace: 'Inter',
        fontSize: 42,
        bold: true,
        color: white,
        valign: 'bottom',
      });

      // Signature thin white divider line
      slide.addShape(pptx.ShapeType.line, {
        x: 0.65,
        y: 4.12,
        w: 4.35,
        h: 0,
        line: { color: white, width: 1.2 },
      });

      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 0.70,
          y: 4.28,
          w: 7.2,
          h: 0.55,
          fontFace: 'Inter',
          fontSize: 16,
          bold: true,
          color: s.layout === 'cover' ? 'DCE4F7' : white,
          valign: 'top',
        });
      }

      if (s.slideNumberLabel) {
        slide.addText(s.slideNumberLabel, {
          x: 12.25,
          y: 6.88,
          w: 0.6,
          h: 0.35,
          fontFace: 'Inter',
          fontSize: 12,
          bold: true,
          color: white,
          align: 'right',
        });
      }
      continue;
    }

    if (s.layout === 'closing') {
      slide.background = { color: navy };
      addDarkMotifShapes(pptx, slide);
      addLogosToSlide(slide, amanPng, rayaPng, true);

      const fc = s.footerContact;
      slide.addText(fc?.subsidiaryLabel || 'AMAN | Subsidiary', {
        x: 0.68,
        y: 0.56,
        w: 4.0,
        h: 0.35,
        fontFace: 'Inter',
        fontSize: 12,
        color: teal,
      });

      slide.addText(s.title || 'THANK\nYOU', {
        x: 0.68,
        y: 2.25,
        w: 5.5,
        h: 2.2,
        fontFace: 'Inter',
        fontSize: 60,
        bold: true,
        color: white,
        valign: 'middle',
      });

      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 0.68,
          y: 4.55,
          w: 6.5,
          h: 0.45,
          fontFace: 'Inter',
          fontSize: 13,
          color: 'DCE4F7',
        });
      }

      // Contact info block next to AMAN bottom-left logo (exact Page 16 placement)
      slide.addText(
        [
          { text: `${fc?.phone || '+20 33 070 470'}\n`, options: { color: 'DCE4F7', fontSize: 9.5 } },
          { text: `${fc?.website || 'www.aman.eg'}\n`, options: { color: 'DCE4F7', fontSize: 9.5 } },
          { text: fc?.email || 'info@aman.eg', options: { color: 'DCE4F7', fontSize: 9.5 } },
        ],
        {
          x: 2.15,
          y: 6.38,
          w: 1.7,
          h: 0.72,
          fontFace: 'Inter',
          valign: 'top',
        }
      );

      slide.addText(
        [
          { text: `${fc?.officeTitle || 'Cairo Office'}\n`, options: { color: white, bold: true, fontSize: 9.5 } },
          { text: `${fc?.officeAddressLine1 || 'Head Office | AMAN Holding HQ – Plot 688, Block 20,'}\n`, options: { color: 'DCE4F7', fontSize: 9 } },
          { text: fc?.officeAddressLine2 || "Hawd Swaris,EL Qamar El Sena'i – Degla – Maadi – Cairo", options: { color: 'DCE4F7', fontSize: 9 } },
        ],
        {
          x: 3.95,
          y: 6.38,
          w: 4.6,
          h: 0.72,
          fontFace: 'Inter',
          valign: 'top',
        }
      );

      if (s.slideNumberLabel) {
        slide.addText(s.slideNumberLabel, {
          x: 12.25,
          y: 6.88,
          w: 0.6,
          h: 0.35,
          fontFace: 'Inter',
          fontSize: 12,
          bold: true,
          color: white,
          align: 'right',
        });
      }
      continue;
    }

    // WHITE CONTENT SLIDES (executive_summary, table, chart)
    slide.background = { color: white };
    addLogosToSlide(slide, amanPng, rayaPng, false);

    // Split-weight header matching Operations Review Page 3/5/14
    const titleRuns: PptxGenJS.TextProps[] = [];
    if (s.titlePrefix) {
      titleRuns.push({
        text: s.titlePrefix,
        options: { fontFace: 'Inter', fontSize: 22, bold: false, color: navy },
      });
    }
    titleRuns.push({
      text: s.title,
      options: { fontFace: 'Inter', fontSize: 22, bold: true, color: navy },
    });

    slide.addText(titleRuns, {
      x: 0.28,
      y: 0.22,
      w: 11.4,
      h: 0.55,
      valign: 'middle',
    });

    if (s.layout === 'executive_summary') {
      // KPI Strip
      const cards = s.kpiCards || [];
      const cardCount = cards.length || 1;
      const totalW = 12.75;
      const gap = 0.16;
      const cardW = (totalW - gap * (cardCount - 1)) / cardCount;

      cards.forEach((k, idx) => {
        const kx = 0.28 + idx * (cardW + gap);
        const accent = stripHash(k.accentColor || AMAN_BRAND_COLORS.blue);
        slide.addShape(pptx.ShapeType.rect, {
          x: kx,
          y: 0.95,
          w: cardW,
          h: 1.05,
          fill: { color: tableRowB },
          line: { color: tableHdr, width: 0.75 },
        });
        slide.addShape(pptx.ShapeType.rect, {
          x: kx,
          y: 0.95,
          w: cardW,
          h: 0.08,
          fill: { color: accent },
          line: { color: accent, width: 0 },
        });
        slide.addText(String(k.value), {
          x: kx,
          y: 1.12,
          w: cardW,
          h: 0.48,
          fontFace: 'Inter',
          fontSize: 24,
          bold: true,
          color: navy,
          align: 'center',
        });
        slide.addText(k.label, {
          x: kx + 0.05,
          y: 1.62,
          w: cardW - 0.1,
          h: 0.32,
          fontFace: 'Inter',
          fontSize: 9.5,
          bold: true,
          color: '334155',
          align: 'center',
        });
      });

      // Key Management Takeaways Box
      const bullets = s.bullets || [];
      if (bullets.length > 0) {
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.28,
          y: 2.18,
          w: 12.75,
          h: s.tableRows && s.tableRows.length > 0 ? 2.15 : 4.2,
          fill: { color: 'F8FAFC' },
          line: { color: 'CBD5E1', width: 0.75 },
        });
        const bulletRuns: PptxGenJS.TextProps[] = bullets.map((b) => ({
          text: `${b}\n`,
          options: {
            fontFace: 'Inter',
            fontSize: 11,
            color: '0F172A',
            bullet: { code: '25AA' },
            paraSpaceAfter: 5,
          },
        }));
        slide.addText(bulletRuns, {
          x: 0.45,
          y: 2.28,
          w: 12.4,
          h: s.tableRows && s.tableRows.length > 0 ? 1.95 : 3.95,
          valign: 'top',
        });
      }

      // Top Impacted Services Summary Table
      if (s.tableHeaders && s.tableRows && s.tableRows.length > 0) {
        const colWidths = (s.tableColumnWidths || s.tableHeaders.map(() => 100 / s.tableHeaders!.length)).map(
          (pct) => (pct / 100) * 12.75
        );
        const cellMargin: [number, number, number, number] = [4, 5, 4, 5];
        const tblRows: PptxGenJS.TableRow[] = [
          s.tableHeaders.map((h) => ({
            text: h,
            options: {
              fill: { color: tableHdr },
              color: white,
              bold: true,
              fontFace: 'Inter',
              fontSize: 10.5,
              align: 'center' as const,
              valign: 'middle' as const,
              margin: cellMargin,
            },
          })),
          ...s.tableRows.map((row, rIdx) =>
            row.map((cell) => ({
              text: cell,
              options: {
                fill: { color: rIdx % 2 === 0 ? tableRowA : tableRowB },
                color: '111827',
                bold: true,
                fontFace: 'Inter',
                fontSize: 10,
                align: 'center' as const,
                valign: 'middle' as const,
                margin: cellMargin,
              },
            }))
          ),
        ];

        slide.addTable(tblRows, {
          x: 0.28,
          y: 4.50,
          w: 12.75,
          colW: colWidths,
          border: { pt: 0.75, color: tableHdr },
          rowH: 0.42,
        });
      }
      continue;
    }

    if (s.layout === 'table' && s.tableHeaders && s.tableRows) {
      const tableWidth = 12.78;
      const colWidths = (
        s.tableColumnWidths || s.tableHeaders.map(() => 100 / s.tableHeaders!.length)
      ).map((pct) => (pct / 100) * tableWidth);

      const rowCount = s.tableRows.length;
      const bodyFontSize = rowCount <= 4 ? 10.5 : rowCount <= 6 ? 9.5 : 9;
      const availableH = 5.50;
      const headerH = 0.44;
      const rowH = Math.min(0.88, Math.max(0.45, (availableH - headerH) / Math.max(1, rowCount)));
      const cellMargin: [number, number, number, number] = [4, 5, 4, 5];

      const tblRows: PptxGenJS.TableRow[] = [
        s.tableHeaders.map((h) => ({
          text: h,
          options: {
            fill: { color: tableHdr },
            color: white,
            bold: true,
            fontFace: 'Inter',
            fontSize: 11,
            align: 'center' as const,
            valign: 'middle' as const,
            margin: cellMargin,
          },
        })),
        ...s.tableRows.map((row, rIdx) =>
          row.map((cell) => ({
            text: cell,
            options: {
              fill: { color: rIdx % 2 === 0 ? tableRowA : tableRowB },
              color: '111827',
              bold: true,
              fontFace: 'Inter',
              fontSize: bodyFontSize,
              align: 'center' as const,
              valign: 'middle' as const,
              margin: cellMargin,
            },
          }))
        ),
      ];

      slide.addTable(tblRows, {
        x: 0.25,
        y: 1.05,
        w: tableWidth,
        colW: colWidths,
        border: { pt: 0.75, color: tableHdr },
        rowH: [headerH, ...s.tableRows.map(() => rowH)],
      });
      continue;
    }

    if (s.layout === 'chart' && s.chart) {
      const renderNativeChart = (
        chartData: NonNullable<PresentationSlide['chart']>,
        x: number,
        y: number,
        w: number,
        h: number
      ) => {
        const seriesPayload = chartData.series.map((ser) => ({
          name: ser.name,
          labels: chartData.categories,
          values: ser.values,
        }));

        slide.addChart(pptx.ChartType.bar, seriesPayload, {
          x,
          y,
          w,
          h,
          barDir: chartData.chartType === 'bar' ? 'bar' : 'col',
          barGrouping: 'clustered',
          chartColors: chartData.series.map((ser) => stripHash(ser.color)),
          showTitle: true,
          title: chartData.chartTitle,
          titleColor: '595959',
          titleFontFace: 'Inter',
          titleFontSize: 16,
          showValue: true,
          dataLabelPosition: 'outEnd',
          dataLabelColor: '333333',
          dataLabelFontFace: 'Inter',
          dataLabelFontSize: 10,
          dataLabelFontBold: true,
          catAxisLabelColor: '475569',
          catAxisLabelFontFace: 'Inter',
          catAxisLabelFontSize: 10,
          valAxisLabelColor: '475569',
          valAxisLabelFontFace: 'Inter',
          valAxisLabelFontSize: 10,
          valGridLine: { color: 'D9D9D9', size: 0.75 },
          catGridLine: { style: 'none' },
          showLegend: chartData.series.length > 1,
          legendPos: 'b',
          legendFontSize: 10,
        });
      };

      if (s.secondaryChart) {
        // Matches Page 7 / Page 9 / Page 10 / Page 12 dual chart layout: top summary column chart + bottom wide horizontal bar chart!
        renderNativeChart(s.secondaryChart, 0.35, 0.90, 5.2, 2.15);
        renderNativeChart(s.chart, 0.35, 3.15, 12.6, 3.55);
      } else {
        renderNativeChart(s.chart, 0.45, 1.05, 12.4, 5.55);
      }
    }
  }

  await pptx.writeFile({ fileName: `${fileBaseName}.pptx` });
}

// =========================================================================
// Deterministic 1920x1080 Canvas -> 16:9 Vector-Sharp PDF Exporter
// Avoids html2canvas Tailwind v4 oklch() issues & guarantees zero clipping
// =========================================================================

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function drawDarkArchCanvas(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const sx = W / 13.333;
  const sy = H / 7.5;

  // Outer turquoise arch
  ctx.save();
  ctx.fillStyle = AMAN_BRAND_COLORS.turquoise;
  ctx.beginPath();
  ctx.arc((8.80 + 2.81) * sx, (2.14 + 2.81) * sy, 2.81 * sx, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(11.60 * sx, 2.14 * sy, 1.75 * sx, 5.38 * sy);

  // Inner navy cutout
  ctx.fillStyle = AMAN_BRAND_COLORS.navy;
  ctx.beginPath();
  ctx.arc((10.64 + 1.35) * sx, (3.99 + 1.35) * sy, 1.35 * sx, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(11.98 * sx, 3.99 * sy, 1.38 * sx, 2.70 * sy);
  ctx.restore();
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCanvasChart(
  ctx: CanvasRenderingContext2D,
  chart: NonNullable<PresentationSlide['chart']>,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  // Chart Title
  ctx.fillStyle = AMAN_BRAND_COLORS.slateText;
  ctx.font = '600 26px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(chart.chartTitle, x + w / 2, y + 28);

  const cats = chart.categories;
  const series = chart.series;
  const maxVal = Math.max(1, ...series.flatMap((s) => s.values));

  if (chart.chartType === 'column') {
    const plotX = x + 80;
    const plotY = y + 55;
    const plotW = w - 120;
    const plotH = h - 120;

    // Gridlines
    const steps = 4;
    ctx.strokeStyle = AMAN_BRAND_COLORS.gridLine;
    ctx.lineWidth = 1.2;
    ctx.fillStyle = '#475569';
    ctx.font = '18px Inter, Arial, sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const gy = plotY + plotH - (plotH * i) / steps;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
      ctx.fillText(String(val), plotX - 12, gy + 6);
    }

    const groupW = plotW / Math.max(1, cats.length);
    const barW = Math.min(72, (groupW * 0.65) / Math.max(1, series.length));

    cats.forEach((cat, cIdx) => {
      const groupStart = plotX + cIdx * groupW + (groupW - barW * series.length) / 2;
      series.forEach((ser, sIdx) => {
        const val = ser.values[cIdx] || 0;
        const barH = (val / maxVal) * plotH;
        const bx = groupStart + sIdx * barW;
        const by = plotY + plotH - barH;
        ctx.fillStyle = ser.color || AMAN_BRAND_COLORS.chartBlue;
        ctx.fillRect(bx, by, barW - 4, barH);

        ctx.fillStyle = '#1E293B';
        ctx.font = 'bold 18px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(val), bx + (barW - 4) / 2, by - 8);
      });

      ctx.fillStyle = '#475569';
      ctx.font = '17px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cat.length > 22 ? cat.slice(0, 20) + '..' : cat, plotX + cIdx * groupW + groupW / 2, plotY + plotH + 26);
    });
  } else {
    // Horizontal Bar Chart matching Pages 7, 9, 10, 12
    const labelColW = Math.min(340, w * 0.30);
    const plotX = x + labelColW;
    const plotY = y + 55;
    const plotW = w - labelColW - 80;
    const plotH = h - 90;

    // Vertical gridlines
    const steps = 5;
    ctx.strokeStyle = AMAN_BRAND_COLORS.gridLine;
    ctx.lineWidth = 1.2;
    ctx.fillStyle = '#475569';
    ctx.font = '17px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const gx = plotX + (plotW * i) / steps;
      ctx.beginPath();
      ctx.moveTo(gx, plotY);
      ctx.lineTo(gx, plotY + plotH);
      ctx.stroke();
      ctx.fillText(String(val), gx, plotY + plotH + 24);
    }

    const rowH = plotH / Math.max(1, cats.length);
    const barH = Math.min(26, rowH * 0.58);

    cats.forEach((cat, cIdx) => {
      const cy = plotY + cIdx * rowH + rowH / 2;
      ctx.fillStyle = '#334155';
      ctx.font = '17px Inter, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(cat.length > 36 ? cat.slice(0, 34) + '..' : cat, plotX - 14, cy + 6);

      const val = series[0]?.values[cIdx] || 0;
      const bw = (val / maxVal) * plotW;
      ctx.fillStyle = series[0]?.color || AMAN_BRAND_COLORS.chartBlue;
      ctx.fillRect(plotX, cy - barH / 2, bw, barH);

      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 17px Inter, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(val), plotX + bw + 10, cy + 6);
    });
  }

  ctx.restore();
}

export async function exportPresentationToPdf(
  slides: PresentationSlide[],
  fileBaseName: string
): Promise<void> {
  const visibleSlides = slides.filter((s) => !s.hidden);
  if (visibleSlides.length === 0) {
    throw new Error('لا توجد شرائح ظاهرة للتصدير');
  }

  const { amanPng, rayaPng } = await getBrandLogoPngs();
  const [amanImg, rayaImg] = await Promise.all([
    loadImageElement(amanPng),
    loadImageElement(rayaPng),
  ]);

  const W = 1920;
  const H = 1080;
  const sx = W / 13.333;
  const sy = H / 7.5;

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'in',
    format: [13.333, 7.5],
  });

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  visibleSlides.forEach((s, index) => {
    if (index > 0) pdf.addPage([13.333, 7.5], 'landscape');

    ctx.clearRect(0, 0, W, H);

    const isDark = s.layout === 'cover' || s.layout === 'divider' || s.layout === 'closing';
    ctx.fillStyle = isDark ? AMAN_BRAND_COLORS.navy : AMAN_BRAND_COLORS.white;
    ctx.fillRect(0, 0, W, H);

    if (isDark) {
      drawDarkArchCanvas(ctx, W, H);
    }

    if (rayaImg) {
      ctx.drawImage(rayaImg, 12.16 * sx, (isDark ? 0.24 : 0.16) * sy, 0.68 * sx, 0.85 * sy);
    }
    if (amanImg) {
      ctx.drawImage(amanImg, 0.62 * sx, (isDark ? 6.66 : 6.84) * sy, 1.05 * sx, 0.34 * sy);
    }

    if (s.layout === 'cover' || s.layout === 'divider') {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 76px Inter, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(s.title, 0.68 * sx, 3.85 * sy);

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0.65 * sx, 4.12 * sy);
      ctx.lineTo(5.0 * sx, 4.12 * sy);
      ctx.stroke();

      if (s.subtitle) {
        ctx.fillStyle = s.layout === 'cover' ? '#DCE4F7' : '#FFFFFF';
        ctx.font = 'bold 28px Inter, Arial, sans-serif';
        ctx.fillText(s.subtitle, 0.70 * sx, 4.60 * sy);
      }

      if (s.slideNumberLabel) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 22px Inter, Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(s.slideNumberLabel, 12.75 * sx, 7.12 * sy);
      }
    } else if (s.layout === 'closing') {
      const fc = s.footerContact;
      ctx.fillStyle = AMAN_BRAND_COLORS.turquoise;
      ctx.font = '22px Inter, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(fc?.subsidiaryLabel || 'AMAN | Subsidiary', 0.68 * sx, 0.80 * sy);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 104px Inter, Arial, sans-serif';
      const lines = (s.title || 'THANK\nYOU').split('\n');
      lines.forEach((ln, li) => {
        ctx.fillText(ln, 0.68 * sx, (3.10 + li * 1.0) * sy);
      });

      if (s.subtitle) {
        ctx.fillStyle = '#DCE4F7';
        ctx.font = '24px Inter, Arial, sans-serif';
        ctx.fillText(s.subtitle, 0.68 * sx, 4.90 * sy);
      }

      ctx.fillStyle = '#DCE4F7';
      ctx.font = '18px Inter, Arial, sans-serif';
      ctx.fillText(fc?.phone || '+20 33 070 470', 2.15 * sx, 6.55 * sy);
      ctx.fillText(fc?.website || 'www.aman.eg', 2.15 * sx, 6.80 * sy);
      ctx.fillText(fc?.email || 'info@aman.eg', 2.15 * sx, 7.05 * sy);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 18px Inter, Arial, sans-serif';
      ctx.fillText(fc?.officeTitle || 'Cairo Office', 3.95 * sx, 6.55 * sy);
      ctx.fillStyle = '#DCE4F7';
      ctx.font = '17px Inter, Arial, sans-serif';
      ctx.fillText(fc?.officeAddressLine1 || 'Head Office | AMAN Holding HQ – Plot 688, Block 20,', 3.95 * sx, 6.80 * sy);
      ctx.fillText(fc?.officeAddressLine2 || "Hawd Swaris,EL Qamar El Sena'i – Degla – Maadi – Cairo", 3.95 * sx, 7.05 * sy);
    } else {
      // White Content Slide Header
      let curX = 0.28 * sx;
      const titleY = 0.56 * sy;
      ctx.fillStyle = AMAN_BRAND_COLORS.navy;
      ctx.textAlign = 'left';
      if (s.titlePrefix) {
        ctx.font = '400 40px Inter, Arial, sans-serif';
        ctx.fillText(s.titlePrefix, curX, titleY);
        curX += ctx.measureText(s.titlePrefix).width;
      }
      ctx.font = 'bold 40px Inter, Arial, sans-serif';
      ctx.fillText(s.title, curX, titleY);

      const drawTable = (
        headers: string[],
        rows: string[][],
        colPcts: number[],
        tx: number,
        ty: number,
        tw: number,
        maxH: number
      ) => {
        const hdrH = 0.44 * sy;
        const rH = Math.min(0.88 * sy, Math.max(0.46 * sy, (maxH - hdrH) / Math.max(1, rows.length)));
        const colPx = colPcts.map((p) => (p / 100) * tw);

        // Header Row
        let cx = tx;
        headers.forEach((h, ci) => {
          ctx.fillStyle = AMAN_BRAND_COLORS.tableHeaderNavy;
          ctx.fillRect(cx, ty, colPx[ci], hdrH);
          ctx.strokeStyle = AMAN_BRAND_COLORS.tableHeaderNavy;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx, ty, colPx[ci], hdrH);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 19px Inter, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(h, cx + colPx[ci] / 2, ty + hdrH / 2 + 7);
          cx += colPx[ci];
        });

        // Body Rows
        rows.forEach((row, rIdx) => {
          const ry = ty + hdrH + rIdx * rH;
          let rx = tx;
          row.forEach((cell, ci) => {
            ctx.fillStyle = rIdx % 2 === 0 ? AMAN_BRAND_COLORS.tableRowIce : AMAN_BRAND_COLORS.tableRowAltIce;
            ctx.fillRect(rx, ry, colPx[ci], rH);
            ctx.strokeStyle = AMAN_BRAND_COLORS.tableHeaderNavy;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(rx, ry, colPx[ci], rH);

            ctx.fillStyle = '#111827';
            ctx.font = '600 17px Inter, Arial, sans-serif';
            ctx.textAlign = 'center';
            const lines = wrapTextLines(ctx, cell, colPx[ci] - 16).slice(0, 3);
            const totalTextH = lines.length * 21;
            const startTy = ry + (rH - totalTextH) / 2 + 16;
            lines.forEach((ln, li) => {
              ctx.fillText(ln, rx + colPx[ci] / 2, startTy + li * 21);
            });
            rx += colPx[ci];
          });
        });
      };

      if (s.layout === 'executive_summary') {
        const cards = s.kpiCards || [];
        const gap = 0.16 * sx;
        const totalW = 12.75 * sx;
        const cardW = (totalW - gap * Math.max(0, cards.length - 1)) / Math.max(1, cards.length);
        cards.forEach((k, idx) => {
          const kx = 0.28 * sx + idx * (cardW + gap);
          const ky = 0.95 * sy;
          const kh = 1.05 * sy;
          ctx.fillStyle = AMAN_BRAND_COLORS.tableRowAltIce;
          ctx.fillRect(kx, ky, cardW, kh);
          ctx.strokeStyle = AMAN_BRAND_COLORS.tableHeaderNavy;
          ctx.strokeRect(kx, ky, cardW, kh);

          ctx.fillStyle = k.accentColor || AMAN_BRAND_COLORS.blue;
          ctx.fillRect(kx, ky, cardW, 10);

          ctx.fillStyle = AMAN_BRAND_COLORS.navy;
          ctx.font = 'bold 42px Inter, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(k.value), kx + cardW / 2, ky + 68);

          ctx.fillStyle = '#334155';
          ctx.font = 'bold 17px Inter, Arial, sans-serif';
          ctx.fillText(k.label, kx + cardW / 2, ky + 115);
        });

        const bullets = s.bullets || [];
        if (bullets.length > 0) {
          const bh = (s.tableRows && s.tableRows.length > 0 ? 2.15 : 4.2) * sy;
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(0.28 * sx, 2.18 * sy, 12.75 * sx, bh);
          ctx.strokeStyle = '#CBD5E1';
          ctx.strokeRect(0.28 * sx, 2.18 * sy, 12.75 * sx, bh);

          ctx.fillStyle = '#0F172A';
          ctx.font = '20px Inter, Arial, sans-serif';
          ctx.textAlign = 'left';
          let by = 2.55 * sy;
          bullets.forEach((b) => {
            const wrapped = wrapTextLines(ctx, `▪  ${b}`, 12.2 * sx).slice(0, 2);
            wrapped.forEach((ln) => {
              if (by < 2.18 * sy + bh - 12) {
                ctx.fillText(ln, 0.48 * sx, by);
                by += 28;
              }
            });
            by += 8;
          });
        }

        if (s.tableHeaders && s.tableRows && s.tableRows.length > 0) {
          drawTable(
            s.tableHeaders,
            s.tableRows,
            s.tableColumnWidths || s.tableHeaders.map(() => 100 / s.tableHeaders!.length),
            0.28 * sx,
            4.50 * sy,
            12.75 * sx,
            2.15 * sy
          );
        }
      } else if (s.layout === 'table' && s.tableHeaders && s.tableRows) {
        drawTable(
          s.tableHeaders,
          s.tableRows,
          s.tableColumnWidths || s.tableHeaders.map(() => 100 / s.tableHeaders!.length),
          0.25 * sx,
          1.05 * sy,
          12.78 * sx,
          5.50 * sy
        );
      } else if (s.layout === 'chart' && s.chart) {
        if (s.secondaryChart) {
          drawCanvasChart(ctx, s.secondaryChart, 0.35 * sx, 0.90 * sy, 5.2 * sx, 2.15 * sy);
          drawCanvasChart(ctx, s.chart, 0.35 * sx, 3.15 * sy, 12.6 * sx, 3.55 * sy);
        } else {
          drawCanvasChart(ctx, s.chart, 0.45 * sx, 1.05 * sy, 12.4 * sx, 5.55 * sy);
        }
      }
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', 0, 0, 13.333, 7.5);
  });

  pdf.save(`${fileBaseName}.pdf`);
}
