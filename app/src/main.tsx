import "@fontsource/bagel-fat-one/latin.css";
import "@fontsource-variable/hanken-grotesk";
import "sprout-plants/styles.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadWallet } from "./wallet";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App loadWallet={loadWallet} />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
