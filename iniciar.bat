@echo off
title PassQR - Sistema de Asistencias
cd /d "%~dp0"
echo ===================================================
echo   PassQR - Iniciando sistema de asistencias
echo ===================================================
node scripts\arrancar.js
echo.
echo El sistema se detuvo. Presiona una tecla para cerrar.
pause >nul
