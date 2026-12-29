import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Filler,
  type Plugin,
  type ChartConfiguration,
} from 'chart.js';
import {
  RecordsMap,
  calculateCheckCount,
  formatChineseDate,
  formatShortDate,
  getDateRangeEndingAt,
  getLightInfo,
  summarizeEntryBrief,
} from '../utils/wellness';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Filler
);

const riskBandsPlugin: Plugin<'line'> = {
  id: 'riskBands',
  beforeDatasetsDraw(chart) {
    const {
      ctx,
      chartArea,
      scales: { y },
    } = chart;
    if (!chartArea || !y) return;

    const bands = [
      { min: 0.5, max: 2.5, color: 'rgba(184, 230, 208, 0.34)' }, // 1-2 green
      { min: 2.5, max: 3.5, color: 'rgba(255, 211, 176, 0.42)' }, // 3 orange
      { min: 3.5, max: y.max, color: 'rgba(255, 194, 209, 0.40)' }, // 4+ red
    ];

    ctx.save();
    for (const band of bands) {
      if (band.max <= y.min || band.min >= y.max) continue;
      const topVal = Math.min(band.max, y.max);
      const bottomVal = Math.max(band.min, y.min);
      const yTop = y.getPixelForValue(topVal);
      const yBottom = y.getPixelForValue(bottomVal);
      const height = Math.max(0, yBottom - yTop);
      if (height > 0) {
        ctx.fillStyle = band.color;
        ctx.fillRect(chartArea.left, yTop, chartArea.right - chartArea.left, height);
      }
    }

    // Soft dashed reference line at 3 (orange) and 4 (red)
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1;
    const lines = [
      { value: 2.5, color: 'rgba(176, 86, 27, 0.25)' },
      { value: 3.5, color: 'rgba(166, 52, 85, 0.25)' },
    ];
    for (const line of lines) {
      if (line.value > y.max) continue;
      const py = y.getPixelForValue(line.value);
      ctx.strokeStyle = line.color;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, py);
      ctx.lineTo(chartArea.right, py);
      ctx.stroke();
    }
    ctx.restore();
  },
};

