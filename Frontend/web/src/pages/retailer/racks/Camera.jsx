import { useEffect, useId, useRef } from "react";
import { Box } from "@chakra-ui/react";

export default function Camera({ onRead, onError }) {
  const id = "scanner" + useId().replace(/[^a-z0-9]/gi, "");
  const events = useRef({});
  useEffect(() => { events.current = { onRead, onError }; });
  useEffect(() => {
    let closed = false;
    let scanner;
    let found = false;

    async function stop() {
      if (scanner?.isScanning) await scanner.stop().catch(() => {});
    }

    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        events.current.onError("Live camera needs HTTPS or localhost. Use Scan from photo instead.");
        return;
      }
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        if (closed) return;
        scanner = new Html5Qrcode(id, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
        await scanner.start({ facingMode: "environment" }, { fps: 8 }, text => {
          if (closed || found) return;
          found = true;
          events.current.onRead(text);
        }, () => {});
        if (closed) await stop();
      } catch {
        if (!closed) events.current.onError("Could not open the camera. Allow camera access or use Scan from photo.");
      }
    }
    start();
    return () => { closed = true; stop(); };
  }, [id]);
  return <Box id={id} rounded="lg" minH="100px" bg="blackAlpha.800" overflow="hidden"
    sx={{ "& video": { maxH: "45dvh", objectFit: "contain" } }} />;
}
