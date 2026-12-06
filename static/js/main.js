/**
 * CampusBite Shared UI Controller
 * Handles toasts, modals, sidebar drawer, cart drawer, auth forms, and formatting.
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;

  function formatINR(amount) {
    return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
  }

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getInitials(name) {
    const parts = String(name || "CB").trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getStatusBadgeClass(status) {
    switch (status) {
      case "Order placed":
        return "badge-neutral";
      case "Order accepted":
        return "badge-info";
      case "Preparing":
        return "badge-warning";
      case "Ready for pickup":
        return "badge-accent";
      case "Collected":
        return "badge-success";
      default:
        return "badge-neutral";
    }
  }

  function getPaymentBadgeClass(paymentStatus) {
    switch (paymentStatus) {
      case "Paid":
        return "badge-success";
      case "Verification Pending":
        return "badge-info";
      case "Awaiting UPI":
        return "badge-warning";
      case "Failed":
        return "badge-danger";
      default:
        return "badge-neutral";
    }
  }

  function formatFriendlyDate(isoOrYmd) {
    if (!isoOrYmd) return "";
    const today = store.getTodayISO();
    if (isoOrYmd === today) return "Today";
    const d = new Date(isoOrYmd);
    if (Number.isNaN(d.getTime())) return isoOrYmd;
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(d);
  }

  function handleImgError(imgEl, label) {
    const parent = imgEl.parentElement;
    if (!parent) return;
    imgEl.remove();
    parent.classList.add("is-fallback");
    const badge = document.createElement("span");
    badge.className = "food-fallback-label";
    badge.textContent = label || "Fresh Canteen Item";
    parent.appendChild(badge);
  }

  // ----------------------------
  // Toast Notifications
  // ----------------------------
  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${escapeHTML(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(6px)";
      toast.style.transition = "opacity 0.2s, transform 0.2s";
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  // ----------------------------
  // Modal Dialog System
  // ----------------------------
  const modalBackdrop = document.getElementById("app-modal-backdrop");
  const modalTitle = document.getElementById("app-modal-title");
  const modalBody = document.getElementById("app-modal-body");
  const modalFooter = document.getElementById("app-modal-footer");
  const modalCloseBtn = document.getElementById("app-modal-close");

  function openModal({ title, bodyHTML, footerHTML = "" }) {
    if (!modalBackdrop) return;
    modalTitle.textContent = title || "Notice";
    modalBody.innerHTML = bodyHTML || "";
    modalFooter.innerHTML =
      footerHTML || '<button class="btn btn-primary btn-sm" type="button" data-modal-dismiss>Close</button>';
    modalBackdrop.hidden = false;
    modalBackdrop.querySelectorAll("[data-modal-dismiss]").forEach((btn) => {
      btn.addEventListener("click", closeModal);
    });
  }

  function closeModal() {
    if (modalBackdrop) modalBackdrop.hidden = true;
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop) closeModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
      closeCartDrawer();
      closeMobileSidebar();
    }
  });

  // ----------------------------
  // Mobile Sidebar Drawer
  // ----------------------------
  const menuToggle = document.getElementById("menu-toggle");
  const sidebar = document.getElementById("sidebar");
  const sidebarOverlay = document.getElementById("sidebar-overlay");
  const sidebarClose = document.getElementById("sidebar-close");

  function openMobileSidebar() {
    if (!sidebar) return;
    sidebar.classList.add("open");
    if (sidebarOverlay) sidebarOverlay.classList.add("open");
  }

  function closeMobileSidebar() {
    if (!sidebar) return;
    sidebar.classList.remove("open");
    if (sidebarOverlay) sidebarOverlay.classList.remove("open");
  }

  if (menuToggle) menuToggle.addEventListener("click", openMobileSidebar);
  if (sidebarClose) sidebarClose.addEventListener("click", closeMobileSidebar);
  if (sidebarOverlay) sidebarOverlay.addEventListener("click", closeMobileSidebar);

  // ----------------------------
  // Password Visibility Toggles
  // ----------------------------
  document.querySelectorAll("[data-toggle-password]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.togglePassword);
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });

  // ----------------------------
  // Topbar User Hydration & Logout
  // ----------------------------
  function syncTopbarUser() {
    const user = store.getCurrentUser();
    const nameEl = document.getElementById("topbar-user-name");
    const idEl = document.getElementById("topbar-user-id");
    const initEl = document.getElementById("topbar-user-initials");
    const adminNavLink = document.getElementById("nav-admin-link");

    if (nameEl) nameEl.textContent = user.fullName || "Campus Member";
    if (idEl) {
      const roleLabel = user.role ? user.role.toUpperCase() : "MEMBER";
      idEl.textContent = user.email ? `${roleLabel} · ${user.email}` : roleLabel;
    }
    if (initEl) initEl.textContent = getInitials(user.fullName);
    if (adminNavLink) {
      adminNavLink.hidden = user.role !== "admin";
    }
  }

  async function syncAdminPendingBadge() {
    const badge = document.getElementById("admin-pending-badge");
    if (!badge) return;
    const orders = await store.fetchOrders();
    const pending = orders.filter((o) => o.status !== "Collected").length;
    badge.textContent = String(pending);
    badge.hidden = pending === 0;
  }

  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      openModal({
        title: "Sign out of CampusBite?",
        bodyHTML: "<p>You will return to the CampusBite sign-in screen. Your cart and order history remain safely stored in your account.</p>",
        footerHTML: `
          <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
          <button class="btn btn-primary btn-sm" type="button" id="confirm-logout-action">Sign out</button>
        `
      });
      const confirmBtn = document.getElementById("confirm-logout-action");
      if (confirmBtn) {
        confirmBtn.addEventListener("click", async () => {
          await store.logout();
          global.location.href = "/login";
        });
      }
    });
  }

  const supportBtn = document.getElementById("open-support-modal");
  if (supportBtn) {
    supportBtn.addEventListener("click", () => {
      openModal({
        title: "Canteen Pickup & Support",
        bodyHTML: `
          <p><strong>Canteen Hours:</strong> Mon–Sat · 8:00 AM to 6:00 PM</p>
          <p><strong>Pre-Booking Counter:</strong> Counter 1 (Express QR Pickup Lane)</p>
          <p><strong>Allergen &amp; Meal Help:</strong> Add a kitchen instruction during checkout or inform Counter 1 staff before collecting.</p>
          <p style="margin-bottom:0;color:var(--muted);">Present your Order ID or scannable QR Pickup Pass once your order reaches <strong>Ready for pickup</strong>.</p>
        `
      });
    });
  }

  const notifBtn = document.getElementById("open-notifications-btn");
  if (notifBtn) {
    notifBtn.addEventListener("click", async () => {
      const orders = (await store.fetchOrders()).slice(0, 4);
      const listHTML = orders.length
        ? orders
            .map(
              (o) => `
          <div style="padding:10px 0;border-bottom:1px solid var(--line-soft);display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <strong style="font-size:13px;">${escapeHTML(o.id)}</strong>
              <div style="font-size:12px;color:var(--muted);">${escapeHTML(o.pickupSlot)} · ${escapeHTML(o.items.map((i) => i.name).join(", "))}</div>
            </div>
            <span class="badge ${getStatusBadgeClass(o.status)}">${escapeHTML(o.status)}</span>
          </div>`
            )
            .join("")
        : "<p>No recent order alerts yet. Pre-book a meal from the menu to get live status updates.</p>";

      openModal({
        title: "Order Notifications",
        bodyHTML: listHTML,
        footerHTML: `
          <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Close</button>
          <a class="btn btn-primary btn-sm" href="/track-order">Track active order</a>
        `
      });
    });
  }

  // ----------------------------
  // Global Cart Drawer
  // ----------------------------
  const cartDrawer = document.getElementById("cart-drawer");
  const cartBackdrop = document.getElementById("cart-backdrop");
  const openCartBtn = document.getElementById("open-cart-drawer");
  const closeCartBtn = document.getElementById("close-cart-drawer");

  function openCartDrawer() {
    if (!cartDrawer) return;
    renderCartDrawer();
    cartDrawer.hidden = false;
    if (cartBackdrop) cartBackdrop.hidden = false;
  }

  function closeCartDrawer() {
    if (cartDrawer) cartDrawer.hidden = true;
    if (cartBackdrop) cartBackdrop.hidden = true;
  }

  if (openCartBtn) openCartBtn.addEventListener("click", openCartDrawer);
  if (closeCartBtn) closeCartBtn.addEventListener("click", closeCartDrawer);
  if (cartBackdrop) cartBackdrop.addEventListener("click", closeCartDrawer);

  function updateCartBadges() {
    const { count } = store.getCartTotals();
    const topBadge = document.getElementById("topbar-cart-count");
    const sideBadge = document.getElementById("sidebar-cart-count");
    if (topBadge) topBadge.textContent = String(count);
    if (sideBadge) {
      sideBadge.textContent = String(count);
      sideBadge.hidden = count === 0;
    }
  }

  function renderCartDrawer() {
    const body = document.getElementById("cart-drawer-items");
    const footer = document.getElementById("cart-drawer-footer");
    if (!body || !footer) return;

    const cart = store.getCart();
    const { subtotal, total } = store.getCartTotals();

    if (!cart.length) {
      body.innerHTML = `
        <div class="empty-state" style="margin-top:24px;">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
          </div>
          <h3>Your tray is empty</h3>
          <p>Add fresh dishes from the canteen menu to pre-book a pickup slot.</p>
          <a class="btn btn-primary btn-sm" href="/menu">Browse Menu</a>
        </div>
      `;
      footer.innerHTML = "";
      return;
    }

    body.innerHTML = cart
      .map(
        (item) => `
      <div class="drawer-item" data-cart-id="${escapeHTML(item.id)}">
        <img class="drawer-item-img" src="${escapeHTML(item.image)}" alt="${escapeHTML(item.name)}" onerror="window.CampusBiteUI.handleImgError(this, '${escapeHTML(item.name)}')">
        <div class="drawer-item-info">
          <strong>${escapeHTML(item.name)}</strong>
          <small>${formatINR(item.price)} × ${item.qty} = <b>${formatINR(item.price * item.qty)}</b></small>
        </div>
        <div class="qty-stepper">
          <button type="button" data-drawer-dec="${escapeHTML(item.id)}" aria-label="Decrease quantity">−</button>
          <span>${item.qty}</span>
          <button type="button" data-drawer-inc="${escapeHTML(item.id)}" aria-label="Increase quantity">+</button>
        </div>
      </div>`
      )
      .join("");

    body.querySelectorAll("[data-drawer-dec]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.drawerDec, -1);
      });
    });
    body.querySelectorAll("[data-drawer-inc]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.drawerInc, 1);
      });
    });

    footer.innerHTML = `
      <div class="summary-row"><span>Subtotal</span><strong>${formatINR(subtotal)}</strong></div>
      <div class="summary-row"><span>Campus booking fee</span><strong>₹0</strong></div>
      <div class="summary-total" style="margin-bottom:14px;"><span>Total</span><span>${formatINR(total)}</span></div>
      <div style="display:grid;grid-template-columns:1fr 1.2fr;gap:10px;">
        <a class="btn btn-secondary btn-sm" href="/cart">Full Cart</a>
        <a class="btn btn-primary btn-sm" href="/checkout">Pre-Book Now →</a>
      </div>
    `;
  }

  global.addEventListener("campusbite:cart-updated", () => {
    updateCartBadges();
    if (cartDrawer && !cartDrawer.hidden) {
      renderCartDrawer();
    }
  });

  global.addEventListener("campusbite:orders-updated", syncAdminPendingBadge);

  // ----------------------------
  // Login & Registration Validation
  // ----------------------------
  function setFieldError(inputId, message) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(`${inputId}-error`);
    const wrap = input ? input.closest(".input-wrap") : null;
    if (wrap) wrap.classList.toggle("is-invalid", Boolean(message));
    if (err) err.textContent = message || "";
  }

  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    const roleInput = document.getElementById("login-role");
    const roleTabs = document.querySelectorAll("[data-login-role]");
    const emailInput = document.getElementById("login-email");
    const passInput = document.getElementById("login-password");
    const rememberInput = document.getElementById("remember-me");
    const alertBox = document.getElementById("login-alert");
    const submitBtn = document.getElementById("login-submit-btn");

    const rolePlaceholders = {
      student: "student@campusbite.edu",
      staff: "staff@campusbite.edu",
      admin: "admin@campusbite.edu"
    };

    const roleLabels = {
      student: "Student",
      staff: "Staff",
      admin: "Admin"
    };

    const portalMeta = {
      student: {
        title: "Student Portal",
        desc: "Demo: student@campusbite.edu · Student@123",
        email: "student@campusbite.edu",
        pass: "Student@123"
      },
      staff: {
        title: "Staff Portal",
        desc: "Demo: staff@campusbite.edu · Staff@123",
        email: "staff@campusbite.edu",
        pass: "Staff@123"
      },
      admin: {
        title: "Admin Portal · Canteen Manager",
        desc: "Default: admin@campusbite.edu · Admin@123",
        email: "admin@campusbite.edu",
        pass: "Admin@123"
      }
    };

    const helperTitle = document.getElementById("portal-helper-title");
    const helperDesc = document.getElementById("portal-helper-desc");
    const fillDemoBtn = document.getElementById("fill-demo-credentials-btn");

    function syncRoleUI(selected) {
      roleInput.value = selected;
      roleTabs.forEach((t) => {
        const isActive = t.dataset.loginRole === selected;
        t.classList.toggle("active", isActive);
        t.setAttribute("aria-selected", isActive ? "true" : "false");
      });
      if (emailInput) emailInput.placeholder = rolePlaceholders[selected] || "yourname@college.edu";
      if (submitBtn) submitBtn.textContent = `Sign in as ${roleLabels[selected] || "User"} →`;
      const meta = portalMeta[selected] || portalMeta.student;
      if (helperTitle) helperTitle.textContent = meta.title;
      if (helperDesc) helperDesc.textContent = meta.desc;

      const rememberedForRole = localStorage.getItem(`campusbite_remember_email_${selected}`);
      if (emailInput) {
        if (rememberedForRole) {
          emailInput.value = rememberedForRole;
          if (rememberInput) rememberInput.checked = true;
        } else {
          emailInput.value = "";
          if (rememberInput) rememberInput.checked = false;
        }
      }
      if (passInput) passInput.value = "";
      setFieldError("login-email", "");
      setFieldError("login-password", "");
      if (alertBox) alertBox.hidden = true;
    }

    roleTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        syncRoleUI(tab.dataset.loginRole);
      });
    });

    if (fillDemoBtn) {
      fillDemoBtn.addEventListener("click", () => {
        const selected = roleInput ? roleInput.value : "student";
        const meta = portalMeta[selected] || portalMeta.student;
        if (emailInput) emailInput.value = meta.email;
        if (passInput) passInput.value = meta.pass;
        setFieldError("login-email", "");
        setFieldError("login-password", "");
        if (alertBox) alertBox.hidden = true;
      });
    }

    syncRoleUI((roleInput && roleInput.value) || "student");

    const forgotLink = document.getElementById("forgot-password-link");
    if (forgotLink) {
      forgotLink.addEventListener("click", (e) => {
        e.preventDefault();
        openModal({
          title: "Reset Account Password",
          bodyHTML: `
            <p style="margin-top:0;color:var(--muted);font-size:13px;">Verify your registered Mail ID and 10-digit mobile number to set a new password.</p>
            <div class="form-alert" id="reset-pw-alert" hidden></div>
            <form id="reset-pw-form" class="auth-form" novalidate>
              <div class="form-field">
                <label for="reset-email">Registered Mail ID</label>
                <div class="input-wrap"><input id="reset-email" type="email" placeholder="yourname@college.edu" required></div>
              </div>
              <div class="form-field">
                <label for="reset-phone">Registered Phone Number</label>
                <div class="input-wrap"><input id="reset-phone" type="tel" placeholder="10-digit mobile" required></div>
              </div>
              <div class="form-field">
                <label for="reset-new-password">New Password</label>
                <div class="input-wrap"><input id="reset-new-password" type="password" placeholder="Min 8 characters" minlength="8" required></div>
              </div>
            </form>
          `,
          footerHTML: `
            <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
            <button class="btn btn-primary btn-sm" type="button" id="confirm-reset-pw-btn">Reset Password</button>
          `
        });

        const resetBtn = document.getElementById("confirm-reset-pw-btn");
        if (resetBtn) {
          resetBtn.addEventListener("click", async () => {
            const rAlert = document.getElementById("reset-pw-alert");
            const email = document.getElementById("reset-email").value.trim().toLowerCase();
            const phone = document.getElementById("reset-phone").value.trim();
            const newPassword = document.getElementById("reset-new-password").value;

            const res = await store.resetPassword({ email, phone, newPassword });
            if (!res.ok) {
              if (rAlert) {
                rAlert.className = "form-alert error";
                rAlert.textContent = res.message || "Could not reset password.";
                rAlert.hidden = false;
              }
              return;
            }
            closeModal();
            showToast(res.message || "Password updated successfully.", "success");
          });
        }
      });
    }

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      let valid = true;
      if (alertBox) alertBox.hidden = true;

      const emailVal = emailInput.value.trim().toLowerCase();
      const passVal = passInput.value;
      const roleVal = roleInput ? roleInput.value : "student";

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
        setFieldError("login-email", "Enter a valid registered Mail ID.");
        valid = false;
      } else {
        setFieldError("login-email", "");
      }

      if (!passVal || passVal.length < 6) {
        setFieldError("login-password", "Password must be at least 6 characters.");
        valid = false;
      } else {
        setFieldError("login-password", "");
      }

      if (!valid) return;

      const res = await store.login({
        email: emailVal,
        password: passVal,
        role: roleVal,
        remember: Boolean(rememberInput && rememberInput.checked)
      });

      if (!res.ok) {
        if (alertBox) {
          alertBox.className = "form-alert error";
          alertBox.innerHTML = escapeHTML(res.message || "Invalid credentials.");
          if (res.suggestedRole && roleLabels[res.suggestedRole]) {
            const switchBtn = document.createElement("button");
            switchBtn.type = "button";
            switchBtn.className = "text-btn";
            switchBtn.style.marginLeft = "8px";
            switchBtn.textContent = `Switch to ${roleLabels[res.suggestedRole]} tab →`;
            switchBtn.addEventListener("click", () => {
              const keepEmail = emailVal;
              syncRoleUI(res.suggestedRole);
              if (emailInput) emailInput.value = keepEmail;
              if (passInput) passInput.value = passVal;
            });
            alertBox.appendChild(switchBtn);
          }
          alertBox.hidden = false;
        }
        return;
      }

      if (rememberInput && rememberInput.checked) {
        localStorage.setItem(`campusbite_remember_email_${roleVal}`, emailVal);
      } else {
        localStorage.removeItem(`campusbite_remember_email_${roleVal}`);
      }

      showToast(`Welcome back, ${res.user.fullName}!`, "success");
      setTimeout(() => {
        global.location.href = res.redirect || "/dashboard";
      }, 350);
    });
  }

  const registerForm = document.getElementById("register-form");
  if (registerForm) {
    const roleInput = document.getElementById("reg-role");
    const emailInput = document.getElementById("reg-email");
    const deptInput = document.getElementById("reg-dept");
    const yearInput = document.getElementById("reg-year");
    const yearField = document.getElementById("reg-year-field");

    function updateRegistrationFields() {
      const role = roleInput.value;
      if (role === "student") {
        emailInput.placeholder = "student@college.edu";
        if (yearField) yearField.hidden = false;
        yearInput.required = true;
      } else {
        emailInput.placeholder = "staff@college.edu";
        if (yearField) yearField.hidden = true;
        yearInput.required = false;
        if (!deptInput.value) deptInput.value = "Administration & Staff";
      }
    }
    roleInput.addEventListener("change", updateRegistrationFields);
    updateRegistrationFields();

    const termsModalLink = document.getElementById("open-terms-modal");
    if (termsModalLink) {
      termsModalLink.addEventListener("click", (e) => {
        e.preventDefault();
        openModal({
          title: "CampusBite User Terms",
          bodyHTML: `
            <p>1. Pre-booked orders must be collected within your chosen 15-minute pickup window at Express Counter 1.</p>
            <p>2. Please present your verified Order ID or QR Pickup Pass when collecting your meal.</p>
            <p style="margin-bottom:0;">3. Your Mail ID, phone number, and order records are securely stored in the CampusBite SQLite database for order fulfillment.</p>
          `
        });
      });
    }

    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById("register-alert");
      if (alertBox) alertBox.hidden = true;

      const role = roleInput.value;
      const fullName = document.getElementById("reg-name").value.trim();
      const email = emailInput.value.trim().toLowerCase();
      const phone = document.getElementById("reg-phone").value.trim();
      const department = deptInput.value;
      const year = role === "student" ? yearInput.value : "Not applicable";
      const password = document.getElementById("reg-password").value;
      const confirmPass = document.getElementById("reg-confirm-password").value;
      const termsChecked = document.getElementById("reg-terms").checked;
      let valid = true;

      if (fullName.length < 2) {
        setFieldError("reg-name", "Please enter your full name.");
        valid = false;
      } else {
        setFieldError("reg-name", "");
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFieldError("reg-email", "Enter a valid Mail ID.");
        valid = false;
      } else {
        setFieldError("reg-email", "");
      }

      if (!/^\d{10}$/.test(phone.replace(/[\s-]/g, ""))) {
        setFieldError("reg-phone", "Enter a 10-digit mobile number.");
        valid = false;
      } else {
        setFieldError("reg-phone", "");
      }

      if (!store.DEFAULT_DEPARTMENTS.includes(department)) {
        setFieldError("reg-dept", "Select a valid department.");
        valid = false;
      } else {
        setFieldError("reg-dept", "");
      }

      if (role === "student" && !year) {
        setFieldError("reg-year", "Select your year of study.");
        valid = false;
      } else {
        setFieldError("reg-year", "");
      }

      if (password.length < 8) {
        setFieldError("reg-password", "Password must be at least 8 characters.");
        valid = false;
      } else {
        setFieldError("reg-password", "");
      }

      if (confirmPass !== password || !confirmPass) {
        setFieldError("reg-confirm-password", "Passwords do not match.");
        valid = false;
      } else {
        setFieldError("reg-confirm-password", "");
      }

      const termsErr = document.getElementById("reg-terms-error");
      if (!termsChecked) {
        if (termsErr) termsErr.textContent = "Please accept the terms & conditions to continue.";
        valid = false;
      } else if (termsErr) {
        termsErr.textContent = "";
      }

      if (!valid) return;

      const res = await store.registerUser({
        role,
        fullName,
        email,
        phone: phone.replace(/[\s-]/g, ""),
        department,
        year,
        password
      });

      if (!res.ok) {
        if (alertBox) {
          alertBox.className = "form-alert error";
          alertBox.textContent = res.message || "Registration failed.";
          alertBox.hidden = false;
        }
        return;
      }

      if (alertBox) {
        alertBox.className = "form-alert success";
        alertBox.textContent = `Account created successfully! Welcome, ${res.user.fullName}. Redirecting...`;
        alertBox.hidden = false;
      }
      showToast("Registration complete! Welcome to CampusBite.", "success");
      setTimeout(() => {
        global.location.href = res.redirect || "/dashboard";
      }, 650);
    });
  }

  // Hydrate shared chrome after bootstrap
  store.ready().then(() => {
    const isAuthPage = document.body && document.body.classList.contains("auth-body");
    if (!isAuthPage) {
      syncTopbarUser();
      updateCartBadges();
      syncAdminPendingBadge();
    }
  });

  function renderStars(rating) {
    const val = Math.max(0, Math.min(5, Math.round(Number(rating || 0))));
    return "★".repeat(val) + "☆".repeat(5 - val);
  }

  async function openFoodReviewsModal(menuItemId, itemName) {
    openModal({
      title: `Reviews · ${itemName || "Dish"}`,
      bodyHTML: `<p style="color:var(--muted);font-size:13px;">Loading customer reviews...</p>`
    });
    const res = await store.fetchReviews({ menuItemId });
    const reviews = res.ok ? res.reviews || [] : [];
    const summary = res.summary || { avgRating: 0, reviewCount: 0 };

    const headerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--panel-warm);margin-bottom:12px;">
        <div>
          <strong style="font-size:15px;">${summary.reviewCount ? `${summary.avgRating} / 5.0` : "No ratings yet"}</strong>
          <small style="display:block;color:var(--muted);font-size:11px;">${summary.reviewCount} verified order review${summary.reviewCount === 1 ? "" : "s"}</small>
        </div>
        <span style="color:#d9822b;font-size:16px;letter-spacing:1px;">${renderStars(summary.avgRating)}</span>
      </div>
    `;

    const listHTML = reviews.length
      ? reviews
          .map(
            (r) => `
          <div style="padding:10px 0;border-bottom:1px solid var(--line-soft);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div>
                <strong style="font-size:13px;">${escapeHTML(r.reviewerName)}</strong>
                <span class="badge badge-neutral" style="margin-left:6px;font-size:10px;">${escapeHTML((r.reviewerRole || "student").toUpperCase())}</span>
              </div>
              <span style="color:#d9822b;font-size:13px;">${renderStars(r.rating)}</span>
            </div>
            ${r.comment ? `<p style="margin:6px 0 4px;font-size:13px;color:var(--text-soft);">${escapeHTML(r.comment)}</p>` : ""}
            <small style="color:var(--muted);font-size:11px;">Order ${escapeHTML(r.orderId)} · ${escapeHTML((r.updatedAt || "").slice(0, 10))}</small>
          </div>
        `
          )
          .join("")
      : `<p style="color:var(--muted);font-size:13px;margin:6px 0;">No reviews submitted for this dish yet. Order it and rate from My Orders!</p>`;

    openModal({
      title: `Reviews · ${itemName || "Dish"}`,
      bodyHTML: headerHTML + listHTML
    });
  }

  global.CampusBiteUI = {
    formatINR,
    escapeHTML,
    getInitials,
    getStatusBadgeClass,
    getPaymentBadgeClass,
    formatFriendlyDate,
    handleImgError,
    showToast,
    openModal,
    closeModal,
    openCartDrawer,
    closeCartDrawer,
    syncTopbarUser,
    updateCartBadges,
    renderStars,
    openFoodReviewsModal
  };
})(window);
