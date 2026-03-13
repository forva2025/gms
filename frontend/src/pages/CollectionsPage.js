// CollectionsPage.js
import React, { useState } from 'react';
import { useCollections, useDailyStats, useZoneStats, useCreateCollection } from '../hooks/useApi';
import { ClipboardList, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';

export function CollectionsPage() {
  const [filters, setFilters] = useState({ zone: '', driver_id: '' });
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    bin_id: '', driver_id: '', vehicle_id: '', zone: 'ZONE-1',
    amount_kg: 30, fill_level_before: 0.7, notes: '',
  });

  const activeFilters = Object.fromEntries(Object.entries(filters).filter(([_, v]) => v !== ''));
  const { data: collectionsData, isLoading } = useCollections({ ...activeFilters, limit: 100 });
  const { data: dailyData } = useDailyStats(7);
  const createCollection = useCreateCollection();

  const events = collectionsData?.events ?? [];

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await createCollection.mutateAsync(form);
      toast.success('Collection event recorded');
      setShowCreate(false);
    } catch (err) {
      toast.error('Failed to record collection');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Collection Events</h1>
          <p className="page-subtitle">Live record of all garbage collections</p>
        </div>
        <div className="page-actions">
          <button className="btn btn--primary btn--sm" onClick={() => setShowCreate(true)}>
            <Plus size={13} /> Record Collection
          </button>
        </div>
      </div>

      {/* Quick stats */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card stat-card--green">
          <div className="stat-card__label">Total Events</div>
          <div className="stat-card__value">{collectionsData?.total ?? '—'}</div>
        </div>
        <div className="stat-card stat-card--blue">
          <div className="stat-card__label">Today's Events</div>
          <div className="stat-card__value">
            {dailyData?.daily_stats?.[0]?.count ?? '—'}
          </div>
        </div>
        <div className="stat-card stat-card--orange">
          <div className="stat-card__label">Weight Today (kg)</div>
          <div className="stat-card__value">
            {Math.round(dailyData?.daily_stats?.[0]?.total_kg ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.zone} onChange={e => setFilters(f => ({ ...f, zone: e.target.value }))}>
          <option value="">All Zones</option>
          {['ZONE-1','ZONE-2','ZONE-3','ZONE-4','ZONE-5'].map(z => <option key={z}>{z}</option>)}
        </select>
        {Object.values(filters).some(Boolean) && (
          <button className="btn btn--secondary btn--sm" onClick={() => setFilters({ zone: '', driver_id: '' })}>
            <X size={13} /> Clear
          </button>
        )}
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bin ID</th>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Zone</th>
                <th>Amount (kg)</th>
                <th>Fill Before</th>
                <th>Collected At</th>
                <th>Verified</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
              ) : events.map(e => (
                <tr key={e.id}>
                  <td className="text-mono" style={{ color: 'var(--accent-blue)' }}>{e.bin_id}</td>
                  <td className="text-primary">{e.driver_id}</td>
                  <td className="text-mono">{e.vehicle_id}</td>
                  <td><span className="badge badge--blue">{e.zone}</span></td>
                  <td className="text-mono" style={{ color: 'var(--accent-green)', fontWeight: 700 }}>{e.amount_kg} kg</td>
                  <td>
                    <div style={{ height: 5, width: 60, background: 'var(--bg-tertiary)', borderRadius: 3, display: 'inline-block', verticalAlign: 'middle', marginRight: 6 }}>
                      <div style={{ height: '100%', width: `${Math.round((e.fill_level_before ?? 0) * 100)}%`, background: 'var(--accent-orange)', borderRadius: 3 }} />
                    </div>
                    <span style={{ fontSize: '0.72rem', fontFamily: 'Space Mono', color: 'var(--text-muted)' }}>
                      {Math.round((e.fill_level_before ?? 0) * 100)}%
                    </span>
                  </td>
                  <td style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {e.collected_at ? new Date(e.collected_at).toLocaleString() : '—'}
                  </td>
                  <td>
                    {e.verified
                      ? <span className="badge badge--green">Verified</span>
                      : <span className="badge badge--gray">Pending</span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={ev => ev.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">Record Collection Event</span>
              <button className="modal__close" onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal__body">
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Bin ID</label>
                    <input className="form-input" value={form.bin_id} onChange={e => setForm(f => ({ ...f, bin_id: e.target.value }))} required placeholder="BIN-0001" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Driver ID</label>
                    <input className="form-input" value={form.driver_id} onChange={e => setForm(f => ({ ...f, driver_id: e.target.value }))} required placeholder="DRV-1001" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Vehicle Plate</label>
                    <input className="form-input" value={form.vehicle_id} onChange={e => setForm(f => ({ ...f, vehicle_id: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Zone</label>
                    <select className="form-select" value={form.zone} onChange={e => setForm(f => ({ ...f, zone: e.target.value }))}>
                      {['ZONE-1','ZONE-2','ZONE-3','ZONE-4','ZONE-5'].map(z => <option key={z}>{z}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Amount (kg)</label>
                    <input className="form-input" type="number" value={form.amount_kg} onChange={e => setForm(f => ({ ...f, amount_kg: +e.target.value }))} required min={0} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Fill Level Before (0–1)</label>
                    <input className="form-input" type="number" step="0.01" value={form.fill_level_before} onChange={e => setForm(f => ({ ...f, fill_level_before: +e.target.value }))} required min={0} max={1} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Notes</label>
                  <input className="form-input" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                </div>
              </div>
              <div className="modal__footer">
                <button type="button" className="btn btn--secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn--primary" disabled={createCollection.isLoading}>
                  {createCollection.isLoading ? 'Saving...' : 'Record Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CollectionsPage;
