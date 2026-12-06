import base64
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from functools import wraps
from urllib.parse import quote

import qrcode
from flask import (
    Flask,
    g,
    jsonify,
    redirect,
    render_template,
    request,
    send_file,
    session,
    url_for,
)
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

from database import (
    BASE_DIR,
    DEPARTMENTS,
    ORDER_STAGES,
    PICKUP_SLOTS,
    PRIMARY_ADMIN_EMAIL,
    close_db,
    get_db,
    init_db,
    serialize_crowd,
    serialize_menu_item,
    serialize_payment_settings,
    serialize_user,
)

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get(
    "CAMPUSBITE_SECRET_KEY", "campusbite-flask-sqlite-secret-key-2026"
)
app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(days=14)
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024  # 5 MB upload limit
app.config["UPLOAD_FOLDER"] = os.path.join(BASE_DIR, "static", "uploads")
os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

app.teardown_appcontext(close_db)
init_db()

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_RE = re.compile(r"^\d{10}$")
UPI_VPA_RE = re.compile(r"^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9.\-]{2,64}$")
UTR_RE = re.compile(r"^[A-Za-z0-9]{10,35}$")
ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
VALID_PAYMENT_METHODS = {"UPI Payment", "Campus Card / Wallet", "Pay at Counter"}
VALID_PAYMENT_STATUSES = {
    "Awaiting UPI",
    "Verification Pending",
    "Paid",
    "Pay at Counter",
    "Failed",
}


def _build_upi_uri(upi_id, merchant_name, txn_ref, order_id, amount):
    return (
        f"upi://pay?pa={quote(upi_id)}"
        f"&pn={quote(merchant_name or 'CampusBite Canteen')}"
        f"&tr={quote(txn_ref)}"
        f"&tn={quote(f'CampusBite Order {order_id}')}"
        f"&am={float(amount):.2f}"
        f"&cu=INR"
    )


def _generate_qr_png(payload):
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(payload)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#28251f", back_color="#fffdf9")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def _get_public_payment_config(db):
    row = db.execute("SELECT * FROM payment_settings WHERE id = 1").fetchone()
    cfg = serialize_payment_settings(row)
    return {
        "upiConfigured": cfg["upiConfigured"],
        "upiId": cfg["upiId"],
        "merchantName": cfg["merchantName"],
        "razorpayConfigured": cfg["razorpayConfigured"],
        "razorpayKeyId": cfg["razorpayKeyId"] if cfg["razorpayConfigured"] else "",
    }


def _is_api_request():
    return request.path.startswith("/api/")


def _current_user_row():
    if hasattr(g, "current_user_row"):
        return g.current_user_row
    user_id = session.get("user_id")
    if not user_id:
        g.current_user_row = None
        return None
    db = get_db()
    row = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if row is None:
        session.clear()
    g.current_user_row = row
    return row


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user_row()
        if user is None:
            if _is_api_request():
                return jsonify({"ok": False, "message": "Authentication required."}), 401
            return redirect(url_for("home"))
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user_row()
        if user is None:
            if _is_api_request():
                return jsonify({"ok": False, "message": "Authentication required."}), 401
            return redirect(url_for("home"))
        if user["role"] != "admin" or user["email"].lower() != PRIMARY_ADMIN_EMAIL:
            if _is_api_request():
                return jsonify({"ok": False, "message": f"Admin access is restricted strictly to {PRIMARY_ADMIN_EMAIL}."}), 403
            return redirect(url_for("dashboard"))
        return fn(*args, **kwargs)

    return wrapper


def _get_cart_payload(db, user_id):
    rows = db.execute(
        """
        SELECT c.menu_item_id AS id, c.qty, m.name, m.price, m.image, m.is_veg, m.available
        FROM cart_items c
        JOIN menu_items m ON m.id = c.menu_item_id
        WHERE c.user_id = ?
        ORDER BY c.id ASC
        """,
        (user_id,),
    ).fetchall()
    items = [
        {
            "id": r["id"],
            "name": r["name"],
            "price": int(r["price"]) if float(r["price"]).is_integer() else float(r["price"]),
            "image": r["image"],
            "isVeg": bool(r["is_veg"]),
            "available": bool(r["available"]),
            "qty": int(r["qty"]),
        }
        for r in rows
    ]
    count = sum(i["qty"] for i in items)
    subtotal = sum(i["price"] * i["qty"] for i in items)
    return {
        "items": items,
        "count": count,
        "subtotal": subtotal,
        "platformFee": 0,
        "total": subtotal,
    }


def _get_item_rating_map(db):
    rows = db.execute(
        """
        SELECT menu_item_id, ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS review_count
        FROM food_reviews
        GROUP BY menu_item_id
        """
    ).fetchall()
    return {
        r["menu_item_id"]: {
            "avgRating": float(r["avg_rating"] or 0),
            "reviewCount": int(r["review_count"] or 0),
        }
        for r in rows
    }


def _serialize_order(db, order_row):
    item_rows = db.execute(
        """
        SELECT menu_item_id AS id, name, price, qty, image
        FROM order_items
        WHERE order_id = ?
        ORDER BY id ASC
        """,
        (order_row["id"],),
    ).fetchall()
    review_rows = db.execute(
        """
        SELECT id, menu_item_id, item_name, rating, comment, created_at, updated_at
        FROM food_reviews
        WHERE order_id = ?
        ORDER BY updated_at DESC
        """,
        (order_row["id"],),
    ).fetchall()
    review_map = {
        r["menu_item_id"]: {
            "id": r["id"],
            "menuItemId": r["menu_item_id"],
            "itemName": r["item_name"],
            "rating": int(r["rating"]),
            "comment": r["comment"],
            "createdAt": r["created_at"],
            "updatedAt": r["updated_at"],
        }
        for r in review_rows
    }
    items = [
        {
            "id": r["id"],
            "name": r["name"],
            "price": int(r["price"]) if float(r["price"]).is_integer() else float(r["price"]),
            "qty": int(r["qty"]),
            "image": r["image"],
            "review": review_map.get(r["id"]),
        }
        for r in item_rows
    ]
    total_val = order_row["total"]
    pay_cfg = db.execute("SELECT upi_id, merchant_name FROM payment_settings WHERE id = 1").fetchone()
    upi_id = (pay_cfg["upi_id"] or "").strip() if pay_cfg else ""
    merchant_name = (pay_cfg["merchant_name"] or "CampusBite Canteen").strip() if pay_cfg else "CampusBite Canteen"
    upi_txn_ref = order_row["upi_txn_ref"] or ""
    upi_intent_uri = (
        _build_upi_uri(upi_id, merchant_name, upi_txn_ref or order_row["id"], order_row["id"], total_val)
        if upi_id and order_row["payment_method"] == "UPI Payment"
        else ""
    )
    return {
        "id": order_row["id"],
        "userId": order_row["user_id"],
        "userType": order_row["customer_role"],
        "customerName": order_row["customer_name"],
        "email": order_row["customer_email"],
        "phone": order_row["customer_phone"],
        "department": order_row["department"],
        "items": items,
        "reviews": list(review_map.values()),
        "total": int(total_val) if float(total_val).is_integer() else float(total_val),
        "pickupDate": order_row["pickup_date"],
        "pickupSlot": order_row["pickup_slot"],
        "instructions": order_row["instructions"],
        "paymentMethod": order_row["payment_method"],
        "paymentStatus": order_row["payment_status"],
        "upiTxnRef": upi_txn_ref,
        "utrNumber": order_row["utr_number"] or "",
        "razorpayOrderId": order_row["razorpay_order_id"] or "",
        "razorpayPaymentId": order_row["razorpay_payment_id"] or "",
        "upiQrUrl": url_for("api_order_upi_qr", order_id=order_row["id"]) if upi_id else "",
        "upiIntentUri": upi_intent_uri,
        "status": order_row["status"],
        "qrToken": order_row["qr_token"],
        "qrUrl": url_for("order_qr_code", order_id=order_row["id"]),
        "createdAt": order_row["created_at"],
        "updatedAt": order_row["updated_at"],
    }


