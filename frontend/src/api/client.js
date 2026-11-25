import { currentAccessToken } from "@/auth/cognito";
import { config } from "@/config";

export const API_BASE = config.apiUrl;

// Calls the backend with the signed-in user's access token.
// Throws an Error (with `status` set) when the server says no.
export async function apiRequest(path, options, failMessage) {
  const token = currentAccessToken();
  if (token === "") {
    throw new Error("missing token");
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok === false) {
    const error = new Error(data.message || failMessage);
    error.status = response.status;
    throw error;
  }
  return data;
}

export function errorMessage(err, fallback) {
  if (err === undefined || err === null) {
    return fallback;
  }
  if (err.message === undefined || err.message === "") {
    return fallback;
  }
  return err.message;
}
