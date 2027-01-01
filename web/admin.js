(() => {
  "use strict";

  const config = window.EASY_PRINT_CONFIG || {};
  const message = document.getElementById("admin-message");
  const loginForm = document.getElementById("login-form");
  const passwordForm = document.getElementById("password-setup-form");
  const dashboard = document.getElementById("owner-dashboard");
  const jobsMessage = document.getElementById("jobs-message");
  const jobsList = document.getElementById("jobs-list");
  const filter = document.getElementById("job-filter");
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const callbackError = hashParams.get("error_description");
  const hasInviteSession = hashParams.get("type") === "invite" && hashParams.has("access_token");
  const hasRecoverySession = hashParams.get("type") === "recovery" && hashParams.has("access_token");
  const BUCKET = "easy-print-private";
  let client = null;
  let refreshTimer = null;
  let channel = null;
  let currentJobs = [];

  function showMessage(text, kind = "info") {
    message.textContent = text;
    message.style.background = kind === "error" ? "#fdecec" : "#fff6e6";
    message.style.color = kind === "error" ? "#8a2424" : "#76510d";
  }

  function showJobsMessage(text, kind = "info") {
    jobsMessage.textContent = text;
    jobsMessage.classList.toggle("error-message", kind === "error");
    jobsMessage.classList.remove("hidden");
  }

  if (callbackError) {
    showMessage("Supabase sign-in link error: " + callbackError + ". Request a fresh invitation after checking the redirect URL.", "error");
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  if (!config.supabaseUrl || !config.anonKey) {
    if (!callbackError) showMessage("Owner sign-in is not ready. Check the SUPABASE_ANON_KEY environment variable in Vercel and redeploy.");
    return;
  }
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    showMessage("The Supabase browser library could not load. Check your connection and reload.", "error");
    return;
  }

  client = window.supabase.createClient(config.supabaseUrl, config.anonKey, {
    auth: { flowType: "implicit", autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });

  function showLogin() {
    dashboard.classList.add("hidden");
    passwordForm.classList.add("hidden");
    loginForm.classList.remove("hidden");
  }

  function showPasswordSetup() {
    loginForm.classList.add("hidden");
    passwordForm.classList.remove("hidden");
    showMessage("Invitation verified. Create a strong owner password to finish setting up this account.");
  }

  function stopDashboardUpdates() {
    if (refreshTimer) window.clearInterval(refreshTimer);
    refreshTimer = null;
    if (channel) client.removeChannel(channel);
    channel = null;
  }

  async function verifyOwnerAccess(user) {
    const { data: profile, error } = await client.from("owner_profiles")
      .select("user_id, role, is_active").eq("user_id", user.id).maybeSingle();

    if (error || !profile || profile.role !== "owner" || profile.is_active !== true) {
      await client.auth.signOut();
      showMessage("This account is not authorized as an active shop owner.", "error");
      showLogin();
      return;
    }

    loginForm.classList.add("hidden");
    passwordForm.classList.add("hidden");
    dashboard.classList.remove("hidden");
    showMessage("Secure owner session active.");
    await loadJobs();
    subscribeToJobs();
  }

  function addText(parent, tag, text, className) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    parent.appendChild(el);
    return el;
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
  }

  function money(value) {
    const amount = Number(value);
    return Number.isFinite(amount) ? "Rs. " + amount.toFixed(2) : "Price unavailable";
  }

  async function makePreview(file) {
    const { data, error } = await client.storage.from(BUCKET).createSignedUrl(file.storage_path, 90);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }

  async function renderJob(job) {
    const card = document.createElement("article");
    card.className = "job-card";
    const top = document.createElement("div");
    top.className = "job-card-top";
    const title = document.createElement("div");
    addText(title, "h3", "Job " + job.id.slice(0, 8).toUpperCase());
    addText(title, "p", formatDate(job.created_at), "job-date");
    top.appendChild(title);
    addText(top, "span", job.status.replaceAll("_", " "), "status-pill status-" + job.status);
    card.appendChild(top);

    const details = document.createElement("div");
    details.className = "job-details";
    const rows = [
      ["Service", job.service_type.replaceAll("_", " ")],
      ["Mode", job.color_mode.toUpperCase()],
      ["Sides", job.duplex_mode === "manual_duplex" ? "Manual duplex" : "Single-sided"],
      ["Paper", job.paper_size],
      ["Pages", String(job.page_count)],
      ["Copies", String(job.copies)],
      ["Total", money(job.total_price)]
    ];
    rows.forEach(([label, value]) => {
      const item = document.createElement("div");
      addText(item, "span", label, "detail-label");
      addText(item, "strong", value);
      details.appendChild(item);
    });
    card.appendChild(details);

    const fileHeading = addText(card, "h4", "Uploaded files");
    fileHeading.className = "files-heading";
    const files = document.createElement("div");
    files.className = "job-files";
    const jobFiles = Array.isArray(job.job_files) ? job.job_files : [];
    if (!jobFiles.length) addText(files, "p", "No file records attached.");
    for (const file of jobFiles) {
      const item = document.createElement("div");
      item.className = "job-file";
      const linkUrl = await makePreview(file);
      if (linkUrl) {
        const link = document.createElement("a");
        link.href = linkUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = file.original_name + " · Open secure preview";
        item.appendChild(link);
        if (file.mime_type.startsWith("image/")) {
          const image = document.createElement("img");
          image.src = linkUrl;
          image.alt = "Customer uploaded print file preview";
          image.loading = "lazy";
          item.appendChild(image);
        } else if (file.mime_type === "application/pdf") {
          const frame = document.createElement("iframe");
          frame.src = linkUrl + "#toolbar=0&navpanes=0";
          frame.title = "PDF preview";
          frame.loading = "lazy";
          item.appendChild(frame);
        }
      } else {
        addText(item, "p", file.original_name + " · Preview unavailable", "field-hint");
      }
      files.appendChild(item);
    }
    card.appendChild(files);

    const actions = document.createElement("div");
    actions.className = "job-actions";
    if (job.status === "pending") {
      actions.appendChild(actionButton("Approve", () => changeStatus(job.id, "approved"), "primary-action"));
      actions.appendChild(actionButton("Reject", () => changeStatus(job.id, "rejected"), "danger-action"));
    }
    if (job.status === "failed") {
      actions.appendChild(actionButton("Approve retry", () => changeStatus(job.id, "approved"), "primary-action"));
    }
    if (job.status === "printing") {
      actions.appendChild(actionButton("Printed OK", () => changeStatus(job.id, "completed"), "primary-action"));
    }
    if (job.status === "approved" || job.status === "queued") {
      addText(actions, "p", "Awaiting the paired Windows Print Agent.", "field-hint");
    }
    if (job.status === "completed" || job.status === "rejected") {
      addText(actions, "p", "No further owner action available in this phase.", "field-hint");
    }
    if (actions.childNodes.length) card.appendChild(actions);
    return card;
  }

  function actionButton(label, callback, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", callback);
    return button;
  }

  async function changeStatus(jobId, nextStatus) {
    const confirmed = window.confirm("Change this job status to " + nextStatus + "?");
    if (!confirmed) return;
    showJobsMessage("Saving job status…");
    const { error } = await client.from("print_jobs").update({ status: nextStatus }).eq("id", jobId);
    if (error) {
      showJobsMessage("Could not update job: " + error.message, "error");
      return;
    }
    await loadJobs();
  }

  async function loadJobs() {
    showJobsMessage("Loading print jobs…");
    const { data, error } = await client.from("print_jobs")
      .select("id, service_type, color_mode, duplex_mode, paper_size, copies, page_count, rate_per_side, total_price, status, created_at, job_files(id, storage_path, original_name, mime_type, size_bytes, page_count)")
      .order("created_at", { ascending: false }).limit(100);

    if (error) {
      jobsList.replaceChildren();
      showJobsMessage("Could not load jobs: " + error.message, "error");
      return;
    }

    currentJobs = data || [];
    document.getElementById("pending-count").textContent = String(currentJobs.filter(j => j.status === "pending").length);
    document.getElementById("active-count").textContent = String(currentJobs.filter(j => ["approved", "queued", "printing", "failed"].includes(j.status)).length);
    document.getElementById("completed-count").textContent = String(currentJobs.filter(j => j.status === "completed").length);

    const selected = filter.value;
    const visible = currentJobs.filter(job => selected === "all" || job.status === selected);
    jobsList.replaceChildren();
    if (!visible.length) {
      showJobsMessage(selected === "all" ? "No print jobs yet. New requests will appear here." : "No jobs in this filter.");
      return;
    }
    jobsMessage.classList.add("hidden");
    for (const job of visible) jobsList.appendChild(await renderJob(job));
  }

  function subscribeToJobs() {
    channel = client.channel("owner-print-job-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "print_jobs" }, () => loadJobs())
      .subscribe();
    // Polling is a fallback if Realtime is not enabled for this table.
    refreshTimer = window.setInterval(loadJobs, 20000);
  }

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = document.getElementById("new-owner-password").value;
    const confirmPassword = document.getElementById("confirm-owner-password").value;
    if (password.length < 12) return showMessage("Use a password with at least 12 characters.", "error");
    if (password !== confirmPassword) return showMessage("The two passwords do not match.", "error");
    const button = passwordForm.querySelector("button");
    button.disabled = true;
    button.textContent = "Setting password…";
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      await client.auth.signOut();
      passwordForm.reset();
      showLogin();
      showMessage("Password saved. Sign in with your owner account.");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Password could not be saved.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "Set owner password";
    }
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("owner-email").value.trim();
    const password = document.getElementById("owner-password").value;
    const button = loginForm.querySelector("button");
    button.disabled = true;
    button.textContent = "Signing in…";
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await verifyOwnerAccess(data.user);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Sign-in failed. Check your credentials.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "Sign in";
    }
  });

  document.getElementById("refresh-jobs").addEventListener("click", loadJobs);
  filter.addEventListener("change", loadJobs);
  document.getElementById("owner-sign-out").addEventListener("click", async () => {
    stopDashboardUpdates();
    await client.auth.signOut();
    showLogin();
    showMessage("You have signed out.");
  });

  async function initialize() {
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (data.session && (hasInviteSession || hasRecoverySession)) return showPasswordSetup();
      if (data.session) return await verifyOwnerAccess(data.session.user);
      showLogin();
      if (!callbackError) showMessage("Sign in with the email and password created for the shop owner account.");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Could not initialize owner sign-in.", "error");
    }
  }
  initialize();
})();