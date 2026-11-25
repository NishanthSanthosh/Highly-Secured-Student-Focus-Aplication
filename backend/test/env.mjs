// Sets the settings a deployed Lambda would get from its environment.
// Imported first by the tests, before any Lambda code loads.
process.env.COGNITO_ISSUER =
  "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_testpool";
process.env.COGNITO_CLIENT_ID = "test-client-id";
process.env.ALLOWED_ORIGIN = "http://localhost:5173";
process.env.BEDROCK_MODEL_ID = "us.anthropic.claude-test-v1:0";
