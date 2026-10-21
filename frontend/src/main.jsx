import { Provider } from "@/components/ui/provider";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import keycloak from "./auth/keycloak";

keycloak
  .init({
    onLoad: "login-required",
    checkLoginIframe: false,
    redirectUri: "http://localhost:5173/",
  })
  .then((authenticated) => {
    if (authenticated) {
      createRoot(document.getElementById("root")).render(
        <StrictMode>
          <Provider>
            <App />
          </Provider>
        </StrictMode>,
      );
    }
  });
