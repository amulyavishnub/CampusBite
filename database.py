import os
import sqlite3
from datetime import datetime
from flask import g
from werkzeug.security import generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("CAMPUSBITE_DB_PATH", os.path.join(BASE_DIR, "campusbite.db"))
PRIMARY_ADMIN_EMAIL = os.environ.get("CAMPUSBITE_ADMIN_EMAIL", "admin@campusbite.edu").strip().lower()

ORDER_STAGES = [
    "Order placed",
    "Order accepted",
    "Preparing",
    "Ready for pickup",
    "Collected",
]

PICKUP_SLOTS = [
    {"id": "slot-1030", "label": "10:30 AM – 10:45 AM", "tag": "Morning Break"},
    {"id": "slot-1215", "label": "12:15 PM – 12:30 PM", "tag": "Early Lunch"},
    {"id": "slot-1245", "label": "12:45 PM – 01:00 PM", "tag": "Peak Lunch"},
    {"id": "slot-1315", "label": "01:15 PM – 01:30 PM", "tag": "Mid Lunch"},
    {"id": "slot-1545", "label": "03:45 PM – 04:00 PM", "tag": "Evening Break"},
    {"id": "slot-1630", "label": "04:30 PM – 04:45 PM", "tag": "Late Snacks"},
]

DEPARTMENTS = [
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
    "Administration & Staff",
]

DEFAULT_CATEGORIES = ["Breakfast", "Meals", "Snacks", "Beverages"]

DEFAULT_MENU = [
    {
        "id": "item-masala-dosa",
        "name": "Masala Dosa",
        "description": "Crisp golden rice crepe filled with spiced potato masala, coconut chutney, and hot sambar.",
        "price": 55,
        "category": "Breakfast",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 1,
        "featured": 1,
        "prep_mins": 8,
        "image": "/static/images/masala_dosa.jpg",
    },
    {
        "id": "item-idli-vada",
        "name": "Idli Vada Combo",
        "description": "Two soft steamed idlis paired with a crispy medu vada, sambar, and fresh chutney.",
        "price": 45,
        "category": "Breakfast",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 0,
        "featured": 0,
        "prep_mins": 5,
        "image": "/static/images/idli_vada.jpg",
    },
    {
        "id": "item-poori-bhaji",
        "name": "Poori Bhaji",
        "description": "Three puffed golden pooris served with homestyle spiced potato bhaji.",
        "price": 50,
        "category": "Breakfast",
        "is_veg": 1,
        "available": 0,
        "popular": 0,
        "special": 0,
        "featured": 0,
        "prep_mins": 7,
        "image": "/static/images/poori_bhaji.jpg",
    },
    {
        "id": "item-south-meal",
        "name": "South Indian Meals",
        "description": "Complete campus thali with steamed rice, sambar, rasam, poriyal, curd, pickle, and papad.",
        "price": 85,
        "category": "Meals",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 1,
        "featured": 1,
        "prep_mins": 10,
        "image": "/static/images/south_indian_meal.jpg",
    },
    {
        "id": "item-fried-rice",
        "name": "Veg Fried Rice",
        "description": "Wok-tossed basmati rice with crunchy capsicum, carrots, beans, and spring onions.",
        "price": 75,
        "category": "Meals",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 0,
        "featured": 0,
        "prep_mins": 10,
        "image": "/static/images/veg_fried_rice.jpg",
    },
    {
        "id": "item-paneer-pulao",
        "name": "Paneer Pulao",
        "description": "Aromatic basmati rice cooked with golden paneer cubes, green peas, cashews, and raita.",
        "price": 90,
        "category": "Meals",
        "is_veg": 1,
        "available": 1,
        "popular": 0,
        "special": 1,
        "featured": 0,
        "prep_mins": 12,
        "image": "/static/images/paneer_pulao.jpg",
    },
    {
        "id": "item-rajma-chawal",
        "name": "Rajma Chawal Bowl",
        "description": "Slow-simmered red kidney bean curry over steamed jeera rice with sliced onions.",
        "price": 80,
        "category": "Meals",
        "is_veg": 1,
        "available": 1,
        "popular": 0,
        "special": 0,
        "featured": 0,
        "prep_mins": 8,
        "image": "/static/images/rajma_chawal.jpg",
    },
    {
        "id": "item-veg-noodles",
        "name": "Veg Hakka Noodles",
        "description": "Stir-fried noodles tossed with crisp vegetables, garlic, and light soy seasoning.",
        "price": 70,
        "category": "Meals",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 0,
        "featured": 0,
        "prep_mins": 9,
        "image": "/static/images/veg_noodles.jpg",
    },
    {
        "id": "item-grilled-sandwich",
        "name": "Grilled Veg Sandwich",
        "description": "Golden toasted triple-layer sandwich with spiced veggies, melted cheese, and mint chutney.",
        "price": 60,
        "category": "Snacks",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 0,
        "featured": 1,
        "prep_mins": 6,
        "image": "/static/images/grilled_sandwich.jpg",
    },
    {
        "id": "item-samosa",
        "name": "Crispy Samosa (2 pcs)",
        "description": "Flaky pastry triangles stuffed with spiced potato-pea filling, served with two chutneys.",
        "price": 30,
        "category": "Snacks",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 0,
        "featured": 0,
        "prep_mins": 4,
        "image": "/static/images/samosa.jpg",
    },
    {
        "id": "item-masala-maggi",
        "name": "Masala Maggi",
        "description": "Steaming campus-favorite masala noodles cooked with sweet corn, green peas, and butter.",
        "price": 45,
        "category": "Snacks",
        "is_veg": 1,
        "available": 1,
        "popular": 0,
        "special": 1,
        "featured": 0,
        "prep_mins": 6,
        "image": "/static/images/masala_maggi.jpg",
    },
    {
        "id": "item-filter-coffee",
        "name": "Filter Coffee",
        "description": "Authentic South Indian freshly brewed decoction coffee served frothy and piping hot.",
        "price": 20,
        "category": "Beverages",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 0,
        "featured": 0,
        "prep_mins": 3,
        "image": "/static/images/filter_coffee.jpg",
    },
    {
        "id": "item-masala-chai",
        "name": "Masala Chai",
        "description": "Fragrant Assam tea simmered with crushed ginger, green cardamom, and warm spices.",
        "price": 15,
        "category": "Beverages",
        "is_veg": 1,
        "available": 1,
        "popular": 0,
        "special": 0,
        "featured": 0,
        "prep_mins": 3,
        "image": "/static/images/masala_chai.jpg",
    },
    {
        "id": "item-cold-coffee",
        "name": "Iced Cold Coffee",
        "description": "Chilled espresso blended creamy with cold milk and topped with light cocoa foam.",
        "price": 45,
        "category": "Beverages",
        "is_veg": 1,
        "available": 1,
        "popular": 1,
        "special": 0,
        "featured": 1,
        "prep_mins": 4,
        "image": "/static/images/cold_coffee.jpg",
    },
    {
        "id": "item-mango-lassi",
        "name": "Mango Lassi",
        "description": "Thick chilled yogurt smoothie blended with sweet Alphonso mango pulp and pistachios.",
        "price": 50,
        "category": "Beverages",
        "is_veg": 1,
        "available": 1,
        "popular": 0,
        "special": 1,
        "featured": 0,
        "prep_mins": 4,
        "image": "/static/images/mango_lassi.jpg",
    },
]

