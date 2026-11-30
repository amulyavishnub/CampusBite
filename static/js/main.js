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
    modalFooter.innerHTML = footerHTML || '<button class="btn btn-primary btn-sm" type="button" data-modal-dismiss>Close</button>';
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
    if (nameEl) nameEl.textContent = user.fullName;
    if (idEl) idEl.textContent = user.studentId;
    if (initEl) initEl.textContent = getInitials(user.fullName);
  }

  function syncAdminPendingBadge() {
    const badge = document.getElementById("admin-pending-badge");
    if (!badge) return;
    const pending = store.getOrders().filter((o) => o.status !== "Collected").length;
    badge.textContent = String(pending);
    badge.hidden = pending === 0;
  }

  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      openModal({
        title: "Sign out of CampusBite?",
        bodyHTML: "<p>You will return to the student sign-in screen. Your saved cart and demo orders stay preserved in this browser.</p>",
        footerHTML: `
          <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
          <button class="btn btn-primary btn-sm" type="button" id="confirm-logout-action">Sign out</button>
        `
      });
      const confirmBtn = document.getElementById("confirm-logout-action");
      if (confirmBtn) {
        confirmBtn.addEventListener("click", () => {
          store.logout();
          window.location.href = "/login";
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
          <p><strong>Allergen & Meal Help:</strong> Ask counter staff before collecting or add a note in Checkout special instructions.</p>
          <p style="margin-bottom:0;color:var(--muted);">Note: This is a frontend demonstration interface with simulated queue & order updates.</p>
        `
      });
    });
  }

  const notifBtn = document.getElementById("open-notifications-btn");
  if (notifBtn) {
    notifBtn.addEventListener("click", () => {
      const orders = store.getStudentOrders().slice(0, 4);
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

  const adminResetBtn = document.getElementById("admin-reset-demo");
  if (adminResetBtn) {
    adminResetBtn.addEventListener("click", () => {
      openModal({
        title: "Reset Demo Data?",
        bodyHTML: "<p>This restores the default 15 menu items, sample orders, and Moderate crowd state.</p>",
        footerHTML: `
          <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
          <button class="btn btn-primary btn-sm" type="button" id="confirm-reset-demo">Reset now</button>
        `
      });
      const btn = document.getElementById("confirm-reset-demo");
      if (btn) {
        btn.addEventListener("click", () => {
          store.resetDemoData();
          closeModal();
          showToast("Demo data restored to defaults.", "success");
          setTimeout(() => window.location.reload(), 450);
        });
      }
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
      btn.addEventListener("click", () => {
        store.updateCartQty(btn.dataset.drawerDec, -1);
      });
    });
    body.querySelectorAll("[data-drawer-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.updateCartQty(btn.dataset.drawerInc, 1);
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
    const emailInput = document.getElementById("login-identifier");
    const passInput = document.getElementById("login-password");
    const rememberInput = document.getElementById("remember-me");
    const alertBox = document.getElementById("login-alert");

    const savedId = localStorage.getItem("campusbite_remember_id");
    if (savedId && emailInput) {
      emailInput.value = savedId;
      if (rememberInput) rememberInput.checked = true;
    }

    const fillDemoBtn = document.getElementById("fill-demo-login");
    if (fillDemoBtn) {
      fillDemoBtn.addEventListener("click", () => {
        emailInput.value = store.DEFAULT_DEMO_STUDENT.email;
        passInput.value = store.DEFAULT_DEMO_STUDENT.password;
        setFieldError("login-identifier", "");
        setFieldError("login-password", "");
        showToast("Demo student credentials filled.", "info");
      });
    }

    const forgotLink = document.getElementById("forgot-password-link");
    if (forgotLink) {
      forgotLink.addEventListener("click", (e) => {
        e.preventDefault();
        openModal({
          title: "Reset Demo Password",
          bodyHTML: `
            <p>In this frontend demonstration, you can sign in with any college email/USN or use the default demo credentials:</p>
            <div style="padding:12px;border-radius:9px;background:var(--panel-warm);border:1px solid var(--line);margin-top:10px;">
              <div><strong>Email:</strong> ${escapeHTML(store.DEFAULT_DEMO_STUDENT.email)}</div>
              <div><strong>Student ID:</strong> ${escapeHTML(store.DEFAULT_DEMO_STUDENT.studentId)}</div>
              <div><strong>Password:</strong> ${escapeHTML(store.DEFAULT_DEMO_STUDENT.password)}</div>
            </div>
          `
        });
      });
    }

    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      let valid = true;
      if (alertBox) alertBox.hidden = true;

      const idVal = emailInput.value.trim();
      const passVal = passInput.value;

      if (!idVal || idVal.length < 3) {
        setFieldError("login-identifier", "Enter your college email or student ID.");
        valid = false;
      } else if (idVal.includes("@") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(idVal)) {
        setFieldError("login-identifier", "Please enter a valid college email address.");
        valid = false;
      } else {
        setFieldError("login-identifier", "");
      }

      if (!passVal || passVal.length < 6) {
        setFieldError("login-password", "Password must be at least 6 characters.");
        valid = false;
      } else {
        setFieldError("login-password", "");
      }

      if (!valid) return;

      const res = store.loginDemo(idVal, passVal);
      if (!res.ok) {
        if (alertBox) {
          alertBox.className = "form-alert error";
          alertBox.textContent = res.message;
          alertBox.hidden = false;
        }
        return;
      }

      if (rememberInput && rememberInput.checked) {
        localStorage.setItem("campusbite_remember_id", idVal);
      } else {
        localStorage.removeItem("campusbite_remember_id");
      }

      showToast(`Welcome back, ${res.user.fullName}!`, "success");
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 450);
    });
  }

  const registerForm = document.getElementById("register-form");
  if (registerForm) {
    const termsModalLink = document.getElementById("open-terms-modal");
    if (termsModalLink) {
      termsModalLink.addEventListener("click", (e) => {
        e.preventDefault();
        openModal({
          title: "CampusBite Student Terms",
          bodyHTML: `
            <p>1. Pre-booked orders must be collected within your chosen 15-minute pickup window.</p>
            <p>2. This application is a frontend academic demonstration; no real financial transactions occur.</p>
            <p style="margin-bottom:0;">3. Profile details are stored locally in your browser via localStorage.</p>
          `
        });
      });
    }

    registerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const alertBox = document.getElementById("register-alert");
      if (alertBox) alertBox.hidden = true;

      const fullName = document.getElementById("reg-name").value.trim();
      const studentId = document.getElementById("reg-usn").value.trim().toUpperCase();
      const email = document.getElementById("reg-email").value.trim();
      const phone = document.getElementById("reg-phone").value.trim();
      const department = document.getElementById("reg-dept").value;
      const year = document.getElementById("reg-year").value;
      const password = document.getElementById("reg-password").value;
      const confirmPass = document.getElementById("reg-confirm-password").value;
      const termsChecked = document.getElementById("reg-terms").checked;

      let valid = true;

      if (fullName.length < 2) {
        setFieldError("reg-name", "Please enter your full name.");
        valid = false;
      } else setFieldError("reg-name", "");

      if (studentId.length < 4) {
        setFieldError("reg-usn", "Enter a valid Student ID / USN.");
        valid = false;
      } else setFieldError("reg-usn", "");

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFieldError("reg-email", "Enter a valid college email address.");
        valid = false;
      } else setFieldError("reg-email", "");

      if (!/^\d{10}$/.test(phone.replace(/[\s-]/g, ""))) {
        setFieldError("reg-phone", "Enter a 10-digit mobile number.");
        valid = false;
      } else setFieldError("reg-phone", "");

      if (!department) {
        setFieldError("reg-dept", "Select your department.");
        valid = false;
      } else setFieldError("reg-dept", "");

      if (!year) {
        setFieldError("reg-year", "Select your year of study.");
        valid = false;
      } else setFieldError("reg-year", "");

      if (password.length < 8) {
        setFieldError("reg-password", "Password must be at least 8 characters.");
        valid = false;
      } else setFieldError("reg-password", "");

      if (confirmPass !== password || !confirmPass) {
        setFieldError("reg-confirm-password", "Passwords do not match.");
        valid = false;
      } else setFieldError("reg-confirm-password", "");

      const termsErr = document.getElementById("reg-terms-error");
      if (!termsChecked) {
        if (termsErr) termsErr.textContent = "Please accept the terms & conditions to continue.";
        valid = false;
      } else if (termsErr) {
        termsErr.textContent = "";
      }

      if (!valid) return;

      const res = store.registerUser({
        fullName,
        studentId,
        email,
        phone: phone.replace(/[\s-]/g, ""),
        department,
        year,
        password
      });

      if (!res.ok) {
        if (alertBox) {
          alertBox.className = "form-alert error";
          alertBox.textContent = res.message;
          alertBox.hidden = false;
        }
        return;
      }

      store.loginDemo(email, password);
      if (alertBox) {
        alertBox.className = "form-alert success";
        alertBox.textContent = "Account created successfully! Redirecting to your student dashboard...";
        alertBox.hidden = false;
      }
      showToast("Registration complete! Welcome to CampusBite.", "success");
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 900);
    });
  }

  // Initialize shared chrome
  syncTopbarUser();
  updateCartBadges();
  syncAdminPendingBadge();

  global.CampusBiteUI = {
    formatINR,
    escapeHTML,
    getInitials,
    getStatusBadgeClass,
    formatFriendlyDate,
    handleImgError,
    showToast,
    openModal,
    closeModal,
    openCartDrawer,
    closeCartDrawer,
    syncTopbarUser,
    updateCartBadges
  };
})(window);
