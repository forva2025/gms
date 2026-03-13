import React, { useState } from 'react';
import { useDailyStats, useZoneStats, useBinStats, useFleetStats, useSchedulingStats } from '../hooks/useApi';
import { BarChart2, TrendingUp, Activity } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, AreaChart, Area, Legend
} from 'recharts';

const COLORS = ['#3fb950', '#58a6ff', '#ffa657', '#f85149', '#bc8cff', '#39d353'];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border)', borderRadius: 6, padding: '8px 12px', fontSize: '0.78rem' }}>
        <div style={{ color: 'var(--text-secondary)', marginBottom: 4 }}>{label}</div>
        {payload.map(p => (
          <div key={p.name} style={{ color: p.color, fontWeight: 600 }}>
            {p.name}: {typeof p.value === 'number' ? p.value.toLocaleString() : p.value}
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function AnalyticsPage() {
  const [period, setPeriod] = useState(30);
  const { data: dailyData } = useDailyStats(period);
  const { data: zoneData } = useZoneStats();
  const { data: binStats } = useBinStats();
  const { data: fleetStats } = useFleetStats();
  const { data: schedStats } = useSchedulingStats();

  const chartData = (dailyData?.daily_stats ?? []).slice(0, period).reverse().map(d => ({
    date: d._id?.slice(5) ?? '',
    collections: d.count,
    kg: Math.round(d.total_kg ?? 0),
  }));

  const zoneChartData = (zoneData?.zone_stats ?? []).map(z => ({
    zone: z._id,
    collections: z.total_collections,
    kg: Math.round(z.total_kg ?? 0),
    avgFill: Math.round((z.avg_fill ?? 0) * 100),
  }));

  const binStatusData = (binStats?.by_status ?? []).map(s => ({
    name: s._id, value: s.count,
    avgFill: Math.round((s.avg_fill ?? 0) * 100),
  }));

  const todayStats = schedStats?.today_tasks_by_status ?? [];
  const totalTasks = todayStats.reduce((a, s) => a + s.count, 0);
  const completedTasks = todayStats.find(s => s._id === 'completed')?.count ?? 0;
  const completionRate = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Analytics & Reports</h1>
          <p className="page-subtitle">Operational performance insights and trends</p>
        </div>
        <div className="page-actions">
          {[7, 14, 30, 90].map(d => (
            <button key={d}
              className={`btn btn--sm ${period === d ? 'btn--primary' : 'btn--secondary'}`}
              onClick={() => setPeriod(d)}>
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card stat-card--green">
          <TrendingUp size={16} className="stat-card__icon" />
          <div className="stat-card__label">Total Collections ({period}d)</div>
          <div className="stat-card__value text-mono">
            {chartData.reduce((a, d) => a + d.collections, 0).toLocaleString()}
          </div>
        </div>
        <div className="stat-card stat-card--blue">
          <div className="stat-card__label">Total Weight ({period}d)</div>
          <div className="stat-card__value text-mono">
            {(chartData.reduce((a, d) => a + d.kg, 0) / 1000).toFixed(1)}t
          </div>
        </div>
        <div className="stat-card stat-card--orange">
          <Activity size={16} className="stat-card__icon" />
          <div className="stat-card__label">Task Completion Rate</div>
          <div className="stat-card__value text-mono" style={{ color: completionRate >= 80 ? 'var(--accent-green)' : 'var(--accent-orange)' }}>
            {completionRate}%
          </div>
          <div className="stat-card__sub">{completedTasks} / {totalTasks} today</div>
        </div>
        <div className="stat-card stat-card--purple">
          <div className="stat-card__label">Active Vehicles</div>
          <div className="stat-card__value text-mono">
            {(fleetStats?.vehicles_by_status ?? []).find(s => s._id === 'available')?.count ?? '—'}
          </div>
          <div className="stat-card__sub">of {fleetStats?.total_vehicles ?? '—'} total</div>
        </div>
      </div>

      {/* Daily Collections chart */}
      <div className="card mb-6">
        <div className="card__header">
          <span className="card__title">Daily Collections — Last {period} Days</span>
          <BarChart2 size={14} style={{ color: 'var(--text-muted)' }} />
        </div>
        <div className="card__body">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="colGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3fb950" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3fb950" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="kgGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#58a6ff" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#58a6ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="left" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="right" orientation="right" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }} />
              <Area yAxisId="left" type="monotone" dataKey="collections" stroke="#3fb950" fill="url(#colGrad)" name="Collections" strokeWidth={2} />
              <Area yAxisId="right" type="monotone" dataKey="kg" stroke="#58a6ff" fill="url(#kgGrad)" name="Weight (kg)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid-2 mb-6">
        {/* Zone Performance */}
        <div className="card">
          <div className="card__header">
            <span className="card__title">Zone Performance</span>
          </div>
          <div className="card__body">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={zoneChartData} barSize={24}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="zone" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="collections" name="Collections" radius={[3,3,0,0]}>
                  {zoneChartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Bin Status Distribution */}
        <div className="card">
          <div className="card__header">
            <span className="card__title">Bin Status Distribution</span>
          </div>
          <div className="card__body" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <ResponsiveContainer width={160} height={160}>
              <PieChart>
                <Pie data={binStatusData} cx="50%" cy="50%" innerRadius={45} outerRadius={70} dataKey="value" paddingAngle={3}>
                  {binStatusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ flex: 1 }}>
              {binStatusData.map((d, i) => (
                <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: '0.78rem' }}>
                  <div style={{ width: 10, height: 10, borderRadius: 2, background: COLORS[i % COLORS.length] }} />
                  <span style={{ textTransform: 'capitalize', flex: 1, color: 'var(--text-secondary)' }}>{d.name}</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600, fontFamily: 'Space Mono' }}>{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Zone detailed table */}
      <div className="card">
        <div className="card__header">
          <span className="card__title">Zone Summary Table</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Zone</th>
                <th>Total Collections</th>
                <th>Total Weight (kg)</th>
                <th>Avg Fill Level</th>
                <th>Fill Progress</th>
              </tr>
            </thead>
            <tbody>
              {zoneChartData.map((z, i) => (
                <tr key={z.zone}>
                  <td><span className={`badge badge--blue`}>{z.zone}</span></td>
                  <td className="text-mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{z.collections?.toLocaleString()}</td>
                  <td className="text-mono">{z.kg?.toLocaleString()} kg</td>
                  <td className="text-mono" style={{ color: z.avgFill >= 75 ? 'var(--accent-red)' : z.avgFill >= 50 ? 'var(--accent-orange)' : 'var(--accent-green)' }}>
                    {z.avgFill}%
                  </td>
                  <td>
                    <div style={{ height: 5, width: 100, background: 'var(--bg-tertiary)', borderRadius: 3 }}>
                      <div style={{ height: '100%', width: `${z.avgFill}%`, background: COLORS[i % COLORS.length], borderRadius: 3 }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
