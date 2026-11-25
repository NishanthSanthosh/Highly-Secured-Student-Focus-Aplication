import { clearCache } from "@/api/cache";
import { config } from "@/config";

export const cognitoAuthConfig = {
  authority: config.cognitoAuthority,
  client_id: config.cognitoClientId,
  redirect_uri: config.redirectUri,
  response_type: "code",
  scope: "phone openid email",
};

const cognitoClientId = config.cognitoClientId;
const cognitoDomain = config.cognitoDomain;

let latestAccessToken = "";

export function rememberAccessToken(token) {
  if (token === undefined) {
    latestAccessToken = "";
    return;
  }
  if (token === null) {
    latestAccessToken = "";
    return;
  }
  latestAccessToken = token;
}

export function currentAccessToken() {
  return latestAccessToken;
}

export function usernameFromUser(user) {
  if (user === undefined) {
    return "";
  }
  if (user === null) {
    return "";
  }
  if (user.profile === undefined) {
    return "";
  }
  if (user.profile === null) {
    return "";
  }

  const email = user.profile.email;
  if (email !== undefined) {
    if (email !== null) {
      if (email !== "") {
        return email;
      }
    }
  }

  const name = user.profile.preferred_username;
  if (name !== undefined) {
    if (name !== null) {
      if (name !== "") {
        return name;
      }
    }
  }

  return "";
}

export function accessTokenFromUser(user) {
  if (user === undefined) {
    return "";
  }
  if (user === null) {
    return "";
  }
  if (user.access_token === undefined) {
    return "";
  }
  if (user.access_token === null) {
    return "";
  }
  return user.access_token;
}

export function clearAuthQuery() {
  window.history.replaceState({}, document.title, window.location.pathname);
}

let logoutInProgress = false;

export function isLogoutInProgress() {
  return logoutInProgress === true;
}

function clearStoredAuth() {
  const userKey =
    "oidc.user:" +
    cognitoAuthConfig.authority +
    ":" +
    cognitoAuthConfig.client_id;
  localStorage.removeItem(userKey);
  sessionStorage.removeItem(userKey);
}

export function signOutOfCognito() {
  logoutInProgress = true;
  clearCache();
  rememberAccessToken("");
  clearStoredAuth();
  window.location.assign(
    cognitoDomain +
      "/logout?client_id=" +
      cognitoClientId +
      "&response_type=code" +
      "&scope=" +
      encodeURIComponent(cognitoAuthConfig.scope) +
      "&redirect_uri=" +
      encodeURIComponent(cognitoAuthConfig.redirect_uri),
  );
}
