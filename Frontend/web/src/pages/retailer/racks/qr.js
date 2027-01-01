export function labelCode(location) {
  return "RACK:" + location.branch + ":" + location.id;
}

export function readCode(text, branch) {
  const match = /^(RACK|PAIR):(\d+):([^:]+)$/.exec(text.trim());
  if (!match) throw new Error("Scan a pharmacy location label or a pairing code.");
  const [, kind, owner, value] = match;
  if (owner !== String(branch)) throw new Error("Choose the same branch as the QR code.");
  if (kind === "PAIR" && /^[0-9a-f-]{36}$/i.test(value)) return { session: value };
  if (kind === "RACK" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))) {
    return { location: Number(value) };
  }
  throw new Error("Invalid QR code.");
}
