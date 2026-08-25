#!/bin/bash
#
# Doble clic en macOS: el equivalente de iniciar.bat.
#
# La extension .command es lo que hace que Finder lo ejecute en la Terminal al
# hacer doble clic. Necesita el bit de ejecucion; en el repositorio va marcado
# como 100755 para que llegue listo a la Mac.

cd "$(dirname "$0")" || exit 1

echo "==================================================="
echo "  PassQR - Iniciando sistema de asistencias"
echo "==================================================="

if ! command -v node > /dev/null 2>&1; then
  echo
  echo "No encontre Node.js. Instalalo desde https://nodejs.org"
  echo "y vuelve a hacer doble clic en este archivo."
  echo
  read -n 1 -s -r -p "Presiona una tecla para cerrar."
  exit 1
fi

node scripts/arrancar.js

echo
echo "El sistema se detuvo. Presiona una tecla para cerrar."
read -n 1 -s -r
