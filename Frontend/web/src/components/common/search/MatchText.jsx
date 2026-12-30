import { searchMatch } from "../../../styles/components/inputs";
import { Highlight } from "@chakra-ui/react";

export default function MatchText({ query, children }) {
  const term = query?.trim();
  if (!term || typeof children !== "string") return children;
  return (
    <Highlight query={term} styles={searchMatch}>
      {children}
    </Highlight>
  );
}
