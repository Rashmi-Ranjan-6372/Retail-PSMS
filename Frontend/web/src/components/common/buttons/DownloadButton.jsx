import { useState } from "react";
import { IconButton, useToast } from "@chakra-ui/react";
import { FaDownload } from "react-icons/fa";

export default function DownloadButton({ label, onDownload }) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  async function download() {
    setLoading(true);
    try {
      await onDownload();
    } catch {
      toast({ status: "error", title: "Could not download this file. Please try again." });
    } finally {
      setLoading(false);
    }
  }

  return <IconButton type="button" size="sm" variant="ghost" colorScheme="teal" icon={<FaDownload />}
    aria-label={label} title={label} isLoading={loading} onClick={download} />;
}
