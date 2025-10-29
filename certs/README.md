# Development TLS Certificates

This directory is ignored by version control and is intended to hold your local HTTPS certificates for the development server.

Generate certificates (for example with [mkcert](https://github.com/FiloSottile/mkcert)) and store them here with these filenames:

- `dev-cert.pem`
- `dev-key.pem`

Example commands (PowerShell) once `mkcert` is installed:

```powershell
mkcert -install
mkcert -cert-file certs/dev-cert.pem -key-file certs/dev-key.pem 192.168.1.6 localhost 127.0.0.1 ::1
```

After creating the files, start the dev server:

```powershell
npm run dev -- --host 0.0.0.0
```

The app will then be reachable at `https://192.168.1.6:5173` (or whichever host you generated the certificates for).
