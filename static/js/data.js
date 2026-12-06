/**
 * CampusBite Backend API Repository
 * Communicates with Flask + SQLite REST endpoints using session cookies.
 */
(function (global) {
  "use strict";

  const state = {
    initialized: false,
    user: null,
    menu: [],
    categories: ["Breakfast", "Meals", "Snacks", "Beverages"],
    crowd: {
      level: "Moderate",
      waitMinutes: 12,
      activeCounters: "3 of 4 counters open",
      note: ""
    },
    cart: { items: [], count: 0, subtotal: 0, platformFee: 0, total: 0 },
    slots: [],
    orderStages: [
      "Order placed",
      "Order accepted",
      "Preparing",
      "Ready for pickup",
      "Collected"
    ],
    departments: [
      "Computer Science & Engg",
      "Data Science",
      "AI & Machine Learning",
      "IOT & Cyber Security",
      "Information Science",
      "Electronics & Comm",
      "Electronics & Telecommunication",
      "Electronics & Instrumentation",
      "Mechanical Engg",
      "Civil Engg",
      "Administration & Staff"
    ],
    paymentConfig: {
      upiConfigured: false,
      upiId: "",
      merchantName: "CampusBite Canteen",
      razorpayConfigured: false,
      razorpayKeyId: ""
    }
  };

  let readyPromise = null;

  async function apiRequest(url, options = {}) {
    const config = {
      credentials: "same-origin",
      headers: { ...(options.headers || {}) },
      ...options
    };
    if (config.body && !(config.body instanceof FormData) && !config.headers["Content-Type"]) {
      config.headers["Content-Type"] = "application/json";
      if (typeof config.body !== "string") {
        config.body = JSON.stringify(config.body);
      }
    }

    const res = await fetch(url, config);
    let data = {};
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      data = await res.json();
    }
    if (res.status === 401 && !url.startsWith("/api/auth/")) {
      global.location.href = "/login";
    }
    return { status: res.status, ok: res.ok && data.ok !== false, ...data };
  }

  function getTodayISO() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function ready() {
    if (readyPromise) return readyPromise;
    const isAuthPage = document.body && document.body.classList.contains("auth-body");
    if (isAuthPage) {
      state.initialized = true;
      readyPromise = Promise.resolve(state);
      return readyPromise;
    }

    readyPromise = apiRequest("/api/bootstrap").then((res) => {
      if (res.ok) {
        state.user = res.user;
        state.menu = res.menu || [];
        state.categories = res.categories || state.categories;
        state.crowd = res.crowd || state.crowd;
        state.cart = res.cart || state.cart;
        state.slots = res.slots || [];
        state.orderStages = res.orderStages || state.orderStages;
        state.departments = res.departments || state.departments;
        state.paymentConfig = res.paymentConfig || state.paymentConfig;
        state.initialized = true;
      }
      return state;
    });
    return readyPromise;
  }

  const CampusBiteStore = {
    get ORDER_STAGES() {
      return state.orderStages;
    },
    get PICKUP_SLOTS() {
      return state.slots;
    },
    get DEFAULT_DEPARTMENTS() {
      return state.departments;
    },

    ready,
    getTodayISO,

    // --- Synchronous state readers (hydrated via ready()) ---
    getCurrentUser() {
      return state.user || { fullName: "Campus Member", email: "", role: "student", department: "", year: "" };
    },
    getMenu() {
      return state.menu;
    },
    getCategories() {
      return state.categories;
    },
    getCrowd() {
      return state.crowd;
    },
    getPaymentConfig() {
      return state.paymentConfig;
    },
    getCart() {
      return state.cart.items || [];
    },
    getCartTotals() {
      return {
        count: state.cart.count || 0,
        subtotal: state.cart.subtotal || 0,
        platformFee: state.cart.platformFee || 0,
        total: state.cart.total || 0
      };
    },

    // --- Authentication ---
    async registerUser(payload) {
      return apiRequest("/api/auth/register", { method: "POST", body: payload });
    },

    async login(payload) {
      return apiRequest("/api/auth/login", { method: "POST", body: payload });
    },

    async resetPassword(payload) {
      return apiRequest("/api/auth/reset-password", { method: "POST", body: payload });
    },

    async logout() {
      await apiRequest("/api/auth/logout", { method: "POST" });
      state.user = null;
    },

    async updateProfile(updates) {
      const res = await apiRequest("/api/profile", { method: "PUT", body: updates });
      if (res.ok && res.user) state.user = res.user;
      return res;
    },

    async changePassword(payload) {
      return apiRequest("/api/profile/password", { method: "PUT", body: payload });
    },

    // --- Menu & Categories ---
    async fetchMenu() {
      const res = await apiRequest("/api/menu");
      if (res.ok) state.menu = res.items || [];
      return state.menu;
    },

    async createMenuItem(item) {
      const res = await apiRequest("/api/menu", { method: "POST", body: item });
      if (res.ok) await this.fetchMenu();
      return res;
    },

    async updateMenuItem(itemId, updates) {
      const res = await apiRequest(`/api/menu/${encodeURIComponent(itemId)}`, {
        method: "PUT",
        body: updates
      });
      if (res.ok) await this.fetchMenu();
      return res;
    },

    async deleteMenuItem(itemId) {
      const res = await apiRequest(`/api/menu/${encodeURIComponent(itemId)}`, { method: "DELETE" });
      if (res.ok) await this.fetchMenu();
      return res;
    },

    async uploadFoodImage(file) {
      const formData = new FormData();
      formData.append("file", file);
      return apiRequest("/api/upload-image", { method: "POST", body: formData });
    },

    async addCategory(name) {
      const res = await apiRequest("/api/categories", { method: "POST", body: { name } });
      if (res.ok && res.categories) state.categories = res.categories;
      return res;
    },

    // --- Cart ---
    async fetchCart() {
      const res = await apiRequest("/api/cart");
      if (res.ok && res.cart) {
        state.cart = res.cart;
        global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
      }
      return state.cart;
    },

    async addToCart(itemId, qty = 1) {
      const res = await apiRequest("/api/cart", { method: "POST", body: { itemId, qty } });
      if (res.ok && res.cart) {
        state.cart = res.cart;
        global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
      }
      return res;
    },

    async updateCartQty(itemId, delta) {
      const res = await apiRequest(`/api/cart/${encodeURIComponent(itemId)}`, {
        method: "PUT",
        body: { delta }
      });
      if (res.ok && res.cart) {
        state.cart = res.cart;
        global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
      }
      return res;
    },

    async removeFromCart(itemId) {
      const res = await apiRequest(`/api/cart/${encodeURIComponent(itemId)}`, { method: "DELETE" });
      if (res.ok && res.cart) {
        state.cart = res.cart;
        global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
      }
      return res;
    },

    async clearCart() {
      const res = await apiRequest("/api/cart", { method: "DELETE" });
      if (res.ok && res.cart) {
        state.cart = res.cart;
        global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
      }
      return res;
    },

    // --- Slots & Crowd ---
    async fetchSlots(dateStr) {
      const res = await apiRequest(`/api/slots?date=${encodeURIComponent(dateStr)}`);
      if (res.ok && res.slots) state.slots = res.slots;
      return state.slots;
    },

    async saveCrowd(crowd) {
      const res = await apiRequest("/api/crowd", { method: "PUT", body: crowd });
      if (res.ok && res.crowd) state.crowd = res.crowd;
      return res;
    },

    // --- Orders ---
    async fetchOrders({ status = "", q = "" } = {}) {
      const params = new URLSearchParams();
      if (status && status !== "All") params.set("status", status);
      if (q) params.set("q", q);
      const qs = params.toString();
      const res = await apiRequest(`/api/orders${qs ? `?${qs}` : ""}`);
      return res.ok ? res.orders || [] : [];
    },

    async fetchOrder(orderId) {
      const res = await apiRequest(`/api/orders/${encodeURIComponent(orderId)}`);
      return res.ok ? res.order : null;
    },

    async placeOrder(payload) {
      const res = await apiRequest("/api/orders", { method: "POST", body: payload });
      if (res.ok) {
        if (res.cart) state.cart = res.cart;
        global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    async reorderToCart(orderId) {
      const res = await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/reorder`, {
        method: "POST"
      });
      if (res.ok && res.cart) {
        state.cart = res.cart;
        global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
      }
      return res;
    },

    async updateOrderStatus(orderId, status) {
      const res = await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: "PATCH",
        body: { status }
      });
      if (res.ok) {
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    async verifyQr(code, markCollected = false) {
      const res = await apiRequest("/api/orders/verify-qr", {
        method: "POST",
        body: { code, markCollected }
      });
      if (res.ok && markCollected) {
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    // --- Admin Analytics & UPI Payments ---
    async fetchAdminAnalytics() {
      return apiRequest("/api/admin/analytics");
    },

    async submitUpiUtr(orderId, utr) {
      const res = await apiRequest("/api/payments/upi/submit-utr", {
        method: "POST",
        body: { orderId, utr }
      });
      if (res.ok) {
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    async createRazorpayOrder(orderId) {
      return apiRequest("/api/payments/razorpay/create-order", {
        method: "POST",
        body: { orderId }
      });
    },

    async verifyRazorpayPayment(payload) {
      const res = await apiRequest("/api/payments/razorpay/verify", {
        method: "POST",
        body: payload
      });
      if (res.ok) {
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    async fetchAdminPaymentSettings() {
      return apiRequest("/api/admin/payment-settings");
    },

    async saveAdminPaymentSettings(payload) {
      const res = await apiRequest("/api/admin/payment-settings", {
        method: "PUT",
        body: payload
      });
      if (res.ok && res.settings) {
        state.paymentConfig = {
          upiConfigured: res.settings.upiConfigured,
          upiId: res.settings.upiId,
          merchantName: res.settings.merchantName,
          razorpayConfigured: res.settings.razorpayConfigured,
          razorpayKeyId: res.settings.razorpayConfigured ? res.settings.razorpayKeyId : ""
        };
      }
      return res;
    },

    async updateOrderPaymentStatus(orderId, paymentStatus) {
      const res = await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/payment`, {
        method: "PATCH",
        body: { paymentStatus }
      });
      if (res.ok) {
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    async demoConfirmOnlinePayment(orderId, channel = "UPI Instant", payerUpiId = "") {
      const res = await apiRequest("/api/payments/upi/demo-confirm", {
        method: "POST",
        body: { orderId, channel, payerUpiId }
      });
      if (res.ok) {
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    async switchOrderPaymentMethod(orderId, paymentMethod) {
      const res = await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/payment-method`, {
        method: "PATCH",
        body: { paymentMethod }
      });
      if (res.ok) {
        global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
      }
      return res;
    },

    // --- Campus Top-Foods Analytics & Reviews ---
    async fetchTopFoodsAnalytics() {
      return apiRequest("/api/analytics/top-foods");
    },

    async fetchReviews({ menuItemId = "", orderId = "" } = {}) {
      const params = new URLSearchParams();
      if (menuItemId) params.set("menuItemId", menuItemId);
      if (orderId) params.set("orderId", orderId);
      const qs = params.toString();
      return apiRequest(`/api/reviews${qs ? `?${qs}` : ""}`);
    },

    async submitFoodReview(orderId, { menuItemId, rating, comment }) {
      const res = await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/reviews`, {
        method: "POST",
        body: { menuItemId, rating, comment }
      });
      if (res.ok) {
        await this.fetchMenu();
        global.dispatchEvent(new CustomEvent("campusbite:reviews-updated"));
      }
      return res;
    }
  };

  global.CampusBiteStore = CampusBiteStore;
})(window);
