import { Skeleton, Stack } from "@chakra-ui/react";

const PageLoader = ({ text = "Loading page…", fullScreen = false }) => {
  return (
    <div className={fullScreen ? "psms-loader psms-loader--full" : "psms-loader"} role="status">
      {fullScreen ? <span className="psms-loader__mark" aria-hidden="true" /> : (
        <Stack w="min(90%, 48rem)" spacing={3} mb={3} aria-hidden="true">
          <Skeleton height="24px" w="38%" rounded="md" />
          <Skeleton height="96px" rounded="xl" />
          <Skeleton height="16px" rounded="md" />
          <Skeleton height="16px" w="72%" rounded="md" />
        </Stack>
      )}
      {fullScreen && <strong>Retail PSMS</strong>}
      <span>{text}</span>
    </div>
  );
};

export default PageLoader;
