import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { 
  QrCode, 
  CheckCircle2, 
  AlertCircle, 
  User, 
  Hash, 
  Clock, 
  Sparkles, 
  ShieldCheck, 
  History,
  Edit3
} from 'lucide-react';
import QRScannerModal from './QRScannerModal';
import { api } from '../services/api';
import { obtenerHuellaDispositivo } from '../services/device';

export default function StudentView({ initialToken }) {
  const [matricula, setMatricula] = useState(() => localStorage.getItem('asistencia_matricula') || '');
  const [name, setName] = useState(() => localStorage.getItem('asistencia_name') || '');
  const [isSaved, setIsSaved] = useState(() => !!localStorage.getItem('asistencia_matricula'));
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  
  const [pendingToken, setPendingToken] = useState(initialToken || null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'success'|'error'|'info', text, details }
  const [recentHistory, setRecentHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('asistencia_recent_history') || '[]');
    } catch {
      return [];
    }
  });

  const hasProcessedInitialRef = useRef(false);

  // Auto-fetch student name if registered
  useEffect(() => {
    if (matricula && !name) {
      api.getStudents().then(students => {
        const found = students.find(s => s.matricula === matricula.trim());
        if (found) {
          setName(found.name);
          localStorage.setItem('asistencia_name', found.name);
        }
      }).catch(() => {});
    }
  }, [matricula]);

  // Handle initial token from URL when scanned via native phone camera
  useEffect(() => {
    if (initialToken && !hasProcessedInitialRef.current) {
      hasProcessedInitialRef.current = true;
      if (matricula.trim()) {
        processToken(initialToken);
      } else {
        setPendingToken(initialToken);
        setStatusMessage({
          type: 'info',
          text: 'Código QR detectado de tu clase',
          details: 'Por favor ingresa tu matrícula abajo para confirmar tu asistencia.'
        });
      }
      // Clean query parameter from browser address bar
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [initialToken, matricula]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!matricula.trim()) return;

    localStorage.setItem('asistencia_matricula', matricula.trim());
    if (name.trim()) localStorage.setItem('asistencia_name', name.trim());
    setIsSaved(true);
    setIsEditingProfile(false);

    if (pendingToken) {
      const tokenToProcess = pendingToken;
      setPendingToken(null);
      processToken(tokenToProcess, matricula.trim(), name.trim());
    }
  };

  const handleScanSuccess = async (scannedData) => {
    setIsScannerOpen(false);
    await processToken(scannedData);
  };

  const extractCleanToken = (raw) => {
    if (!raw) return '';
    let text = raw.trim();
    if (text.includes('token=')) {
      try {
        const url = new URL(text, window.location.origin);
        return url.searchParams.get('token') || text;
      } catch {
        const match = text.match(/token=([^&]+)/);
        if (match) return decodeURIComponent(match[1]);
      }
    }
    return text;
  };

  const processToken = async (rawToken, overrideMatricula = null, overrideName = null) => {
    const activeMatricula = overrideMatricula || matricula.trim();
    const activeName = overrideName || name.trim();

    if (!activeMatricula) {
      setPendingToken(rawToken);
      setStatusMessage({
        type: 'error',
        text: 'Primero debes ingresar tu número de matrícula.'
      });
      return;
    }

    const cleanToken = extractCleanToken(rawToken);

    setLoading(true);
    setStatusMessage(null);

    try {
      const deviceFingerprint = obtenerHuellaDispositivo();

      const res = await api.scanAttendance({
        token: cleanToken,
        matricula: activeMatricula,
        name: activeName,
        deviceFingerprint
      });

      // Confetti effect & audio chime!
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.1);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);
      } catch (e) {}

      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 }
      });

      const newRecord = {
        id: Date.now(),
        date: new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }),
        time: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
        status: res.attendance?.status === 'late' ? 'Retardo' : 'Presente',
        session: res.attendance?.session_id
      };

      const updatedHistory = [newRecord, ...recentHistory.slice(0, 4)];
      setRecentHistory(updatedHistory);
      localStorage.setItem('asistencia_recent_history', JSON.stringify(updatedHistory));

      setStatusMessage({
        type: 'success',
        text: '¡Asistencia Registrada con Éxito!',
        details: `Hola ${res.studentName || activeName || activeMatricula}, quedaste registrado a las ${newRecord.time} hrs.`
      });
    } catch (err) {
      console.error(err);
      setStatusMessage({
        type: 'error',
        text: 'No se pudo registrar la asistencia',
        details: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-8 flex flex-col gap-6">
      {/* Welcome Card */}
      <div className="bg-gradient-to-br from-indigo-900/60 via-slate-900 to-slate-900 border border-indigo-500/30 rounded-3xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
        
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-indigo-400">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Portal del Alumno</span>
          </div>
          {isSaved && !isEditingProfile && (
            <button
              onClick={() => setIsEditingProfile(true)}
              className="text-xs text-slate-400 hover:text-indigo-300 flex items-center gap-1 transition"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Editar datos
            </button>
          )}
        </div>

        {(!isSaved || isEditingProfile) ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Número de Matrícula *
              </label>
              <div className="relative">
                <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="Ej. 315565432"
                  value={matricula}
                  onChange={(e) => setMatricula(e.target.value)}
                  className="w-full bg-slate-950/80 border border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Nombre Completo (Opcional)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Ej. Aldo Zetina"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950/80 border border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2.5 rounded-xl text-sm transition shadow-lg shadow-indigo-600/30"
            >
              {pendingToken ? 'Guardar y Confirmar Asistencia' : 'Guardar Mis Datos'}
            </button>
          </form>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold text-lg">
                {(name ? name[0] : matricula[0] || 'A').toUpperCase()}
              </div>
              <div>
                <h2 className="text-lg font-bold text-white leading-tight">
                  {name || 'Alumno Registrado'}
                </h2>
                <p className="text-xs text-indigo-300 font-mono">
                  Matrícula: {matricula}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Scan Trigger */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-6 shadow-xl">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Pase de Lista en Clase
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Escanea el código QR proyectado en la pantalla con tu cámara.
          </p>
        </div>

        <button
          onClick={() => {
            if (!matricula) {
              setIsEditingProfile(true);
              return;
            }
            setIsScannerOpen(true);
          }}
          disabled={loading}
          className="w-full relative group overflow-hidden bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 active:scale-[0.98] text-white p-6 rounded-2xl shadow-xl shadow-indigo-600/25 transition-all duration-200 flex flex-col items-center justify-center gap-3 border border-indigo-400/30"
        >
          <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center border border-white/20 group-hover:scale-110 transition duration-300">
            <QrCode className="w-9 h-9 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold block">
              {loading ? 'Procesando...' : 'Abrir Cámara y Escanear'}
            </span>
            <span className="text-xs text-indigo-100 opacity-90">
              Rotación dinámica anti-trampas
            </span>
          </div>
        </button>

        {/* Status Feedback Message */}
        {statusMessage && (
          <div
            className={`p-4 rounded-2xl border text-left flex items-start gap-3 animate-in fade-in zoom-in-95 duration-200 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : statusMessage.type === 'info'
                ? 'bg-indigo-950/50 border-indigo-500/40 text-indigo-200'
                : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
            ) : statusMessage.type === 'info' ? (
              <Sparkles className="w-6 h-6 text-indigo-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="text-sm font-bold">{statusMessage.text}</p>
              {statusMessage.details && (
                <p className="text-xs opacity-90 leading-relaxed">
                  {statusMessage.details}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Recent History / Passes */}
      {recentHistory.length > 0 && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <div className="flex items-center gap-1.5">
              <History className="w-4 h-4 text-indigo-400" />
              <span>Tus Últimas Asistencias</span>
            </div>
          </div>

          <div className="divide-y divide-slate-800/80">
            {recentHistory.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-medium text-slate-200">{item.date}</span>
                  <span className="text-slate-500 font-mono">({item.time})</span>
                </div>
                <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full font-medium text-[10px]">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Camera modal */}
      <QRScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleScanSuccess}
      />
    </div>
  );
}
