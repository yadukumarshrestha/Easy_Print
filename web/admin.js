(() => {
  "use strict";

  const config = window.EASY_PRINT_CONFIG || {};
  const message = document.getElementById("admin-message");
  const loginForm = document.getElementById("login-form");
  const passwordForm = document.getElementById("password-setup-form");
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const callbackError = hashParams.get("error_description");
  const hasInviteSession = hashParams.get("type") === "invite" && hashParams.has("access_token");
  const hasRecoverySession = hashParams.get("type") === "recovery" && hashParams.has("access_token");

  function showMessage(text, kind = "info") {
    message.textContent = text;
    message.style.background = kind === "error" ? "#fdecec" : "#fff6e6";
    message.style.color = kind === "error" ? "#8a2424" : "#76510d";
  }

  if (callbackError) {
    showMessage("Supabase sign-in link error: " + callbackError + ". The link may have expired. Request a fresh invitation after checking the redirect URL.", "error");
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  if (!config.supabaseUrl || !config.anonKey) {
    if (!callbackError) {
      showMessage("Owner sign-in is not ready yet. Add the Supabase publishable/anon key as the SUPABASE_ANON_KEY environment variable in Vercel for Production, then redeploy. No local server or config.js file is needed.");
    }
    return;
  }

  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    showMessage("The Supabase browser library could not load. Check your internet connection and reload this page.", "error");
    return;
  }

  const client = window.supabase.createClient(config.supabaseUrl, config.anonKey, {
    auth: {
      flowType: "implicit",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true
    }
  });

  function showLogin() {
    passwordForm.classList.add("hidden");
    loginForm.classList.remove("hidden");
  }

  function showPasswordSetup() {
    loginForm.classList.add("hidden");
    passwordForm.classList.remove("hidden");
    showMessage("Invitation verified. Create a strong owner password to finish setting up this account.");
  }

  async function verifyOwnerAccess(user) {
    const { data: profile, error } = await client
      .from("owner_profiles")
      .select("user_id, role, is_active")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !profile || profile.role !== "owner" || profile.is_active !== true) {
      await client.auth.signOut();
      showMessage("This account is not yet authorized as an active shop owner. Finish the owner_profiles SQL step in the setup guide, then sign in again.", "error");
      showLogin();
      return;
    }

    loginForm.classList.add("hidden");
    passwordForm.classList.add("hidden");
    showMessage("Owner authentication successful. The job queue and print controls will be enabled in the next dashboard phase.");
  }

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = document.getElementById("new-owner-password").value;
    const confirmPassword = document.getElementById("confirm-owner-password").value;

    if (password.length < 12) {
      showMessage("Use a password with at least 12 characters.", "error");
      return;
    }
    if (password !== confirmPassword) {
      showMessage("The two passwords do not match.", "error");
      return;
    }

    const button = passwordForm.querySelector("button");
    button.disabled = true;
    button.textContent = "Setting password…";
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;

      await client.auth.signOut();
      passwordForm.reset();
      showLogin();
      showMessage("Owner password saved successfully. Next, add this Auth user's UUID to owner_profiles using the SQL setup step, then sign in.");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Password could not be saved. Request a new invitation if the link expired.", "error");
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
      showMessage(error instanceof Error ? error.message : "Sign-in failed. Check your email and password.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "Sign in";
    }
  });

  async function initialize() {
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;

      if (data.session && (hasInviteSession || hasRecoverySession)) {
        showPasswordSetup();
        return;
      }

      if (data.session) {
        await verifyOwnerAccess(data.session.user);
        return;
      }

      showLogin();
      if (!callbackError) {
        showMessage("Sign in with the email and password created for the shop owner account.");
      }
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Could not initialize owner sign-in.", "error");
    }
  }

  initialize();
})();