DEFAULT_CROWD = {
    "level": "Moderate",
    "wait_minutes": 12,
    "active_counters": "3 of 4 counters open",
    "note": "Steady lunch flow. Pre-booking saves ~10 minutes at counter.",
}


def get_db():
    """Return a per-request SQLite connection with row_factory and foreign keys enabled."""
    if "db" not in g:
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        g.db = conn
    return g.db


def close_db(exception=None):
    """Close the per-request SQLite connection."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    """Create database tables if missing and seed initial catalog, crowd state, and admin user."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")

    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            phone TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('student', 'staff', 'admin')),
            department TEXT NOT NULL DEFAULT '',
            year_of_study TEXT NOT NULL DEFAULT 'Not applicable',
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS menu_items (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            price REAL NOT NULL,
            category TEXT NOT NULL,
            is_veg INTEGER NOT NULL DEFAULT 1,
            available INTEGER NOT NULL DEFAULT 1,
            popular INTEGER NOT NULL DEFAULT 0,
            special INTEGER NOT NULL DEFAULT 0,
            featured INTEGER NOT NULL DEFAULT 0,
            prep_mins INTEGER NOT NULL DEFAULT 6,
            image TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS cart_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
            qty INTEGER NOT NULL CHECK(qty > 0),
            UNIQUE(user_id, menu_item_id)
        );

        CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            customer_name TEXT NOT NULL,
            customer_email TEXT NOT NULL,
            customer_phone TEXT NOT NULL,
            customer_role TEXT NOT NULL,
            department TEXT NOT NULL DEFAULT '',
            total REAL NOT NULL,
            pickup_date TEXT NOT NULL,
            pickup_slot TEXT NOT NULL,
            instructions TEXT NOT NULL DEFAULT '',
            payment_method TEXT NOT NULL,
            payment_status TEXT NOT NULL DEFAULT 'Paid',
            upi_txn_ref TEXT NOT NULL DEFAULT '',
            utr_number TEXT NOT NULL DEFAULT '',
            razorpay_order_id TEXT NOT NULL DEFAULT '',
            razorpay_payment_id TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'Order placed',
            qr_token TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS payment_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            upi_id TEXT NOT NULL DEFAULT '',
            merchant_name TEXT NOT NULL DEFAULT 'CampusBite Canteen',
            razorpay_key_id TEXT NOT NULL DEFAULT '',
            razorpay_key_secret TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
            menu_item_id TEXT NOT NULL,
            name TEXT NOT NULL,
            price REAL NOT NULL,
            qty INTEGER NOT NULL,
            image TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS crowd_status (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            level TEXT NOT NULL,
            wait_minutes INTEGER NOT NULL,
            active_counters TEXT NOT NULL,
            note TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS food_reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            menu_item_id TEXT NOT NULL,
            item_name TEXT NOT NULL,
            rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
            comment TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(order_id, user_id, menu_item_id)
        );
        """
    )

    now = datetime.now().isoformat(timespec="seconds")

    # Migrate existing orders table if upgraded from earlier schema
    existing_order_cols = {
        r["name"] for r in conn.execute("PRAGMA table_info(orders)").fetchall()
    }
    for col_name, col_def in (
        ("upi_txn_ref", "TEXT NOT NULL DEFAULT ''"),
        ("utr_number", "TEXT NOT NULL DEFAULT ''"),
        ("razorpay_order_id", "TEXT NOT NULL DEFAULT ''"),
        ("razorpay_payment_id", "TEXT NOT NULL DEFAULT ''"),
    ):
        if col_name not in existing_order_cols:
            conn.execute(f"ALTER TABLE orders ADD COLUMN {col_name} {col_def}")

    # Seed payment settings (provide working default canteen UPI ID so QR/online pay works out of the box)
    default_upi = os.environ.get("CAMPUSBITE_UPI_ID", "campusbite@okicici").strip()
    pay_row = conn.execute("SELECT id, upi_id, razorpay_key_id FROM payment_settings WHERE id = 1").fetchone()
    if pay_row is None:
        conn.execute(
            """
            INSERT INTO payment_settings (
                id, upi_id, merchant_name, razorpay_key_id, razorpay_key_secret, updated_at
            ) VALUES (1, ?, ?, ?, ?, ?)
            """,
            (
                default_upi,
                os.environ.get("CAMPUSBITE_MERCHANT_NAME", "CampusBite Canteen").strip(),
                os.environ.get("RAZORPAY_KEY_ID", "").strip(),
                os.environ.get("RAZORPAY_KEY_SECRET", "").strip(),
                now,
            ),
        )
    elif not (pay_row["upi_id"] or "").strip() and not (pay_row["razorpay_key_id"] or "").strip():
        conn.execute(
            "UPDATE payment_settings SET upi_id = ?, updated_at = ? WHERE id = 1",
            (default_upi, now),
        )

    # Seed categories
    cat_count = conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0]
    if cat_count == 0:
        for cat in DEFAULT_CATEGORIES:
            conn.execute(
                "INSERT INTO categories (name, created_at) VALUES (?, ?)",
                (cat, now),
            )

    # Seed menu items
    menu_count = conn.execute("SELECT COUNT(*) FROM menu_items").fetchone()[0]
    if menu_count == 0:
        for item in DEFAULT_MENU:
            conn.execute(
                """
                INSERT INTO menu_items (
                    id, name, description, price, category, is_veg, available,
                    popular, special, featured, prep_mins, image, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item["id"],
                    item["name"],
                    item["description"],
                    item["price"],
                    item["category"],
                    item["is_veg"],
                    item["available"],
                    item["popular"],
                    item["special"],
                    item["featured"],
                    item["prep_mins"],
                    item["image"],
                    now,
                ),
            )

    # Seed crowd status
    crowd_row = conn.execute("SELECT id FROM crowd_status WHERE id = 1").fetchone()
    if crowd_row is None:
        conn.execute(
            """
            INSERT INTO crowd_status (id, level, wait_minutes, active_counters, note, updated_at)
            VALUES (1, ?, ?, ?, ?, ?)
            """,
            (
                DEFAULT_CROWD["level"],
                DEFAULT_CROWD["wait_minutes"],
                DEFAULT_CROWD["active_counters"],
                DEFAULT_CROWD["note"],
                now,
            ),
        )

    # Enforce strictly ONE Admin Mail ID (PRIMARY_ADMIN_EMAIL) and seed Staff / Student demo accounts
    admin_email = PRIMARY_ADMIN_EMAIL
    admin_password = os.environ.get("CAMPUSBITE_ADMIN_PASSWORD", "Admin@123")
    conn.execute(
        "UPDATE users SET role = 'staff' WHERE role = 'admin' AND LOWER(email) != ?",
        (admin_email,),
    )
    primary_admin = conn.execute(
        "SELECT id, role FROM users WHERE LOWER(email) = ?",
        (admin_email,),
    ).fetchone()
    if primary_admin is None:
        conn.execute(
            """
            INSERT INTO users (
                full_name, email, phone, role, department, year_of_study, password_hash, created_at
            ) VALUES (?, ?, ?, 'admin', ?, 'Not applicable', ?, ?)
            """,
            (
                "Canteen Manager",
                admin_email,
                "9900000001",
                "Administration & Staff",
                generate_password_hash(admin_password),
                now,
            ),
        )
    elif primary_admin["role"] != "admin":
        conn.execute("UPDATE users SET role = 'admin' WHERE id = ?", (primary_admin["id"],))

    staff_email = os.environ.get("CAMPUSBITE_STAFF_EMAIL", "staff@campusbite.edu").lower()
    staff_password = os.environ.get("CAMPUSBITE_STAFF_PASSWORD", "Staff@123")
    if conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (staff_email,)).fetchone() is None:
        conn.execute(
            """
            INSERT INTO users (
                full_name, email, phone, role, department, year_of_study, password_hash, created_at
            ) VALUES (?, ?, ?, 'staff', ?, 'Not applicable', ?, ?)
            """,
            (
                "Dr. Ramesh Rao",
                staff_email,
                "9900000002",
                "Administration & Staff",
                generate_password_hash(staff_password),
                now,
            ),
        )

    student_email = os.environ.get("CAMPUSBITE_STUDENT_EMAIL", "student@campusbite.edu").lower()
    student_password = os.environ.get("CAMPUSBITE_STUDENT_PASSWORD", "Student@123")
    if conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (student_email,)).fetchone() is None:
        conn.execute(
            """
            INSERT INTO users (
                full_name, email, phone, role, department, year_of_study, password_hash, created_at
            ) VALUES (?, ?, ?, 'student', ?, '3rd Year', ?, ?)
            """,
            (
                "Aarav Kumar",
                student_email,
                "9900000003",
                "Computer Science & Engg",
                generate_password_hash(student_password),
                now,
            ),
        )

    conn.commit()
    conn.close()


