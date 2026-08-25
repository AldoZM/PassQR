import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  Play, 
  FileSpreadsheet, 
  UserCheck, 
  UserPlus, 
  RotateCcw, 
  Maximize2, 
  Minimize2, 
  Users, 
  CheckCircle2, 
  BookOpen, 
  UploadCloud, 
  History, 
  Sun, 
  Moon, 
  Trash2, 
  Download, 
  ShieldAlert, 
  KeyRound, 
  BarChart3, 
  X
} from 'lucide-react';
import { api, socket, ErrorDeAutenticacion } from '../services/api';
import { obtenerPin, guardarPin } from '../services/auth';
import { horaDeRegistro } from '../services/horas';

const GROUPS = Array.from({ length: 10 }, (_, i) => `Grupo ${i + 1}`);

export default function TeacherDashboard() {
  const [selectedGroup, setSelectedGroup] = useState('Grupo 1');
  const [subject, setSubject] = useState('Clase');
  
  const [activeSession, setActiveSession] = useState(null);
  const [attendances, setAttendances] = useState([]);
  const [currentToken, setCurrentToken] = useState(null);
  const [remainingSec, setRemainingSec] = useState(8);
  const [networkBaseUrl, setNetworkBaseUrl] = useState(() => window.location.origin);

  // Modals & UI States
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isLightMode, setIsLightMode] = useState(false); // High brightness mode for sunlight projectors
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [deviceAlerts, setDeviceAlerts] = useState([]);
  const [redAlerts, setRedAlerts] = useState([]);
  const [cercaActiva, setCercaActiva] = useState(null);

  // Puerta del PIN: sin el, el servidor responde 401 a todo lo del profesor.
  const [pinListo, setPinListo] = useState(() => !!obtenerPin());

  // Estado de la credencial en el servidor: null mientras se consulta.
  // Si no hay ninguna, este navegador es el que la da de alta.
  const [estadoAuth, setEstadoAuth] = useState(null);
  const [tipoElegido, setTipoElegido] = useState('pin');
  const [valorAlta, setValorAlta] = useState('');
  const [confirmacionAlta, setConfirmacionAlta] = useState('');
  const [errorAlta, setErrorAlta] = useState(null);
  const [creandoCredencial, setCreandoCredencial] = useState(false);
  const [pinEscrito, setPinEscrito] = useState('');
  const [errorPin, setErrorPin] = useState(null);
  const [verificandoPin, setVerificandoPin] = useState(false);

  // Manual Checkin Form
  const [manualMatricula, setManualMatricula] = useState('');
  const [manualName, setManualName] = useState('');

  // Bulk Import Form
  const [importGroup, setImportGroup] = useState('Grupo 1');
  const [importRawText, setImportRawText] = useState('');
  const [importSuccessMsg, setImportSuccessMsg] = useState(null);

  // History Data
  const [historySessions, setHistorySessions] = useState([]);

  // Reporte acumulado del semestre
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportGroup, setReportGroup] = useState('Grupo 1');
  const [reportDesde, setReportDesde] = useState('');
  const [reportHasta, setReportHasta] = useState('');
  const [reporte, setReporte] = useState(null);
  const [cargandoReporte, setCargandoReporte] = useState(false);

  /** Si el servidor rechaza el PIN, volvemos a pedirlo en vez de fallar en silencio. */
  const manejarError = (err) => {
    if (err instanceof ErrorDeAutenticacion) {
      setPinListo(false);
      setErrorPin(err.sinPinEnServidor ? err.message : 'El PIN no es correcto.');
      return true;
    }
    return false;
  };

  // Se consulta una sola vez, antes que nada: decide que pantalla toca.
  useEffect(() => {
    api.getEstadoAuth()
      .then(setEstadoAuth)
      .catch(() => setEstadoAuth({ configurada: true, tipo: null }));
  }, []);

  const REGLAS = {
    pin: { minimo: 6, ayuda: '6 digitos exactos', valida: (v) => /^\d{6}$/.test(v) },
    contrasena: { minimo: 8, ayuda: 'al menos 8 caracteres', valida: (v) => v.length >= 8 }
  };

  /** Alta de la credencial en el primer arranque: la elige el profesor. */
  const crearCredencial = async (e) => {
    e?.preventDefault();
    const regla = REGLAS[tipoElegido];

    if (!regla.valida(valorAlta)) {
      setErrorAlta(tipoElegido === 'pin' ? 'El PIN debe ser 6 digitos exactos.' : 'La contrasena necesita al menos 8 caracteres.');
      return;
    }
    if (valorAlta !== confirmacionAlta) {
      setErrorAlta('Las dos casillas no coinciden.');
      return;
    }

    setCreandoCredencial(true);
    setErrorAlta(null);

    try {
      await api.configurarCredencial({ tipo: tipoElegido, valor: valorAlta });
      guardarPin(valorAlta);
      setEstadoAuth({ configurada: true, tipo: tipoElegido });
      setPinListo(true);
      setValorAlta('');
      setConfirmacionAlta('');
      loadInitialSessions();
    } catch (err) {
      setErrorAlta(err.message);
    } finally {
      setCreandoCredencial(false);
    }
  };

  const confirmarPin = async (e) => {
    e?.preventDefault();
    if (!pinEscrito.trim()) return;

    setVerificandoPin(true);
    setErrorPin(null);
    guardarPin(pinEscrito);

    try {
      await api.getSessions();
      setPinListo(true);
      setPinEscrito('');
      loadInitialSessions();
    } catch (err) {
      if (!manejarError(err)) setErrorPin(err.message);
    } finally {
      setVerificandoPin(false);
    }
  };

  // Load initial network base URL & check active sessions
  useEffect(() => {
    if (!pinListo) return;

    api.getNetworkInfo().then(info => {
      // Con tunel, la URL publica manda: es la unica que alcanza el telefono
      // del alumno cuando la red del salon aisla clientes. Ya trae protocolo y
      // no lleva puerto, asi que se usa tal cual.
      if (info?.urlPublica) {
        setNetworkBaseUrl(info.urlPublica);
      } else if (info?.localIp && info.localIp !== 'localhost') {
        // Respaldo por LAN: el puerto sale de esta misma pestana, porque es
        // donde vive el cliente.
        const puerto = window.location.port ? `:${window.location.port}` : '';
        setNetworkBaseUrl(`http://${info.localIp}${puerto}`);
      } else if (info?.fullBaseUrl) {
        setNetworkBaseUrl(info.fullBaseUrl);
      }
    }).catch(() => {});

    loadInitialSessions();
  }, [pinListo]);

  const loadInitialSessions = () => {
    api.getSessions().then(sessions => {
      setHistorySessions(sessions);
      const active = sessions.find(s => s.is_active === 1);
      if (active) {
        setActiveSession(active);
        setSelectedGroup(active.group_id);
        setSubject(active.subject);
        api.getSessionDetails(active.id).then(d => {
          setAttendances(d.attendances || []);
        });
      }
    }).catch(err => {
      if (!manejarError(err)) console.error(err);
    });
  };

  const cargarReporte = async (grupo = reportGroup) => {
    setCargandoReporte(true);
    try {
      const datos = await api.getAttendanceReport(grupo, { desde: reportDesde, hasta: reportHasta });
      setReporte(datos);
    } catch (err) {
      if (!manejarError(err)) alert('Error al generar el reporte: ' + err.message);
    } finally {
      setCargandoReporte(false);
    }
  };

  const abrirReporte = () => {
    setIsReportOpen(true);
    setReportGroup(selectedGroup);
    cargarReporte(selectedGroup);
  };

  // Real-time socket events for active session
  useEffect(() => {
    if (!activeSession) return;

    // El PIN va en el join: la sala transporta los tokens del QR.
    socket.emit('join_session', activeSession.id, obtenerPin());

    const handleTokenRefresh = (data) => {
      if (data.token.startsWith(activeSession.id)) {
        setCurrentToken(data.token);
        setRemainingSec(data.remainingSeconds);
      }
    };

    const handleNewAttendance = (payload) => {
      setAttendances(prev => {
        const exists = prev.some(a => a.matricula === payload.matricula);
        if (exists) return prev;
        return [payload.attendance, ...prev];
      });
    };

    const handleDeviceBlocked = (payload) => {
      setDeviceAlerts(prev => [
        {
          id: `${payload.matriculaBloqueada}-${payload.timestamp}`,
          matriculaBloqueada: payload.matriculaBloqueada,
          matriculaOriginal: payload.matriculaOriginal,
          nombreOriginal: payload.nombreOriginal,
          hora: horaDeRegistro(payload.timestamp)
        },
        ...prev.filter(a => a.matriculaBloqueada !== payload.matriculaBloqueada)
      ].slice(0, 5));
    };

    const handleFueraDeRed = (payload) => {
      setRedAlerts(prev => [
        {
          id: `${payload.matricula}-${payload.timestamp}`,
          matricula: payload.matricula,
          hora: horaDeRegistro(payload.timestamp)
        },
        ...prev.filter(a => a.matricula !== payload.matricula)
      ].slice(0, 5));
    };

    const handleJoinDenied = () => {
      setPinListo(false);
      setErrorPin('El servidor rechazó la credencial. Escríbela de nuevo.');
    };

    socket.on('join_denied', handleJoinDenied);
    socket.on('token_refresh', handleTokenRefresh);
    socket.on('new_attendance', handleNewAttendance);
    socket.on('device_blocked', handleDeviceBlocked);
    socket.on('fuera_de_red', handleFueraDeRed);

    return () => {
      socket.emit('leave_session', activeSession.id);
      socket.off('join_denied', handleJoinDenied);
      socket.off('token_refresh', handleTokenRefresh);
      socket.off('new_attendance', handleNewAttendance);
      socket.off('device_blocked', handleDeviceBlocked);
      socket.off('fuera_de_red', handleFueraDeRed);
    };
  }, [activeSession?.id]);

  // 1-Click: Iniciar Pase de Lista
  const handleStartAttendance = async (e) => {
    e?.preventDefault();
    try {
      const created = await api.createSession({
        subject: subject.trim() || 'Clase General',
        group_id: selectedGroup,
        rotation_interval: 8
      });
      setActiveSession(created);
      setAttendances([]);
      setDeviceAlerts([]);
      setRedAlerts([]);
      setCercaActiva(Boolean(created.cercaActiva));
      loadInitialSessions();
    } catch (err) {
      if (!manejarError(err)) alert('Error al iniciar: ' + err.message);
    }
  };

  // 1-Click: Finalizar y Descargar Excel Automáticamente
  const handleFinishAndDownload = async () => {
    if (!activeSession) return;
    try {
      await api.toggleSessionStatus(activeSession.id, 0);
      const downloadUrl = api.getExportUrl(activeSession.id);
      window.open(downloadUrl, '_blank');
      setActiveSession(prev => ({ ...prev, is_active: 0 }));
      loadInitialSessions();
    } catch (err) {
      if (!manejarError(err)) alert('Error al finalizar: ' + err.message);
    }
  };

  // Pase Manual Rápido
  const handleManualCheckin = async (e) => {
    e.preventDefault();
    if (!manualMatricula.trim() || !activeSession) return;

    try {
      await api.manualAttendance({
        session_id: activeSession.id,
        matricula: manualMatricula.trim(),
        name: manualName.trim() || undefined,
        status: 'manual'
      });
      setManualMatricula('');
      setManualName('');
      setIsManualOpen(false);

      const details = await api.getSessionDetails(activeSession.id);
      setAttendances(details.attendances || []);
    } catch (err) {
      alert(err.message);
    }
  };

  // Importar Lista de Alumnos Masiva
  const handleBulkImport = async (e) => {
    e.preventDefault();
    if (!importRawText.trim()) return;

    // Parse lines: "315565432, Juan Perez" or "315565432\tJuan Perez"
    const lines = importRawText.split('\n');
    const parsedStudents = [];

    for (const line of lines) {
      const clean = line.trim();
      if (!clean) continue;
      const parts = clean.split(/[,;\t]/).map(p => p.trim());
      if (parts.length >= 2) {
        parsedStudents.push({ matricula: parts[0], name: parts[1] });
      } else if (parts.length === 1 && /^\d+$/.test(parts[0])) {
        parsedStudents.push({ matricula: parts[0], name: `Alumno ${parts[0]}` });
      }
    }

    if (parsedStudents.length === 0) {
      alert('No se pudieron leer alumnos válidos. Usa el formato: Matrícula, Nombre Completo');
      return;
    }

    try {
      const res = await api.bulkImportStudents(importGroup, parsedStudents);
      setImportSuccessMsg(`✅ ¡${res.count} alumnos guardados exitosamente en ${importGroup}!`);
      setImportRawText('');
      setTimeout(() => setImportSuccessMsg(null), 4000);
    } catch (err) {
      alert('Error al importar: ' + err.message);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const qrUrl = (activeSession && currentToken) 
    ? `${networkBaseUrl}/?token=${encodeURIComponent(currentToken)}` 
    : '';

  // Puerta del PIN: el panel no se muestra hasta que el servidor lo acepta.
  if (estadoAuth === null) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center text-sm text-slate-400">
        Preparando el sistema...
      </div>
    );
  }

  // Primer arranque de esta instalacion: el profesor elige su propia llave.
  if (!estadoAuth.configurada) {
    const esPin = tipoElegido === 'pin';

    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <form
          onSubmit={crearCredencial}
          className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6"
        >
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-3xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 mx-auto flex items-center justify-center">
              <KeyRound className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-black text-white">Crea tu llave de profesor</h2>
            <p className="text-xs text-slate-400">
              Es la primera vez que arranca este sistema. Elige con que quieres entrar:
              nadie mas podra abrir el panel sin ella.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { valor: 'pin', titulo: 'PIN', detalle: '6 digitos' },
              { valor: 'contrasena', titulo: 'Contrasena', detalle: 'minimo 8' }
            ].map((opcion) => (
              <button
                key={opcion.valor}
                type="button"
                onClick={() => { setTipoElegido(opcion.valor); setValorAlta(''); setConfirmacionAlta(''); setErrorAlta(null); }}
                className={`rounded-2xl px-4 py-3 border-2 transition text-left ${
                  tipoElegido === opcion.valor
                    ? 'border-emerald-500 bg-emerald-600/10 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
                }`}
              >
                <span className="block text-sm font-black">{opcion.titulo}</span>
                <span className="block text-[10px] uppercase tracking-wide">{opcion.detalle}</span>
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <input
              type="password"
              inputMode={esPin ? 'numeric' : 'text'}
              maxLength={esPin ? 6 : undefined}
              autoComplete="new-password"
              autoFocus
              value={valorAlta}
              onChange={(e) => setValorAlta(e.target.value)}
              placeholder={esPin ? '000000' : 'Tu contrasena'}
              className={`w-full bg-slate-950 border-2 border-slate-700 focus:border-emerald-500 rounded-2xl px-4 py-3.5 text-white placeholder-slate-700 ${
                esPin ? 'text-center text-2xl font-black tracking-[0.4em]' : 'text-base'
              }`}
            />
            <input
              type="password"
              inputMode={esPin ? 'numeric' : 'text'}
              maxLength={esPin ? 6 : undefined}
              autoComplete="new-password"
              value={confirmacionAlta}
              onChange={(e) => setConfirmacionAlta(e.target.value)}
              placeholder={esPin ? 'Repite el PIN' : 'Repite la contrasena'}
              className={`w-full bg-slate-950 border-2 border-slate-700 focus:border-emerald-500 rounded-2xl px-4 py-3.5 text-white placeholder-slate-700 ${
                esPin ? 'text-center text-2xl font-black tracking-[0.4em]' : 'text-base'
              }`}
            />
          </div>

          {errorAlta && <p className="text-xs text-rose-400 font-bold text-center">{errorAlta}</p>}

          <button
            type="submit"
            disabled={creandoCredencial || !valorAlta || !confirmacionAlta}
            className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black py-4 rounded-2xl text-base transition shadow-xl shadow-emerald-600/30"
          >
            {creandoCredencial ? 'Guardando...' : 'Crear y entrar'}
          </button>

          <p className="text-[10px] text-slate-600 text-center leading-relaxed">
            Se guarda cifrada en esta computadora, nunca en claro. Si la olvidas no hay
            forma de recuperarla: se borra con <span className="text-slate-500">npm run reset-credencial</span> y creas otra.
          </p>
        </form>
      </div>
    );
  }

  if (!pinListo) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <form
          onSubmit={confirmarPin}
          className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-center"
        >
          <div className="w-16 h-16 rounded-3xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 mx-auto flex items-center justify-center">
            <KeyRound className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl font-black text-white">
              {estadoAuth.tipo === 'contrasena' ? 'Contrasena de Profesor' : 'PIN de Profesor'}
            </h2>
            <p className="text-xs text-slate-400">
              La que creaste al instalar. Se pide una sola vez por navegador.
            </p>
          </div>

          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={pinEscrito}
            onChange={(e) => setPinEscrito(e.target.value)}
            placeholder={estadoAuth.tipo === 'contrasena' ? 'Tu contrasena' : '000000'}
            className={`w-full bg-slate-950 border-2 border-slate-700 focus:border-indigo-500 rounded-2xl px-4 py-3.5 text-white placeholder-slate-700 ${
              estadoAuth.tipo === 'contrasena' ? 'text-base' : 'text-center text-2xl font-black tracking-[0.4em]'
            }`}
          />

          {errorPin && (
            <p className="text-xs text-rose-400 font-bold">{errorPin}</p>
          )}

          <button
            type="submit"
            disabled={verificandoPin || !pinEscrito.trim()}
            className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black py-4 rounded-2xl text-base transition shadow-xl shadow-indigo-600/30"
          >
            {verificandoPin ? 'Verificando...' : 'Entrar al Panel'}
          </button>

          <p className="text-[10px] text-slate-600">
            Si la olvidaste: npm run reset-credencial, y creas otra.
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className={`max-w-6xl mx-auto px-4 py-8 transition-colors duration-300 ${isLightMode ? 'bg-slate-100 text-slate-900 rounded-3xl p-6 shadow-2xl' : ''}`}>
      
      {/* ========================================================== */}
      {/* VISTA 1: ANTES DE INICIAR (Seleccionar Grupo y 1 Clic)    */}
      {/* ========================================================== */}
      {!activeSession ? (
        <div className="max-w-lg mx-auto space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-center">
            <div className="w-16 h-16 rounded-3xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 mx-auto flex items-center justify-center">
              <BookOpen className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-black text-white">Tomar Asistencia de Hoy</h2>
              <p className="text-xs text-slate-400">
                Selecciona tu grupo y presiona el botón para proyectar el QR.
              </p>
            </div>

            <form onSubmit={handleStartAttendance} className="space-y-4 text-left">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  Selecciona el Grupo:
                </label>
                <select
                  value={selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value)}
                  className="w-full bg-slate-950 border-2 border-slate-700 focus:border-indigo-500 rounded-2xl px-4 py-3.5 text-base font-bold text-white cursor-pointer"
                >
                  {GROUPS.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  Materia (Opcional):
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej. Matemáticas Discretas"
                  className="w-full bg-slate-950 border-2 border-slate-700 focus:border-indigo-500 rounded-2xl px-4 py-3 text-sm text-slate-100 placeholder-slate-500"
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black py-4 rounded-2xl text-base transition shadow-xl shadow-indigo-600/30 flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" />
                Iniciar Pase de Lista
              </button>
            </form>
          </div>

          {/* Botones de Utilidades: Cargar Lista e Historial */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setIsImportOpen(true)}
              className="p-4 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl text-xs font-bold text-slate-300 flex items-center justify-center gap-2 transition"
            >
              <UploadCloud className="w-4 h-4 text-indigo-400" />
              Cargar Lista de Alumnos
            </button>

            <button
              onClick={() => setIsHistoryOpen(true)}
              className="p-4 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl text-xs font-bold text-slate-300 flex items-center justify-center gap-2 transition"
            >
              <History className="w-4 h-4 text-emerald-400" />
              Historial de Clases
            </button>

            <button
              onClick={abrirReporte}
              className="col-span-2 p-4 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-2xl text-xs font-bold text-slate-300 flex items-center justify-center gap-2 transition"
            >
              <BarChart3 className="w-4 h-4 text-amber-400" />
              Reporte del Semestre por Alumno
            </button>
          </div>
        </div>
      ) : (
        /* ========================================================== */
        /* VISTA 2: EN VIVO / PROYECTOR (QR Gigante + Terminar)       */
        /* ========================================================== */
        <div className="space-y-6">
          {/* Header Superior */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-3.5 h-3.5 rounded-full bg-emerald-400 animate-pulse" />
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  {activeSession.subject}
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono">
                    {activeSession.group_id}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  {activeSession.is_active ? '🟢 Pase de lista activo en pantalla' : '⚪ Asistencia finalizada'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsLightMode(!isLightMode)}
                title="Alternar fondo para proyector de alta luminosidad"
                className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl border border-slate-700 transition"
              >
                {isLightMode ? <Moon className="w-4 h-4 text-amber-400" /> : <Sun className="w-4 h-4 text-amber-400" />}
              </button>

              <button
                onClick={() => setIsManualOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-2xl text-xs font-bold transition"
              >
                <UserPlus className="w-4 h-4 text-indigo-400" />
                Pase Manual
              </button>

              {activeSession.is_active ? (
                <button
                  onClick={handleFinishAndDownload}
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl text-xs transition shadow-lg shadow-emerald-600/30"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Terminar y Descargar Excel
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.open(api.getExportUrl(activeSession.id), '_blank')}
                    className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-2xl text-xs transition"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Descargar Excel
                  </button>
                  <button
                    onClick={() => setActiveSession(null)}
                    className="flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-2xl text-xs transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Nueva Clase
                  </button>
                </div>
              )}

              <button
                onClick={toggleFullscreen}
                title="Pantalla Completa"
                className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl border border-slate-700 transition"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Grid Principal: QR Gigante + Lista en Vivo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Columna Izquierda: QR para Proyector */}
            <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-8 flex flex-col items-center justify-center text-center shadow-2xl space-y-6">
              {activeSession.is_active ? (
                <>
                  <div className="space-y-1">
                    <span className="text-xs font-black uppercase tracking-widest text-indigo-400">
                      Escanea con la cámara de tu celular
                    </span>
                    <h3 className="text-2xl font-extrabold text-white">
                      Pase de Asistencia • {activeSession.group_id}
                    </h3>
                  </div>

                  {/* Recuadro Blanco Estático de Alto Contraste */}
                  <div className="p-6 bg-white rounded-3xl shadow-xl border-4 border-slate-700/40 flex items-center justify-center">
                    {qrUrl ? (
                      <QRCodeSVG
                        value={qrUrl}
                        size={280}
                        level="M"
                        includeMargin={false}
                      />
                    ) : (
                      <div className="w-[280px] h-[280px] flex items-center justify-center text-slate-400">
                        Cargando QR...
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-400">
                    ⏱️ El código se actualiza automáticamente para garantizar que los alumnos estén presentes en el salón.
                  </p>
                </>
              ) : (
                <div className="py-16 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xl font-bold text-white">¡Asistencia Finalizada!</h3>
                    <p className="text-xs text-slate-400">
                      Se registraron {attendances.length} alumnos en esta clase.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveSession(null)}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-2xl text-xs transition"
                  >
                    Tomar Otra Asistencia
                  </button>
                </div>
              )}
            </div>

            {/* Columna Derecha: Contador y Lista de Alumnos en Vivo */}
            <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-5">
              {/* Contador Enorme */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 text-center space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Alumnos Registrados Hoy
                </span>
                <div className="text-4xl font-black text-emerald-400 flex items-center justify-center gap-2">
                  <Users className="w-8 h-8" />
                  {attendances.length}
                </div>
              </div>

              {/* La cerca no se pudo establecer: la lista se lee distinto */}
              {cercaActiva === false && (
                <div className="bg-slate-500/10 border border-slate-500/40 rounded-2xl p-4">
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    <span className="font-bold">Sin cerca de red en esta clase.</span> No se pudo
                    averiguar la IP del salon, asi que cualquiera con el codigo puede registrarse,
                    este o no en el aula.
                  </p>
                </div>
              )}

              {/* Alertas: intentos bloqueados de pasar lista por un companero */}
              {deviceAlerts.length > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4" />
                      Intentos bloqueados
                    </h4>
                    <button
                      onClick={() => setDeviceAlerts([])}
                      className="text-amber-400/70 hover:text-amber-200 transition"
                      title="Descartar alertas"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {deviceAlerts.map((alerta) => (
                      <div key={alerta.id} className="text-[11px] leading-relaxed text-amber-100/90">
                        <span className="font-bold">{alerta.matriculaBloqueada}</span> intento registrarse
                        a las {alerta.hora} desde el mismo telefono que ya uso{' '}
                        <span className="font-bold">{alerta.nombreOriginal || alerta.matriculaOriginal}</span>.
                      </div>
                    ))}
                  </div>

                  <p className="text-[10px] text-amber-400/70">
                    Si el caso es legitimo, registralo con el Pase Manual.
                  </p>
                </div>
              )}

              {/* Rechazos de la cerca: normalmente alumnos con datos moviles */}
              {redAlerts.length > 0 && (
                <div className="bg-sky-500/10 border border-sky-500/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-sky-300 uppercase tracking-wider flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4" />
                      Fuera de la red del salon
                    </h4>
                    <button
                      onClick={() => setRedAlerts([])}
                      className="text-sky-400/70 hover:text-sky-200 transition"
                      title="Descartar alertas"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {redAlerts.map((alerta) => (
                      <div key={alerta.id} className="text-[11px] leading-relaxed text-sky-100/90">
                        <span className="font-bold">{alerta.matricula}</span> intento registrarse a
                        las {alerta.hora} desde fuera de la red del salon.
                      </div>
                    ))}
                  </div>

                  <p className="text-[10px] text-sky-400/70">
                    Casi siempre es un alumno con datos moviles. Si esta en clase, registralo con el
                    Pase Manual.
                  </p>
                </div>
              )}

              {/* Lista en Vivo */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Registros en Tiempo Real:
                </h4>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {attendances.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 text-xs">
                      Esperando a que los alumnos escaneen...
                    </div>
                  ) : (
                    attendances.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="p-3 bg-slate-950/70 border border-slate-800 rounded-2xl flex items-center justify-between transition animate-in fade-in slide-in-from-top-1"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                            ✓
                          </span>
                          <div className="truncate">
                            <p className="text-xs font-bold text-white truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono">
                              {item.matricula}
                            </p>
                          </div>
                        </div>

                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          {horaDeRegistro(item.timestamp)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL 1: Cargar Padrón de Alumnos                          */}
      {/* ========================================================== */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-indigo-400">
                <UploadCloud className="w-5 h-5" />
                <h3 className="text-base font-bold text-white">Cargar Lista Oficial de Alumnos</h3>
              </div>
              <button onClick={() => setIsImportOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Pega aquí la lista de alumnos desde Excel o texto para registrar sus nombres en la base de datos.
            </p>

            <form onSubmit={handleBulkImport} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Para el Grupo:</label>
                <select
                  value={importGroup}
                  onChange={(e) => setImportGroup(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white font-bold"
                >
                  {GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  Pega las Matrículas y Nombres (Formato: <code>Matrícula, Nombre</code>):
                </label>
                <textarea
                  rows={6}
                  required
                  placeholder={"315565401, Carlos Mendoza\n315565402, Valeria Gomez Sánchez\n315565403, Mateo Rodriguez"}
                  value={importRawText}
                  onChange={(e) => setImportRawText(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl p-3 text-slate-200 font-mono text-xs leading-relaxed"
                />
              </div>

              {importSuccessMsg && (
                <div className="p-3 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold">
                  {importSuccessMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsImportOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl hover:bg-slate-700 font-semibold"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30"
                >
                  Guardar Lista de Alumnos
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL 2: Historial de Clases Pasadas                       */}
      {/* ========================================================== */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-400">
                <History className="w-5 h-5" />
                <h3 className="text-base font-bold text-white">Historial de Clases Tomadas</h3>
              </div>
              <button onClick={() => setIsHistoryOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Aquí puedes revisar todas tus clases anteriores y volver a descargar sus reportes en Excel en cualquier momento.
            </p>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {historySessions.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  Aún no tienes clases registradas en el historial.
                </div>
              ) : (
                historySessions.map((ses) => (
                  <div
                    key={ses.id}
                    className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl flex items-center justify-between text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{ses.subject}</span>
                        <span className="px-2 py-0.5 bg-indigo-500/20 text-indigo-300 rounded text-[10px] font-mono">
                          {ses.group_id}
                        </span>
                      </div>
                      <p className="text-slate-400 text-[11px]">
                        Fecha: {ses.date} • {ses.attendance_count || 0} alumnos asistieron
                      </p>
                    </div>

                    <button
                      onClick={() => window.open(api.getExportUrl(ses.id), '_blank')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold transition shadow"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Excel
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 text-right">
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl hover:bg-slate-700 font-semibold text-xs"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL 3: Pase Manual Simple                                */}
      {/* ========================================================== */}
      {isManualOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">Registrar Alumno Manualmente</h3>
            
            <form onSubmit={handleManualCheckin} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Matrícula *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. 315565432"
                  value={manualMatricula}
                  onChange={(e) => setManualMatricula(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Nombre (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ej. Carlos Mendoza"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsManualOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl hover:bg-slate-700 font-semibold transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition shadow-md shadow-indigo-600/30"
                >
                  Poner Presente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: Reporte Acumulado del Semestre                      */}
      {/* ========================================================== */}
      {isReportOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between p-6 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">Acumulado del Semestre</h3>
              </div>
              <button
                onClick={() => setIsReportOpen(false)}
                className="text-slate-500 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 border-b border-slate-800">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Grupo
                  </label>
                  <select
                    value={reportGroup}
                    onChange={(e) => setReportGroup(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  >
                    {GROUPS.map((grp) => (
                      <option key={grp} value={grp}>{grp}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Desde (opcional)
                  </label>
                  <input
                    type="date"
                    value={reportDesde}
                    onChange={(e) => setReportDesde(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Hasta (opcional)
                  </label>
                  <input
                    type="date"
                    value={reportHasta}
                    onChange={(e) => setReportHasta(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => cargarReporte()}
                  disabled={cargandoReporte}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold rounded-xl text-xs transition"
                >
                  {cargandoReporte ? 'Calculando...' : 'Generar'}
                </button>

                <button
                  onClick={() => window.open(api.getReportExportUrl(reportGroup, { desde: reportDesde, hasta: reportHasta }), '_blank')}
                  disabled={!reporte || reporte.totalSesiones === 0}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs transition flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar Excel
                </button>

                {reporte && (
                  <span className="text-[11px] text-slate-400 ml-auto">
                    {reporte.totalSesiones} clase{reporte.totalSesiones === 1 ? '' : 's'} tomada{reporte.totalSesiones === 1 ? '' : 's'}
                    {reporte.desde ? ` · ${reporte.desde} a ${reporte.hasta}` : ''}
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {!reporte ? (
                <p className="text-center text-slate-500 text-xs py-12">Generando el reporte...</p>
              ) : reporte.totalSesiones === 0 ? (
                <p className="text-center text-slate-500 text-xs py-12">
                  Este grupo todavía no tiene clases registradas en ese periodo.
                </p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
                      <th className="text-left pb-2 font-bold">Alumno</th>
                      <th className="text-center pb-2 font-bold">Asist.</th>
                      <th className="text-center pb-2 font-bold">Retardos</th>
                      <th className="text-center pb-2 font-bold">Faltas</th>
                      <th className="text-right pb-2 font-bold">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reporte.alumnos.map((alumno) => (
                      <tr key={alumno.matricula} className="border-b border-slate-800/60">
                        <td className="py-2.5">
                          <div className="font-bold text-slate-200">{alumno.nombre}</div>
                          <div className="text-[10px] text-slate-500">{alumno.matricula}</div>
                        </td>
                        <td className="text-center text-emerald-400 font-bold">{alumno.asistencias}</td>
                        <td className="text-center text-amber-400 font-bold">{alumno.retardos}</td>
                        <td className="text-center text-rose-400 font-bold">{alumno.faltas}</td>
                        <td className="text-right">
                          <span
                            className={`font-black ${
                              alumno.porcentaje >= 80
                                ? 'text-emerald-400'
                                : alumno.porcentaje >= 60
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {alumno.porcentaje}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
