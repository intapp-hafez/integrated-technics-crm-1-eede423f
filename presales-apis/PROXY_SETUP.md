# Presales Offers Backend Proxy Setup (Internal Server `10.10.12.12`)

This lightweight Node proxy keeps `OFFERS_API_KEY` off the browser, verifies the CRM user's Supabase JWT, trusts the internal self-signed TLS certificate (or plain HTTP) on `10.10.12.12:5002`, and streams offer files cleanly to the browser.

## Quick Automated Setup (Windows IIS Server)

Run [server/setup-presales-proxy.bat](file:///d:/int/int-crm/server/setup-presales-proxy.bat) as Administrator on `10.10.12.12`:
- Verifies Node.js and creates `presales-apis/OFFERS_API_KEY.txt` if missing.
- Enables IIS **Application Request Routing (ARR)** proxy (`system.webServer/proxy`).
- Registers and starts the `IntCRM-Presales-Proxy` Windows Scheduled Task (auto-starts on boot, runs [server/start-presales-proxy.bat](file:///d:/int/int-crm/server/start-presales-proxy.bat)).
- Verifies port `5003` is listening.

## 1. Run the Proxy Manually on `10.10.12.12`

```powershell
$env:OFFERS_API_KEY="<YOUR_OFFERS_API_KEY>"
$env:PORT="5003"
$env:PRESALES_BASE_URL="https://10.10.12.12:5002"
node server/presales-proxy.mjs
```

*(Recommended: run it as a Windows Service via NSSM or PM2 so it starts automatically on boot.)*

## 2. Expose Under IIS (`https://10.10.12.12:443/api/presales/...`)

1. [public/web.config](file:///d:/int/int-crm/public/web.config) already includes the `Presales Offers Proxy` rewrite rule (`^api/presales/(.*)` → `http://127.0.0.1:5003/api/presales/{R:1}`) before `SPA Fallback` — rebuild (`npm run build`) and deploy `dist/`.
2. In **IIS Manager** on `10.10.12.12`, ensure **Application Request Routing (ARR)** proxy is enabled:
   - Click the **Server** node → **Application Request Routing Cache** → **Server Proxy Settings...** → check **Enable proxy** → **Apply**.
