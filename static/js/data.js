/**
 * CampusBite Demo Data & LocalStorage Repository
 * -------------------------------------------------------------------------
 * NOTE: This frontend uses localStorage to persist demo state across pages
 * and browser refreshes. All CRUD methods are structured cleanly so they can
 * be swapped with Flask REST API / MongoDB calls in future backend phases.
 */

(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    MENU: "campusbite_v1_menu",
    CATEGORIES: "campusbite_v1_categories",
    CART: "campusbite_v1_cart",
    ORDERS: "campusbite_v1_orders",
    CROWD: "campusbite_v1_crowd",
    USERS: "campusbite_v1_users",
    SESSION: "campusbite_v1_session",
    LAST_ORDER_ID: "campusbite_v1_last_order"
  };

  const ORDER_STAGES = [
    "Order placed",
    "Order accepted",
    "Preparing",
    "Ready for pickup",
    "Collected"
  ];

  const PICKUP_SLOTS = [
    { id: "slot-1030", label: "10:30 AM – 10:45 AM", tag: "Morning Break", status: "Fast slot" },
    { id: "slot-1215", label: "12:15 PM – 12:30 PM", tag: "Early Lunch", status: "Available" },
    { id: "slot-1245", label: "12:45 PM – 01:00 PM", tag: "Peak Lunch", status: "Filling fast" },
    { id: "slot-1315", label: "01:15 PM – 01:30 PM", tag: "Mid Lunch", status: "Available" },
    { id: "slot-1545", label: "03:45 PM – 04:00 PM", tag: "Evening Break", status: "Fast slot" },
    { id: "slot-1630", label: "04:30 PM – 04:45 PM", tag: "Late Snacks", status: "Available" }
  ];

  const DEFAULT_CATEGORIES = ["Breakfast", "Meals", "Snacks", "Beverages"];

  const DEFAULT_MENU = [
    {
      id: "item-masala-dosa",
      name: "Masala Dosa",
      description: "Crisp golden rice crepe filled with spiced potato masala, coconut chutney, and hot sambar.",
      price: 55,
      category: "Breakfast",
      isVeg: true,
      available: true,
      popular: true,
      special: true,
      featured: true,
      prepMins: 8,
      image: "/static/images/masala_dosa.jpg"
    },
    {
      id: "item-idli-vada",
      name: "Idli Vada Combo",
      description: "Two soft steamed idlis paired with a crispy medu vada, sambar, and fresh chutney.",
      price: 45,
      category: "Breakfast",
      isVeg: true,
      available: true,
      popular: true,
      special: false,
      featured: false,
      prepMins: 5,
      image: "/static/images/idli_vada.jpg"
    },
    {
      id: "item-poori-bhaji",
      name: "Poori Bhaji",
      description: "Three puffed golden pooris served with homestyle spiced potato bhaji.",
      price: 50,
      category: "Breakfast",
      isVeg: true,
      available: false,
      popular: false,
      special: false,
      featured: false,
      prepMins: 7,
      image: "/static/images/poori_bhaji.jpg"
    },
    {
      id: "item-south-meal",
      name: "South Indian Meals",
      description: "Complete campus thali with steamed rice, sambar, rasam, poriyal, curd, pickle, and papad.",
      price: 85,
      category: "Meals",
      isVeg: true,
      available: true,
      popular: true,
      special: true,
      featured: true,
      prepMins: 10,
      image: "/static/images/south_indian_meal.jpg"
    },
    {
      id: "item-fried-rice",
      name: "Veg Fried Rice",
      description: "Wok-tossed basmati rice with crunchy capsicum, carrots, beans, and spring onions.",
      price: 75,
      category: "Meals",
      isVeg: true,
      available: true,
      popular: true,
      special: false,
      featured: false,
      prepMins: 10,
      image: "/static/images/veg_fried_rice.jpg"
    },
    {
      id: "item-paneer-pulao",
      name: "Paneer Pulao",
      description: "Aromatic basmati rice cooked with golden paneer cubes, green peas, cashews, and raita.",
      price: 90,
      category: "Meals",
      isVeg: true,
      available: true,
      popular: false,
      special: true,
      featured: false,
      prepMins: 12,
      image: "/static/images/paneer_pulao.jpg"
    },
    {
      id: "item-rajma-chawal",
      name: "Rajma Chawal Bowl",
      description: "Slow-simmered red kidney bean curry over steamed jeera rice with sliced onions.",
      price: 80,
      category: "Meals",
      isVeg: true,
      available: true,
      popular: false,
      special: false,
      featured: false,
      prepMins: 8,
      image: "/static/images/rajma_chawal.jpg"
    },
    {
      id: "item-veg-noodles",
      name: "Veg Hakka Noodles",
      description: "Stir-fried noodles tossed with crisp vegetables, garlic, and light soy seasoning.",
      price: 70,
      category: "Meals",
      isVeg: true,
      available: true,
      popular: true,
      special: false,
      featured: false,
      prepMins: 9,
      image: "/static/images/veg_noodles.jpg"
    },
    {
      id: "item-grilled-sandwich",
      name: "Grilled Veg Sandwich",
      description: "Golden toasted triple-layer sandwich with spiced veggies, melted cheese, and mint chutney.",
      price: 60,
      category: "Snacks",
      isVeg: true,
      available: true,
      popular: true,
      special: false,
      featured: true,
      prepMins: 6,
      image: "/static/images/grilled_sandwich.jpg"
    },
    {
      id: "item-samosa",
      name: "Crispy Samosa (2 pcs)",
      description: "Flaky pastry triangles stuffed with spiced potato-pea filling, served with two chutneys.",
      price: 30,
      category: "Snacks",
      isVeg: true,
      available: true,
      popular: true,
      special: false,
      featured: false,
      prepMins: 4,
      image: "/static/images/samosa.jpg"
    },
    {
      id: "item-masala-maggi",
      name: "Masala Maggi",
      description: "Steaming campus-favorite masala noodles cooked with sweet corn, green peas, and butter.",
      price: 45,
      category: "Snacks",
      isVeg: true,
      available: true,
      popular: false,
      special: true,
      featured: false,
      prepMins: 6,
      image: "/static/images/masala_maggi.jpg"
    },
    {
      id: "item-filter-coffee",
      name: "Filter Coffee",
      description: "Authentic South Indian freshly brewed decoction coffee served frothy and piping hot.",
      price: 20,
      category: "Beverages",
      isVeg: true,
      available: true,
      popular: true,
      special: false,
      featured: false,
      prepMins: 3,
      image: "/static/images/filter_coffee.jpg"
    },
    {
      id: "item-masala-chai",
      name: "Masala Chai",
      description: "Fragrant Assam tea simmered with crushed ginger, green cardamom, and warm spices.",
      price: 15,
      category: "Beverages",
      isVeg: true,
      available: true,
      popular: false,
      special: false,
      featured: false,
      prepMins: 3,
      image: "/static/images/masala_chai.jpg"
    },
    {
      id: "item-cold-coffee",
      name: "Iced Cold Coffee",
      description: "Chilled espresso blended creamy with cold milk and topped with light cocoa foam.",
      price: 45,
      category: "Beverages",
      isVeg: true,
      available: true,
      popular: true,
      special: false,
      featured: true,
      prepMins: 4,
      image: "/static/images/cold_coffee.jpg"
    },
    {
      id: "item-mango-lassi",
      name: "Mango Lassi",
      description: "Thick chilled yogurt smoothie blended with sweet Alphonso mango pulp and pistachios.",
      price: 50,
      category: "Beverages",
      isVeg: true,
      available: true,
      popular: false,
      special: true,
      featured: false,
      prepMins: 4,
      image: "/static/images/mango_lassi.jpg"
    }
  ];

  const DEFAULT_DEMO_STUDENT = {
    fullName: "Amulya V.",
    studentId: "1RV23CS042",
    email: "amulya@college.edu",
    phone: "9876543210",
    department: "Computer Science & Engg",
    year: "3rd Year",
    password: "password123"
  };

  function getTodayISO() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getYesterdayISO() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function buildDefaultOrders() {
    const today = getTodayISO();
    const yesterday = getYesterdayISO();
    return [
      {
        id: "CB-2026-4812",
        studentId: "1RV23CS042",
        studentName: "Amulya V.",
        studentPhone: "9876543210",
        department: "Computer Science & Engg",
        items: [
          { id: "item-grilled-sandwich", name: "Grilled Veg Sandwich", price: 60, qty: 1, image: "/static/images/grilled_sandwich.jpg" },
          { id: "item-cold-coffee", name: "Iced Cold Coffee", price: 45, qty: 1, image: "/static/images/cold_coffee.jpg" }
        ],
        total: 105,
        pickupDate: today,
        pickupSlot: "01:15 PM – 01:30 PM",
        instructions: "Extra mint chutney on the side",
        paymentMethod: "Campus Wallet (Demo)",
        status: "Preparing",
        createdAt: new Date(Date.now() - 18 * 60000).toISOString()
      },
      {
        id: "CB-2026-4808",
        studentId: "1RV23EC019",
        studentName: "Rohan Mehta",
        studentPhone: "9845011223",
        department: "Electronics & Comm",
        items: [
          { id: "item-masala-dosa", name: "Masala Dosa", price: 55, qty: 2, image: "/static/images/masala_dosa.jpg" },
          { id: "item-filter-coffee", name: "Filter Coffee", price: 20, qty: 1, image: "/static/images/filter_coffee.jpg" }
        ],
        total: 130,
        pickupDate: today,
        pickupSlot: "12:45 PM – 01:00 PM",
        instructions: "Make dosas extra crisp",
        paymentMethod: "UPI Simulation",
        status: "Ready for pickup",
        createdAt: new Date(Date.now() - 32 * 60000).toISOString()
      },
      {
        id: "CB-2026-4804",
        studentId: "1RV23IS028",
        studentName: "Sneha Kulkarni",
        studentPhone: "9900234567",
        department: "Information Science",
        items: [
          { id: "item-paneer-pulao", name: "Paneer Pulao", price: 90, qty: 1, image: "/static/images/paneer_pulao.jpg" },
          { id: "item-mango-lassi", name: "Mango Lassi", price: 50, qty: 1, image: "/static/images/mango_lassi.jpg" }
        ],
        total: 140,
        pickupDate: today,
        pickupSlot: "01:15 PM – 01:30 PM",
        instructions: "",
        paymentMethod: "Campus Wallet (Demo)",
        status: "Order accepted",
        createdAt: new Date(Date.now() - 8 * 60000).toISOString()
      },
      {
        id: "CB-2026-4761",
        studentId: "1RV23CS042",
        studentName: "Amulya V.",
        studentPhone: "9876543210",
        department: "Computer Science & Engg",
        items: [
          { id: "item-south-meal", name: "South Indian Meals", price: 85, qty: 1, image: "/static/images/south_indian_meal.jpg" },
          { id: "item-samosa", name: "Crispy Samosa (2 pcs)", price: 30, qty: 1, image: "/static/images/samosa.jpg" }
        ],
        total: 115,
        pickupDate: yesterday,
        pickupSlot: "12:45 PM – 01:00 PM",
        instructions: "",
        paymentMethod: "UPI Simulation",
        status: "Collected",
        createdAt: new Date(Date.now() - 26 * 3600000).toISOString()
      }
    ];
  }

  const DEFAULT_CROWD = {
    level: "Moderate",
    waitMinutes: 12,
    activeCounters: "3 of 4 counters open",
    note: "Steady lunch flow. Pre-booking saves ~10 minutes at counter."
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function initSeed() {
    if (!localStorage.getItem(STORAGE_KEYS.MENU)) {
      writeJSON(STORAGE_KEYS.MENU, DEFAULT_MENU);
    }
    if (!localStorage.getItem(STORAGE_KEYS.CATEGORIES)) {
      writeJSON(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.ORDERS)) {
      writeJSON(STORAGE_KEYS.ORDERS, buildDefaultOrders());
    }
    if (!localStorage.getItem(STORAGE_KEYS.CROWD)) {
      writeJSON(STORAGE_KEYS.CROWD, DEFAULT_CROWD);
    }
    if (!localStorage.getItem(STORAGE_KEYS.USERS)) {
      writeJSON(STORAGE_KEYS.USERS, [DEFAULT_DEMO_STUDENT]);
    }
    if (!localStorage.getItem(STORAGE_KEYS.SESSION)) {
      writeJSON(STORAGE_KEYS.SESSION, {
        loggedIn: true,
        studentId: DEFAULT_DEMO_STUDENT.studentId,
        email: DEFAULT_DEMO_STUDENT.email
      });
    }
    if (!localStorage.getItem(STORAGE_KEYS.CART)) {
      writeJSON(STORAGE_KEYS.CART, []);
    }
  }

  initSeed();

  const CampusBiteStore = {
    ORDER_STAGES,
    PICKUP_SLOTS,
    DEFAULT_DEMO_STUDENT,

    getTodayISO,

    resetDemoData() {
      writeJSON(STORAGE_KEYS.MENU, DEFAULT_MENU);
      writeJSON(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
      writeJSON(STORAGE_KEYS.ORDERS, buildDefaultOrders());
      writeJSON(STORAGE_KEYS.CROWD, DEFAULT_CROWD);
      writeJSON(STORAGE_KEYS.CART, []);
      writeJSON(STORAGE_KEYS.USERS, [DEFAULT_DEMO_STUDENT]);
      writeJSON(STORAGE_KEYS.SESSION, {
        loggedIn: true,
        studentId: DEFAULT_DEMO_STUDENT.studentId,
        email: DEFAULT_DEMO_STUDENT.email
      });
      localStorage.removeItem(STORAGE_KEYS.LAST_ORDER_ID);
    },

    // --- Menu & Categories ---
    getMenu() {
      return readJSON(STORAGE_KEYS.MENU, DEFAULT_MENU);
    },

    saveMenu(items) {
      writeJSON(STORAGE_KEYS.MENU, items);
    },

    getCategories() {
      return readJSON(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    },

    addCategory(name) {
      const clean = name.trim();
      if (!clean) return false;
      const cats = this.getCategories();
      if (!cats.some((c) => c.toLowerCase() === clean.toLowerCase())) {
        cats.push(clean);
        writeJSON(STORAGE_KEYS.CATEGORIES, cats);
      }
      return true;
    },

    // --- Cart ---
    getCart() {
      return readJSON(STORAGE_KEYS.CART, []);
    },

    saveCart(cart) {
      writeJSON(STORAGE_KEYS.CART, cart);
      global.dispatchEvent(new CustomEvent("campusbite:cart-updated"));
    },

    addToCart(itemId, qty = 1) {
      const menu = this.getMenu();
      const item = menu.find((m) => m.id === itemId);
      if (!item || !item.available) return { ok: false, reason: "Item is currently sold out." };

      const cart = this.getCart();
      const existing = cart.find((c) => c.id === itemId);
      if (existing) {
        existing.qty += qty;
      } else {
        cart.push({
          id: item.id,
          name: item.name,
          price: Number(item.price),
          image: item.image,
          isVeg: item.isVeg,
          qty
        });
      }
      this.saveCart(cart);
      return { ok: true, item };
    },

    updateCartQty(itemId, delta) {
      const cart = this.getCart();
      const idx = cart.findIndex((c) => c.id === itemId);
      if (idx === -1) return;
      cart[idx].qty += delta;
      if (cart[idx].qty <= 0) {
        cart.splice(idx, 1);
      }
      this.saveCart(cart);
    },

    removeFromCart(itemId) {
      const cart = this.getCart().filter((c) => c.id !== itemId);
      this.saveCart(cart);
    },

    clearCart() {
      this.saveCart([]);
    },

    getCartTotals() {
      const cart = this.getCart();
      const count = cart.reduce((sum, item) => sum + item.qty, 0);
      const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
      return { count, subtotal, platformFee: 0, total: subtotal };
    },

    // --- Orders ---
    getOrders() {
      return readJSON(STORAGE_KEYS.ORDERS, []);
    },

    saveOrders(orders) {
      writeJSON(STORAGE_KEYS.ORDERS, orders);
      global.dispatchEvent(new CustomEvent("campusbite:orders-updated"));
    },

    getStudentOrders(studentId) {
      const id = studentId || this.getCurrentUser().studentId;
      return this.getOrders().filter((o) => o.studentId === id);
    },

    placeOrder({ pickupDate, pickupSlot, instructions, paymentMethod }) {
      const cart = this.getCart();
      if (!cart.length) return null;
      const user = this.getCurrentUser();
      const totals = this.getCartTotals();
      const orderId = `CB-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const newOrder = {
        id: orderId,
        studentId: user.studentId,
        studentName: user.fullName,
        studentPhone: user.phone,
        department: user.department,
        items: cart.map((c) => ({ ...c })),
        total: totals.total,
        pickupDate,
        pickupSlot,
        instructions: (instructions || "").trim(),
        paymentMethod: paymentMethod || "Campus Wallet (Demo)",
        status: "Order placed",
        createdAt: new Date().toISOString()
      };
      const orders = this.getOrders();
      orders.unshift(newOrder);
      this.saveOrders(orders);
      localStorage.setItem(STORAGE_KEYS.LAST_ORDER_ID, orderId);
      this.clearCart();
      return newOrder;
    },

    updateOrderStatus(orderId, newStatus) {
      const orders = this.getOrders();
      const order = orders.find((o) => o.id === orderId);
      if (!order || !ORDER_STAGES.includes(newStatus)) return null;
      order.status = newStatus;
      this.saveOrders(orders);
      return order;
    },

    reorderToCart(orderId) {
      const order = this.getOrders().find((o) => o.id === orderId);
      if (!order) return { added: 0, skipped: 0 };
      const menu = this.getMenu();
      let added = 0;
      let skipped = 0;
      order.items.forEach((it) => {
        const live = menu.find((m) => m.id === it.id);
        if (live && live.available) {
          this.addToCart(it.id, it.qty);
          added += it.qty;
        } else {
          skipped += 1;
        }
      });
      return { added, skipped };
    },

    // --- Crowd & Queue ---
    getCrowd() {
      return readJSON(STORAGE_KEYS.CROWD, DEFAULT_CROWD);
    },

    saveCrowd(crowd) {
      writeJSON(STORAGE_KEYS.CROWD, crowd);
    },

    // --- Users & Session (Frontend Demo Only) ---
    getUsers() {
      return readJSON(STORAGE_KEYS.USERS, [DEFAULT_DEMO_STUDENT]);
    },

    registerUser(profile) {
      const users = this.getUsers();
      const exists = users.some(
        (u) =>
          u.email.toLowerCase() === profile.email.toLowerCase() ||
          u.studentId.toLowerCase() === profile.studentId.toLowerCase()
      );
      if (exists) {
        return { ok: false, message: "An account with this email or student ID already exists in demo storage." };
      }
      users.push(profile);
      writeJSON(STORAGE_KEYS.USERS, users);
      return { ok: true, user: profile };
    },

    loginDemo(identifier, password) {
      const clean = identifier.trim().toLowerCase();
      const users = this.getUsers();
      const found = users.find(
        (u) => u.email.toLowerCase() === clean || u.studentId.toLowerCase() === clean
      );
      if (found) {
        if (found.password && found.password !== password) {
          return { ok: false, message: "Incorrect password for this demo account." };
        }
        writeJSON(STORAGE_KEYS.SESSION, {
          loggedIn: true,
          studentId: found.studentId,
          email: found.email
        });
        return { ok: true, user: found };
      }
      // Allow any valid college email/student ID for seamless evaluation while keeping demo clear
      const fallbackUser = {
        ...DEFAULT_DEMO_STUDENT,
        email: clean.includes("@") ? clean : `${clean}@college.edu`,
        studentId: clean.includes("@") ? DEFAULT_DEMO_STUDENT.studentId : identifier.trim().toUpperCase(),
        fullName: clean.includes("@")
          ? clean.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
          : "Campus Student",
        password
      };
      users.push(fallbackUser);
      writeJSON(STORAGE_KEYS.USERS, users);
      writeJSON(STORAGE_KEYS.SESSION, {
        loggedIn: true,
        studentId: fallbackUser.studentId,
        email: fallbackUser.email
      });
      return { ok: true, user: fallbackUser };
    },

    getCurrentUser() {
      const session = readJSON(STORAGE_KEYS.SESSION, null);
      const users = this.getUsers();
      if (session && session.studentId) {
        const match = users.find((u) => u.studentId === session.studentId);
        if (match) return match;
      }
      return users[0] || DEFAULT_DEMO_STUDENT;
    },

    updateCurrentUser(updates) {
      const current = this.getCurrentUser();
      const users = this.getUsers();
      const idx = users.findIndex((u) => u.studentId === current.studentId);
      const updated = { ...current, ...updates };
      if (idx !== -1) {
        users[idx] = updated;
      } else {
        users.push(updated);
      }
      writeJSON(STORAGE_KEYS.USERS, users);
      writeJSON(STORAGE_KEYS.SESSION, {
        loggedIn: true,
        studentId: updated.studentId,
        email: updated.email
      });
      return updated;
    },

    logout() {
      writeJSON(STORAGE_KEYS.SESSION, { loggedIn: false });
    }
  };

  global.CampusBiteStore = CampusBiteStore;
})(window);
