"use client";

import {
  Toaster as ChakraToaster,
  Portal,
  Spinner,
  Stack,
  Toast,
  createToaster,
} from "@chakra-ui/react";

export const toaster = createToaster({
  placement: "bottom-end",
  pauseOnPageIdle: true,
});

export const Toaster = () => {
  return (
    <Portal>
      <ChakraToaster toaster={toaster} insetInline={{ mdDown: "4" }}>
        {(toast) => {
          let statusIcon = <Toast.Indicator />;
          if (toast.type === "loading") {
            statusIcon = <Spinner size="sm" color="blue.solid" />;
          }

          let titleBox = null;
          if (toast.title !== undefined) {
            if (toast.title !== "") {
              titleBox = <Toast.Title>{toast.title}</Toast.Title>;
            }
          }

          let descriptionBox = null;
          if (toast.description !== undefined) {
            if (toast.description !== "") {
              descriptionBox = (
                <Toast.Description>{toast.description}</Toast.Description>
              );
            }
          }

          let actionBox = null;
          if (toast.action !== undefined) {
            if (toast.action !== null) {
              actionBox = (
                <Toast.ActionTrigger>{toast.action.label}</Toast.ActionTrigger>
              );
            }
          }

          let closeBox = null;
          if (toast.closable === true) {
            closeBox = <Toast.CloseTrigger />;
          }

          return (
            <Toast.Root width={{ md: "sm" }}>
              {statusIcon}
              <Stack gap="1" flex="1" maxWidth="100%">
                {titleBox}
                {descriptionBox}
              </Stack>
              {actionBox}
              {closeBox}
            </Toast.Root>
          );
        }}
      </ChakraToaster>
    </Portal>
  );
};