def _get_slots_with_load(db, target_date):
    rows = db.execute(
        """
        SELECT pickup_slot, COUNT(*) AS bookings
        FROM orders
        WHERE pickup_date = ?
        GROUP BY pickup_slot
        """,
        (target_date,),
    ).fetchall()
    counts = {r["pickup_slot"]: int(r["bookings"]) for r in rows}
    result = []
    for slot in PICKUP_SLOTS:
        booked = counts.get(slot["label"], 0)
        if booked >= 12:
            status = "Busy"
        elif booked >= 5:
            status = "Filling fast"
        elif booked == 0:
            status = "Fast slot"
        else:
            status = "Available"
        result.append(
            {
                "id": slot["id"],
                "label": slot["label"],
                "tag": slot["tag"],
                "bookings": booked,
                "status": status,
            }
        )
    return result


def _generate_order_id(db):
    year = datetime.now().year
    for _ in range(15):
        candidate = f"CB-{year}-{secrets.randbelow(9000) + 1000}"
        exists = db.execute("SELECT 1 FROM orders WHERE id = ?", (candidate,)).fetchone()
        if not exists:
            return candidate
    return f"CB-{year}-{secrets.token_hex(3).upper()}"


# ----------------------------
# HTML Page Routes
# ----------------------------
@app.route("/")
@app.route("/login")
def home():
    user = _current_user_row()
    if user is not None:
        return redirect(url_for("admin_dashboard") if user["role"] == "admin" else url_for("dashboard"))
    return render_template("login.html")


@app.route("/register")
def register():
    user = _current_user_row()
    if user is not None:
        return redirect(url_for("admin_dashboard") if user["role"] == "admin" else url_for("dashboard"))
    return render_template("register.html")


@app.route("/dashboard")
@login_required
def dashboard():
    return render_template("dashboard.html", active_page="dashboard")


@app.route("/menu")
@login_required
def menu():
    return render_template("menu.html", active_page="menu")


@app.route("/cart")
@login_required
def cart():
    return render_template("cart.html", active_page="cart")


@app.route("/checkout")
@login_required
def checkout():
    return render_template("checkout.html", active_page="checkout")


@app.route("/track-order")
@app.route("/track-order/<order_id>")
@login_required
def track_order(order_id=None):
    return render_template("track_order.html", active_page="track_order", order_id=order_id)


@app.route("/orders")
@login_required
def orders():
    return render_template("orders.html", active_page="orders")


@app.route("/profile")
@login_required
def profile():
    return render_template("profile.html", active_page="profile")


@app.route("/admin")
@admin_required
def admin_dashboard():
    return render_template("admin/dashboard.html", active_page="admin_dashboard")


@app.route("/admin/menu")
@admin_required
def admin_menu():
    return render_template("admin/menu.html", active_page="admin_menu")


@app.route("/admin/orders")
@admin_required
def admin_orders():
    return render_template("admin/orders.html", active_page="admin_orders")


@app.route("/admin/crowd")
@admin_required
def admin_crowd():
    return render_template("admin/crowd.html", active_page="admin_crowd")


@app.route("/admin/payments")
@admin_required
def admin_payments():
    return render_template("admin/payments.html", active_page="admin_payments")


@app.route("/admin/users")
@admin_required
def admin_users():
    return render_template("admin/users.html", active_page="admin_users")


# ----------------------------
# Health & Bootstrap API
# ----------------------------
@app.route("/api/health", methods=["GET"])
def api_health():
    db = get_db()
    db.execute("SELECT 1").fetchone()
    return jsonify({"ok": True, "service": "CampusBite", "database": "sqlite"})


@app.route("/api/bootstrap", methods=["GET"])
@login_required
def api_bootstrap():
    db = get_db()
    user = _current_user_row()
    today = datetime.now().strftime("%Y-%m-%d")

    menu_rows = db.execute("SELECT * FROM menu_items ORDER BY created_at DESC, name ASC").fetchall()
    cat_rows = db.execute("SELECT name FROM categories ORDER BY id ASC").fetchall()
    crowd_row = db.execute("SELECT * FROM crowd_status WHERE id = 1").fetchone()
    rating_map = _get_item_rating_map(db)

    return jsonify(
        {
            "ok": True,
            "user": serialize_user(user),
            "menu": [serialize_menu_item(r, rating_map.get(r["id"])) for r in menu_rows],
            "categories": [r["name"] for r in cat_rows],
            "crowd": serialize_crowd(crowd_row),
            "cart": _get_cart_payload(db, user["id"]),
            "slots": _get_slots_with_load(db, today),
            "orderStages": ORDER_STAGES,
            "departments": DEPARTMENTS,
            "paymentConfig": _get_public_payment_config(db),
        }
    )


