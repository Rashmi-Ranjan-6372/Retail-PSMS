import { SEARCH_THRESHOLD } from "../../../components/common/inputs/SelectInput";
import ContactLink from "../../shared/records/ContactLink";
import { useEffect, useState } from "react";
import {
  Box, Button, Flex, Icon, Input, Popover, PopoverBody, PopoverContent, PopoverFooter,
  PopoverHeader, PopoverTrigger, Portal, Spinner, Text, useDisclosure,
} from "@chakra-ui/react";
import { FaChevronDown, FaMapMarkerAlt, FaStore } from "react-icons/fa";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { colors } from "../../../styles/common/colors";
import navbar from "../../../styles/components/layout/navbar";
import { retailerPages } from "../navigation/retailerPages";
import { loadBranches } from "./branchApi";

export default function BranchDropdown({ assignedId, assignedName }) {
  const location = useLocation();
  const navigate = useNavigate();
  const dashboard = location.pathname === "/dashboard";
  const selected = dashboard ? new URLSearchParams(location.search).get("branch") : null;
  const label = dashboard
    ? selected ? location.state?.branchName || "Branch " + selected : "All branches"
    : assignedName || "All branches";
  function choose(row) {
    onClose();
    navigate(row ? "/dashboard?branch=" + row.id : "/dashboard", {
      state: row ? { branchName: row.name } : null,
    });
  }
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const filtered = term ? rows?.filter(row => [row.name, row.code, row.address].some(
    field => String(field ?? "").toLowerCase().includes(term))) : rows;
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(assignedId);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    const { signal } = controller;
    loadBranches(signal).then(({ data }) => {
      if (!signal.aborted) setRows(data);
    }).catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [isOpen]);

  function open() {
    setSearch("");
    setRows(null);
    setFailed(false);
    setExpanded(selected ? Number(selected) : assignedId);
    onOpen();
  }

  return (
    <Popover placement="bottom-end" isOpen={isOpen} onOpen={open} onClose={onClose} isLazy>
      <PopoverTrigger>
        <Button variant="outline" aria-label="Retailer branches" title={label}
          px={{ base: 2, md: 3 }} h={{ base: 9, md: 12 }} minW={9} maxW="14rem" borderRadius="xl">
          <Icon as={FaStore} color={colors.textAccent} />
          <Box display={{ base: "none", md: "block" }} mx={3} minW={0} textAlign="left">
            <Text fontSize="xs" color={colors.textAccent}>Branch</Text>
            <Text fontSize="sm" isTruncated>{label}</Text>
          </Box>
          <Icon as={FaChevronDown} boxSize={3} display={{ base: "none", md: "block" }} />
        </Button>
      </PopoverTrigger>
      <Portal>
        <PopoverContent sx={{ ...navbar.navbarDropdown, w: "min(calc(320px * var(--layout-scale, 1)), calc(100vw - 24px))", py: 0 }} aria-label="Branch directory">
          <PopoverHeader fontWeight="bold" py={2} flexShrink={0}>Branches{rows && ` (${rows.length})`}</PopoverHeader>
          {rows?.length >= SEARCH_THRESHOLD && <Box px={3} pt={2}>
            <Input size="sm" type="search" aria-label="Search branches" placeholder="Search name, code or address"
              value={search} onChange={event => setSearch(event.target.value)} />
          </Box>}
          <PopoverBody minH={0} maxH="min(48dvh, 24rem)" overflowY="auto" overscrollBehavior="contain" p={2}>
            <Button w="100%" size="sm" colorScheme="teal" variant={selected ? "ghost" : "outline"}
              aria-pressed={!selected} onClick={() => choose(null)}>All branches</Button>
            {failed ? <Text role="alert" p={2}>Could not load branches. Reopen to retry.</Text>
              : !rows ? <Spinner size="sm" aria-label="Loading branches" />
              : !filtered.length && <Text p={2}>No branches found.</Text>}
            {filtered?.map(row => {
              const active = row.is_active && !row.deleted_at;
              const show = active && expanded === row.id;
              return (
                <Box key={row.id}>
                  <Flex align="center">
                  <Flex as="button" type="button" sx={{ ...navbar.menuItem, px: 2, py: 2 }} flex="1" minW={0} align="center"
                    gap={2} textAlign="left" disabled={!active} aria-pressed={selected === String(row.id)}
                    onClick={() => choose(row)}>
                    <Icon as={FaMapMarkerAlt} color={colors.textAccent} />
                    <Box flex="1" minW={0}>
                      <Text fontWeight="600" overflowWrap="anywhere">{row.name}</Text>
                      <Text fontSize="xs" color={colors.textSecondary}>
                        {[row.code, selected === String(row.id) && "Selected", row.id === assignedId && "Assigned", !active && "Inactive"].filter(Boolean).join(" · ")}
                      </Text>
                    </Box>
                  </Flex>
                  {active && <Button size="sm" variant="ghost" aria-label={"Contact details for " + row.name}
                    aria-expanded={show} onClick={() => setExpanded(show ? null : row.id)}>
                    <Icon as={FaChevronDown} boxSize={3} transform={show ? "rotate(180deg)" : undefined} />
                  </Button>}
                  </Flex>
                  {show && (
                    <Box pl={{ base: 2, sm: 8 }} pr={2} pb={2} fontSize="sm" overflowWrap="anywhere">
                      <Text>{row.address}</Text>
                      <ContactLink type="phone" value={row.phone} />
                      <ContactLink type="email" value={row.email} />
                      <Button as={Link} to={retailerPages.branches.path + "/" + row.id} onClick={onClose}
                        size="sm" mt={2} colorScheme="teal" variant="outline">View branch details</Button>
                    </Box>
                  )}
                </Box>
              );
            })}
          </PopoverBody>
          <PopoverFooter flexShrink={0} py={1}>
            <Button as={Link} to={retailerPages.branches.path} onClick={onClose}
              w="100%" size="sm" variant="ghost" colorScheme="teal">Manage branches</Button>
          </PopoverFooter>
        </PopoverContent>
      </Portal>
    </Popover>
  );
}
