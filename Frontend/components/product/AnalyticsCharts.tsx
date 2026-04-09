'use client';

import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import type { ChartData, ChartOptions } from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { cn } from '@/lib/utils';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

type SharedChartDefinition = {
  id: string;
  title: string;
  description?: string;
  footer?: React.ReactNode;
};

export type ChartDefinition =
  | (SharedChartDefinition & {
      type: 'bar';
      data: ChartData<'bar'>;
      options?: ChartOptions<'bar'>;
    })
  | (SharedChartDefinition & {
      type: 'line';
      data: ChartData<'line'>;
      options?: ChartOptions<'line'>;
    })
  | (SharedChartDefinition & {
      type: 'doughnut';
      data: ChartData<'doughnut'>;
      options?: ChartOptions<'doughnut'>;
    });

type InsightDefinition = {
  label: string;
  value: React.ReactNode;
  helper?: React.ReactNode;
};

const sharedLegendOptions = {
  legend: {
    position: 'bottom' as const,
    labels: {
      boxWidth: 10,
      boxHeight: 10,
      useBorderRadius: true,
      color: '#475569',
    },
  },
};

const baseBarOptions: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    ...sharedLegendOptions,
  },
};

const baseLineOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    ...sharedLegendOptions,
  },
};

const baseDoughnutOptions: ChartOptions<'doughnut'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    ...sharedLegendOptions,
  },
};

function ChartRenderer({ definition }: { definition: ChartDefinition }) {
  if (definition.type === 'line') {
    return <Line data={definition.data} options={{ ...baseLineOptions, ...definition.options }} />;
  }

  if (definition.type === 'doughnut') {
    return <Doughnut data={definition.data} options={{ ...baseDoughnutOptions, ...definition.options }} />;
  }

  return <Bar data={definition.data} options={{ ...baseBarOptions, ...definition.options }} />;
}

export default function AnalyticsCharts({
  title,
  description,
  charts,
  insights = [],
  filters,
  className = '',
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  charts: ChartDefinition[];
  insights?: InsightDefinition[];
  filters?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)]', className)}>
      {title || description || filters ? (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            {title ? <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">{title}</h2> : null}
            {description ? <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p> : null}
          </div>
          {filters ? <div className="flex flex-wrap gap-2">{filters}</div> : null}
        </div>
      ) : null}

      {insights.length ? (
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {insights.map((insight) => (
            <div key={insight.label} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">{insight.label}</p>
              <p className="mt-2 text-2xl font-semibold text-slate-950">{insight.value}</p>
              {insight.helper ? <p className="mt-2 text-sm text-slate-500">{insight.helper}</p> : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className={cn('mt-6 grid gap-5', charts.length > 1 ? 'xl:grid-cols-2' : 'grid-cols-1')}>
        {charts.map((definition) => (
          <article key={definition.id} className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-950">{definition.title}</h3>
                {definition.description ? <p className="mt-1 text-sm text-slate-500">{definition.description}</p> : null}
              </div>
            </div>
            <div className={cn('mt-5', definition.type === 'doughnut' ? 'h-[280px]' : 'h-[320px]')}>
              <ChartRenderer definition={definition} />
            </div>
            {definition.footer ? <div className="mt-4">{definition.footer}</div> : null}
          </article>
        ))}
      </div>
    </section>
  );
}
