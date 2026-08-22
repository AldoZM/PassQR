import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X, RefreshCw, AlertCircle } from 'lucide-react';

export default function QRScannerModal({ isOpen, onClose, onScanSuccess }) {
  const [error, setError] = useState(null);
  const [facingMode, setFacingMode] = useState('environment'); // 'environment' (back) or 'user' (front)
  const [isStarting, setIsStarting] = useState(true);
  const scannerRef = useRef(null);
  const isScanningRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      stopScanner();
      return;
    }

    let isMounted = true;
    setError(null);
    setIsStarting(true);

    const startScanner = async () => {
      try {
        if (!scannerRef.current) {
          scannerRef.current = new Html5Qrcode('qr-reader-container');
        }

        const config = {
          fps: 15,
          qrbox: { width: 260, height: 260 },
          aspectRatio: 1.0
        };

        await scannerRef.current.start(
          { facingMode: facingMode },
          config,
          (decodedText) => {
            if (isScanningRef.current) {
              isScanningRef.current = false;
              stopScanner().then(() => {
                onScanSuccess(decodedText);
              });
            }
          },
          () => {
            // Ignore scan parse errors per frame
          }
        );

        if (isMounted) {
          isScanningRef.current = true;
          setIsStarting(false);
        }
      } catch (err) {
        console.error('Error starting camera scanner:', err);
        if (isMounted) {
          setError('No se pudo acceder a la cámara. Asegúrate de otorgar permisos o prueba en un navegador compatible.');
          setIsStarting(false);
        }
      }
    };

    const timer = setTimeout(() => {
      startScanner();
    }, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      stopScanner();
    };
  }, [isOpen, facingMode]);

  const stopScanner = async () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      try {
        await scannerRef.current.stop();
      } catch (e) {
        // ignore stop error
      }
    }
  };

  const toggleCamera = () => {
    stopScanner().then(() => {
      setFacingMode(prev => prev === 'environment' ? 'user' : 'environment');
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center space-x-2">
            <Camera className="w-5 h-5 text-indigo-400" />
            <h3 className="font-semibold text-slate-100 text-base">Escanear QR del Proyector</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder area */}
        <div className="relative bg-black flex flex-col items-center justify-center min-h-[340px] overflow-hidden">
          {error ? (
            <div className="p-6 text-center text-rose-300 max-w-xs flex flex-col items-center">
              <AlertCircle className="w-12 h-12 text-rose-500 mb-3" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          ) : (
            <div className="relative w-full flex items-center justify-center">
              <div id="qr-reader-container" className="w-full h-full" />
              
              {/* Overlay targeting frame */}
              {!isStarting && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-64 h-64 border-2 border-indigo-400 rounded-2xl relative shadow-[0_0_15px_rgba(99,102,241,0.5)]">
                    <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-indigo-400 -mt-1 -ml-1 rounded-tl-lg" />
                    <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-indigo-400 -mt-1 -mr-1 rounded-tr-lg" />
                    <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-indigo-400 -mb-1 -ml-1 rounded-bl-lg" />
                    <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-indigo-400 -mb-1 -mr-1 rounded-br-lg" />
                  </div>
                </div>
              )}

              {isStarting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-slate-300">
                  <RefreshCw className="w-8 h-8 animate-spin text-indigo-400 mb-2" />
                  <p className="text-sm">Iniciando cámara...</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="px-6 py-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
          <p className="text-xs text-slate-400">
            Apunta la cámara al código QR proyectado en la pantalla.
          </p>
          <button
            type="button"
            onClick={toggleCamera}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium border border-slate-700 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Cambiar cámara
          </button>
        </div>
      </div>
    </div>
  );
}
