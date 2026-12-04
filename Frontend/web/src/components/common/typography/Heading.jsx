import { Heading as ChakraHeading } from "@chakra-ui/react";

import {
  heading2,
  sectionTitle,
  heading5,
} from "../../../styles/common/typography";

const variants = {
  page: heading2,
  section: sectionTitle,
  card: heading5,
};

const Heading = ({ children, variant = "section", sx = {}, ...props }) => {
  return (
    <ChakraHeading
      sx={{
        ...(variants[variant] || sectionTitle),
        ...sx,
      }}
      {...props}
    >
      {children}
    </ChakraHeading>
  );
};

export default Heading;
