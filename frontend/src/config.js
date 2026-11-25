// Settings that differ between environments (your laptop, a deployed site).
// They come from environment variables, see .env.example.
// None of these are secrets: they are the public identifiers of the sign-in
// pool and the API address.

function required(name) {
  const value = import.meta.env[name];
  if (value === undefined || value === "") {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

export const config = {
  apiUrl: required("VITE_API_URL"),
  cognitoAuthority: required("VITE_COGNITO_AUTHORITY"),
  cognitoClientId: required("VITE_COGNITO_CLIENT_ID"),
  cognitoDomain: required("VITE_COGNITO_DOMAIN"),
  // Must be one of the callback URLs allowed in the Cognito app client.
  redirectUri: import.meta.env.VITE_REDIRECT_URI || window.location.origin + "/",
};
