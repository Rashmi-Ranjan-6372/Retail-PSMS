import { useState } from "react";
import { Box, Button, Select, Stack, Text } from "@chakra-ui/react";
import { QRCodeSVG } from "qrcode.react";
import { createPortal } from "react-dom";
import { FiPrinter } from "react-icons/fi";
import { AppModal } from "../../../components/common";
import { labelCode } from "./qr";

function LocationLabel({ row, branchName }) {
  return <div style={{ display: "grid", justifyItems: "center", background: "white", color: "black",
    textAlign: "center", padding: "3mm", overflowWrap: "anywhere", fontFamily: "sans-serif" }}>
    <strong>{row.branch_name || branchName}</strong>
    <QRCodeSVG value={labelCode(row)} marginSize={4} size={152} level="M" />
    <strong style={{ fontSize: "16px" }}>{row.full_code}</strong>
    <span>{row.name}</span>
  </div>;
}

export default function RackLabel({ row, locations, branchName, close }) {
  const [kind, setKind] = useState("");
  const rows = row ? [row] : locations.filter(item => !kind || item.kind === kind)
    .sort((a, b) => a.full_code.localeCompare(b.full_code, undefined, { numeric: true }));
  return <AppModal isOpen title={row ? "Location QR label" : "Print QR labels"} onClose={close} size="sm">
    <Stack spacing={3}>
      {row ? <>
        <Box borderWidth="1px" rounded="lg" overflow="hidden"><LocationLabel row={row} branchName={branchName} /></Box>
        <Text fontSize="sm">Attach the label to this location. Scan it from Rack Management.</Text>
      </> : <>
        <Text fontWeight="semibold">{branchName}</Text>
        <Select aria-label="Locations to print" value={kind} onChange={event => setKind(event.target.value)}>
          <option value="">All active locations</option>
          <option value="rack">Racks only</option>
          <option value="shelf">Shelves only</option>
          <option value="bin">Bins only</option>
        </Select>
        <Text fontSize="sm">Includes active locations across this branch, regardless of search and filters.</Text>
      </>}
      <Button colorScheme="teal" leftIcon={<FiPrinter />} isDisabled={!rows.length} onClick={() => window.print()}>
        {row ? "Print label" : "Print " + rows.length + (rows.length === 1 ? " label" : " labels")}
      </Button>
    </Stack>
    {createPortal(<div className={row ? "rack-print" : "rack-print bulk"}>
      <style>{`.rack-print { display:none } @media print {
        body > :not(.rack-print) { display:none !important }
        html, body { overflow:visible !important; height:auto !important }
        .rack-print { display:block; text-align:center }
        .rack-print > section { display:inline-block; vertical-align:top; width:min(100%, 54mm); break-inside:avoid }
        .rack-print.bulk > section { border:1px dashed #aaa; box-sizing:border-box }
        .rack-print svg { max-width:100%; height:auto }
      }`}</style>
      {rows.map(item => <section key={item.id}><LocationLabel row={item} branchName={branchName} /></section>)}
    </div>, document.body)}
  </AppModal>;
}
