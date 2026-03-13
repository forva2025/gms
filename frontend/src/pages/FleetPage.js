import React, { useState } from 'react';
import { useVehicles, useDrivers, useFleetStats, useCreateDriver, useCreateVehicle, useUpdateDriver } from '../hooks/useApi';
import { Truck, Users, Plus, X, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const statusBadge = (status) => {
  const map = {
    available: 'green', on_route: 'blue', maintenance: 'orange',
    inactive: 'gray', off_duty: 'gray', sick_leave: 'red',
  };
  return <span className={`badge badge--${map[status] ?? 'gray'}`}>{status?.replace('_', ' ')}</span>;
};

export default function FleetPage() {
  const [tab, setTab] = useState('vehicles');
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [showAddDriver, setShowAddDriver] = useState(false);

  const { data: vehiclesData, isLoading: vLoading } = useVehicles({ limit: 100 });
  const { data: driversData, isLoading: dLoading } = useDrivers({ limit: 100 });
  const { data: stats } = useFleetStats();
  const createVehicle = useCreateVehicle();
  const createDriver = useCreateDriver();
  const updateDriver = useUpdateDriver();

  const vehicles = vehiclesData?.vehicles ?? [];
  const drivers = driversData?.drivers ?? [];

  const [vForm, setVForm] = useState({ plate: '', model: '', capacity_kg: 5000, fuel_type: 'diesel', year: 2022, zone: 'ZONE-1' });
  const [dForm, setDForm] = useState({ employee_id: '', full_name: '', phone: '', license_number: '', zone: 'ZONE-1', shift: 'morning' });

  const handleAddVehicle = async (e) => {
    e.preventDefault();
    try {
      await createVehicle.mutateAsync(vForm);
      toast.success('Vehicle added successfully');
      setShowAddVehicle(false);
      setVForm({ plate: '', model: '', capacity_kg: 5000, fuel_type: 'diesel', year: 2022, zone: 'ZONE-1' });
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to add vehicle');
    }
  };

  const handleAddDriver = async (e) => {
    e.preventDefault();
    try {
      await createDriver.mutateAsync(dForm);
      toast.success('Driver added successfully');
      setShowAddDriver(false);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to add driver');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Fleet & Drivers</h1>
          <p className="page-subtitle">Manage vehicles, drivers and assignments</p>
        </div>
        <div className="page-actions">
          <button className="btn btn--secondary btn--sm" onClick={() => setShowAddVehicle(true)}>
            <Truck size={13} /> Add Vehicle
          </button>
          <button className="btn btn--primary btn--sm" onClick={() => setShowAddDriver(true)}>
            <Plus size={13} /> Add Driver
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card stat-card--blue">
          <Truck size={16} className="stat-card__icon" />
          <div className="stat-card__label">Total Vehicles</div>
          <div className="stat-card__value">{stats?.total_vehicles ?? '—'}</div>
        </div>
        <div className="stat-card stat-card--green">
          <Users size={16} className="stat-card__icon" />
          <div className="stat-card__label">Total Drivers</div>
          <div className="stat-card__value">{stats?.total_drivers ?? '—'}</div>
        </div>
        <div className="stat-card stat-card--orange">
          <div className="stat-card__label">On Route</div>
          <div className="stat-card__value">
            {(stats?.vehicles_by_status ?? []).find(s => s._id === 'on_route')?.count ?? 0}
          </div>
        </div>
        <div className="stat-card stat-card--red">
          <div className="stat-card__label">In Maintenance</div>
          <div className="stat-card__value">
            {(stats?.vehicles_by_status ?? []).find(s => s._id === 'maintenance')?.count ?? 0}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 2, marginBottom: 16, borderBottom: '1px solid var(--border)', paddingBottom: 0 }}>
        {['vehicles', 'drivers'].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            background: 'none', border: 'none',
            padding: '8px 16px',
            fontSize: '0.8rem', fontWeight: 600,
            color: tab === t ? 'var(--accent-green)' : 'var(--text-secondary)',
            borderBottom: tab === t ? '2px solid var(--accent-green)' : '2px solid transparent',
            marginBottom: -1, textTransform: 'capitalize', cursor: 'pointer',
            transition: 'all 0.15s',
          }}>
            {t}
          </button>
        ))}
      </div>

      {/* Vehicles Table */}
      {tab === 'vehicles' && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Plate</th>
                  <th>Model</th>
                  <th>Capacity</th>
                  <th>Zone</th>
                  <th>Fuel</th>
                  <th>Year</th>
                  <th>Status</th>
                  <th>Collections</th>
                </tr>
              </thead>
              <tbody>
                {vLoading ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
                ) : vehicles.map(v => (
                  <tr key={v.id}>
                    <td className="text-primary text-mono">{v.plate}</td>
                    <td>{v.model}</td>
                    <td>{v.capacity_kg?.toLocaleString()} kg</td>
                    <td><span className="badge badge--blue">{v.zone}</span></td>
                    <td style={{ textTransform: 'capitalize' }}>{v.fuel_type}</td>
                    <td>{v.year}</td>
                    <td>{statusBadge(v.status)}</td>
                    <td className="text-mono" style={{ color: 'var(--text-primary)' }}>{v.total_collections ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Drivers Table */}
      {tab === 'drivers' && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Employee ID</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>License</th>
                  <th>Zone</th>
                  <th>Shift</th>
                  <th>Status</th>
                  <th>Collections Today</th>
                </tr>
              </thead>
              <tbody>
                {dLoading ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
                ) : drivers.map(d => (
                  <tr key={d.id}>
                    <td className="text-mono" style={{ color: 'var(--accent-blue)' }}>{d.employee_id}</td>
                    <td className="text-primary">{d.full_name}</td>
                    <td>{d.phone}</td>
                    <td className="text-mono">{d.license_number}</td>
                    <td><span className="badge badge--blue">{d.zone}</span></td>
                    <td style={{ textTransform: 'capitalize' }}>{d.shift}</td>
                    <td>{statusBadge(d.status)}</td>
                    <td className="text-mono" style={{ color: 'var(--accent-green)', fontWeight: 700 }}>{d.collections_today ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Vehicle Modal */}
      {showAddVehicle && (
        <div className="modal-overlay" onClick={() => setShowAddVehicle(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">Add Vehicle</span>
              <button className="modal__close" onClick={() => setShowAddVehicle(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddVehicle}>
              <div className="modal__body">
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Plate Number</label>
                    <input className="form-input" value={vForm.plate} onChange={e => setVForm(f => ({ ...f, plate: e.target.value }))} required placeholder="KAA-001A" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Model</label>
                    <input className="form-input" value={vForm.model} onChange={e => setVForm(f => ({ ...f, model: e.target.value }))} required placeholder="Scania P320" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Capacity (kg)</label>
                    <input className="form-input" type="number" value={vForm.capacity_kg} onChange={e => setVForm(f => ({ ...f, capacity_kg: +e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Year</label>
                    <input className="form-input" type="number" value={vForm.year} onChange={e => setVForm(f => ({ ...f, year: +e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Zone</label>
                    <select className="form-select" value={vForm.zone} onChange={e => setVForm(f => ({ ...f, zone: e.target.value }))}>
                      {['ZONE-1','ZONE-2','ZONE-3','ZONE-4','ZONE-5'].map(z => <option key={z}>{z}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Fuel Type</label>
                    <select className="form-select" value={vForm.fuel_type} onChange={e => setVForm(f => ({ ...f, fuel_type: e.target.value }))}>
                      <option value="diesel">Diesel</option>
                      <option value="petrol">Petrol</option>
                      <option value="electric">Electric</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal__footer">
                <button type="button" className="btn btn--secondary" onClick={() => setShowAddVehicle(false)}>Cancel</button>
                <button type="submit" className="btn btn--primary" disabled={createVehicle.isLoading}>
                  {createVehicle.isLoading ? 'Adding...' : 'Add Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Driver Modal */}
      {showAddDriver && (
        <div className="modal-overlay" onClick={() => setShowAddDriver(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal__header">
              <span className="modal__title">Add Driver</span>
              <button className="modal__close" onClick={() => setShowAddDriver(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddDriver}>
              <div className="modal__body">
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Employee ID</label>
                    <input className="form-input" value={dForm.employee_id} onChange={e => setDForm(f => ({ ...f, employee_id: e.target.value }))} required placeholder="DRV-1021" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Full Name</label>
                    <input className="form-input" value={dForm.full_name} onChange={e => setDForm(f => ({ ...f, full_name: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phone</label>
                    <input className="form-input" value={dForm.phone} onChange={e => setDForm(f => ({ ...f, phone: e.target.value }))} required placeholder="+256-700-000000" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">License Number</label>
                    <input className="form-input" value={dForm.license_number} onChange={e => setDForm(f => ({ ...f, license_number: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Zone</label>
                    <select className="form-select" value={dForm.zone} onChange={e => setDForm(f => ({ ...f, zone: e.target.value }))}>
                      {['ZONE-1','ZONE-2','ZONE-3','ZONE-4','ZONE-5'].map(z => <option key={z}>{z}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Shift</label>
                    <select className="form-select" value={dForm.shift} onChange={e => setDForm(f => ({ ...f, shift: e.target.value }))}>
                      <option value="morning">Morning</option>
                      <option value="afternoon">Afternoon</option>
                      <option value="night">Night</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal__footer">
                <button type="button" className="btn btn--secondary" onClick={() => setShowAddDriver(false)}>Cancel</button>
                <button type="submit" className="btn btn--primary" disabled={createDriver.isLoading}>
                  {createDriver.isLoading ? 'Adding...' : 'Add Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
