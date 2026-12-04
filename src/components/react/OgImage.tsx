import excludeBottomCenter from "@assets/og/exclude-bottom-center.svg?inline";
import excludeTopRight from "@assets/og/exclude-top-right.svg?inline";
import horizontalSlash from "@assets/og/horizontal-slash.svg?inline";
import wordmarkLogo from "@assets/wordmark-logo.svg?inline";
import type { CSSProperties } from "react";

type Props = {
  title: string;
};

const primaryColor = "#155dfc";

const containerStyle: CSSProperties = {
  alignItems: "center",
  background: "#f3f4f6",
  display: "flex",
  height: "630px",
  justifyContent: "center",
  position: "relative",
  width: "1200px",
};

const contentStyle: CSSProperties = {
  borderBottom: `4px solid ${primaryColor}`,
  display: "flex",
  flexDirection: "column",
  height: "440px",
  justifyContent: "space-between",
  padding: "8px 0",
  width: "976px",
};

const titleStyle: CSSProperties = {
  WebkitLineClamp: 3,
  fontSize: "64px",
  fontWeight: "bold",
  textOverflow: "ellipsis",
};

const footerStyle: CSSProperties = {
  alignItems: "flex-end",
  display: "flex",
  justifyContent: "space-between",
};

const slashStyle: CSSProperties = { width: "256px" };
const wordmarkStyle: CSSProperties = { width: "300px" };
const excludeBottomCenterStyle: CSSProperties = {
  bottom: 0,
  left: "50%",
  position: "absolute",
  transform: "translateX(-50%)",
  width: "400px",
};
const excludeTopRightStyle: CSSProperties = {
  position: "absolute",
  right: 0,
  top: 0,
  width: "400px",
};

const OgImageContent = ({ title }: Readonly<Props>) => (
  <div style={contentStyle}>
    <h1 style={titleStyle}>{title}</h1>
    <div style={footerStyle}>
      <img alt="" src={horizontalSlash} style={slashStyle} />
      <img alt="" src={wordmarkLogo} style={wordmarkStyle} />
    </div>
  </div>
);

export const OgImage = ({ title }: Readonly<Props>) => (
  <div style={containerStyle}>
    <OgImageContent title={title} />
    <img alt="" src={excludeBottomCenter} style={excludeBottomCenterStyle} />
    <img alt="" src={excludeTopRight} style={excludeTopRightStyle} />
  </div>
);