# ----------------------------
# Authentication & Profile APIs
# ----------------------------
@app.route("/api/auth/register", methods=["POST"])
def api_register():
    data = request.get_json(silent=True) or {}
    role = str(data.get("role", "student")).strip().lower()
    full_name = str(data.get("fullName", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    phone = re.sub(r"[\s-]+", "", str(data.get("phone", "")).strip())
    department = str(data.get("department", "")).strip()
    year_of_study = str(data.get("year", "Not applicable")).strip() or "Not applicable"
    password = str(data.get("password", ""))

    if role not in ("student", "staff"):
        return jsonify({"ok": False, "message": "Registration is available for Students and Staff only."}), 400
    if len(full_name) < 2:
        return jsonify({"ok": False, "message": "Please enter your full name."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"ok": False, "message": "Please enter a valid Mail ID."}), 400
    if not PHONE_RE.match(phone):
        return jsonify({"ok": False, "message": "Please enter a valid 10-digit mobile number."}), 400
    if department not in DEPARTMENTS:
        return jsonify({"ok": False, "message": "Please select a valid department."}), 400
    if role == "student" and not year_of_study:
        return jsonify({"ok": False, "message": "Please select your year of study."}), 400
    if role == "staff":
        year_of_study = "Not applicable"
    if len(password) < 8:
        return jsonify({"ok": False, "message": "Password must be at least 8 characters long."}), 400

    db = get_db()
    existing = db.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
    if existing:
        return jsonify({"ok": False, "message": "An account with this Mail ID already exists."}), 409

    now = datetime.now().isoformat(timespec="seconds")
    cursor = db.execute(
        """
        INSERT INTO users (full_name, email, phone, role, department, year_of_study, password_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (full_name, email, phone, role, department, year_of_study, generate_password_hash(password), now),
    )
    db.commit()

    user_row = db.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
    session.clear()
    session["user_id"] = user_row["id"]
    session["role"] = user_row["role"]

    return (
        jsonify(
            {
                "ok": True,
                "user": serialize_user(user_row),
                "redirect": url_for("dashboard"),
            }
        ),
        201,
    )


@app.route("/api/auth/login", methods=["POST"])
def api_login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    selected_role = str(data.get("role", "")).strip().lower()
    remember = bool(data.get("remember", False))

    if not EMAIL_RE.match(email):
        return jsonify({"ok": False, "message": "Enter a valid registered Mail ID."}), 400
    if not password:
        return jsonify({"ok": False, "message": "Enter your password."}), 400
    if selected_role and selected_role not in ("student", "staff", "admin"):
        return jsonify({"ok": False, "message": "Select a valid login portal (Student, Staff, or Admin)."}), 400

    db = get_db()
    user_row = db.execute("SELECT * FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
    if user_row is None or not check_password_hash(user_row["password_hash"], password):
        return jsonify({"ok": False, "message": "Invalid Mail ID or password."}), 401

    if selected_role and user_row["role"] != selected_role:
        role_label = user_row["role"].capitalize()
        return (
            jsonify(
                {
                    "ok": False,
                    "suggestedRole": user_row["role"],
                    "message": f"This Mail ID is registered as {role_label}. Please switch to the {role_label} login tab.",
                }
            ),
            403,
        )

    if (selected_role == "admin" or user_row["role"] == "admin") and user_row["email"].lower() != PRIMARY_ADMIN_EMAIL:
        return (
            jsonify(
                {
                    "ok": False,
                    "message": f"Admin access is restricted strictly to {PRIMARY_ADMIN_EMAIL}.",
                }
            ),
            403,
        )

    session.clear()
    session.permanent = remember
    session["user_id"] = user_row["id"]
    session["role"] = user_row["role"]

    redirect_url = url_for("admin_dashboard") if user_row["role"] == "admin" else url_for("dashboard")
    return jsonify({"ok": True, "user": serialize_user(user_row), "redirect": redirect_url})


@app.route("/api/auth/logout", methods=["POST"])
def api_logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/auth/reset-password", methods=["POST"])
def api_reset_password():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    phone = re.sub(r"[\s-]+", "", str(data.get("phone", "")).strip())
    new_password = str(data.get("newPassword", ""))

    if not EMAIL_RE.match(email) or not PHONE_RE.match(phone):
        return jsonify({"ok": False, "message": "Enter your registered Mail ID and 10-digit mobile number."}), 400
    if len(new_password) < 8:
        return jsonify({"ok": False, "message": "New password must be at least 8 characters long."}), 400

    db = get_db()
    user_row = db.execute(
        "SELECT * FROM users WHERE LOWER(email) = ? AND phone = ?",
        (email, phone),
    ).fetchone()
    if user_row is None:
        return jsonify({"ok": False, "message": "No account matched that Mail ID and mobile number."}), 404

    db.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (generate_password_hash(new_password), user_row["id"]),
    )
    db.commit()
    return jsonify({"ok": True, "message": "Password updated. You can now sign in with your new password."})


@app.route("/api/auth/me", methods=["GET"])
@login_required
def api_me():
    return jsonify({"ok": True, "user": serialize_user(_current_user_row())})


@app.route("/api/profile", methods=["PUT"])
@login_required
def api_update_profile():
    user = _current_user_row()
    data = request.get_json(silent=True) or {}

    full_name = str(data.get("fullName", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    phone = re.sub(r"[\s-]+", "", str(data.get("phone", "")).strip())
    department = str(data.get("department", "")).strip()
    year_of_study = str(data.get("year", user["year_of_study"])).strip() or "Not applicable"

    if len(full_name) < 2:
        return jsonify({"ok": False, "message": "Enter your full name."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"ok": False, "message": "Enter a valid Mail ID."}), 400
    if not PHONE_RE.match(phone):
        return jsonify({"ok": False, "message": "Enter a 10-digit mobile number."}), 400
    if department not in DEPARTMENTS:
        return jsonify({"ok": False, "message": "Select a valid department."}), 400
    if user["role"] != "student":
        year_of_study = "Not applicable"
    if user["role"] == "admin" and email != PRIMARY_ADMIN_EMAIL:
        return jsonify({"ok": False, "message": f"The single Admin Mail ID is locked to {PRIMARY_ADMIN_EMAIL}."}), 400

    db = get_db()
    conflict = db.execute(
        "SELECT id FROM users WHERE LOWER(email) = ? AND id != ?",
        (email, user["id"]),
    ).fetchone()
    if conflict:
        return jsonify({"ok": False, "message": "Another account is already using this Mail ID."}), 409

    db.execute(
        """
        UPDATE users
        SET full_name = ?, email = ?, phone = ?, department = ?, year_of_study = ?
        WHERE id = ?
        """,
        (full_name, email, phone, department, year_of_study, user["id"]),
    )
    db.commit()
    updated = db.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    return jsonify({"ok": True, "user": serialize_user(updated)})


@app.route("/api/profile/password", methods=["PUT"])
@login_required
def api_change_password():
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    current_password = str(data.get("currentPassword", ""))
    new_password = str(data.get("newPassword", ""))

    if not check_password_hash(user["password_hash"], current_password):
        return jsonify({"ok": False, "message": "Current password is incorrect."}), 400
    if len(new_password) < 8:
        return jsonify({"ok": False, "message": "New password must be at least 8 characters."}), 400

    db = get_db()
    db.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (generate_password_hash(new_password), user["id"]),
    )
    db.commit()
    return jsonify({"ok": True, "message": "Password changed successfully."})


# ----------------------------
# Menu & Category APIs
# ----------------------------
@app.route("/api/categories", methods=["GET"])
@login_required
def api_get_categories():
    db = get_db()
    rows = db.execute("SELECT name FROM categories ORDER BY id ASC").fetchall()
    return jsonify({"ok": True, "categories": [r["name"] for r in rows]})


@app.route("/api/categories", methods=["POST"])
@admin_required
def api_create_category():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    if not name or len(name) > 40:
        return jsonify({"ok": False, "message": "Provide a valid category name (1–40 chars)."}), 400

    db = get_db()
    existing = db.execute("SELECT name FROM categories WHERE LOWER(name) = ?", (name.lower(),)).fetchone()
    if existing:
        return jsonify({"ok": False, "message": f'Category "{existing["name"]}" already exists.'}), 409

    now = datetime.now().isoformat(timespec="seconds")
    db.execute("INSERT INTO categories (name, created_at) VALUES (?, ?)", (name, now))
    db.commit()
    rows = db.execute("SELECT name FROM categories ORDER BY id ASC").fetchall()
    return jsonify({"ok": True, "categories": [r["name"] for r in rows]}), 201


@app.route("/api/menu", methods=["GET"])
@login_required
def api_get_menu():
    db = get_db()
    category = request.args.get("category", "").strip()
    veg_only = request.args.get("veg", "").strip() == "1"
    query = request.args.get("q", "").strip().lower()

    sql = "SELECT * FROM menu_items WHERE 1=1"
    params = []
    if category and category.lower() != "all":
        sql += " AND LOWER(category) = ?"
        params.append(category.lower())
    if veg_only:
        sql += " AND is_veg = 1"
    if query:
        sql += " AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?)"
        like = f"%{query}%"
        params.extend([like, like, like])
    sql += " ORDER BY available DESC, popular DESC, name ASC"

    rows = db.execute(sql, params).fetchall()
    rating_map = _get_item_rating_map(db)
    return jsonify({"ok": True, "items": [serialize_menu_item(r, rating_map.get(r["id"])) for r in rows]})


@app.route("/api/upload-image", methods=["POST"])
@admin_required
def api_upload_image():
    if "file" not in request.files:
        return jsonify({"ok": False, "message": "No image file provided."}), 400
    file = request.files["file"]
    if not file or not file.filename:
        return jsonify({"ok": False, "message": "No image selected."}), 400

    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        return jsonify({"ok": False, "message": "Unsupported image format. Use PNG, JPG, WEBP, or GIF."}), 400

    safe_name = f"{secrets.token_hex(6)}_{secure_filename(file.filename)}"
    save_path = os.path.join(app.config["UPLOAD_FOLDER"], safe_name)
    file.save(save_path)
    return jsonify({"ok": True, "imageUrl": f"/static/uploads/{safe_name}"}), 201


@app.route("/api/menu", methods=["POST"])
@admin_required
def api_create_menu_item():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    description = str(data.get("description", "")).strip() or "Freshly prepared campus canteen dish."
    category = str(data.get("category", "Snacks")).strip()
    image = str(data.get("image", "/static/images/masala_dosa.jpg")).strip() or "/static/images/masala_dosa.jpg"

    try:
        price = float(data.get("price", 0))
        prep_mins = int(data.get("prepMins", 6))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "message": "Price and prep time must be valid numbers."}), 400

    if not name or price <= 0:
        return jsonify({"ok": False, "message": "Provide a valid dish name and positive price."}), 400

    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "dish"
    item_id = f"item-{slug}-{secrets.token_hex(2)}"
    now = datetime.now().isoformat(timespec="seconds")

    is_veg = 1 if data.get("isVeg", True) else 0
    available = 1 if data.get("available", True) else 0
    popular = 1 if data.get("popular", False) else 0
    special = 1 if data.get("special", False) else 0
    featured = 1 if data.get("featured", special) else 0

    db = get_db()
    db.execute(
        """
        INSERT INTO menu_items (
            id, name, description, price, category, is_veg, available,
            popular, special, featured, prep_mins, image, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            item_id,
            name,
            description,
            price,
            category,
            is_veg,
            available,
            popular,
            special,
            featured,
            max(1, prep_mins),
            image,
            now,
        ),
    )
    db.commit()
    row = db.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
    return jsonify({"ok": True, "item": serialize_menu_item(row)}), 201


@app.route("/api/menu/<item_id>", methods=["PUT"])
@admin_required
def api_update_menu_item(item_id):
    db = get_db()
    existing = db.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
    if existing is None:
        return jsonify({"ok": False, "message": "Menu item not found."}), 404

    data = request.get_json(silent=True) or {}
    name = str(data.get("name", existing["name"])).strip()
    description = str(data.get("description", existing["description"])).strip()
    category = str(data.get("category", existing["category"])).strip()
    image = str(data.get("image", existing["image"])).strip() or existing["image"]

    try:
        price = float(data.get("price", existing["price"]))
        prep_mins = int(data.get("prepMins", existing["prep_mins"]))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "message": "Price and prep time must be valid numbers."}), 400

    if not name or price <= 0:
        return jsonify({"ok": False, "message": "Dish name and positive price are required."}), 400

    is_veg = int(bool(data["isVeg"])) if "isVeg" in data else existing["is_veg"]
    available = int(bool(data["available"])) if "available" in data else existing["available"]
    popular = int(bool(data["popular"])) if "popular" in data else existing["popular"]
    special = int(bool(data["special"])) if "special" in data else existing["special"]
    featured = int(bool(data["featured"])) if "featured" in data else special

    db.execute(
        """
        UPDATE menu_items
        SET name = ?, description = ?, price = ?, category = ?, is_veg = ?,
            available = ?, popular = ?, special = ?, featured = ?, prep_mins = ?, image = ?
        WHERE id = ?
        """,
        (
            name,
            description,
            price,
            category,
            is_veg,
            available,
            popular,
            special,
            featured,
            max(1, prep_mins),
            image,
            item_id,
        ),
    )
    db.commit()
    updated = db.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
    return jsonify({"ok": True, "item": serialize_menu_item(updated)})


