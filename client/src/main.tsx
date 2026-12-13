import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/index.css";
import "./styles/print.css";

const paper = localStorage.getItem("paper-width") === "58" ? "58" : "80";
document.documentElement.dataset.paper = paper;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
