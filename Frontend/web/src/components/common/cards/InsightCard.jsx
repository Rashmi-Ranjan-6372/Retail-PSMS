import BaseCard from "./BaseCard";
import { getInsightCardStyle } from "../../../styles/components/cards/insightCard";

const InsightCard = ({
  children,
  accentColor,
  accentTint,
  animationDelay,
  sx = {},
  ...props
}) => (
  <BaseCard
    styles={getInsightCardStyle({ accentColor, accentTint, animationDelay })}
    sx={sx}
    {...props}
  >
    {children}
  </BaseCard>
);

export default InsightCard;