@app.route("/api/menu/<item_id>", methods=["DELETE"])
@admin_required
def api_delete_menu_item(item_id):
    db = get_db()
    existing = db.execute("SELECT id FROM menu_items WHERE id = ?", (item_id,)).fetchone()
    if existing is None:
        return jsonify({"ok": False, "message": "Menu item not found."}), 404
    db.execute("DELETE FROM menu_items WHERE id = ?", (item_id,))
    db.commit()
    return jsonify({"ok": True})


# ----------------------------
# Cart APIs
# ----------------------------
@app.route("/api/cart", methods=["GET"])
@login_required
def api_get_cart():
    user = _current_user_row()
    return jsonify({"ok": True, "cart": _get_cart_payload(get_db(), user["id"])})


@app.route("/api/cart", methods=["POST"])
@login_required
def api_add_to_cart():
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    item_id = str(data.get("itemId", "")).strip()
    try:
        qty = int(data.get("qty", 1))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "message": "Quantity must be a positive integer."}), 400
    if qty <= 0:
        return jsonify({"ok": False, "message": "Quantity must be at least 1."}), 400

    db = get_db()
    item = db.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
    if item is None:
        return jsonify({"ok": False, "message": "Dish not found."}), 404
    if not item["available"]:
        return jsonify({"ok": False, "message": "Item is currently sold out."}), 400

    existing = db.execute(
        "SELECT id, qty FROM cart_items WHERE user_id = ? AND menu_item_id = ?",
        (user["id"], item_id),
    ).fetchone()
    if existing:
        db.execute(
            "UPDATE cart_items SET qty = ? WHERE id = ?",
            (existing["qty"] + qty, existing["id"]),
        )
    else:
        db.execute(
            "INSERT INTO cart_items (user_id, menu_item_id, qty) VALUES (?, ?, ?)",
            (user["id"], item_id, qty),
        )
    db.commit()
    return jsonify(
        {
            "ok": True,
            "item": serialize_menu_item(item),
            "cart": _get_cart_payload(db, user["id"]),
        }
    )


@app.route("/api/cart/<item_id>", methods=["PUT"])
@login_required
def api_update_cart_item(item_id):
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    db = get_db()
    existing = db.execute(
        "SELECT id, qty FROM cart_items WHERE user_id = ? AND menu_item_id = ?",
        (user["id"], item_id),
    ).fetchone()
    if existing is None:
        return jsonify({"ok": False, "message": "Item not in cart."}), 404

    if "delta" in data:
        new_qty = existing["qty"] + int(data["delta"])
    elif "qty" in data:
        new_qty = int(data["qty"])
    else:
        return jsonify({"ok": False, "message": "Provide qty or delta."}), 400

    if new_qty <= 0:
        db.execute("DELETE FROM cart_items WHERE id = ?", (existing["id"],))
    else:
        db.execute("UPDATE cart_items SET qty = ? WHERE id = ?", (new_qty, existing["id"]))
    db.commit()
    return jsonify({"ok": True, "cart": _get_cart_payload(db, user["id"])})


@app.route("/api/cart/<item_id>", methods=["DELETE"])
@login_required
def api_remove_cart_item(item_id):
    user = _current_user_row()
    db = get_db()
    db.execute(
        "DELETE FROM cart_items WHERE user_id = ? AND menu_item_id = ?",
        (user["id"], item_id),
    )
    db.commit()
    return jsonify({"ok": True, "cart": _get_cart_payload(db, user["id"])})


@app.route("/api/cart", methods=["DELETE"])
@login_required
def api_clear_cart():
    user = _current_user_row()
    db = get_db()
    db.execute("DELETE FROM cart_items WHERE user_id = ?", (user["id"],))
    db.commit()
    return jsonify({"ok": True, "cart": _get_cart_payload(db, user["id"])})


# ----------------------------
# Slots & Crowd APIs
# ----------------------------
@app.route("/api/slots", methods=["GET"])
@login_required
def api_slots():
    target_date = request.args.get("date") or datetime.now().strftime("%Y-%m-%d")
    return jsonify({"ok": True, "date": target_date, "slots": _get_slots_with_load(get_db(), target_date)})


@app.route("/api/crowd", methods=["GET"])
@login_required
def api_get_crowd():
    row = get_db().execute("SELECT * FROM crowd_status WHERE id = 1").fetchone()
    return jsonify({"ok": True, "crowd": serialize_crowd(row)})


@app.route("/api/crowd", methods=["PUT"])
@admin_required
def api_update_crowd():
    data = request.get_json(silent=True) or {}
    level = str(data.get("level", "Moderate")).strip()
    if level not in ("Quiet", "Moderate", "Busy"):
        return jsonify({"ok": False, "message": "Crowd level must be Quiet, Moderate, or Busy."}), 400
    try:
        wait_minutes = max(1, min(120, int(data.get("waitMinutes", 10))))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "message": "Wait minutes must be a number."}), 400

    active_counters = str(data.get("activeCounters", "3 of 4 counters open")).strip() or "3 of 4 counters open"
    note = str(data.get("note", "")).strip()
    now = datetime.now().isoformat(timespec="seconds")

    db = get_db()
    db.execute(
        """
        UPDATE crowd_status
        SET level = ?, wait_minutes = ?, active_counters = ?, note = ?, updated_at = ?
        WHERE id = 1
        """,
        (level, wait_minutes, active_counters, note, now),
    )
    db.commit()
    row = db.execute("SELECT * FROM crowd_status WHERE id = 1").fetchone()
    return jsonify({"ok": True, "crowd": serialize_crowd(row)})


# ----------------------------
# Orders & Python QR Pass APIs
# ----------------------------
@app.route("/api/orders", methods=["GET"])
@login_required
def api_get_orders():
    user = _current_user_row()
    db = get_db()
    status_filter = request.args.get("status", "").strip()
    query = request.args.get("q", "").strip().lower()

    sql = "SELECT * FROM orders WHERE 1=1"
    params = []

    if user["role"] != "admin":
        sql += " AND user_id = ?"
        params.append(user["id"])

    if status_filter and status_filter.lower() != "all":
        sql += " AND status = ?"
        params.append(status_filter)

    if query:
        sql += " AND (LOWER(id) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(customer_email) LIKE ? OR LOWER(customer_role) LIKE ?)"
        like = f"%{query}%"
        params.extend([like, like, like, like])

    sql += " ORDER BY created_at DESC"
    rows = db.execute(sql, params).fetchall()
    return jsonify({"ok": True, "orders": [_serialize_order(db, r) for r in rows]})


