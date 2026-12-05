
import { floatBlob, floatIcon } from "./animations";
import { colors } from "./colors";

export const pageBackground = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  pointerEvents: "none",
  zIndex: 1,
};

export const backgroundIcon = {
  position: "absolute",
  opacity: 0.20,
  filter:
    "invert(33%) sepia(91%) saturate(1050%) hue-rotate(200deg) brightness(110%)",
  animation: `${floatIcon} 12s ease-in-out infinite`,
  transition: "opacity 0.3s ease",
  userSelect: "none",
};

export const iconPositions = {
  icon1: {
    top: "8%",
    left: "8%",
    width: "95px",
    animationDelay: "0s",
  },
  icon2: {
    top: "14%",
    right: "8%",
    width: "110px",
    animationDelay: "1s",
  },
  icon3: {
    top: "40%",
    left: "5%",
    width: "100px",
    animationDelay: "2s",
  },
  icon4: {
    top: "48%",
    right: "4%",
    width: "105px",
    animationDelay: "3s",
  },
  icon5: {
    bottom: "10%",
    left: "10%",
    width: "110px",
    animationDelay: "4s",
  },
  icon6: {
    bottom: "8%",
    right: "8%",
    width: "100px",
    animationDelay: "5s",
  },
  icon7: {
    bottom: "4%",
    left: "45%",
    width: "115px",
    animationDelay: "6s",
  },
  icon8: {
    top: "5%",
    left: "45%",
    width: "105px",
    animationDelay: "7s",
  },
  icon9: {
    top: "30%",
    left: "25%",
    width: "100px",
    animationDelay: "2.5s",
  },
  icon10: {
    top: "25%",
    right: "25%",
    width: "110px",
    animationDelay: "4.5s",
  },
  icon11: {
    bottom: "22%",
    left: "30%",
    width: "105px",
    animationDelay: "6.5s",
  },
  icon12: {
    bottom: "20%",
    right: "28%",
    width: "100px",
    animationDelay: "8s",
  },
};

export const blobOne = {
  position: "absolute",
  width: "500px",
  height: "500px",
  borderRadius: "50%",
  filter: "blur(120px)",
  background: `${colors.primary}18`,
  top: "-180px",
  left: "-180px",
  animation: `${floatBlob} 24s ease-in-out infinite`,
};

export const blobTwo = {
  position: "absolute",
  width: "420px",
  height: "420px",
  borderRadius: "50%",
  filter: "blur(120px)",
  background: `${colors.secondary}18`,
  bottom: "-180px",
  right: "-180px",
  animation: `${floatBlob} 26s ease-in-out infinite`,
};

export default {
  pageBackground,
  backgroundIcon,
  iconPositions,
  blobOne,
  blobTwo,
};
