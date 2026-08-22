import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import TeacherDashboard from './components/TeacherDashboard';
import StudentView from './components/StudentView';

export default function App() {
  const [tokenFromUrl, setTokenFromUrl] = useState(null);
  const [currentRole, setCurrentRole] = useState('teacher');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (token) {
      setTokenFromUrl(token);
      setCurrentRole('student');
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 selection:bg-indigo-500 selection:text-white">
      <Navbar currentRole={currentRole} onRoleChange={setCurrentRole} />

      <main className="flex-1 w-full pb-12">
        {currentRole === 'teacher' ? (
          <TeacherDashboard />
        ) : (
          <StudentView initialToken={tokenFromUrl} />
        )}
      </main>

      <footer className="border-t border-slate-900 py-6 text-center text-xs text-slate-600">
        <p>Sistema de Asistencia Dinámica con QR • Anti-Fraude TOTP</p>
      </footer>
    </div>
  );
}
