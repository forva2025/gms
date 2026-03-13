import React, { useState } from 'react';
import { useTasks, useUpdateTask, useCreateCollection } from '../hooks/useApi';
import { useAuth } from '../contexts/AuthContext';
import { CheckCircle, Clock, Truck, AlertCircle, Camera, X } from 'lucide-react';
import toast from 'react-hot-toast';

const STATUS_CONFIG = {
  pending:     { color: 'var(--accent-orange)', bg: 'rgba(255,166,87,0.1)',  label: 'Pending',     icon: Clock },
  in_progress: { color: 'var(--accent-blue)',   bg: 'rgba(88,166,255,0.1)', label: 'In Progress', icon: Truck },
  completed:   { color: 'var(--accent-green)',  bg: 'rgba(63,185,80,0.1)',  label: 'Completed',   icon: CheckCircle },
  missed:      { color: 'var(--accent-red)',    bg: 'rgba(248,81,73,0.1)',  label: 'Missed',      icon: AlertCircle },
};

export default function DriverTaskPage() {
  const { user } = useAuth();
  const [selectedTask, setSelectedTask] = useState(null);
  const [collectForm, setCollectForm] = useState({ amount_kg: 30, notes: '' });

  const today = new Date().toISOString().split('T')[0];
  const { data: tasksData, isLoading } = useTasks({ scheduled_date: today, limit: 50 });
  const updateTask = useUpdateTask();
  const createCollection = useCreateCollection();

  const tasks = tasksData?.tasks ?? [];
  const pending = tasks.filter(t => t.status === 'pending').length;
  const completed = tasks.filter(t => t.status === 'completed').length;
  const inProgress = tasks.filter(t => t.status === 'in_progress').length;

  const handleStartTask = async (task) => {
    try {
      await updateTask.mutateAsync({ id: task.id, status: 'in_progress' });
      toast.success('Task started — good luck!');
    } catch {
      toast.error('Failed to start task');
    }
  };

  const handleCompleteTask = async (task) => {
    try {
      // Record collection events for each bin
      for (const bin of (task.bins_assigned ?? [])) {
        await createCollection.mutateAsync({
          bin_id: bin,
          driver_id: task.driver_id,
          vehicle_id: task.vehicle_id,
          zone: task.zone,
          amount_kg: collectForm.amount_kg / Math.max(1, task.bins_assigned?.length ?? 1),
          fill_level_before: 0.7,
          notes: collectForm.notes,
        });
      }
      await updateTask.mutateAsync({
        id: task.id,
        status: 'completed',
        bins_collected: task.bins_assigned?.length ?? 0,
        notes: collectForm.notes,
      });
      toast.success('Task completed! Collection events recorded.');
      setSelectedTask(null);
    } catch {
      toast.error('Failed to complete task');
    }
  };

  return (
    <div style={{ maxWidth: 600, margin: '0 auto' }}>
      {/* Driver Header */}
      <div style={{
        background: 'var(--bg-card)', border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)', padding: 20, marginBottom: 20,
        display: 'flex', alignItems: 'center', gap: 16,
      }}>
        <div style={{
          width: 52, height: 52, borderRadius: '50%', background: 'var(--accent-green)',
          color: '#000', fontWeight: 700, fontSize: '1.2rem',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          textTransform: 'uppercase',
        }}>
          {user?.full_name?.[0] ?? 'D'}
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
            {user?.full_name ?? user?.username}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Driver · {today}
          </div>
        </div>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          <div style={{ fontFamily: 'Space Mono', fontSize: '1.4rem', fontWeight: 700, color: 'var(--accent-green)' }}>
            {completed}/{tasks.length}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', letterSpacing: '0.5px', textTransform: 'uppercase' }}>Completed</div>
        </div>
      </div>

      {/* Progress bar */}
      {tasks.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ height: 8, background: 'var(--bg-tertiary)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{
              height: '100%', width: `${(completed / tasks.length) * 100}%`,
              background: 'var(--accent-green)', borderRadius: 4,
              transition: 'width 0.5s ease',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            <span>{pending} pending</span>
            <span>{inProgress} in progress</span>
            <span>{completed} done</span>
          </div>
        </div>
      )}

      {/* Task list */}
      {isLoading ? (
        <div className="loading-placeholder"><div className="spinner" /></div>
      ) : tasks.length === 0 ? (
        <div style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', padding: 40, textAlign: 'center', color: 'var(--text-muted)',
        }}>
          <CheckCircle size={32} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <div>No tasks assigned for today</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tasks.map(task => {
            const cfg = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.pending;
            const StatusIcon = cfg.icon;
            return (
              <div key={task.id} style={{
                background: 'var(--bg-card)', border: '1px solid var(--border)',
                borderRadius: 'var(--radius)', overflow: 'hidden',
              }}>
                {/* Task header */}
                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 6,
                    background: cfg.bg, color: cfg.color,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <StatusIcon size={16} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: 'Space Mono', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {task.task_id}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {task.zone} · {task.vehicle_id}
                    </div>
                  </div>
                  <span style={{
                    background: cfg.bg, color: cfg.color,
                    padding: '2px 8px', borderRadius: 20, fontSize: '0.65rem', fontWeight: 700,
                    textTransform: 'uppercase', letterSpacing: '0.5px',
                  }}>
                    {cfg.label}
                  </span>
                </div>

                {/* Task body */}
                <div style={{ padding: '10px 16px' }}>
                  <div style={{ display: 'flex', gap: 16, fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
                    <span>🗑 {task.bins_assigned?.length ?? 0} bins assigned</span>
                    <span>✅ {task.bins_collected ?? 0} collected</span>
                  </div>
                  {task.bins_assigned?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                      {task.bins_assigned.map(bin => (
                        <span key={bin} style={{
                          background: 'var(--bg-tertiary)', border: '1px solid var(--border)',
                          padding: '2px 7px', borderRadius: 4, fontSize: '0.68rem',
                          fontFamily: 'Space Mono', color: 'var(--text-muted)',
                        }}>{bin}</span>
                      ))}
                    </div>
                  )}

                  {/* Action buttons */}
                  <div style={{ display: 'flex', gap: 8 }}>
                    {task.status === 'pending' && (
                      <button className="btn btn--primary" style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => handleStartTask(task)}>
                        <Truck size={14} /> Start Route
                      </button>
                    )}
                    {task.status === 'in_progress' && (
                      <button className="btn btn--primary" style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => setSelectedTask(task)}>
                        <CheckCircle size={14} /> Mark Complete
                      </button>
                    )}
                    {task.status === 'completed' && (
                      <div style={{ flex: 1, textAlign: 'center', color: 'var(--accent-green)', fontSize: '0.8rem', fontWeight: 600, padding: '8px 0' }}>
                        ✓ Completed
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Complete task modal */}
      {selectedTask && (
        <div className="modal-overlay" onClick={() => setSelectedTask(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">Complete Task {selectedTask.task_id}</span>
              <button className="modal__close" onClick={() => setSelectedTask(null)}><X size={16} /></button>
            </div>
            <div className="modal__body">
              <div className="form-group">
                <label className="form-label">Total Weight Collected (kg)</label>
                <input type="number" className="form-input" value={collectForm.amount_kg}
                  onChange={e => setCollectForm(f => ({ ...f, amount_kg: +e.target.value }))} min={0} />
              </div>
              <div className="form-group">
                <label className="form-label">Notes / Issues</label>
                <textarea className="form-textarea" value={collectForm.notes}
                  onChange={e => setCollectForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="Any issues encountered..." />
              </div>
              <div style={{
                background: 'var(--bg-tertiary)', border: '1px dashed var(--border)',
                borderRadius: 'var(--radius)', padding: 20, textAlign: 'center',
                color: 'var(--text-muted)', fontSize: '0.8rem', cursor: 'pointer',
              }}>
                <Camera size={20} style={{ margin: '0 auto 6px', display: 'block' }} />
                Upload Collection Photo (optional)
              </div>
            </div>
            <div className="modal__footer">
              <button className="btn btn--secondary" onClick={() => setSelectedTask(null)}>Cancel</button>
              <button className="btn btn--primary" onClick={() => handleCompleteTask(selectedTask)}
                disabled={createCollection.isLoading || updateTask.isLoading}>
                {createCollection.isLoading ? 'Saving...' : 'Confirm Complete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
