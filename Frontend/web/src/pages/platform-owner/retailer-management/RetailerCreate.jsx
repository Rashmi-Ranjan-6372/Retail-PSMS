import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, useToast, Button } from "@chakra-ui/react";
import { FaArrowLeft } from "react-icons/fa";

import PageHeader from "../../../components/common/layout/PageHeader";
import RetailerForm from "./components/RetailerForm";
import { createRetailer } from "../../../services/platform-owner/retailerAPI";

const RetailerCreate = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (formData) => {
    setSubmitting(true);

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

      navigate("/retailers");
    } catch (error) {
      const responseData = error?.response?.data;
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
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Create Retailer"
        subtitle="Register a new pharmacy retailer and assign an initial subscription."
        mb={4}
      >
        <Button
          leftIcon={<FaArrowLeft />}
          variant="outline"
          onClick={() => navigate("/retailers")}
        >
          Back to Retailers
        </Button>
      </PageHeader>

      <RetailerForm onSubmit={handleCreate} submitting={submitting} />
    </Box>
  );
};

export default RetailerCreate;
