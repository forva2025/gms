import React, { useState } from 'react';
import { useTasks, useSchedulingStats, useCreateTask, useUpdateTask, useDrivers, useVehicles } from '../hooks/useApi';
import { Calendar, Plus, X, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const STATUS_BADGE = {
  pending: 'orange', in_progress: 'blue', completed: 'green', missed: 'red', cancelled: 'gray',
};

export default function SchedulingPage() {
  const [filters, setFilters] = useState({ status: '', zone: '', scheduled_date: '' });
  const [showCreate, setShowCreate] = useState(false);
  const [taskForm, setTaskForm] = useState({
    driver_id: '', vehicle_id: '', zone: 'ZONE-1',
    bins_assigned: 'BIN-0001,BIN-0002,BIN-0003',
    scheduled_date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const activeFilters = Object.fromEntries(Object.entries(filters).filter(([_, v]) => v !== ''));
  const { data: tasksData, isLoading } = useTasks({ ...activeFilters, limit: 100 });
  const { data: schedStats } = useSchedulingStats();
  const { data: driversData } = useDrivers({ status: 'available', limit: 50 });
  const { data: vehiclesData } = useVehicles({ status: 'available', limit: 50 });

  const createTask = useCreateTask();
  const updateTask = useUpdateTask();

  const tasks = tasksData?.tasks ?? [];
  const drivers = driversData?.drivers ?? [];
  const vehicles = vehiclesData?.vehicles ?? [];

  const todayStats = schedStats?.today_tasks_by_status ?? [];
  const completed = todayStats.find(s => s._id === 'completed')?.count ?? 0;
  const pending = todayStats.find(s => s._id === 'pending')?.count ?? 0;
  const inProgress = todayStats.find(s => s._id === 'in_progress')?.count ?? 0;
  const missed = todayStats.find(s => s._id === 'missed')?.count ?? 0;
  const total = todayStats.reduce((a, s) => a + s.count, 0);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const bins = taskForm.bins_assigned.split(',').map(b => b.trim()).filter(Boolean);
      await createTask.mutateAsync({ ...taskForm, bins_assigned: bins });
      toast.success('Task created and dispatched');
      setShowCreate(false);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create task');
    }
  };

  const handleStatusChange = async (task, status) => {
    try {
      await updateTask.mutateAsync({ id: task.id, status });
      toast.success(`Task marked as ${status}`);
    } catch {
      toast.error('Update failed');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Scheduling & Dispatch</h1>
          <p className="page-subtitle">Create and manage collection tasks for drivers</p>
        </div>
        <div className="page-actions">
          <button className="btn btn--primary btn--sm" onClick={() => setShowCreate(true)}>
            <Plus size={13} /> Create Task
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card stat-card--blue">
          <Clock size={16} className="stat-card__icon" />
          <div className="stat-card__label">Total Today</div>
          <div className="stat-card__value">{total}</div>
        </div>
        <div className="stat-card stat-card--green">
          <CheckCircle size={16} className="stat-card__icon" />
          <div className="stat-card__label">Completed</div>
          <div className="stat-card__value" style={{ color: 'var(--accent-green)' }}>{completed}</div>
        </div>
        <div className="stat-card stat-card--orange">
          <div className="stat-card__label">In Progress</div>
          <div className="stat-card__value" style={{ color: 'var(--accent-orange)' }}>{inProgress}</div>
        </div>
        <div className="stat-card stat-card--red">
          <AlertCircle size={16} className="stat-card__icon" />
          <div className="stat-card__label">Missed</div>
          <div className="stat-card__value" style={{ color: 'var(--accent-red)' }}>{missed}</div>
        </div>
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <div className="card" style={{ marginBottom: 20, padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            <span>Today's Completion Rate</span>
            <span style={{ color: 'var(--accent-green)', fontWeight: 700, fontFamily: 'Space Mono' }}>
              {Math.round((completed / total) * 100)}%
            </span>
          </div>
          <div style={{ height: 8, background: 'var(--bg-tertiary)', borderRadius: 4, display: 'flex', overflow: 'hidden' }}>
            <div style={{ width: `${(completed / total) * 100}%`, background: 'var(--accent-green)' }} />
            <div style={{ width: `${(inProgress / total) * 100}%`, background: 'var(--accent-blue)' }} />
            <div style={{ width: `${(pending / total) * 100}%`, background: 'var(--accent-orange)', opacity: 0.5 }} />
            <div style={{ width: `${(missed / total) * 100}%`, background: 'var(--accent-red)' }} />
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            {[
              { color: 'var(--accent-green)', label: `Completed (${completed})` },
              { color: 'var(--accent-blue)', label: `In Progress (${inProgress})` },
              { color: 'var(--accent-orange)', label: `Pending (${pending})` },
              { color: 'var(--accent-red)', label: `Missed (${missed})` },
            ].map(l => (
              <span key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: l.color, display: 'inline-block' }} />
                {l.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="filter-bar">
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="missed">Missed</option>
        </select>
        <select className="form-select" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.zone} onChange={e => setFilters(f => ({ ...f, zone: e.target.value }))}>
          <option value="">All Zones</option>
          {['ZONE-1','ZONE-2','ZONE-3','ZONE-4','ZONE-5'].map(z => <option key={z}>{z}</option>)}
        </select>
        <input type="date" className="form-input" style={{ height: 32, fontSize: '0.8rem', padding: '0 10px' }}
          value={filters.scheduled_date} onChange={e => setFilters(f => ({ ...f, scheduled_date: e.target.value }))} />
        {Object.values(filters).some(Boolean) && (
          <button className="btn btn--secondary btn--sm" onClick={() => setFilters({ status: '', zone: '', scheduled_date: '' })}>
            <X size={13} /> Clear
          </button>
        )}
      </div>

      {/* Tasks Table */}
      <div className="card">
        <div className="card__header">
          <span className="card__title">Collection Tasks ({tasks.length})</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Task ID</th>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Zone</th>
                <th>Date</th>
                <th>Bins</th>
                <th>Collected</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
              ) : tasks.map(task => (
                <tr key={task.id}>
                  <td className="text-mono" style={{ color: 'var(--accent-blue)', fontSize: '0.75rem' }}>{task.task_id}</td>
                  <td className="text-primary">{task.driver_id}</td>
                  <td className="text-mono">{task.vehicle_id}</td>
                  <td><span className="badge badge--blue">{task.zone}</span></td>
                  <td style={{ fontSize: '0.75rem' }}>{task.scheduled_date}</td>
                  <td>{task.bins_assigned?.length ?? 0}</td>
                  <td className="text-mono" style={{ color: 'var(--accent-green)' }}>{task.bins_collected ?? 0}</td>
                  <td>
                    <span className={`badge badge--${STATUS_BADGE[task.status] ?? 'gray'}`}>
                      {task.status?.replace('_', ' ')}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {task.status === 'pending' && (
                        <button className="btn btn--secondary btn--sm"
                          onClick={() => handleStatusChange(task, 'in_progress')}>
                          Start
                        </button>
                      )}
                      {task.status === 'in_progress' && (
                        <button className="btn btn--primary btn--sm"
                          onClick={() => handleStatusChange(task, 'completed')}>
                          Complete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Task Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">Create Collection Task</span>
              <button className="modal__close" onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal__body">
                <div className="form-group">
                  <label className="form-label">Driver</label>
                  <select className="form-select" value={taskForm.driver_id}
                    onChange={e => setTaskForm(f => ({ ...f, driver_id: e.target.value }))} required>
                    <option value="">Select driver...</option>
                    {drivers.map(d => <option key={d.id} value={d.employee_id}>{d.full_name} ({d.employee_id})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Vehicle</label>
                  <select className="form-select" value={taskForm.vehicle_id}
                    onChange={e => setTaskForm(f => ({ ...f, vehicle_id: e.target.value }))} required>
                    <option value="">Select vehicle...</option>
                    {vehicles.map(v => <option key={v.id} value={v.plate}>{v.plate} — {v.model}</option>)}
                  </select>
                </div>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Zone</label>
                    <select className="form-select" value={taskForm.zone}
                      onChange={e => setTaskForm(f => ({ ...f, zone: e.target.value }))}>
                      {['ZONE-1','ZONE-2','ZONE-3','ZONE-4','ZONE-5'].map(z => <option key={z}>{z}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Scheduled Date</label>
                    <input type="date" className="form-input" value={taskForm.scheduled_date}
                      onChange={e => setTaskForm(f => ({ ...f, scheduled_date: e.target.value }))} required />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Bins (comma-separated)</label>
                  <textarea className="form-textarea" value={taskForm.bins_assigned}
                    onChange={e => setTaskForm(f => ({ ...f, bins_assigned: e.target.value }))}
                    placeholder="BIN-0001, BIN-0002, BIN-0003" style={{ minHeight: 70 }} />
                </div>
                <div className="form-group">
                  <label className="form-label">Notes (optional)</label>
                  <input className="form-input" value={taskForm.notes}
                    onChange={e => setTaskForm(f => ({ ...f, notes: e.target.value }))} />
                </div>
              </div>
              <div className="modal__footer">
                <button type="button" className="btn btn--secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn--primary" disabled={createTask.isLoading}>
                  {createTask.isLoading ? 'Dispatching...' : 'Dispatch Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
