import { Box } from "@chakra-ui/react";
import { theme } from "@/theme";

export default function BudgetManager() {
  return (
    <Box
      maxWidth="640px"
      background={theme.card}
      border={"1px solid " + theme.line}
      borderRadius="16px"
      padding="1.75rem"
    >
      <Box fontWeight="700" fontSize="18px" color={theme.text}>
        Budget is almost ready
      </Box>
      <Box fontSize="14px" color={theme.muted} marginTop="0.5rem" lineHeight="1.55">
        This space will hold semester categories and weekly spend. Tasks, jobs,
        and habits are live today.
      </Box>
    </Box>
  );
}
