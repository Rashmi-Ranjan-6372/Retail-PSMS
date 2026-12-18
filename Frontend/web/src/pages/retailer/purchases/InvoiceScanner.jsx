import {
  AccentButton,
  OutlineButton,
} from "../../../components/common/buttons";
import { formButton } from "../../../styles/components/buttons";
import { useEffect, useRef, useState } from "react";
import { Alert, Checkbox, Flex, Image, Stack, Text } from "@chakra-ui/react";
import { FaQrcode } from "react-icons/fa";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { errorText } from "../../shared/records/errorText";

export default function InvoiceScanner({ branch, onResult, prescription = false, handwriting = false }) {
  const endpoint = prescription ? ENDPOINTS.PRESCRIPTION_SCANS : ENDPOINTS.INVOICE_SCANS;
  const documentName = prescription ? "prescription" : "invoice";
  const [visionAvailable, setVisionAvailable] = useState(null);
  const [vision, setVision] = useState(false);
  const [scan, setScan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reconnecting, setReconnecting] = useState(false);
  const receiveResult = useRef(onResult);
  useEffect(() => {
    receiveResult.current = onResult;
  }, [onResult]);

  useEffect(() => {
    if (prescription) return;
    const controller = new AbortController();
    api
      .get(ENDPOINTS.INVOICE_SCANS, { signal: controller.signal })
      .then(({ data }) => setVisionAvailable(data.vision_available))
      .catch(() => {
        if (!controller.signal.aborted) setVisionAvailable(false);
      });
    return () => controller.abort();
  }, [prescription]);

  // Only the authenticated desktop reads results. Cancel outstanding links on close.
  useEffect(() => {
    if (!scan) return;
    const controller = new AbortController();
    const { signal } = controller;
    const url = endpoint + scan.id + "/";
    let timer;
    let handedOff = false;
    let failures = 0;
    async function poll() {
      try {
        const { data } = await api.get(url, { signal, timeout: 10000 });
        if (signal.aborted) return;
        failures = 0;
        setReconnecting(false);
        if (data.result) {
          setBusy(false);
          setError("");
          setScan(null);
          if (data.result.error) setError(data.result.error);
          else {
            handedOff = !prescription;
            receiveResult.current({ ...data.result, id: scan.id });
          }
          return;
        }
        if (data.processing) setBusy(true);
        timer = setTimeout(poll, 2000);
      } catch (err) {
        if (signal.aborted) return;
        // Retry only the status check. A lost response can still mean the upload succeeded.
        const status = err.response?.status;
        if ((!status || status >= 500) && failures < 5) {
          failures += 1;
          setReconnecting(true);
          timer = setTimeout(poll, Math.min(1000 * 2 ** failures, 10000));
          return;
        }
        setReconnecting(false);
        setError(
          status === 404 ? "Scan expired. Start another scan." : errorText(err),
        );
        setBusy(false);
        setScan(null);
      }
    }
    timer = setTimeout(poll, 1500);
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (!handedOff) api.delete(url).catch(() => {});
    };
  }, [scan, endpoint, prescription]);

  async function start() {
    setError("");
    setReconnecting(false);
    setBusy(true);
    try {
      const { data } = await api.post(endpoint, {
        branch,
        use_vision: prescription ? handwriting : vision,
      });
      if (!data.qr) {
        await api.delete(endpoint + data.id + "/");
        setError(
          prescription ? "Phone scanning needs a reachable server address. Upload a file below or choose Manual." : "Phone scanning needs a reachable server address. Check INVOICE_UPLOAD_ORIGIN or choose Back → Manual.",
        );
        return;
      }
      setScan(data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack borderWidth="1px" borderRadius="lg" p={4} spacing={3}>
      <Flex align="center" justify="space-between" gap={3} wrap="wrap">
        <Text fontWeight="bold">Upload from your phone</Text>
        {scan ? (
          <OutlineButton
            sx={formButton}
            onClick={() => {
              setScan(null);
              setBusy(false);
            }}
          >
            Cancel scan
          </OutlineButton>
        ) : (
          <AccentButton
            sx={formButton}
            leftIcon={<FaQrcode />}
            isDisabled={!branch}
            isLoading={busy}
            onClick={start}
          >
            Generate QR code
          </AccentButton>
        )}
      </Flex>
      {!branch && <Text fontSize="sm">Choose a branch to start scanning.</Text>}
      {scan?.local_http && (
        <Alert status="warning">
          Local testing only. Connect your phone to the same trusted network.
          Uploads are unencrypted, so use a sample document only.
        </Alert>
      )}
      {scan && reconnecting && (
        <Alert status="warning">Reconnecting to the scan server…</Alert>
      )}
      {scan && (
        <Text fontSize="sm">
          {scan.use_vision ? "AI vision selected" : "Local OCR selected"}
        </Text>
      )}
      {!scan && visionAvailable === false && (
        <Text fontSize="sm">
          Local OCR will read your invoice. No API key needed.
        </Text>
      )}
      {!scan && visionAvailable && (
        <Checkbox
          isChecked={vision}
          onChange={(event) => setVision(event.target.checked)}
        >
          Use AI vision and send invoice pages to OpenAI. Leave unchecked for
          local OCR.
        </Checkbox>
      )}
      {scan &&
        (busy ? (
          <Text role="status">Reading {documentName}… Keep this window open.</Text>
        ) : (
          <Stack align="center" spacing={3}>
            <Image
              width="min(100%, 300px)"
              src={"data:image/png;base64," + scan.qr}
              alt={`Scan to upload ${documentName} from phone`}
            />
            <Text textAlign="center">
              Open your phone camera and scan this QR code. Photograph the
              {documentName} and tap Send to computer.
            </Text>
            <Text fontSize="sm" role="status">
              Waiting for your {documentName}… This code works once and expires in 10
              minutes.
            </Text>
          </Stack>
        ))}
      {error && <Alert status="error">{error}</Alert>}
    </Stack>
  );
}
