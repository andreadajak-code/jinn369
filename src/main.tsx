import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initGlowTracker } from "./lib/glowTracker";

initGlowTracker();

createRoot(document.getElementById("root")!).render(<App />);
