import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { BootScreen } from "./InventoryUI";
import "./fonts/ui-fonts.css";
import "./styles.css";
import "./inventory.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BootScreen />
    <App />
  </React.StrictMode>
);
