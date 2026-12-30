import { quickActions } from "../workspace/actions";
import { useEffect, useId, useRef, useState } from "react";
import { Box, Flex, Kbd, Text } from "@chakra-ui/react";
import { CloseIcon } from "@chakra-ui/icons";
import { useNavigate } from "react-router-dom";
import { SearchInput } from "../inputs";
import * as styles from "../../../styles/components/layout/globalSearch";
import { searchPages } from "./search";
import { useSidebar } from "../../../config/navigation/useSidebar";
import useSearchRecords from "./useSearchRecords";

function readRecent(key) {
  try {
    const values = JSON.parse(sessionStorage.getItem(key));
    return Array.isArray(values) ? values.filter(v => typeof v === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
}

export default function GlobalSearch({ role, account }) {
  const id = useId();
  const navigate = useNavigate();
  const root = useRef(null);
  const storageKey = account && `navbar-search:${role}:${account}`;
  const [recent, setRecent] = useState(() => storageKey ? readRecent(storageKey) : []);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [active, setActive] = useState(-1);
  const term = value.trim();
  const menus = useSidebar();
  const { groups, failed, loading, reset } = useSearchRecords(open, role, term);
  const sections = {
    "Quick actions": quickActions(menus).filter(item => item.label.toLowerCase().includes(term.toLowerCase())),
    Recent: term ? [] : recent.map(label => ({ label })),
    [term ? "Pages" : "Quick links"]: searchPages(role, term, menus ?? []),
    ...groups,
  };
  const items = Object.values(sections).flat();
  const optionId = index => id + "-option-" + index;
  const input = () => root.current.querySelector("input");

  useEffect(() => {
    function shortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" ||
          document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      input().focus();
      input().select();
      setOpen(true);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (active >= 0) document.getElementById(id + "-option-" + active)?.scrollIntoView({ block: "nearest" });
  }, [active, id]);

  function remember(next) {
    setRecent(next);
    if (!storageKey) return;
    try {
      if (next.length) sessionStorage.setItem(storageKey, JSON.stringify(next));
      else sessionStorage.removeItem(storageKey);
    } catch {
      // History remains available in memory when browser storage is disabled.
    }
  }

  function change(text) {
    setActive(-1);
    setValue(text);
    setOpen(true);
    if (text.trim() !== term) reset();
  }

  function close() {
    setOpen(false);
    setActive(-1);
    reset();
  }

  function choose(item) {
    if (!item.path) {
      change(item.label);
      input().focus();
      return;
    }
    if (term) remember([term, ...recent.filter(s => s.toLowerCase() !== term.toLowerCase())].slice(0, 4));
    close();
    setValue("");
    input().blur();
    navigate(item.path, { state: { create: item.create ? item.path : undefined, globalSearch: item.query, ticketId: item.ticketId } });
  }

  function onKeyDown(event) {
    const { key } = event;
    if (event.nativeEvent.isComposing) return;
    if (key === "Escape") {
      close();
      input().blur();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (items.length) setActive(key === "ArrowDown" ? (active + 1) % items.length :
        active <= 0 ? items.length - 1 : active - 1);
    } else if (open && key === "Enter" && items.length) {
      event.preventDefault();
      choose(items[Math.max(active, 0)]);
    }
  }

  let index = 0;
  return (
    <Box position="relative" ref={root} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <SearchInput clearable={false} label="" placeholder={role === "platform_owner" ? "Search pages, retailers, tickets…" : "Search pages…"}
        role="combobox" aria-label="Global search" aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? id : undefined} aria-activedescendant={active >= 0 ? optionId(active) : undefined}
        autoComplete="off" maxLength={100} value={value} onChange={event => change(event.target.value)}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={onKeyDown}
        sx={{ pr: { base: "36px", xl: "74px" } }} />
      <Box pointerEvents={value ? "auto" : "none"} position="absolute" top="50%" right={2} transform="translateY(-50%)" zIndex={1}>
        {value ? <Box as="button" type="button" aria-label="Clear search" sx={styles.action}
          onClick={() => { change(""); input().focus(); }}><CloseIcon /></Box> :
          <Kbd display={{ base: "none", xl: "block" }} pointerEvents="none">Ctrl K</Kbd>}
      </Box>
      {open && <Box sx={styles.panel} onMouseDown={event => event.preventDefault()}>
        {!term && recent.length > 0 && <Flex justify="flex-end">
          <Box as="button" type="button" sx={styles.action} onClick={() => {
            remember([]);
            setActive(-1);
            input().focus();
          }}>Clear recent searches</Box>
        </Flex>}
        <Box id={id} role="listbox" aria-label="Search results">
          {Object.entries(sections).map(([title, entries]) => entries.length > 0 &&
            <Box key={title} role="group" aria-label={title}>
              <Text sx={styles.heading}>{title}</Text>
              {entries.map(item => {
                const position = index++;
                return <Box key={position} id={optionId(position)} role="option"
                  aria-selected={position === active} sx={styles.option} onClick={() => choose(item)}>
                  <Text noOfLines={1} fontWeight={500}>{item.label}</Text>
                  {item.detail && <Text noOfLines={1} fontSize="xs">{item.detail}</Text>}
                </Box>;
              })}
            </Box>)}
        </Box>
        <Box role="status">
          {loading ? <Text sx={styles.heading}>Searching…</Text> :
            failed ? <Text sx={styles.heading}>Some results are unavailable.</Text> :
            !items.length && <Text sx={styles.heading}>No records available</Text>}
        </Box>
      </Box>}
    </Box>
  );
}
