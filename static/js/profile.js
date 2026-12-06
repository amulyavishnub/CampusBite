/**
 * Campus User Profile Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  const form = document.getElementById("profile-form");
  const pwForm = document.getElementById("password-form");
  const toggleEditBtn = document.getElementById("toggle-edit-profile");
  const cancelBtn = document.getElementById("cancel-edit-profile");
  const saveActions = document.getElementById("profile-save-actions");
  const logoutBtn = document.getElementById("profile-logout-btn");

  const editableInputs = [
    document.getElementById("prof-name"),
    document.getElementById("prof-email"),
    document.getElementById("prof-phone"),
    document.getElementById("prof-dept"),
    document.getElementById("prof-year")
  ];

  async function populateProfile() {
    const user = store.getCurrentUser();
    const orders = await store.fetchOrders();

    document.getElementById("prof-name").value = user.fullName || "";
    document.getElementById("prof-role").value = (user.role || "student").toUpperCase();
    document.getElementById("prof-email").value = user.email || "";
    document.getElementById("prof-phone").value = user.phone || "";
    document.getElementById("prof-dept").value = user.department || "Computer Science & Engg";
    document.getElementById("prof-year").value = user.year || "Not applicable";

    const yearField = document.getElementById("prof-year-field");
    if (yearField) {
      yearField.hidden = user.role !== "student";
    }

    document.getElementById("profile-avatar-initials").textContent = ui.getInitials(user.fullName);
    document.getElementById("profile-display-name").textContent = user.fullName;
    document.getElementById("profile-display-email").textContent = user.email || "—";
    document.getElementById("profile-display-dept").textContent = `${(user.role || "student").toUpperCase()} · ${user.department || "Campus"}`;
    document.getElementById("profile-stat-orders").textContent = String(orders.length);

    if (user.role === "student") {
      document.getElementById("profile-stat-year").textContent = user.year || "—";
      document.getElementById("profile-stat-year-label").textContent = "Year of Study";
    } else {
      document.getElementById("profile-stat-year").textContent = (user.role || "staff").toUpperCase();
      document.getElementById("profile-stat-year-label").textContent = "Account Role";
    }
  }

  function setEditMode(editing) {
    editableInputs.forEach((el) => {
      if (el) el.disabled = !editing;
    });
    if (saveActions) saveActions.hidden = !editing;
    if (toggleEditBtn) toggleEditBtn.hidden = editing;
  }

  if (toggleEditBtn) {
    toggleEditBtn.addEventListener("click", () => setEditMode(true));
  }
  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => {
      populateProfile();
      setEditMode(false);
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const user = store.getCurrentUser();
      const fullName = document.getElementById("prof-name").value.trim();
      const email = document.getElementById("prof-email").value.trim().toLowerCase();
      const phone = document.getElementById("prof-phone").value.trim();
      const department = document.getElementById("prof-dept").value;
      const year = user.role === "student" ? document.getElementById("prof-year").value : "Not applicable";

      let valid = true;
      if (fullName.length < 2) {
        document.getElementById("prof-name-error").textContent = "Enter your full name.";
        valid = false;
      } else document.getElementById("prof-name-error").textContent = "";

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        document.getElementById("prof-email-error").textContent = "Enter a valid Mail ID.";
        valid = false;
      } else document.getElementById("prof-email-error").textContent = "";

      if (!/^\d{10}$/.test(phone.replace(/[\s-]/g, ""))) {
        document.getElementById("prof-phone-error").textContent = "Enter a 10-digit phone number.";
        valid = false;
      } else document.getElementById("prof-phone-error").textContent = "";

      if (!valid) return;

      const res = await store.updateProfile({
        fullName,
        email,
        phone: phone.replace(/[\s-]/g, ""),
        department,
        year
      });

      if (!res.ok) {
        ui.showToast(res.message || "Could not update profile.", "error");
        return;
      }

      await populateProfile();
      ui.syncTopbarUser();
      setEditMode(false);
      ui.showToast("Profile updated successfully.", "success");
    });
  }

  if (pwForm) {
    pwForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const curEl = document.getElementById("cur-password");
      const newEl = document.getElementById("new-password");
      const curErr = document.getElementById("cur-password-error");
      const newErr = document.getElementById("new-password-error");

      curErr.textContent = "";
      newErr.textContent = "";

      if (!curEl.value) {
        curErr.textContent = "Enter your current password.";
        return;
      }
      if (newEl.value.length < 8) {
        newErr.textContent = "New password must be at least 8 characters.";
        return;
      }

      const res = await store.changePassword({
        currentPassword: curEl.value,
        newPassword: newEl.value
      });

      if (!res.ok) {
        curErr.textContent = res.message || "Could not update password.";
        return;
      }

      curEl.value = "";
      newEl.value = "";
      ui.showToast("Password changed successfully.", "success");
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      await store.logout();
      global.location.href = "/login";
    });
  }

  store.ready().then(async () => {
    await populateProfile();
    setEditMode(false);
  });
})(window);
