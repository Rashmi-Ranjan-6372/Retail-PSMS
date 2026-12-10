import { useMemo, useState } from "react";

const compareValues = (left, right) => {
  if (left == null || left === "") return right == null || right === "" ? 0 : 1;
  if (right == null || right === "") return -1;

  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber;
  }

  return String(left).localeCompare(String(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
};

const useSortableRows = (rows, initialKey, initialDirection = "asc") => {
  const [sort, setSort] = useState({ key: initialKey, direction: initialDirection });
  const sortedRows = useMemo(() => {
    const result = [...rows].sort((left, right) => compareValues(left[sort.key], right[sort.key]));
    return sort.direction === "asc" ? result : result.reverse();
  }, [rows, sort]);

  const onSort = (key) => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  return { sortedRows, sort, onSort };
};

export default useSortableRows;
