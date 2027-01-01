import { Box, Button, Stack, Text } from "@chakra-ui/react";
import { QRCodeSVG } from "qrcode.react";
import { createPortal } from "react-dom";
import { FiPrinter } from "react-icons/fi";
import { AppModal } from "../../../components/common";
import { labelCode } from "./qr";

export default function RackLabel({ row, close }) {
  const label = <div style={{ display: "grid", justifyItems: "center", background: "white", color: "black",
    textAlign: "center", padding: "3mm", overflowWrap: "anywhere", fontFamily: "sans-serif" }}>
    <strong>{row.branch_name}</strong>
    <QRCodeSVG value={labelCode(row)} marginSize={4} size={152} level="M" />
    <strong style={{ fontSize: "16px" }}>{row.full_code}</strong>
    <span>{row.name}</span>
  </div>;
  return <AppModal isOpen title="Location QR label" onClose={close} size="sm">
    <Stack spacing={3}>
      <Box borderWidth="1px" rounded="lg" overflow="hidden">{label}</Box>
      <Text fontSize="sm">Attach the label to this location. Scan it from Rack Management.</Text>
      <Button colorScheme="teal" leftIcon={<FiPrinter />} onClick={() => window.print()}>Print label</Button>
    </Stack>
    {createPortal(<div className="rack-print">
      <style>{`.rack-print { display:none } @media print {
        body > :not(.rack-print) { display:none !important }
        .rack-print { display:block; width: min(100%, 54mm); margin:auto; break-inside:avoid }
        .rack-print svg { max-width:100%; height:auto }
      }`}</style>
      {label}
    </div>, document.body)}
  </AppModal>;
}
