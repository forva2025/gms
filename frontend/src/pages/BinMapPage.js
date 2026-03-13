import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useBins, useBinStats, useUpdateBin } from '../hooks/useApi';
import { Trash2, Filter, RefreshCw, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';

const KAMPALA_CENTER = [0.3476, 32.5825]; // Kampala, Uganda

function getFillColor(fill) {
  if (fill >= 0.9) return '#f85149';   // red - critical
  if (fill >= 0.75) return '#ffa657';  // orange - high
  if (fill >= 0.5) return '#d29922';   // yellow - medium
  return '#3fb950';                     // green - ok
}

function FillBadge({ fill }) {
  const pct = Math.round((fill ?? 0) * 100);
  const color = getFillColor(fill ?? 0);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ height: 6, width: 80, background: 'var(--bg-tertiary)', borderRadius: 3 }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 3 }} />
      </div>
      <span style={{ fontSize: '0.7rem', color, fontFamily: 'Space Mono', fontWeight: 700 }}>{pct}%</span>
    </div>
  );
}

export default function BinMapPage() {
  const [filters, setFilters] = useState({ status: '', zone: '', min_fill: '' });
  const [selectedBin, setSelectedBin] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const activeFilters = Object.fromEntries(
    Object.entries(filters).filter(([_, v]) => v !== '')
  );

  const { data: binsData, isLoading, refetch } = useBins({ ...activeFilters, limit: 200 });
  const { data: binStats } = useBinStats();
  const updateBin = useUpdateBin();

  const bins = binsData?.bins ?? [];

  const handleUpdateStatus = async (bin, status) => {
    try {
      await updateBin.mutateAsync({ id: bin.id, status });
      toast.success(`Bin ${bin.code} marked as ${status}`);
      setSelectedBin(null);
    } catch {
      toast.error('Failed to update bin');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Bin Map</h1>
          <p className="page-subtitle">{bins.length} bins displayed · real-time fill monitoring</p>
        </div>
        <div className="page-actions">
          <button className="btn btn--secondary btn--sm" onClick={() => refetch()}>
            <RefreshCw size={13} />
            Refresh
          </button>
          <button className="btn btn--primary btn--sm" onClick={() => setShowAddModal(true)}>
            <Plus size={13} />
            Add Bin
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div className="stats-grid" style={{ marginBottom: 16 }}>
        <div className="stat-card stat-card--green">
          <div className="stat-card__label">Total Bins</div>
          <div className="stat-card__value">{binStats?.total ?? '—'}</div>
        </div>
        <div className="stat-card stat-card--red">
          <div className="stat-card__label">Critical (≥90%)</div>
          <div className="stat-card__value" style={{ color: 'var(--accent-red)' }}>
            {bins.filter(b => (b.last_fill_level ?? 0) >= 0.9).length}
          </div>
        </div>
        <div className="stat-card stat-card--orange">
          <div className="stat-card__label">High Fill (≥75%)</div>
          <div className="stat-card__value" style={{ color: 'var(--accent-orange)' }}>
            {bins.filter(b => (b.last_fill_level ?? 0) >= 0.75).length}
          </div>
        </div>
        <div className="stat-card stat-card--blue">
          <div className="stat-card__label">Active</div>
          <div className="stat-card__value" style={{ color: 'var(--accent-blue)' }}>
            {bins.filter(b => b.status === 'active').length}
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="filter-bar">
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="maintenance">Maintenance</option>
          <option value="inactive">Inactive</option>
        </select>
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.zone} onChange={e => setFilters(f => ({ ...f, zone: e.target.value }))}>
          <option value="">All Zones</option>
          {['ZONE-1','ZONE-2','ZONE-3','ZONE-4','ZONE-5'].map(z => (
            <option key={z} value={z}>{z}</option>
          ))}
        </select>
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.min_fill} onChange={e => setFilters(f => ({ ...f, min_fill: e.target.value }))}>
          <option value="">Any Fill Level</option>
          <option value="0.75">≥ 75% full</option>
          <option value="0.9">≥ 90% critical</option>
        </select>
        {Object.values(filters).some(Boolean) && (
          <button className="btn btn--secondary btn--sm" onClick={() => setFilters({ status:'', zone:'', min_fill:'' })}>
            <X size={13} /> Clear
          </button>
        )}
      </div>

      {/* Map + Table split */}
      <div className="grid-2" style={{ gridTemplateColumns: '1fr 340px' }}>
        {/* Map */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="card__header">
            <span className="card__title">Live Bin Locations</span>
            <div style={{ display: 'flex', gap: 12, fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {[
                { color: '#3fb950', label: 'OK' },
                { color: '#d29922', label: 'Medium' },
                { color: '#ffa657', label: 'High' },
                { color: '#f85149', label: 'Critical' },
              ].map(l => (
                <span key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: l.color, display: 'inline-block' }} />
                  {l.label}
                </span>
              ))}
            </div>
          </div>
          <div style={{ height: 500 }}>
            <MapContainer
              center={KAMPALA_CENTER}
              zoom={13}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; OpenStreetMap contributors'
              />
              {bins.map(bin => {
                const [lng, lat] = bin.location?.coordinates ?? [32.58, 0.31];
                const color = getFillColor(bin.last_fill_level ?? 0);
                return (
                  <CircleMarker
                    key={bin.id}
                    center={[lat, lng]}
                    radius={bin.status === 'active' ? 8 : 5}
                    pathOptions={{
                      color,
                      fillColor: color,
                      fillOpacity: 0.85,
                      weight: 1.5,
                    }}
                    eventHandlers={{ click: () => setSelectedBin(bin) }}
                  >
                    <Popup>
                      <div style={{ minWidth: 180, fontSize: 12, lineHeight: 1.6 }}>
                        <div style={{ fontWeight: 700, marginBottom: 6 }}>{bin.code}</div>
                        <div>Zone: <b>{bin.zone ?? '—'}</b></div>
                        <div>Type: {bin.type}</div>
                        <div>Capacity: {bin.capacity_liters}L</div>
                        <div>Fill: <b style={{ color }}>{Math.round((bin.last_fill_level ?? 0) * 100)}%</b></div>
                        <div>Status: {bin.status}</div>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>
          </div>
        </div>

        {/* Bin list */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card__header">
            <span className="card__title">Bins ({bins.length})</span>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', maxHeight: 540 }}>
            {isLoading ? (
              <div className="loading-placeholder"><div className="spinner" /></div>
            ) : (
              bins.map(bin => (
                <div
                  key={bin.id}
                  onClick={() => setSelectedBin(bin)}
                  style={{
                    padding: '10px 16px',
                    borderBottom: '1px solid var(--border-light)',
                    cursor: 'pointer',
                    transition: 'background 0.1s',
                    background: selectedBin?.id === bin.id ? 'var(--bg-hover)' : 'transparent',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                  onMouseLeave={e => e.currentTarget.style.background = selectedBin?.id === bin.id ? 'var(--bg-hover)' : 'transparent'}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, fontFamily: 'Space Mono', color: 'var(--text-primary)' }}>
                      {bin.code}
                    </span>
                    <span style={{ fontSize: '0.65rem', background: 'var(--bg-tertiary)', padding: '1px 6px', borderRadius: 4, color: 'var(--text-muted)' }}>
                      {bin.zone}
                    </span>
                  </div>
                  <FillBadge fill={bin.last_fill_level} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bin detail panel */}
      {selectedBin && (
        <div className="modal-overlay" onClick={() => setSelectedBin(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">{selectedBin.code}</span>
              <button className="modal__close" onClick={() => setSelectedBin(null)}><X size={16} /></button>
            </div>
            <div className="modal__body">
              <div className="grid-2">
                <div className="form-group">
                  <div className="form-label">Zone</div>
                  <div style={{ color: 'var(--text-primary)' }}>{selectedBin.zone ?? '—'}</div>
                </div>
                <div className="form-group">
                  <div className="form-label">Type</div>
                  <div style={{ color: 'var(--text-primary)', textTransform: 'capitalize' }}>{selectedBin.type}</div>
                </div>
                <div className="form-group">
                  <div className="form-label">Capacity</div>
                  <div style={{ color: 'var(--text-primary)' }}>{selectedBin.capacity_liters}L</div>
                </div>
                <div className="form-group">
                  <div className="form-label">Status</div>
                  <div>
                    <span className={`badge badge--${selectedBin.status === 'active' ? 'green' : selectedBin.status === 'maintenance' ? 'orange' : 'gray'}`}>
                      {selectedBin.status}
                    </span>
                  </div>
                </div>
              </div>
              <div className="form-group">
                <div className="form-label">Fill Level</div>
                <FillBadge fill={selectedBin.last_fill_level} />
              </div>
              <div className="form-group">
                <div className="form-label">Coordinates</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'Space Mono' }}>
                  {selectedBin.location?.coordinates?.join(', ') ?? '—'}
                </div>
              </div>
            </div>
            <div className="modal__footer">
              <button className="btn btn--secondary btn--sm"
                onClick={() => handleUpdateStatus(selectedBin, 'maintenance')}>
                Send to Maintenance
              </button>
              <button className="btn btn--primary btn--sm"
                onClick={() => handleUpdateStatus(selectedBin, 'active')}>
                Mark Active
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
