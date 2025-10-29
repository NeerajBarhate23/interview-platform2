
  # Interview Platform with Compiler

  This is a code bundle for Interview Platform with Compiler. The original project is available at https://www.figma.com/design/dkr2IOnETZ3SAI9P2s2Gi9/Interview-Platform-with-Compiler.

  ## Running the code

  Run `npm i` to install the dependencies.

  Run `npm run dev` to start the development server on `http://localhost:5173`.

  ## Enabling HTTPS for LAN testing

  WebRTC and media APIs require a secure origin when you access the app from another device (hosts like `192.168.x.x`). Follow these steps:

  1. Install [mkcert](https://github.com/FiloSottile/mkcert) (e.g. `choco install mkcert` on Windows).
  2. Generate certificates that cover both your LAN IP and localhost:

    ```powershell
    mkcert -install
    mkcert -cert-file certs/dev-cert.pem -key-file certs/dev-key.pem 192.168.1.6 localhost 127.0.0.1 ::1
    ```

  3. Start the secure dev server:

    ```powershell
    npm run dev:secure
    ```

  The app will now be available at `https://192.168.1.6:5173`. Trust the generated certificate in your browsers when prompted so camera and microphone access works.
  