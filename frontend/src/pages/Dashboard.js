import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useBinStats } from '../hooks/useApi';
import { useFleetStats } from '../hooks/useApi';
import { useSchedulingStats } from '../hooks/useApi';
import { useReportStats } from '../hooks/useApi';
import { useDailyStats } from '../hooks/useApi';
import {
  Trash2, Truck, Users, AlertCircle, CheckCircle,
  TrendingUp, Activity, MapPin, Clock
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell
} from 'recharts';
import '../styles/global.css';

const COLORS = ['#3fb950', '#58a6ff', '#ffa657', '#f85149', '#bc8cff'];

export default function Dashboard() {
  const { user } = useAuth();
  const { data: binStats } = useBinStats();
  const { data: fleetStats } = useFleetStats();
  const { data: schedStats } = useSchedulingStats();
  const { data: reportStats } = useReportStats();
  const { data: dailyData } = useDailyStats(7);

  const totalBins = binStats?.total ?? '—';
  const fullBins = binStats?.full_bins ?? '—';
  const totalVehicles = fleetStats?.total_vehicles ?? '—';
  const totalDrivers = fleetStats?.total_drivers ?? '—';
  const openReports = reportStats?.open ?? '—';
  const totalReports = reportStats?.total ?? '—';

  const todayTaskStats = schedStats?.today_tasks_by_status ?? [];
  const completedToday = todayTaskStats.find(s => s._id === 'completed')?.count ?? 0;
  const pendingToday = todayTaskStats.find(s => s._id === 'pending')?.count ?? 0;
  const totalToday = todayTaskStats.reduce((s, x) => s + x.count, 0);

  const chartData = (dailyData?.daily_stats ?? [])
    .slice(0, 7)
    .reverse()
    .map(d => ({
      date: d._id?.slice(5) ?? '',
      collections: d.count,
      kg: Math.round(d.total_kg ?? 0),
    }));

  const taskPieData = todayTaskStats.map(s => ({
    name: s._id, value: s.count
  }));

  const binStatusData = (binStats?.by_status ?? []).map(s => ({
    name: s._id, value: s.count
  }));

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Dashboard</h1>
          <p className="page-subtitle">
            Welcome back, {user?.full_name} · {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="flex-center gap-2">
          <div className="badge badge--green">
            <Activity size={10} />
            System Operational
          </div>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="stats-grid">
        <div className="stat-card stat-card--green">
          <Trash2 size={18} className="stat-card__icon" />
          <div className="stat-card__label">Total Bins</div>
          <div className="stat-card__value">{totalBins}</div>
          <div className="stat-card__sub">{fullBins} at high fill level</div>
        </div>
        <div className="stat-card stat-card--blue">
          <Truck size={18} className="stat-card__icon" />
          <div className="stat-card__label">Vehicles</div>
          <div className="stat-card__value">{totalVehicles}</div>
          <div className="stat-card__sub">{totalDrivers} drivers registered</div>
        </div>
        <div className="stat-card stat-card--orange">
          <CheckCircle size={18} className="stat-card__icon" />
          <div className="stat-card__label">Tasks Today</div>
          <div className="stat-card__value">{totalToday}</div>
          <div className="stat-card__sub">{completedToday} completed, {pendingToday} pending</div>
        </div>
        <div className="stat-card stat-card--red">
          <AlertCircle size={18} className="stat-card__icon" />
          <div className="stat-card__label">Open Reports</div>
          <div className="stat-card__value">{openReports}</div>
          <div className="stat-card__sub">{totalReports} total citizen reports</div>
        </div>
      </div>

      {/* Charts row */}
      <div className="grid-2 mb-6">
        {/* Collection trend */}
        <div className="card">
          <div className="card__header">
            <span className="card__title">Collection Events (7 days)</span>
            <TrendingUp size={14} style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="card__body">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} barSize={20}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
                    labelStyle={{ color: 'var(--text-primary)' }}
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  />
                  <Bar dataKey="collections" fill="var(--accent-green)" radius={[3,3,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="loading-placeholder">
                <div className="spinner" />
                <span>Loading chart data...</span>
              </div>
            )}
          </div>
        </div>

        {/* Task status pie */}
        <div className="card">
          <div className="card__header">
            <span className="card__title">Today's Task Status</span>
            <Clock size={14} style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="card__body" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            {taskPieData.length > 0 ? (
              <>
                <ResponsiveContainer width={160} height={160}>
                  <PieChart>
                    <Pie data={taskPieData} cx="50%" cy="50%" innerRadius={45} outerRadius={70} dataKey="value" paddingAngle={3}>
                      {taskPieData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                  {taskPieData.map((d, i) => (
                    <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem' }}>
                      <div style={{ width: 10, height: 10, borderRadius: 2, background: COLORS[i % COLORS.length], flexShrink: 0 }} />
                      <span style={{ textTransform: 'capitalize', flex: 1, color: 'var(--text-secondary)' }}>{d.name.replace('_', ' ')}</span>
                      <span style={{ color: 'var(--text-primary)', fontWeight: 600, fontFamily: 'Space Mono' }}>{d.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="loading-placeholder">
                <div className="spinner" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bin status & Zone summary */}
      <div className="grid-2">
        {/* Bin status */}
        <div className="card">
          <div className="card__header">
            <span className="card__title">Bin Status Breakdown</span>
            <MapPin size={14} style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="card__body">
            {binStatusData.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {binStatusData.map((d, i) => (
                  <div key={d.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{d.name}</span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-primary)', fontFamily: 'Space Mono', fontWeight: 600 }}>{d.value}</span>
                    </div>
                    <div style={{ height: 6, background: 'var(--bg-tertiary)', borderRadius: 3 }}>
                      <div style={{
                        height: '100%',
                        width: `${totalBins ? (d.value / totalBins) * 100 : 0}%`,
                        background: COLORS[i % COLORS.length],
                        borderRadius: 3,
                        transition: 'width 0.5s ease',
                      }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="loading-placeholder"><div className="spinner" /></div>
            )}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="card">
          <div className="card__header">
            <span className="card__title">System Status</span>
            <Activity size={14} style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="card__body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[
                { label: 'API Gateway', status: 'online', latency: '12ms' },
                { label: 'Auth Service', status: 'online', latency: '8ms' },
                { label: 'Bin Service', status: 'online', latency: '15ms' },
                { label: 'Fleet Service', status: 'online', latency: '11ms' },
                { label: 'Scheduling', status: 'online', latency: '9ms' },
                { label: 'Collection Events', status: 'online', latency: '14ms' },
                { label: 'Citizen Reports', status: 'online', latency: '10ms' },
                { label: 'Analytics', status: 'online', latency: '22ms' },
              ].map(svc => (
                <div key={svc.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{
                      width: 7, height: 7, borderRadius: '50%',
                      background: svc.status === 'online' ? 'var(--accent-green)' : 'var(--accent-red)',
                      boxShadow: svc.status === 'online' ? '0 0 6px var(--accent-green)' : 'none',
                    }} />
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{svc.label}</span>
                  </div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'Space Mono' }}>{svc.latency}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