@app.route("/api/orders/<order_id>", methods=["GET"])
@login_required
def api_get_single_order(order_id):
    user = _current_user_row()
    db = get_db()
    row = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if row is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and row["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403
    return jsonify({"ok": True, "order": _serialize_order(db, row)})


@app.route("/api/orders", methods=["POST"])
@login_required
def api_place_order():
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    pickup_date = str(data.get("pickupDate", "")).strip()
    pickup_slot = str(data.get("pickupSlot", "")).strip()
    instructions = str(data.get("instructions", "")).strip()
    payment_method = str(data.get("paymentMethod", "UPI Payment")).strip()

    try:
        parsed_date = datetime.strptime(pickup_date, "%Y-%m-%d").date()
    except ValueError:
        return jsonify({"ok": False, "message": "Choose a valid pickup date (YYYY-MM-DD)."}), 400

    today_date = datetime.now().date()
    if parsed_date < today_date or parsed_date > today_date + timedelta(days=7):
        return jsonify({"ok": False, "message": "Pickup date must be between today and 7 days ahead."}), 400

    valid_slot_labels = {s["label"] for s in PICKUP_SLOTS}
    if pickup_slot not in valid_slot_labels:
        return jsonify({"ok": False, "message": "Select a valid 15-minute pickup slot."}), 400

    if payment_method not in VALID_PAYMENT_METHODS:
        payment_method = "UPI Payment"

    db = get_db()
    cart_rows = db.execute(
        """
        SELECT c.menu_item_id, c.qty, m.name, m.price, m.image, m.available
        FROM cart_items c
        JOIN menu_items m ON m.id = c.menu_item_id
        WHERE c.user_id = ?
        """,
        (user["id"],),
    ).fetchall()

    if not cart_rows:
        return jsonify({"ok": False, "message": "Your cart is empty."}), 400

    unavailable = [r["name"] for r in cart_rows if not r["available"]]
    if unavailable:
        return (
            jsonify(
                {
                    "ok": False,
                    "message": f"Some items in your cart are sold out: {', '.join(unavailable)}.",
                }
            ),
            400,
        )

    total = sum(float(r["price"]) * int(r["qty"]) for r in cart_rows)
    order_id = _generate_order_id(db)
    qr_token = f"CBQR-{secrets.token_hex(6).upper()}"
    now = datetime.now().isoformat(timespec="seconds")

    if payment_method == "UPI Payment":
        payment_status = "Awaiting UPI"
        upi_txn_ref = f"CBTXN{datetime.now().strftime('%y%m%d')}{secrets.token_hex(4).upper()}"
    elif payment_method == "Pay at Counter":
        payment_status = "Pay at Counter"
        upi_txn_ref = ""
    else:
        payment_status = "Paid"
        upi_txn_ref = ""

    db.execute(
        """
        INSERT INTO orders (
            id, user_id, customer_name, customer_email, customer_phone,
            customer_role, department, total, pickup_date, pickup_slot,
            instructions, payment_method, payment_status, upi_txn_ref,
            status, qr_token, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Order placed', ?, ?, ?)
        """,
        (
            order_id,
            user["id"],
            user["full_name"],
            user["email"],
            user["phone"],
            user["role"],
            user["department"],
            total,
            pickup_date,
            pickup_slot,
            instructions,
            payment_method,
            payment_status,
            upi_txn_ref,
            qr_token,
            now,
            now,
        ),
    )

    for item in cart_rows:
        db.execute(
            """
            INSERT INTO order_items (order_id, menu_item_id, name, price, qty, image)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                order_id,
                item["menu_item_id"],
                item["name"],
                item["price"],
                item["qty"],
                item["image"],
            ),
        )

    db.execute("DELETE FROM cart_items WHERE user_id = ?", (user["id"],))
    db.commit()

    order_row = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return (
        jsonify(
            {
                "ok": True,
                "order": _serialize_order(db, order_row),
                "cart": _get_cart_payload(db, user["id"]),
            }
        ),
        201,
    )


@app.route("/api/orders/<order_id>/reorder", methods=["POST"])
@login_required
def api_reorder(order_id):
    user = _current_user_row()
    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403

    order_items = db.execute(
        "SELECT menu_item_id, qty FROM order_items WHERE order_id = ?",
        (order_id,),
    ).fetchall()

    added = 0
    skipped = 0
    for oi in order_items:
        live_item = db.execute(
            "SELECT id, available FROM menu_items WHERE id = ?",
            (oi["menu_item_id"],),
        ).fetchone()
        if live_item and live_item["available"]:
            existing = db.execute(
                "SELECT id, qty FROM cart_items WHERE user_id = ? AND menu_item_id = ?",
                (user["id"], live_item["id"]),
            ).fetchone()
            if existing:
                db.execute(
                    "UPDATE cart_items SET qty = ? WHERE id = ?",
                    (existing["qty"] + int(oi["qty"]), existing["id"]),
                )
            else:
                db.execute(
                    "INSERT INTO cart_items (user_id, menu_item_id, qty) VALUES (?, ?, ?)",
                    (user["id"], live_item["id"], int(oi["qty"])),
                )
            added += int(oi["qty"])
        else:
            skipped += 1

    db.commit()
    return jsonify(
        {
            "ok": True,
            "added": added,
            "skipped": skipped,
            "cart": _get_cart_payload(db, user["id"]),
        }
    )


@app.route("/api/orders/<order_id>/status", methods=["PATCH"])
@admin_required
def api_update_order_status(order_id):
    data = request.get_json(silent=True) or {}
    new_status = str(data.get("status", "")).strip()
    if new_status not in ORDER_STAGES:
        return jsonify({"ok": False, "message": "Invalid order status."}), 400

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404

    now = datetime.now().isoformat(timespec="seconds")
    payment_status = "Paid" if new_status == "Collected" else order["payment_status"]
    db.execute(
        "UPDATE orders SET status = ?, payment_status = ?, updated_at = ? WHERE id = ?",
        (new_status, payment_status, now, order_id),
    )
    db.commit()

    updated = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return jsonify({"ok": True, "order": _serialize_order(db, updated)})


@app.route("/api/orders/verify-qr", methods=["POST"])
@admin_required
def api_verify_qr():
    data = request.get_json(silent=True) or {}
    raw_code = str(data.get("code", "")).strip()
    mark_collected = bool(data.get("markCollected", False))
    if not raw_code:
        return jsonify({"ok": False, "message": "Enter an Order ID or QR Token to verify."}), 400

    order_id_candidate = raw_code
    token_candidate = raw_code
    if "ORDER:" in raw_code:
        m_order = re.search(r"ORDER:([^|\s]+)", raw_code)
        if m_order:
            order_id_candidate = m_order.group(1)
    if "TOKEN:" in raw_code:
        m_token = re.search(r"TOKEN:([^|\s]+)", raw_code)
        if m_token:
            token_candidate = m_token.group(1)

    db = get_db()
    row = db.execute(
        "SELECT * FROM orders WHERE UPPER(id) = UPPER(?) OR UPPER(qr_token) = UPPER(?)",
        (order_id_candidate, token_candidate),
    ).fetchone()
    if row is None:
        return jsonify({"ok": False, "message": "No matching order found for that QR pass / Order ID."}), 404

    if mark_collected and row["status"] != "Collected":
        now = datetime.now().isoformat(timespec="seconds")
        db.execute(
            "UPDATE orders SET status = 'Collected', payment_status = 'Paid', updated_at = ? WHERE id = ?",
            (now, row["id"]),
        )
        db.commit()
        row = db.execute("SELECT * FROM orders WHERE id = ?", (row["id"],)).fetchone()

    return jsonify({"ok": True, "order": _serialize_order(db, row)})


@app.route("/api/orders/<order_id>/qr", methods=["GET"])
@login_required
def order_qr_code(order_id):
    user = _current_user_row()
    db = get_db()
    row = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if row is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and row["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403

    payload = (
        f"CAMPUSBITE|ORDER:{row['id']}|TOKEN:{row['qr_token']}"
        f"|USER:{row['customer_email']}|DATE:{row['pickup_date']}|SLOT:{row['pickup_slot']}"
    )
    return send_file(_generate_qr_png(payload), mimetype="image/png")


# ----------------------------
# UPI & Razorpay Online Payment APIs
# ----------------------------
@app.route("/api/payments/config", methods=["GET"])
@login_required
def api_payment_config():
    return jsonify({"ok": True, "paymentConfig": _get_public_payment_config(get_db())})


@app.route("/api/admin/payment-settings", methods=["GET"])
@admin_required
def api_get_admin_payment_settings():
    row = get_db().execute("SELECT * FROM payment_settings WHERE id = 1").fetchone()
    return jsonify({"ok": True, "settings": serialize_payment_settings(row)})


@app.route("/api/admin/payment-settings", methods=["PUT"])
@admin_required
def api_update_admin_payment_settings():
    data = request.get_json(silent=True) or {}
    upi_id = str(data.get("upiId", "")).strip()
    merchant_name = str(data.get("merchantName", "CampusBite Canteen")).strip() or "CampusBite Canteen"
    rzp_key_id = str(data.get("razorpayKeyId", "")).strip()
    rzp_key_secret = str(data.get("razorpayKeySecret", "")).strip()
    clear_secret = bool(data.get("clearRazorpaySecret", False))

    if upi_id and not UPI_VPA_RE.match(upi_id):
        return (
            jsonify(
                {
                    "ok": False,
                    "message": "Enter a valid UPI ID (e.g., canteen@okicici or merchant@ybl).",
                }
            ),
            400,
        )

    db = get_db()
    existing = db.execute("SELECT * FROM payment_settings WHERE id = 1").fetchone()
    next_secret = "" if clear_secret else (rzp_key_secret or (existing["razorpay_key_secret"] if existing else ""))
    now = datetime.now().isoformat(timespec="seconds")

    db.execute(
        """
        UPDATE payment_settings
        SET upi_id = ?, merchant_name = ?, razorpay_key_id = ?, razorpay_key_secret = ?, updated_at = ?
        WHERE id = 1
        """,
        (upi_id, merchant_name, rzp_key_id, next_secret, now),
    )
    db.commit()
    updated = db.execute("SELECT * FROM payment_settings WHERE id = 1").fetchone()
    return jsonify({"ok": True, "settings": serialize_payment_settings(updated)})


@app.route("/api/admin/upi-preview-qr", methods=["GET"])
@admin_required
def api_admin_upi_preview_qr():
    row = get_db().execute("SELECT upi_id, merchant_name FROM payment_settings WHERE id = 1").fetchone()
    upi_id = (row["upi_id"] or "").strip() if row else ""
    if not upi_id:
        return jsonify({"ok": False, "message": "Merchant UPI ID is not configured."}), 400
    merchant_name = (row["merchant_name"] or "CampusBite Canteen").strip()
    uri = _build_upi_uri(upi_id, merchant_name, "CBTESTPREVIEW", "TEST", 1.00)
    return send_file(_generate_qr_png(uri), mimetype="image/png")


@app.route("/api/payments/upi-qr/<order_id>", methods=["GET"])
@login_required
def api_order_upi_qr(order_id):
    user = _current_user_row()
    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403

    cfg = db.execute("SELECT upi_id, merchant_name FROM payment_settings WHERE id = 1").fetchone()
    upi_id = (cfg["upi_id"] or "").strip() if cfg else ""
    if not upi_id:
        return (
            jsonify(
                {
                    "ok": False,
                    "message": "Merchant UPI ID is not configured yet. Ask Canteen Admin to add a UPI ID in Admin Portal → UPI & Payments.",
                }
            ),
            400,
        )

    merchant_name = (cfg["merchant_name"] or "CampusBite Canteen").strip()
    txn_ref = order["upi_txn_ref"] or order["id"]
    upi_uri = _build_upi_uri(upi_id, merchant_name, txn_ref, order["id"], order["total"])
    return send_file(_generate_qr_png(upi_uri), mimetype="image/png")


@app.route("/api/payments/upi/submit-utr", methods=["POST"])
@login_required
def api_submit_upi_utr():
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    order_id = str(data.get("orderId", "")).strip()
    utr = re.sub(r"\s+", "", str(data.get("utr", "")).strip()).upper()

    if not order_id:
        return jsonify({"ok": False, "message": "Order ID is required."}), 400
    if not UTR_RE.match(utr):
        return (
            jsonify(
                {
                    "ok": False,
                    "message": "Enter a valid 10–35 character UPI Transaction ID / 12-digit UTR number.",
                }
            ),
            400,
        )

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403
    if order["payment_status"] == "Paid":
        return jsonify({"ok": False, "message": "This order is already paid."}), 400

    duplicate = db.execute(
        "SELECT id FROM orders WHERE UPPER(utr_number) = ? AND id != ?",
        (utr, order_id),
    ).fetchone()
    if duplicate:
        return (
            jsonify(
                {
                    "ok": False,
                    "message": f"This UTR is already linked to order {duplicate['id']}.",
                }
            ),
            409,
        )

    now = datetime.now().isoformat(timespec="seconds")
    db.execute(
        """
        UPDATE orders
        SET utr_number = ?, payment_status = 'Verification Pending', updated_at = ?
        WHERE id = ?
        """,
        (utr, now, order_id),
    )
    db.commit()
    updated = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return jsonify({"ok": True, "order": _serialize_order(db, updated)})


@app.route("/api/payments/upi/demo-confirm", methods=["POST"])
@login_required
def api_demo_confirm_upi():
    """Instant online payment confirmation for campus demo / sandbox testing when Razorpay keys are not used."""
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    order_id = str(data.get("orderId", "")).strip()
    channel = str(data.get("channel", "UPI Instant")).strip() or "UPI Instant"
    payer_vpa = str(data.get("payerUpiId", "")).strip()

    if not order_id:
        return jsonify({"ok": False, "message": "Order ID is required."}), 400
    if payer_vpa and not UPI_VPA_RE.match(payer_vpa):
        return jsonify({"ok": False, "message": "Enter a valid UPI ID (e.g., yourname@okicici)."}), 400

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403
    if order["payment_status"] == "Paid":
        return jsonify({"ok": True, "order": _serialize_order(db, order)})

    txn_id = order["upi_txn_ref"] or f"CBTXN{datetime.now().strftime('%y%m%d')}{secrets.token_hex(4).upper()}"
    ref_tag = f"{txn_id}" if not payer_vpa else f"{txn_id}"
    now = datetime.now().isoformat(timespec="seconds")
    db.execute(
        """
        UPDATE orders
        SET payment_method = 'UPI Payment',
            payment_status = 'Paid',
            upi_txn_ref = ?,
            utr_number = CASE WHEN utr_number = '' THEN ? ELSE utr_number END,
            updated_at = ?
        WHERE id = ?
        """,
        (txn_id, ref_tag, now, order_id),
    )
    db.commit()
    updated = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return jsonify({"ok": True, "channel": channel, "order": _serialize_order(db, updated)})


@app.route("/api/orders/<order_id>/payment-method", methods=["PATCH"])
@login_required
def api_switch_payment_method(order_id):
    """Allow customer to switch payment method for unpaid orders (e.g. from Awaiting UPI to Pay at Counter)."""
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    payment_method = str(data.get("paymentMethod", "")).strip()
    if payment_method not in VALID_PAYMENT_METHODS:
        return jsonify({"ok": False, "message": "Select a valid payment method."}), 400

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403
    if order["payment_status"] == "Paid":
        return jsonify({"ok": False, "message": "This order is already paid."}), 400

    now = datetime.now().isoformat(timespec="seconds")
    upi_txn_ref = order["upi_txn_ref"] or ""
    if payment_method == "UPI Payment":
        payment_status = "Awaiting UPI"
        if not upi_txn_ref:
            upi_txn_ref = f"CBTXN{datetime.now().strftime('%y%m%d')}{secrets.token_hex(4).upper()}"
    elif payment_method == "Pay at Counter":
        payment_status = "Pay at Counter"
    else:
        payment_status = "Paid"

    db.execute(
        """
        UPDATE orders
        SET payment_method = ?, payment_status = ?, upi_txn_ref = ?, updated_at = ?
        WHERE id = ?
        """,
        (payment_method, payment_status, upi_txn_ref, now, order_id),
    )
    db.commit()
    updated = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return jsonify({"ok": True, "order": _serialize_order(db, updated)})


@app.route("/api/payments/razorpay/create-order", methods=["POST"])
@login_required
def api_razorpay_create_order():
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    order_id = str(data.get("orderId", "")).strip()
    if not order_id:
        return jsonify({"ok": False, "message": "Order ID is required."}), 400

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403
    if order["payment_status"] == "Paid":
        return jsonify({"ok": False, "message": "This order is already paid."}), 400

    cfg = db.execute("SELECT * FROM payment_settings WHERE id = 1").fetchone()
    key_id = (cfg["razorpay_key_id"] or "").strip() if cfg else ""
    key_secret = (cfg["razorpay_key_secret"] or "").strip() if cfg else ""
    if not key_id or not key_secret:
        return (
            jsonify(
                {
                    "ok": False,
                    "message": "Razorpay keys are not configured. Use the Direct UPI QR scan or configure Razorpay in Admin Portal.",
                }
            ),
            400,
        )

    amount_paise = int(round(float(order["total"]) * 100))
    payload = json.dumps(
        {
            "amount": amount_paise,
            "currency": "INR",
            "receipt": order["id"],
            "notes": {"order_id": order["id"], "customer_email": order["customer_email"]},
        }
    ).encode("utf-8")
    auth_token = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
    req = urllib.request.Request(
        "https://api.razorpay.com/v1/orders",
        data=payload,
        headers={
            "Authorization": f"Basic {auth_token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            rzp_order = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        err_body = err.read().decode("utf-8", errors="ignore")
        return (
            jsonify({"ok": False, "message": f"Razorpay API error ({err.code}): {err_body}"}),
            502,
        )
    except Exception as exc:
        return jsonify({"ok": False, "message": f"Could not connect to Razorpay: {exc}"}), 502

    rzp_order_id = rzp_order.get("id", "")
    now = datetime.now().isoformat(timespec="seconds")
    db.execute(
        "UPDATE orders SET razorpay_order_id = ?, updated_at = ? WHERE id = ?",
        (rzp_order_id, now, order_id),
    )
    db.commit()

    return jsonify(
        {
            "ok": True,
            "keyId": key_id,
            "razorpayOrderId": rzp_order_id,
            "amount": amount_paise,
            "currency": "INR",
            "merchantName": (cfg["merchant_name"] or "CampusBite Canteen").strip(),
        }
    )


@app.route("/api/payments/razorpay/verify", methods=["POST"])
@login_required
def api_razorpay_verify():
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    order_id = str(data.get("orderId", "")).strip()
    rzp_order_id = str(data.get("razorpay_order_id", "")).strip()
    rzp_payment_id = str(data.get("razorpay_payment_id", "")).strip()
    rzp_signature = str(data.get("razorpay_signature", "")).strip()

    if not all([order_id, rzp_order_id, rzp_payment_id, rzp_signature]):
        return jsonify({"ok": False, "message": "Missing Razorpay payment verification fields."}), 400

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403
    if order["razorpay_order_id"] and order["razorpay_order_id"] != rzp_order_id:
        return jsonify({"ok": False, "message": "Razorpay Order ID mismatch."}), 400

    cfg = db.execute("SELECT razorpay_key_secret FROM payment_settings WHERE id = 1").fetchone()
    secret = (cfg["razorpay_key_secret"] or "").strip() if cfg else ""
    if not secret:
        return jsonify({"ok": False, "message": "Razorpay secret is not configured."}), 400

    expected_sig = hmac.new(
        secret.encode("utf-8"),
        f"{rzp_order_id}|{rzp_payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected_sig, rzp_signature):
        return jsonify({"ok": False, "message": "Payment signature verification failed."}), 400

    now = datetime.now().isoformat(timespec="seconds")
    db.execute(
        """
        UPDATE orders
        SET payment_status = 'Paid', razorpay_order_id = ?, razorpay_payment_id = ?,
            utr_number = ?, updated_at = ?
        WHERE id = ?
        """,
        (rzp_order_id, rzp_payment_id, rzp_payment_id, now, order_id),
    )
    db.commit()
    updated = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return jsonify({"ok": True, "order": _serialize_order(db, updated)})


@app.route("/api/orders/<order_id>/payment", methods=["PATCH"])
@admin_required
def api_admin_update_payment_status(order_id):
    data = request.get_json(silent=True) or {}
    payment_status = str(data.get("paymentStatus", "")).strip()
    if payment_status not in VALID_PAYMENT_STATUSES:
        return jsonify({"ok": False, "message": "Invalid payment status."}), 400

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404

    now = datetime.now().isoformat(timespec="seconds")
    db.execute(
        "UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?",
        (payment_status, now, order_id),
    )
    db.commit()
    updated = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return jsonify({"ok": True, "order": _serialize_order(db, updated)})


# ----------------------------
# Admin Analytics API (for Chart.js)
# ----------------------------
@app.route("/api/admin/analytics", methods=["GET"])
@admin_required
def api_admin_analytics():
    db = get_db()
    today_str = datetime.now().strftime("%Y-%m-%d")

    total_orders = db.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
    pending_orders = db.execute("SELECT COUNT(*) FROM orders WHERE status != 'Collected'").fetchone()[0]
    completed_orders = db.execute("SELECT COUNT(*) FROM orders WHERE status = 'Collected'").fetchone()[0]
    today_revenue = db.execute(
        "SELECT COALESCE(SUM(total), 0) FROM orders WHERE pickup_date = ? OR substr(created_at, 1, 10) = ?",
        (today_str, today_str),
    ).fetchone()[0]
    total_revenue = db.execute("SELECT COALESCE(SUM(total), 0) FROM orders").fetchone()[0]
    student_count = db.execute("SELECT COUNT(*) FROM users WHERE role = 'student'").fetchone()[0]
    staff_count = db.execute("SELECT COUNT(*) FROM users WHERE role = 'staff'").fetchone()[0]

    # Status distribution
    status_rows = db.execute("SELECT status, COUNT(*) AS cnt FROM orders GROUP BY status").fetchall()
    status_map = {r["status"]: int(r["cnt"]) for r in status_rows}
    status_counts = [{"stage": st, "count": status_map.get(st, 0)} for st in ORDER_STAGES]

    # Last 7 days revenue & orders
    daily_rows = db.execute(
        """
        SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
        FROM orders
        GROUP BY substr(created_at, 1, 10)
        """
    ).fetchall()
    daily_lookup = {r["day"]: {"orders": int(r["orders"]), "revenue": float(r["revenue"])} for r in daily_rows}
    daily_series = []
    for offset in range(6, -1, -1):
        d = (datetime.now() - timedelta(days=offset)).date()
        iso = d.strftime("%Y-%m-%d")
        entry = daily_lookup.get(iso, {"orders": 0, "revenue": 0})
        daily_series.append(
            {
                "date": iso,
                "label": d.strftime("%d %b"),
                "orders": entry["orders"],
                "revenue": entry["revenue"],
            }
        )

    # Top ordered items
    top_rows = db.execute(
        """
        SELECT name, SUM(qty) AS total_qty, SUM(price * qty) AS total_sales
        FROM order_items
        GROUP BY menu_item_id, name
        ORDER BY total_qty DESC
        LIMIT 6
        """
    ).fetchall()
    top_items = [
        {"name": r["name"], "qty": int(r["total_qty"]), "sales": float(r["total_sales"])}
        for r in top_rows
    ]

    # Pickup slot breakdown
    slot_rows = db.execute(
        "SELECT pickup_slot, COUNT(*) AS cnt FROM orders GROUP BY pickup_slot"
    ).fetchall()
    slot_lookup = {r["pickup_slot"]: int(r["cnt"]) for r in slot_rows}
    slot_counts = [
        {"label": s["label"].split("–")[0].strip(), "fullLabel": s["label"], "count": slot_lookup.get(s["label"], 0)}
        for s in PICKUP_SLOTS
    ]

    # Recent food reviews
    review_rows = db.execute(
        """
        SELECT r.id, r.order_id, r.menu_item_id, r.item_name, r.rating, r.comment, r.updated_at,
               u.full_name AS reviewer_name, u.role AS reviewer_role
        FROM food_reviews r
        JOIN users u ON u.id = r.user_id
        ORDER BY r.updated_at DESC
        LIMIT 8
        """
    ).fetchall()
    recent_reviews = [
        {
            "id": r["id"],
            "orderId": r["order_id"],
            "menuItemId": r["menu_item_id"],
            "itemName": r["item_name"],
            "rating": int(r["rating"]),
            "comment": r["comment"],
            "reviewerName": r["reviewer_name"],
            "reviewerRole": r["reviewer_role"],
            "updatedAt": r["updated_at"],
        }
        for r in review_rows
    ]

    return jsonify(
        {
            "ok": True,
            "kpis": {
                "totalOrders": int(total_orders),
                "pendingOrders": int(pending_orders),
                "completedOrders": int(completed_orders),
                "todayRevenue": float(today_revenue),
                "totalRevenue": float(total_revenue),
                "studentCount": int(student_count),
                "staffCount": int(staff_count),
            },
            "statusCounts": status_counts,
            "dailySeries": daily_series,
            "topItems": top_items,
            "slotCounts": slot_counts,
            "recentReviews": recent_reviews,
        }
    )


# ----------------------------
# Campus Top-Foods Analytics & Food Reviews APIs
# ----------------------------
@app.route("/api/analytics/top-foods", methods=["GET"])
@login_required
def api_top_foods_analytics():
    user = _current_user_row()
    db = get_db()

    campus_rows = db.execute(
        """
        SELECT oi.menu_item_id, oi.name, SUM(oi.qty) AS total_qty,
               COUNT(DISTINCT oi.order_id) AS order_count,
               SUM(oi.price * oi.qty) AS total_sales,
               COALESCE(m.category, 'Canteen') AS category,
               COALESCE(m.image, oi.image) AS image
        FROM order_items oi
        LEFT JOIN menu_items m ON m.id = oi.menu_item_id
        GROUP BY oi.menu_item_id, oi.name
        ORDER BY total_qty DESC, order_count DESC, oi.name ASC
        LIMIT 8
        """
    ).fetchall()

    my_rows = db.execute(
        """
        SELECT oi.menu_item_id, oi.name, SUM(oi.qty) AS total_qty,
               COUNT(DISTINCT oi.order_id) AS order_count,
               SUM(oi.price * oi.qty) AS total_sales,
               COALESCE(m.category, 'Canteen') AS category,
               COALESCE(m.image, oi.image) AS image
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        LEFT JOIN menu_items m ON m.id = oi.menu_item_id
        WHERE o.user_id = ?
        GROUP BY oi.menu_item_id, oi.name
        ORDER BY total_qty DESC, order_count DESC, oi.name ASC
        LIMIT 8
        """,
        (user["id"],),
    ).fetchall()

    total_campus_orders = db.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
    total_user_orders = db.execute("SELECT COUNT(*) FROM orders WHERE user_id = ?", (user["id"],)).fetchone()[0]

    def _serialize_top(rows):
        return [
            {
                "id": r["menu_item_id"],
                "name": r["name"],
                "qty": int(r["total_qty"]),
                "orders": int(r["order_count"]),
                "sales": float(r["total_sales"]),
                "category": r["category"],
                "image": r["image"],
            }
            for r in rows
        ]

    return jsonify(
        {
            "ok": True,
            "totalCampusOrders": int(total_campus_orders),
            "totalUserOrders": int(total_user_orders),
            "campusTop": _serialize_top(campus_rows),
            "myTop": _serialize_top(my_rows),
        }
    )


@app.route("/api/reviews", methods=["GET"])
@login_required
def api_get_reviews():
    db = get_db()
    menu_item_id = request.args.get("menuItemId", "").strip()
    order_id = request.args.get("orderId", "").strip()

    sql = """
        SELECT r.id, r.order_id, r.user_id, r.menu_item_id, r.item_name,
               r.rating, r.comment, r.created_at, r.updated_at,
               u.full_name AS reviewer_name, u.role AS reviewer_role
        FROM food_reviews r
        JOIN users u ON u.id = r.user_id
        WHERE 1=1
    """
    params = []
    if menu_item_id:
        sql += " AND r.menu_item_id = ?"
        params.append(menu_item_id)
    if order_id:
        sql += " AND r.order_id = ?"
        params.append(order_id)
    sql += " ORDER BY r.updated_at DESC"

    rows = db.execute(sql, params).fetchall()
    reviews = [
        {
            "id": r["id"],
            "orderId": r["order_id"],
            "menuItemId": r["menu_item_id"],
            "itemName": r["item_name"],
            "rating": int(r["rating"]),
            "comment": r["comment"],
            "reviewerName": r["reviewer_name"],
            "reviewerRole": r["reviewer_role"],
            "createdAt": r["created_at"],
            "updatedAt": r["updated_at"],
        }
        for r in rows
    ]

    rating_map = _get_item_rating_map(db)
    summary = rating_map.get(menu_item_id, {"avgRating": 0.0, "reviewCount": 0}) if menu_item_id else None
    return jsonify({"ok": True, "reviews": reviews, "summary": summary, "ratingsByItem": rating_map})


@app.route("/api/orders/<order_id>/reviews", methods=["POST"])
@login_required
def api_submit_food_review(order_id):
    user = _current_user_row()
    data = request.get_json(silent=True) or {}
    menu_item_id = str(data.get("menuItemId", "")).strip()
    comment = str(data.get("comment", "")).strip()[:500]
    try:
        rating = int(data.get("rating", 0))
    except (TypeError, ValueError):
        rating = 0

    if not menu_item_id:
        return jsonify({"ok": False, "message": "Select a food item to review."}), 400
    if rating < 1 or rating > 5:
        return jsonify({"ok": False, "message": "Please choose a rating between 1 and 5 stars."}), 400

    db = get_db()
    order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if order is None:
        return jsonify({"ok": False, "message": "Order not found."}), 404
    if user["role"] != "admin" and order["user_id"] != user["id"]:
        return jsonify({"ok": False, "message": "Access denied."}), 403

    ordered_item = db.execute(
        "SELECT menu_item_id, name FROM order_items WHERE order_id = ? AND menu_item_id = ?",
        (order_id, menu_item_id),
    ).fetchone()
    if ordered_item is None:
        return jsonify({"ok": False, "message": "You can only review dishes from this order."}), 400

    now = datetime.now().isoformat(timespec="seconds")
    reviewer_id = order["user_id"] if user["role"] == "admin" else user["id"]
    db.execute(
        """
        INSERT INTO food_reviews (
            order_id, user_id, menu_item_id, item_name, rating, comment, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(order_id, user_id, menu_item_id) DO UPDATE SET
            rating = excluded.rating,
            comment = excluded.comment,
            updated_at = excluded.updated_at
        """,
        (order_id, reviewer_id, menu_item_id, ordered_item["name"], rating, comment, now, now),
    )
    db.commit()

    updated_order = db.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    rating_map = _get_item_rating_map(db)
    return jsonify(
        {
            "ok": True,
            "order": _serialize_order(db, updated_order),
            "itemStats": rating_map.get(menu_item_id, {"avgRating": float(rating), "reviewCount": 1}),
        }
    )


if __name__ == "__main__":
    app.run(debug=True, port=5000)
