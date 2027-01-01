(() => {
  "use strict";

  // Dashboard invitations use the project's Site URL as their fallback destination.
  // If the email link lands on the customer homepage, forward the auth fragment
  // unchanged to the owner page, which handles invite/password setup.
  const authHash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const isAuthCallback =
    authHash.has("access_token") ||
    authHash.has("error_code") ||
    authHash.get("type") === "invite" ||
    authHash.get("type") === "recovery";

  if (isAuthCallback) {
    window.location.replace("admin.html" + window.location.hash);
    return;
  }

  const config = window.EASY_PRINT_CONFIG || {};
  const form = document.getElementById("print-form");
  const serviceType = document.getElementById("service-type");
  const standardUpload = document.getElementById("upload-standard");
  const idUpload = document.getElementById("upload-id");
  const filesInput = document.getElementById("files");
  const frontInput = document.getElementById("id-front");
  const backInput = document.getElementById("id-back");
  const submitButton = document.getElementById("submit-button");
  const message = document.getElementById("form-message");
  const receipt = document.getElementById("receipt");
  const maxBytes = 10 * 1024 * 1024;
  const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

  const configured = Boolean(
    config.supabaseUrl &&
    config.anonKey &&
    config.createJobEndpoint
  );

  if (configured) {
    submitButton.disabled = false;
    message.textContent = "Backend configuration found. Upload validation will also run on the server.";
  }

  function updateServiceFields() {
    const isIdCard = serviceType.value === "id_card";
    standardUpload.classList.toggle("hidden", isIdCard);
    idUpload.classList.toggle("hidden", !isIdCard);
    filesInput.required = !isIdCard;
    frontInput.required = isIdCard;
  }

  function validateFile(file) {
    if (!allowedTypes.has(file.type)) {
      throw new Error(file.name + ": only PDF, JPG, and PNG are allowed.");
    }
    if (file.size < 1 || file.size > maxBytes) {
      throw new Error(file.name + ": file must be smaller than or equal to 10 MB.");
    }
  }

  serviceType.addEventListener("change", updateServiceFields);
  updateServiceFields();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    message.textContent = "";

    if (!configured) {
      message.textContent = "The secure upload service is not configured yet. Please contact the shop.";
      return;
    }

    try {
      const chosen = serviceType.value === "id_card"
        ? [frontInput.files[0], backInput.files[0]].filter(Boolean)
        : Array.from(filesInput.files || []);

      if (chosen.length === 0) {
        throw new Error("Please choose at least one file.");
      }
      if (chosen.length > 10) {
        throw new Error("A maximum of 10 files can be uploaded in one request.");
      }
      chosen.forEach(validateFile);

      const payload = new FormData(form);
      if (serviceType.value === "id_card") {
        payload.delete("files");
      }

      submitButton.disabled = true;
      submitButton.textContent = "Sending securely…";

      const response = await fetch(config.createJobEndpoint, {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          Authorization: "Bearer " + config.anonKey
        },
        body: payload
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "The request could not be submitted. Please try again.");
      }

      document.getElementById("receipt-token").textContent = result.jobToken || result.jobId || "Received";
      document.getElementById("receipt-status").textContent = (result.statusMessage || "Your request is waiting for shop approval.") + (Number.isFinite(Number(result.pageCount)) ? " Pages: " + result.pageCount + ". Copies: " + result.copies + ". Estimated total: NPR " + Number(result.totalPrice).toFixed(2) + "." : "");
      receipt.classList.remove("hidden");
      form.reset();
      updateServiceFields();
      message.textContent = "Your request was submitted.";
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : "Unexpected error. Please try again.";
    } finally {
      submitButton.disabled = !configured;
      submitButton.textContent = "Submit print request";
    }
  });
})();
