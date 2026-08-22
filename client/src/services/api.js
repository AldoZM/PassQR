import { io } from 'socket.io-client';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || (window.location.port === '5173' ? `http://${window.location.hostname}:3001` : window.location.origin);

export const socket = io(BACKEND_URL, {
  autoConnect: true,
  transports: ['websocket', 'polling']
});

export const api = {
  // Sessions
  getSessions: async () => {
    const res = await fetch(`${BACKEND_URL}/api/sessions`);
    if (!res.ok) throw new Error('Error al obtener sesiones');
    return res.json();
  },

  createSession: async (data) => {
    const res = await fetch(`${BACKEND_URL}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al crear sesión');
    }
    return res.json();
  },

  getSessionDetails: async (sessionId) => {
    const res = await fetch(`${BACKEND_URL}/api/sessions/${sessionId}`);
    if (!res.ok) throw new Error('Error al obtener detalles de la sesión');
    return res.json();
  },

  toggleSessionStatus: async (sessionId, isActive) => {
    const res = await fetch(`${BACKEND_URL}/api/sessions/${sessionId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: isActive })
    });
    if (!res.ok) throw new Error('Error al cambiar estado de la sesión');
    return res.json();
  },

  // Student Scan
  scanAttendance: async ({ token, matricula, name, deviceFingerprint }) => {
    const res = await fetch(`${BACKEND_URL}/api/attendances/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        matricula,
        name,
        device_fingerprint: deviceFingerprint
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error al registrar asistencia');
    }
    return data;
  },

  // Manual Attendance
  manualAttendance: async (data) => {
    const res = await fetch(`${BACKEND_URL}/api/attendances/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al registrar asistencia manual');
    }
    return res.json();
  },

  deleteAttendance: async (attendanceId) => {
    const res = await fetch(`${BACKEND_URL}/api/attendances/${attendanceId}`, {
      method: 'DELETE'
    });
    if (!res.ok) throw new Error('Error al eliminar registro');
    return res.json();
  },

  // Students
  getStudents: async (groupId) => {
    const url = groupId ? `${BACKEND_URL}/api/students?group_id=${groupId}` : `${BACKEND_URL}/api/students`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Error al obtener alumnos');
    return res.json();
  },

  bulkImportStudents: async (groupId, students) => {
    const res = await fetch(`${BACKEND_URL}/api/students/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ group_id: groupId, students })
    });
    if (!res.ok) throw new Error('Error al importar lista de alumnos');
    return res.json();
  },

  getOverviewStats: async () => {
    const res = await fetch(`${BACKEND_URL}/api/stats/overview`);
    if (!res.ok) throw new Error('Error al obtener estadísticas');
    return res.json();
  },

  getExportUrl: (sessionId) => {
    return `${BACKEND_URL}/api/sessions/${sessionId}/export-excel`;
  },

  getNetworkInfo: async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/network-info`);
      if (!res.ok) throw new Error('Error al obtener network info');
      return res.json();
    } catch {
      return { fullBaseUrl: window.location.origin };
    }
  }
};
