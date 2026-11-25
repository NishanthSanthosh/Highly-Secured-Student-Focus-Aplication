import { Provider } from "@/components/ui/provider";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AuthProvider } from "react-oidc-context";
import "./index.css";
import App from "./App.jsx";
import { clearAuthQuery, cognitoAuthConfig } from "./auth/cognito";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider {...cognitoAuthConfig} onSigninCallback={clearAuthQuery}>
      <Provider>
        <App />
      </Provider>
    </AuthProvider>
  </StrictMode>,
);
