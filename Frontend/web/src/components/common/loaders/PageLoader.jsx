const PageLoader = ({ text = "Loading page…", fullScreen = false }) => {
  return (
    <div className={fullScreen ? "psms-loader psms-loader--full" : "psms-loader"} role="status">
      <span className="psms-loader__mark" aria-hidden="true" />
      {fullScreen && <strong>Retail PSMS</strong>}
      <span>{text}</span>
    </div>
  );
};

export default PageLoader;
