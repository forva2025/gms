import { useQuery, useMutation, useQueryClient } from 'react-query';
import axios from 'axios';

// ── Bins ──────────────────────────────────────────────────────────────────────
export const useBins = (params = {}) => useQuery(
  ['bins', params],
  () => axios.get('/api/v1/bins', { params }).then(r => r.data),
  { staleTime: 30000 }
);

export const useBinStats = () => useQuery(
  'bin-stats',
  () => axios.get('/api/v1/bins/stats/summary').then(r => r.data),
  { staleTime: 60000 }
);

export const useCreateBin = () => {
  const qc = useQueryClient();
  return useMutation(
    data => axios.post('/api/v1/bins', data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('bins') }
  );
};

export const useUpdateBin = () => {
  const qc = useQueryClient();
  return useMutation(
    ({ id, ...data }) => axios.patch(`/api/v1/bins/${id}`, data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('bins') }
  );
};

// ── Fleet ──────────────────────────────────────────────────────────────────────
export const useVehicles = (params = {}) => useQuery(
  ['vehicles', params],
  () => axios.get('/api/v1/vehicles', { params }).then(r => r.data),
  { staleTime: 30000 }
);

export const useDrivers = (params = {}) => useQuery(
  ['drivers', params],
  () => axios.get('/api/v1/drivers', { params }).then(r => r.data),
  { staleTime: 30000 }
);

export const useFleetStats = () => useQuery(
  'fleet-stats',
  () => axios.get('/api/v1/fleet/stats').then(r => r.data),
  { staleTime: 60000 }
);

export const useCreateVehicle = () => {
  const qc = useQueryClient();
  return useMutation(
    data => axios.post('/api/v1/vehicles', data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('vehicles') }
  );
};

export const useCreateDriver = () => {
  const qc = useQueryClient();
  return useMutation(
    data => axios.post('/api/v1/drivers', data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('drivers') }
  );
};

export const useUpdateDriver = () => {
  const qc = useQueryClient();
  return useMutation(
    ({ id, ...data }) => axios.patch(`/api/v1/drivers/${id}`, data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('drivers') }
  );
};

// ── Scheduling ─────────────────────────────────────────────────────────────────
export const useTasks = (params = {}) => useQuery(
  ['tasks', params],
  () => axios.get('/api/v1/tasks', { params }).then(r => r.data),
  { staleTime: 30000, refetchInterval: 60000 }
);

export const useSchedules = (params = {}) => useQuery(
  ['schedules', params],
  () => axios.get('/api/v1/schedules', { params }).then(r => r.data),
  { staleTime: 60000 }
);

export const useSchedulingStats = () => useQuery(
  'scheduling-stats',
  () => axios.get('/api/v1/scheduling/stats').then(r => r.data),
  { staleTime: 30000 }
);

export const useCreateTask = () => {
  const qc = useQueryClient();
  return useMutation(
    data => axios.post('/api/v1/tasks', data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('tasks') }
  );
};

export const useUpdateTask = () => {
  const qc = useQueryClient();
  return useMutation(
    ({ id, ...data }) => axios.patch(`/api/v1/tasks/${id}`, data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('tasks') }
  );
};

// ── Collections ────────────────────────────────────────────────────────────────
export const useCollections = (params = {}) => useQuery(
  ['collections', params],
  () => axios.get('/api/v1/collections', { params }).then(r => r.data),
  { staleTime: 30000 }
);

export const useDailyStats = (days = 7) => useQuery(
  ['daily-stats', days],
  () => axios.get('/api/v1/collections/stats/daily', { params: { days } }).then(r => r.data),
  { staleTime: 60000 }
);

export const useZoneStats = () => useQuery(
  'zone-stats',
  () => axios.get('/api/v1/collections/stats/zones').then(r => r.data),
  { staleTime: 60000 }
);

export const useCreateCollection = () => {
  const qc = useQueryClient();
  return useMutation(
    data => axios.post('/api/v1/collections', data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('collections') }
  );
};

// ── Reports ────────────────────────────────────────────────────────────────────
export const useReports = (params = {}) => useQuery(
  ['reports', params],
  () => axios.get('/api/v1/reports', { params }).then(r => r.data),
  { staleTime: 30000 }
);

export const useReportStats = () => useQuery(
  'report-stats',
  () => axios.get('/api/v1/reports/stats/summary').then(r => r.data),
  { staleTime: 60000 }
);

export const useCreateReport = () => {
  const qc = useQueryClient();
  return useMutation(
    data => axios.post('/api/v1/reports', data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('reports') }
  );
};

export const useUpdateReport = () => {
  const qc = useQueryClient();
  return useMutation(
    ({ id, ...data }) => axios.patch(`/api/v1/reports/${id}`, data).then(r => r.data),
    { onSuccess: () => qc.invalidateQueries('reports') }
  );
};
