import { useToast } from "@chakra-ui/react";

import RetailerForm from "./components/RetailerForm";
import { createRetailer } from "../shared/retailerAPI";

const RetailerCreate = ({ modal, onClose, onCreated }) => {
  const toast = useToast();

  const handleCreate = async (formData) => {
    if (!modal.submit()) return;

    try {
      const response = await createRetailer(formData);

      toast({
        position: "top-right",
        title: "Retailer created successfully",
        description:
          response.data?.message || "Retailer registration has been completed.",
        status: "success",
        duration: 4000,
        isClosable: true,
      });

      modal.success();
      onCreated();
    } catch (error) {
      modal.failure();
      const responseData = error?.response?.data;
      if (error.response?.status === 400 && responseData?.errors) {
        return responseData.errors;
      }
      const emailErrors = responseData?.errors?.email ?? responseData?.email;
      const emailErrorText = Array.isArray(emailErrors)
        ? emailErrors.join(" ")
        : String(emailErrors || "");
      const isDuplicateEmail =
        /email/i.test(emailErrorText) &&
        /(already exists|already used|duplicate|already registered)/i.test(
          emailErrorText,
        );

      if (isDuplicateEmail) {
        toast({
          position: "top-right",
          title: "Email already registered",
          description:
            "This email is already associated with a retailer or user. Enter a different email address.",
          status: "error",
          duration: 6000,
          isClosable: true,
        });
        return;
      }

      const errorMessage =
        responseData?.message ||
        responseData?.detail ||
        responseData?.error ||
        (typeof responseData === "object"
          ? Object.entries(responseData || {})
              .map(
                ([field, messages]) =>
                  `${field}: ${
                    Array.isArray(messages) ? messages.join(", ") : messages
                  }`,
              )
              .join("\n")
          : null) ||
        "Unable to create retailer.";

      toast({
        position: "top-right",
        title: "Retailer creation failed",
        description: errorMessage,
        status: "error",
        duration: 6000,
        isClosable: true,
      });
    }
  };

  return (
    <RetailerForm onSubmit={handleCreate} submitting={modal.saving} onClose={onClose} />
  );
};

export default RetailerCreate;
