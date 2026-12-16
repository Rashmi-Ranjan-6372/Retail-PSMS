import { useEffect, useState } from "react";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import useAuth from "../../../hooks/useAuth";
import defaultLogo from "../../../assets/pharmacy-icons/pharmacy-logo.svg";

export default function useBranding() {
  const { user } = useAuth();
  const platform = user?.role === "platform_owner" || user?.is_superuser;
  const retailer = platform ? null : user?.retailer;
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    if (!retailer) return;
    const controller = new AbortController();
    api.get(ENDPOINTS.RETAILER_BRANDING, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setSaved({ ...data, retailer });
      })
      .catch(() => { /* Keep the default icon when branding is unavailable. */ });
    return () => controller.abort();
  }, [retailer]);

  async function updateLogo(file) {
    const body = new FormData();
    if (file) body.append("logo", file);
    const { data } = file
      ? await api.put(ENDPOINTS.RETAILER_BRANDING, body)
      : await api.delete(ENDPOINTS.RETAILER_BRANDING);
    setSaved({ ...data, retailer });
  }

  const brand = retailer && saved?.retailer === retailer ? saved : null;
  return {
    showName: !platform,
    name: platform ? "Retail PSMS" : brand?.name || "Retailer",
    logo: brand?.logo || defaultLogo,
    custom: Boolean(brand?.logo),
    timezone: retailer ? brand?.timezone || "Asia/Kolkata" : undefined,
    setTimezone: timezone => setSaved(prev => ({ ...prev, retailer, timezone })),
    branchName: brand?.branch_name,
    setBranchName: name => setSaved(prev => ({ ...prev, retailer, branch_name: name })),
    updateLogo,
  };
}
