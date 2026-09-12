import { Box } from "@chakra-ui/react";
import keycloak from "@/auth/keycloak";
export default function Dashboard() {
  const username = keycloak.tokenParsed?.preferred_username;
  return (
    <Box>
      <h1>Welcome, {username}</h1>
    </Box>
  );
}
