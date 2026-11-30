/**
 * Student Profile Page Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  const form = document.getElementById("profile-form");
  const toggleEditBtn = document.getElementById("toggle-edit-profile");
  const cancelBtn = document.getElementById("cancel-edit-profile");
  const saveActions = document.getElementById("profile-save-actions");
  const logoutBtn = document.getElementById("profile-logout-btn");

  const inputs = [
    document.getElementById("prof-name"),
    document.getElementById("prof-usn"),
    document.getElementById("prof-email"),
    document.getElementById("prof-phone"),
    document.getElementById("prof-dept"),
    document.getElementById("prof-year")
  ];

  function populateProfile() {
    const user = store.getCurrentUser();
    const orders = store.getStudentOrders(user.studentId);

    document.getElementById("prof-name").value = user.fullName || "";
    document.getElementById("prof-usn").value = user.studentId || "";
    document.getElementById("prof-email").value = user.email || "";
    document.getElementById("prof-phone").value = user.phone || "";
    document.getElementById("prof-dept").value = user.department || "Computer Science & Engg";
    document.getElementById("prof-year").value = user.year || "3rd Year";

    document.getElementById("profile-avatar-initials").textContent = ui.getInitials(user.fullName);
    document.getElementById("profile-display-name").textContent = user.fullName;
    document.getElementById("profile-display-id").textContent = user.studentId;
    document.getElementById("profile-display-dept").textContent = user.department;
    document.getElementById("profile-stat-orders").textContent = String(orders.length);
    document.getElementById("profile-stat-year").textContent = user.year;
  }

  function setEditMode(editing) {
    inputs.forEach((el) => {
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
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const fullName = document.getElementById("prof-name").value.trim();
      const studentId = document.getElementById("prof-usn").value.trim().toUpperCase();
      const email = document.getElementById("prof-email").value.trim();
      const phone = document.getElementById("prof-phone").value.trim();
      const department = document.getElementById("prof-dept").value;
      const year = document.getElementById("prof-year").value;

      let valid = true;
      if (fullName.length < 2) {
        document.getElementById("prof-name-error").textContent = "Enter your full name.";
        valid = false;
      } else document.getElementById("prof-name-error").textContent = "";

      if (studentId.length < 4) {
        document.getElementById("prof-usn-error").textContent = "Enter a valid Student ID.";
        valid = false;
      } else document.getElementById("prof-usn-error").textContent = "";

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        document.getElementById("prof-email-error").textContent = "Enter a valid email address.";
        valid = false;
      } else document.getElementById("prof-email-error").textContent = "";

      if (!/^\d{10}$/.test(phone.replace(/[\s-]/g, ""))) {
        document.getElementById("prof-phone-error").textContent = "Enter a 10-digit phone number.";
        valid = false;
      } else document.getElementById("prof-phone-error").textContent = "";

      if (!valid) return;

      store.updateCurrentUser({
        fullName,
        studentId,
        email,
        phone: phone.replace(/[\s-]/g, ""),
        department,
        year
      });

      populateProfile();
      ui.syncTopbarUser();
      setEditMode(false);
      ui.showToast("Profile updated successfully.", "success");
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      store.logout();
      window.location.href = "/login";
    });
  }

  populateProfile();
  setEditMode(false);
})(window);
