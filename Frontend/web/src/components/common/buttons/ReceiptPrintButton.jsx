import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@chakra-ui/react";
import { FaPrint } from "react-icons/fa";
import "./receiptPrint.css";

export default function ReceiptPrintButton({
  component: Control = Button, animate = true, reference, isDisabled, children, ...props
}) {
  const [feeding, setFeeding] = useState(false);

  useEffect(() => {
    if (!feeding) return;
    const cancel = event => {
      if (event.key === "Escape") setFeeding(false);
    };
    const timer = window.setTimeout(() => {
      setFeeding(false);
      window.print();
    }, 950);
    window.addEventListener("keydown", cancel);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", cancel);
    };
  }, [feeding]);

  function print() {
    if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.print();
      return;
    }
    setFeeding(true);
  }

  return <>
    <Control {...props} leftIcon={<FaPrint />} isDisabled={isDisabled || feeding} onClick={print}>
      {children}
    </Control>
    {feeding && createPortal(
      <div className="receipt-feed" role="status">
        <div className="receipt-feed-card">
          <svg viewBox="0 0 160 144" width="152" height="137" aria-hidden="true">
            <rect x="36" y="6" width="88" height="42" rx="6" fill="#c4dedf" />
            <rect x="14" y="24" width="132" height="58" rx="16" fill="#0b6665" />
            <rect x="14" y="21" width="132" height="52" rx="15" fill="#118580" />
            <circle cx="125" cy="36" r="4" fill="#8affc9" />
            <path d="M32 36h19" stroke="#95eae2" strokeWidth="4" strokeLinecap="round" />
            <rect x="25" y="52" width="110" height="12" rx="6" fill="#073f42" />
            <svg x="32" y="58" width="96" height="86" overflow="hidden">
              <g className="receipt-feed-paper">
                <path d="M0 0h96v82l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5Z" fill="#fff" />
                <path d="M48 10v12m-6-6h12" stroke="#0c8d80" strokeWidth="5" />
                <path d="M12 32h40m15 0h17M12 42h29m26 0h17M12 52h72" stroke="#95a9b1" strokeWidth="3" />
                <path d="M12 63h22m25 0h25" stroke="#155456" strokeWidth="4" />
              </g>
            </svg>
          </svg>
          <strong>Preparing to print…</strong>
          <small>{reference}</small>
        </div>
      </div>, document.body
    )}
  </>;
}