def serialize_user(row):
    """Convert a user SQLite row into a safe JSON-serializable dict without password_hash."""
    if not row:
        return None
    return {
        "id": row["id"],
        "fullName": row["full_name"],
        "email": row["email"],
        "phone": row["phone"],
        "role": row["role"],
        "department": row["department"],
        "year": row["year_of_study"],
        "createdAt": row["created_at"],
    }


def serialize_menu_item(row, rating_info=None):
    """Convert a menu_items SQLite row into frontend-compatible dict."""
    info = rating_info or {}
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "price": int(row["price"]) if float(row["price"]).is_integer() else float(row["price"]),
        "category": row["category"],
        "isVeg": bool(row["is_veg"]),
        "available": bool(row["available"]),
        "popular": bool(row["popular"]),
        "special": bool(row["special"]),
        "featured": bool(row["featured"]),
        "prepMins": int(row["prep_mins"]),
        "image": row["image"],
        "avgRating": float(info.get("avgRating", 0)),
        "reviewCount": int(info.get("reviewCount", 0)),
    }


def serialize_crowd(row):
    """Convert a crowd_status row into frontend-compatible dict."""
    return {
        "level": row["level"],
        "waitMinutes": int(row["wait_minutes"]),
        "activeCounters": row["active_counters"],
        "note": row["note"],
        "updatedAt": row["updated_at"],
    }


def serialize_payment_settings(row):
    """Convert payment_settings row into safe dict without exposing Razorpay secret."""
    upi_id = (row["upi_id"] or "").strip() if row else ""
    merchant_name = (row["merchant_name"] or "CampusBite Canteen").strip() if row else "CampusBite Canteen"
    rzp_key = (row["razorpay_key_id"] or "").strip() if row else ""
    rzp_secret = (row["razorpay_key_secret"] or "").strip() if row else ""
    return {
        "upiId": upi_id,
        "merchantName": merchant_name,
        "upiConfigured": bool(upi_id),
        "razorpayKeyId": rzp_key,
        "hasRazorpaySecret": bool(rzp_secret),
        "razorpayConfigured": bool(rzp_key and rzp_secret),
        "updatedAt": row["updated_at"] if row else "",
    }
