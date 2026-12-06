#!/usr/bin/env bash
# WS5: register a GGUF file as a local Ollama model, using the shared template.
# Usage: ml/ws5/make-ollama-models.sh <ollama-name> <path-to.gguf>
#   e.g. ml/ws5/make-ollama-models.sh ws5-qwen35-2b-base C:/ml/sharkeys-ws5/gguf/qwen35-2b-base-q8_0.gguf
set -euo pipefail
name="$1"
gguf="$2"
here="$(cd "$(dirname "$0")" && pwd)"
ollama="${OLLAMA_EXE:-ollama}"
tmp="$(mktemp)"
sed "s|__GGUF__|${gguf}|" "$here/Modelfile.template" > "$tmp"
"$ollama" create "$name" -f "$tmp"
rm -f "$tmp"
