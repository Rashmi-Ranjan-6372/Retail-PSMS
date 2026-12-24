import { Box, SimpleGrid, Text } from "@chakra-ui/react";
import StatCard from "../../../components/common/cards/StatCard";
import { colors } from "../../../styles/common/colors";

const palette = [
  [colors.primary, colors.mintTint],
  [colors.success, colors.successBg],
  [colors.danger, colors.dangerBg],
  [colors.violetAccent, colors.violetTint],
];

export default function BackupStats({ cards }) {
  return (
    <SimpleGrid columns={{ base: 2, md: 4 }} spacing={3} mb={4}>
      {cards.map(({ title, value, icon: Icon }, index) => {
        const [color, tint] = palette[index % palette.length];
        return (
          <StatCard
            key={title}
            sx={{
              minH: "auto",
              p: { base: 3, md: 4 },
              borderLeft: `4px solid ${color}`,
              bg: `linear-gradient(145deg, ${tint} 0%, rgba(255,255,255,.85) 88%)`,
            }}
          >
            <Text fontSize="xs" fontWeight="700" color="gray.600">
              {title}
            </Text>
            <Text
              mt={1}
              fontSize={{ base: "xl", md: "2xl" }}
              fontWeight="800"
              color={color}
              lineHeight="1.1"
            >
              {value}
            </Text>
            <Box
              position="absolute"
              right={3}
              top={3}
              color={color}
              opacity={0.22}
            >
              <Icon size={22} />
            </Box>
          </StatCard>
        );
      })}
    </SimpleGrid>
  );
}