interface TrendChartCardProps {
  records: RecordsMap;
  endDate: string;
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

export function TrendChartCard({
  records,
  endDate,
  selectedDate,
  onSelectDate,
}: TrendChartCardProps) {
  const [range, setRange] = useState<7 | 30>(7);
  const [inspectedDate, setInspectedDate] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'line'> | null>(null);

  const dates = useMemo(() => getDateRangeEndingAt(endDate, range), [endDate, range]);
  const counts = useMemo(
    () => dates.map((d) => (records[d] ? calculateCheckCount(records[d]) : null)),
    [dates, records]
  );

  const yMax = useMemo(() => {
    const valid = counts.filter((c): c is number => c !== null);
    const highest = valid.length > 0 ? Math.max(...valid) : 0;
    return Math.max(5, Math.ceil(highest + 1));
  }, [counts]);

  const pointColors = useMemo(
    () =>
      counts.map((c) => {
        if (c === null) return '#D4C5B4';
        return getLightInfo(c).accentHex;
      }),
    [counts]
  );

  const recordedCount = useMemo(
    () => counts.filter((c) => c !== null).length,
    [counts]
  );

  // Use refs for dynamic callbacks inside Chart.js
  const datesRef = useRef(dates);
  const recordsRef = useRef(records);
  datesRef.current = dates;
  recordsRef.current = records;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const config: ChartConfiguration<'line'> = {
      type: 'line',
      data: {
        labels: dates.map(formatShortDate),
        datasets: [
          {
            label: '異常勾數',
            data: counts,
            spanGaps: true,
            borderColor: '#5C4B3B',
            borderWidth: 3,
            tension: 0.36,
            fill: false,
            borderCapStyle: 'round',
            borderJoinStyle: 'round',
            pointRadius: range === 7 ? 7 : 4.5,
            pointHoverRadius: range === 7 ? 9.5 : 7,
            pointBackgroundColor: pointColors,
            pointBorderColor: '#FFFDFA',
            pointBorderWidth: 2.5,
            clip: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: {
            top: 10,
            right: 12,
            bottom: 4,
            left: 6,
          },
        },
        interaction: {
          mode: 'index',
          intersect: false,
        },
        onClick: (_event, elements) => {
          if (elements.length > 0) {
            const idx = elements[0].index;
            const clickedDate = datesRef.current[idx];
            if (clickedDate) {
              setInspectedDate(clickedDate);
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#5C4B3B',
            titleColor: '#FFF9F0',
            bodyColor: '#FFF9F0',
            padding: 12,
            cornerRadius: 14,
            displayColors: false,
            titleFont: {
              family: '"Zen Maru Gothic", "Noto Sans TC", sans-serif',
              size: 13,
              weight: 'bold',
            },
            bodyFont: {
              family: '"Zen Maru Gothic", "Noto Sans TC", sans-serif',
              size: 12,
            },
            callbacks: {
              title: (items) => {
                const idx = items[0]?.dataIndex ?? 0;
                const d = datesRef.current[idx];
                return d ? formatChineseDate(d) : '';
              },
              label: (item) => {
                const d = datesRef.current[item.dataIndex];
                if (!d) return '';
                return summarizeEntryBrief(recordsRef.current[d]);
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: '#7E6B58',
              maxRotation: 0,
              autoSkip: range === 30,
              maxTicksLimit: range === 30 ? 8 : 7,
              padding: 8,
              font: {
                family: '"Zen Maru Gothic", "Noto Sans TC", sans-serif',
                size: 12,
                weight: 500,
              },
            },
          },
          y: {
            min: 0,
            max: yMax,
            border: { display: false },
            grid: {
              color: 'rgba(92, 75, 59, 0.08)',
            },
            ticks: {
              stepSize: 1,
              color: '#7E6B58',
              padding: 6,
              font: {
                family: '"Zen Maru Gothic", "Noto Sans TC", sans-serif',
                size: 12,
              },
            },
          },
        },
      },
      plugins: [riskBandsPlugin],
    };

    if (chartRef.current) {
      chartRef.current.destroy();
    }
    chartRef.current = new Chart(canvas, config);

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [dates, counts, pointColors, range, yMax]);

  const activeSummaryDate = inspectedDate && dates.includes(inspectedDate) ? inspectedDate : selectedDate;
  const activeSummaryEntry = records[activeSummaryDate];

  return (
    <section className="storybook-card p-5 sm:p-6" aria-labelledby="trend-heading">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 id="trend-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B] truncate">
            異常勾勾曲線圖
          </h2>
          <p className="text-xs sm:text-sm text-[#7E6B58] mt-0.5 tabular-nums truncate">
            近 {range} 天 · 已記 {recordedCount} 天
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#F5EBDE] border border-[#E5D3BC] shrink-0"
          role="tablist"
          aria-label="切換趨勢區間"
        >
          <button
            type="button"
            role="tab"
            aria-selected={range === 7}
            onClick={() => setRange(7)}
            className={`btn-bouncy min-h-[38px] px-4 py-1.5 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 ${
              range === 7
                ? 'bg-[#FFFDFA] text-[#5C4B3B] shadow-[0_2px_0_rgba(92,75,59,0.12)]'
                : 'text-[#7E6B58] hover:text-[#5C4B3B]'
            }`}
          >
            近 7 天
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={range === 30}
            onClick={() => setRange(30)}
            className={`btn-bouncy min-h-[38px] px-4 py-1.5 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 ${
              range === 30
                ? 'bg-[#FFFDFA] text-[#5C4B3B] shadow-[0_2px_0_rgba(92,75,59,0.12)]'
                : 'text-[#7E6B58] hover:text-[#5C4B3B]'
            }`}
          >
            近 30 天
          </button>
        </div>
      </div>

      {/* Canvas wrapper */}
      <div
        className="relative h-64 sm:h-72 w-full min-w-0 max-w-full overflow-hidden"
        data-testid="trend-chart-container"
      >
        <canvas
          ref={canvasRef}
          className="block w-full max-w-full"
          aria-label={`近 ${range} 天異常勾數折線圖`}
        />
      </div>

      {/* Quiet color-band legend (unboxed) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 pt-3 border-t border-[#EFE3D3] text-xs text-[#7E6B58]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#DCEFFA] border border-[#9AD3F0]" aria-hidden="true" />
          0 勾 淺藍燈
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#B8E6D0] border border-[#84CAA7]" aria-hidden="true" />
          1–2 勾 綠燈
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#FFD3B0] border border-[#EFA873]" aria-hidden="true" />
          3 勾 橘燈
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#FFC2D1] border border-[#E896AC]" aria-hidden="true" />
          4+ 勾 紅燈
        </span>
      </div>

      {/* Inspected day brief summary */}
      <div className="mt-4 pt-3 border-t border-dashed border-[#E5D3BC] flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="min-w-0">
          <p className="font-bold text-[#5C4B3B]">
            {formatChineseDate(activeSummaryDate)}
          </p>
          <p className="text-[#7E6B58] mt-0.5 break-words">
            {summarizeEntryBrief(activeSummaryEntry)}
          </p>
        </div>
        {activeSummaryDate !== selectedDate && (
          <button
            type="button"
            onClick={() => onSelectDate(activeSummaryDate)}
            className="btn-bouncy min-h-[40px] px-4 py-2 rounded-xl bg-[#EBF7FD] border-2 border-[#9AD3F0] text-[#235F80] font-bold text-sm whitespace-nowrap shrink-0 choice-lip"
          >
            切換編輯這一天
          </button>
        )}
      </div>
    </section>
  );
}
