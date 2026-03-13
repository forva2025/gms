import React, { useState } from 'react';
import { useReports, useReportStats, useCreateReport, useUpdateReport } from '../hooks/useApi';
import { MessageSquare, Plus, X, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';

const TYPE_LABELS = {
  missed_collection: 'Missed Collection',
  overflowing_bin: 'Overflowing Bin',
  new_bin_request: 'New Bin Request',
  damaged_bin: 'Damaged Bin',
  illegal_dumping: 'Illegal Dumping',
  other: 'Other',
};

const PRIORITY_BADGE = { low: 'gray', medium: 'blue', high: 'orange', urgent: 'red' };
const STATUS_BADGE = { open: 'orange', in_progress: 'blue', resolved: 'green', closed: 'gray', rejected: 'red' };

export default function CitizenReportsPage() {
  const [filters, setFilters] = useState({ status: '', type: '', priority: '' });
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({
    type: 'overflowing_bin', description: '', citizen_name: '',
    citizen_email: '', priority: 'medium', bin_id: '',
  });

  const activeFilters = Object.fromEntries(Object.entries(filters).filter(([_, v]) => v !== ''));
  const { data: reportsData, isLoading } = useReports({ ...activeFilters, limit: 100 });
  const { data: reportStats } = useReportStats();
  const createReport = useCreateReport();
  const updateReport = useUpdateReport();

  const reports = reportsData?.reports ?? [];

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await createReport.mutateAsync(form);
      toast.success('Report submitted successfully');
      setShowCreate(false);
      setForm({ type: 'overflowing_bin', description: '', citizen_name: '', citizen_email: '', priority: 'medium', bin_id: '' });
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Submission failed');
    }
  };

  const handleResolve = async (report, status) => {
    try {
      await updateReport.mutateAsync({ id: report.id, status, resolution_notes: 'Resolved by operator' });
      toast.success(`Report marked as ${status}`);
      setSelected(null);
    } catch {
      toast.error('Update failed');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Citizen Reports</h1>
          <p className="page-subtitle">Manage and respond to citizen garbage issues</p>
        </div>
        <div className="page-actions">
          <button className="btn btn--primary btn--sm" onClick={() => setShowCreate(true)}>
            <Plus size={13} /> New Report
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card stat-card--orange">
          <AlertTriangle size={16} className="stat-card__icon" />
          <div className="stat-card__label">Open Reports</div>
          <div className="stat-card__value" style={{ color: 'var(--accent-orange)' }}>{reportStats?.open ?? '—'}</div>
        </div>
        <div className="stat-card stat-card--blue">
          <div className="stat-card__label">Total Reports</div>
          <div className="stat-card__value">{reportStats?.total ?? '—'}</div>
        </div>
        {(reportStats?.by_type ?? []).slice(0, 2).map(t => (
          <div key={t._id} className="stat-card stat-card--purple">
            <div className="stat-card__label">{TYPE_LABELS[t._id] ?? t._id}</div>
            <div className="stat-card__value" style={{ color: 'var(--accent-purple)' }}>{t.count}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}>
          <option value="">All Types</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.priority} onChange={e => setFilters(f => ({ ...f, priority: e.target.value }))}>
          <option value="">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        {Object.values(filters).some(Boolean) && (
          <button className="btn btn--secondary btn--sm" onClick={() => setFilters({ status: '', type: '', priority: '' })}>
            <X size={13} /> Clear
          </button>
        )}
      </div>

      {/* Reports Table */}
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Citizen</th>
                <th>Type</th>
                <th>Description</th>
                <th>Bin ID</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Submitted</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
              ) : reports.map(r => (
                <tr key={r.id}>
                  <td className="text-primary">{r.citizen_name}</td>
                  <td><span className="badge badge--purple" style={{ fontSize: '0.6rem' }}>{TYPE_LABELS[r.type] ?? r.type}</span></td>
                  <td style={{ maxWidth: 220 }}>
                    <div className="truncate" style={{ maxWidth: 220, fontSize: '0.78rem' }}>{r.description}</div>
                  </td>
                  <td className="text-mono" style={{ fontSize: '0.75rem' }}>{r.bin_id ?? '—'}</td>
                  <td><span className={`badge badge--${PRIORITY_BADGE[r.priority] ?? 'gray'}`}>{r.priority}</span></td>
                  <td><span className={`badge badge--${STATUS_BADGE[r.status] ?? 'gray'}`}>{r.status?.replace('_', ' ')}</span></td>
                  <td style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn--secondary btn--sm" onClick={() => setSelected(r)}>View</button>
                      {r.status === 'open' && (
                        <button className="btn btn--primary btn--sm" onClick={() => handleResolve(r, 'in_progress')}>Assign</button>
                      )}
                      {r.status === 'in_progress' && (
                        <button className="btn btn--primary btn--sm" onClick={() => handleResolve(r, 'resolved')}>Resolve</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report detail modal */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">Report Details</span>
              <button className="modal__close" onClick={() => setSelected(null)}><X size={16} /></button>
            </div>
            <div className="modal__body">
              <div className="grid-2">
                <div className="form-group"><div className="form-label">Citizen</div><div style={{ color: 'var(--text-primary)' }}>{selected.citizen_name}</div></div>
                <div className="form-group"><div className="form-label">Email</div><div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{selected.citizen_email}</div></div>
                <div className="form-group"><div className="form-label">Type</div><div><span className="badge badge--purple">{TYPE_LABELS[selected.type]}</span></div></div>
                <div className="form-group"><div className="form-label">Priority</div><div><span className={`badge badge--${PRIORITY_BADGE[selected.priority]}`}>{selected.priority}</span></div></div>
                <div className="form-group"><div className="form-label">Bin ID</div><div className="text-mono" style={{ color: 'var(--accent-blue)' }}>{selected.bin_id ?? '—'}</div></div>
                <div className="form-group"><div className="form-label">Status</div><div><span className={`badge badge--${STATUS_BADGE[selected.status]}`}>{selected.status}</span></div></div>
              </div>
              <div className="form-group">
                <div className="form-label">Description</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.6, padding: '8px 12px', background: 'var(--bg-tertiary)', borderRadius: 6 }}>
                  {selected.description}
                </div>
              </div>
              {selected.resolution_notes && (
                <div className="form-group">
                  <div className="form-label">Resolution Notes</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{selected.resolution_notes}</div>
                </div>
              )}
            </div>
            <div className="modal__footer">
              {selected.status === 'in_progress' && (
                <button className="btn btn--primary" onClick={() => handleResolve(selected, 'resolved')}>Mark Resolved</button>
              )}
              {selected.status === 'open' && (
                <button className="btn btn--secondary" onClick={() => handleResolve(selected, 'in_progress')}>Assign to Team</button>
              )}
              <button className="btn btn--secondary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* New Report Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">Submit Citizen Report</span>
              <button className="modal__close" onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal__body">
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Citizen Name</label>
                    <input className="form-input" value={form.citizen_name} onChange={e => setForm(f => ({ ...f, citizen_name: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Citizen Email</label>
                    <input className="form-input" type="email" value={form.citizen_email} onChange={e => setForm(f => ({ ...f, citizen_email: e.target.value }))} required />
                  </div>
                </div>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Issue Type</label>
                    <select className="form-select" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                      {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Priority</label>
                    <select className="form-select" value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Bin ID (if known)</label>
                  <input className="form-input" value={form.bin_id} onChange={e => setForm(f => ({ ...f, bin_id: e.target.value }))} placeholder="BIN-0001" />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea className="form-textarea" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} required minLength={10} rows={3} />
                </div>
              </div>
              <div className="modal__footer">
                <button type="button" className="btn btn--secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn--primary" disabled={createReport.isLoading}>
                  {createReport.isLoading ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
