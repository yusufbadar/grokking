#!/usr/bin/env bash
# Rebuild the HTML deck, then the PPTX from it.
# Needs: python3, node, and playwright + pptxgenjs resolvable from the repo.
set -euo pipefail
cd "$(dirname "$0")"
python3 build_deck.py
node extract.cjs
NODE_PATH="$(cd ../.. && pwd)/node_modules" PPTX_SKILL="${PPTX_SKILL:-}" node build_pptx.cjs
