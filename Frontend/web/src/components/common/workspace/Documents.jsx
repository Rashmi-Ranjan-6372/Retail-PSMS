import { useEffect, useState } from "react";
import { Button, Flex, Select, Stack, Text } from "@chakra-ui/react";
import { useAccountKey } from "./preferences";

const folders = ["Invoices", "Licences", "Supporting documents"];

function openLibrary(ready, fail) {
  const request = indexedDB.open("workspace-documents", 1);
  request.onupgradeneeded = () => {
    const store = request.result.createObjectStore("files", { autoIncrement: true, keyPath: "id" });
    store.createIndex("account", "account");
  };
  request.onerror = fail;
  request.onsuccess = () => {
    const db = request.result;
    const tx = db.transaction("files", "readwrite");
    tx.onabort = fail;
    ready(tx.objectStore("files"));
    db.close();
  };
}

function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function Documents() {
  const account = useAccountKey();
  const [folder, setFolder] = useState(folders[0]);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    const fail = () => setError("Cannot open the local document library.");
    try {
      openLibrary(store => {
        const request = store.index("account").getAll(account);
        request.onsuccess = () => { if (active) setFiles(request.result); };
      }, fail);
    } catch { fail(); }
    return () => { active = false; };
  }, [account, version]);

  function change(file, id) {
    if (id && !window.confirm("Delete this local copy?")) return;
    const fail = () => setError("Could not save changes. Check browser storage.");
    setError("");
    try {
      openLibrary(store => {
        if (id) store.delete(id);
        else store.add({ account, folder, file });
        store.transaction.oncomplete = () => refresh(v => v + 1);
      }, fail);
    } catch { fail(); }
  }

  const visible = files.filter(item => item.account === account && item.folder === folder);
  return <Stack spacing={4}>
    <Text fontSize="sm">Stored only in this browser. Clearing site data removes these copies. Avoid sensitive files on shared devices.</Text>
    <Select aria-label="Folder" value={folder} onChange={e => setFolder(e.target.value)}>
      {folders.map(name => <option key={name}>{name}</option>)}
    </Select>
    <input type="file" aria-label="Add document" accept=".pdf,.png,.jpg,.jpeg" onChange={e => {
      const file = e.target.files[0];
      e.target.value = "";
      if (file) change(file);
    }} />
    {error && <Text role="alert">{error}</Text>}
    {!visible.length && <Text>No documents in this folder.</Text>}
    {visible.map(({ file, id }) => <Flex key={id} align="center" gap={2}>
      <Text flex={1} overflowWrap="anywhere">{file.name}</Text>
      <Button size="xs" onClick={() => download(file)}>Download</Button>
      <Button size="xs" colorScheme="red" variant="ghost" onClick={() => change(null, id)}>Delete</Button>
    </Flex>)}
  </Stack>;
}
