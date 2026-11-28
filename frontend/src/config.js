

function required(name) {
  const value = import.meta.env[name];
  if (value === undefined || value === "") {
    throw new Error(
      `Missing ${name}. Add it to .env.local and restart the app.`
    );
  }
  return value;
}

export const config = {
  apiUrl: required("VITE_API_URL"),
  cognitoAuthority: required("VITE_COGNITO_AUTHORITY"),
  cognitoClientId: required("VITE_COGNITO_CLIENT_ID"),
  cognitoDomain: required("VITE_COGNITO_DOMAIN"),

  redirectUri: import.meta.env.VITE_REDIRECT_URI || window.location.origin + "/"
};
