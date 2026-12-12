import { useState } from "react";
import { useToast } from "@chakra-ui/react";
import useAuth from "../../../../hooks/useAuth";
import { templates } from "../../system-settings/notification-templates/templates";

import { read, write, withDraft } from "./storage";

export default function useCommunications() {
  const { user } = useAuth();
  const toast = useToast();
  const account = user?.id ?? user?.username ?? user?.email;
  const [data, setData] = useState(() => {
    try { return read(account); } catch { return null; }
  });

  function save(update, title) {
    try {
      setData(write(account, update));
      toast({ title, status: "success" });
      return true;
    } catch {
      toast({ title: "Could not save in this browser. Check your storage settings.", status: "error" });
      return false;
    }
  }

  return {
    unavailable: !data,
    templates: templates.map(item => ({ ...item, ...data?.custom[item.key] })),
    drafts: data?.drafts ?? [],
    saveTemplate: (name, value) => save(current => {
      const custom = { ...current.custom };
      if (value) custom[name] = value;
      else delete custom[name];
      return { ...current, custom };
    }, value ? "Template saved in this browser" : "Default template restored"),
    saveDraft: draft => save(current => withDraft(current, draft), "Draft saved in this browser"),
    deleteDraft: name => save(current => ({
      ...current, drafts: current.drafts.filter(item => item.key !== name),
    }), "Draft deleted"),
  };
}
