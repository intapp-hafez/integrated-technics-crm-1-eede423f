# Presales Offers Backend Proxy Setup (Internal Server `10.10.12.12`)

This lightweight Node proxy keeps `OFFERS_API_KEY` off the browser, verifies the CRM user's Supabase JWT, trusts the internal self-signed TLS certificate on `10.10.12.12:5002`, and streams offer files cleanly to the browser.

## 1. Run the Proxy on `10.10.12.12`

```powershell
$env:OFFERS_API_KEY="<YOUR_OFFERS_API_KEY>"
$env:PORT="5003"
$env:PRESALES_BASE_URL="https://10.10.12.12:5002"
node server/presales-proxy.mjs
```

*(Recommended: run it as a Windows Service via NSSM or PM2 so it starts automatically on boot.)*

## 2. Expose Under IIS (`https://10.10.12.12:443/api/presales/...`)

In IIS (URL Rewrite + Application Request Routing):
- Add a Reverse Proxy rule matching `^api/presales/(.*)` → forward to `http://127.0.0.1:5003/api/presales/{R:1}`.
- Because it sits under the same origin (`https://10.10.12.12:443`), the frontend needs no extra env var (or set `VITE_PRESALES_PROXY_URL` if hosted on a different port).
