#!/usr/bin/env bash
# Dua Frontend len Vercel (link https://<ten>.vercel.app), API/AI/Realtime van chay tren may nay
# va duoc dua ra Internet bang Cloudflare Tunnel (cloudflared tunnel --url http://localhost:5173).
#
# Frontend tren Vercel goi THANG sang link tunnel (Vite o may nay tiep tuc chuyen /api, /ws sang
# API Gateway nhu luc dev). Link quick tunnel DOI moi lan chay lai cloudflared -> chay lai script
# nay voi link moi (khoang 1 phut). Gateway/Backend da cho phep origin https://*.vercel.app (CORS).
#
# Lan dau: npx vercel login   (dang nhap tai khoan Vercel, chi 1 lan)
# Dung:    bash scripts/deploy-vercel.sh https://abc-xyz.trycloudflare.com
set -euo pipefail

TUNNEL="${1:?Thieu link tunnel, vd: bash scripts/deploy-vercel.sh https://abc-xyz.trycloudflare.com}"
TUNNEL="${TUNNEL%/}"
API="$TUNNEL/api"
cd "$(dirname "$0")/../frontend"

echo ">> Kiem tra tunnel: $API/tenants"
curl -sf -o /dev/null "$API/tenants" || { echo "!! Tunnel khong goi duoc - kiem tra cloudflared va backend dang chay"; exit 1; }

echo ">> Deploy len Vercel (production)"
npx --yes vercel deploy --prod --yes \
  --build-env VITE_API_BASE_URL="$API" \
  --build-env VITE_REPORTS_API_URL="$API" \
  --build-env VITE_REPORTS_URL="$API" \
  --build-env VITE_FORECASTING_API_URL="$API" \
  --build-env VITE_STOCK_RISK_API_URL="$API" \
  --build-env VITE_ANOMALY_API_URL="$API" \
  --build-env VITE_CHATBOT_API_URL="$API"
