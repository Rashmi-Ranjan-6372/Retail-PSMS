import { useEffect, useId, useRef, useState } from "react";
import { Alert, Box, Button, Flex, Input, Stack, Text } from "@chakra-ui/react";
import { FiCamera, FiSmartphone } from "react-icons/fi";
import { QRCodeSVG } from "qrcode.react";
import { AppModal } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { errorText } from "../../shared/records/errorText";
import Camera from "./Camera";
import { readCode } from "./qr";

async function message(branch, action, session, location) {
  const { data } = await api.post(ENDPOINTS.RACK_SCANNER, { branch, action, session, location });
  return data;
}

export default function ScanButton({ label = "Scan QR", branch, onSelect, locations = [] }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" size="sm" minH={10} colorScheme="teal" variant="outline"
      leftIcon={<FiCamera />} onClick={() => setOpen(true)}>{label}</Button>
    {open && <Scanner key={branch} branch={branch} locations={locations} onSelect={onSelect} close={() => setOpen(false)} />}
  </>;
}

function Scanner({ branch, locations, onSelect, close }) {
  const key = "rack-phone-" + branch;
  const photoId = "photo" + useId().replace(/[^a-z0-9]/gi, "");
  const file = useRef(null);
  const [camera, setCamera] = useState(false);
  const [phone, setPhone] = useState("");
  const [laptop, setLaptop] = useState("");
  const [paired, setPaired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef(true);
  const receive = useRef(null);

  function fail(reason) {
    setCamera(false);
    setError(typeof reason === "string" ? reason : reason.response ? errorText(reason) : reason.message);
  }

  async function accept(id) {
    const { data } = await api.get(ENDPOINTS.RACK_LOCATIONS + id + "/");
    const row = data.data;
    if (!active.current) return;
    if (!row?.is_active || String(row.branch) !== String(branch)) throw new Error("Location unavailable in this branch.");
    if (phone) {
      await message(branch, "send", phone, id);
      setNotice("Sent " + row.full_code + " to the laptop. Open Scan QR there for the next label.");
      setText("");
      return;
    }
    const issue = onSelect(row);
    if (issue) throw new Error(issue);
    close();
  }
  useEffect(() => { receive.current = accept; });

  async function read(value) {
    setCamera(false);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const manual = locations.find(row => row.full_code === value.trim().toUpperCase());
      const code = manual ? { location: manual.id } : readCode(value, branch);
      if (code.session) {
        await message(branch, "pair", code.session);
        if (!active.current) return;
        setPhone(code.session);
        setNotice("Connected. Point your phone at the location label, then open the camera.");
        setText("");
      } else {
        await accept(code.location);
      }
    } catch (err) {
      if (err.response?.status === 404) setPhone("");
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function readPhoto(event) {
    const photo = event.target.files?.[0];
    event.target.value = "";
    if (!photo) return;
    setBusy(true);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (!active.current) return;
      const scanner = new Html5Qrcode(photoId);
      const value = await scanner.scanFile(photo, false);
      if (active.current) await read(value);
    } catch {
      fail("No QR code found. Take a clear photo of the entire label.");
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    setError("");
    setBusy(true);
    setCamera(false);
    const saved = sessionStorage.getItem(key);
    try {
      if (saved) {
        await message(branch, "listen", saved);
        setPaired(true);
        setLaptop(saved);
      } else {
        const data = await message(branch, "start");
        setLaptop(data.session);
      }
    } catch (err) {
      sessionStorage.removeItem(key);
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!laptop) return;
    let stopped = false;
    let timer;
    async function poll() {
      try {
        const data = await message(branch, "read", laptop);
        if (stopped) return;
        if (data.paired) {
          sessionStorage.setItem(key, laptop);
          setPaired(true);
        }
        if (data.location) {
          setLaptop("");
          setBusy(true);
          await receive.current(data.location);
          return;
        }
        timer = setTimeout(poll, 1500);
      } catch (err) {
        if (!active.current) return;
        if (err.response?.status === 404) sessionStorage.removeItem(key);
        setLaptop("");
        fail(err);
      } finally {
        if (active.current) setBusy(false);
      }
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      message(branch, "stop", laptop).catch(() => {});
    };
  }, [branch, key, laptop]);

  function disconnect() {
    sessionStorage.removeItem(key);
    message(branch, "close", laptop || phone).catch(() => {});
    setPhone("");
    setLaptop("");
    setPaired(false);
    setCamera(false);
    setNotice("");
  }

  return <AppModal isOpen title={phone ? "Phone scanner" : "Scan location"} onClose={close} size="md">
    <Stack spacing={3} pb={3}>
      {error && <Alert status="error">{error}</Alert>}
      {notice && <Alert status="success">{notice}</Alert>}
      {laptop ? paired ? <Text role="status">Connected. Scan a location label on your phone.</Text> : <>
        <Text>On your phone, sign in to the same account and branch. Open Rack Management → Scan QR → Open camera.</Text>
        <Box alignSelf="center" bg="white" rounded="lg">
          <QRCodeSVG value={"PAIR:" + branch + ":" + laptop} size={208} marginSize={4} />
        </Box>
        <Text fontSize="sm">Scan this code within 2 minutes. The connection lasts 15 minutes.</Text>
      </> : <>
        {camera ? <>
          <Camera onRead={read} onError={fail} />
          <Button type="button" onClick={() => setCamera(false)}>Stop camera</Button>
        </> : <Button type="button" colorScheme="teal" leftIcon={<FiCamera />} isDisabled={busy}
          onClick={() => { setCamera(true); setError(""); }}>Open camera</Button>}
        <Box id={photoId} hidden />
        <input ref={file} type="file" hidden accept="image/*" capture="environment" onChange={readPhoto} />
        {!camera && <Button type="button" variant="outline" isDisabled={busy}
          onClick={() => file.current.click()}>Scan from photo</Button>}
        {!phone && <Button type="button" variant="outline" leftIcon={<FiSmartphone />} isDisabled={busy} onClick={connect}>
          {sessionStorage.getItem(key) ? "Use paired phone" : "Pair phone"}
        </Button>}
        <Flex gap={2}>
          <Input aria-label="Scan or enter code" placeholder={locations.length ? "Location code or QR text" : "QR scanner input"}
            value={text} onChange={e => setText(e.target.value)} onKeyDown={e => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                if (text.trim() && !busy) read(text);
              }
            }} />
          <Button type="button" isLoading={busy} isDisabled={!text.trim()} onClick={() => read(text)}>Use</Button>
        </Flex>
      </>}
      {(phone || laptop) && <Button type="button" variant="ghost" onClick={disconnect}>Disconnect</Button>}
    </Stack>
  </AppModal>;
}
