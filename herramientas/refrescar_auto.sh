#!/usr/bin/env bash
# Refresco automático de datos.json (GitHub Actions, .github/workflows/refrescar.yml). Tanda 3B.
# Los registros de este repositorio son PÚBLICOS: aquí no se imprime nada de vendedores ni clientes.
# Secretos: HOLDED_KEY (clave de Holded) y NTX_VENDEDORES (JSON con "v" y "admin").
set -u
cd "$(dirname "$0")/.."
if [ -z "${HOLDED_KEY:-}" ] || [ -z "${NTX_VENDEDORES:-}" ]; then
  echo "Falta configurar los secretos HOLDED_KEY y NTX_VENDEDORES."
  [ "${EVENTO:-}" = "schedule" ] && exit 0
  exit 1
fi
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; umask 077
printf '%s' "$HOLDED_KEY" > "$T/clave"
printf '%s' "$NTX_VENDEDORES" > "$T/vendedores.json"
git config user.name "Refresco automático"
git config user.email "refresco@users.noreply.github.com"
for intento in 1 2 3; do
  git fetch -q origin main && git reset -q --hard origin/main || exit 1
  if ! python3 herramientas/refrescar_datos.py --vendedores "$T/vendedores.json" --salida datos.json --clave-archivo "$T/clave" > "$T/salida.txt" 2>&1; then
    echo "El refresco falló. Tipo de error y líneas (sin datos):"
    grep -oE 'line [0-9]+, in [A-Za-z_<>]+' "$T/salida.txt" | tail -4
    grep -oE '^([A-Za-z_]+\.)*[A-Za-z_]*(Error|Exception|Exit)(: HTTP Error [0-9]+)?' "$T/salida.txt" | tail -2
    exit 1
  fi
  grep -oE '^[0-9]+ códigos con precio · [0-9]+ llamadas a Holded' "$T/salida.txt"
  git add datos.json
  git commit -qm "Refresca precios, stock y clientes" || exit 1
  git push -q origin HEAD:main && { echo "Publicado."; exit 0; }
  echo "Otro cambio entró a la vez; reintento $intento."
  sleep 20
done
echo "No se pudo publicar."; exit 1
