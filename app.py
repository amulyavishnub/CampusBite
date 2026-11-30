from flask import Flask, render_template

app = Flask(__name__)


# ----------------------------
# Student Authentication Routes
# ----------------------------
@app.route("/")
@app.route("/login")
def home():
    return render_template("login.html")


@app.route("/register")
def register():
    return render_template("register.html")


# ----------------------------
# Student Application Routes
# ----------------------------
@app.route("/dashboard")
def dashboard():
    return render_template("dashboard.html", active_page="dashboard")


@app.route("/menu")
def menu():
    return render_template("menu.html", active_page="menu")


@app.route("/cart")
def cart():
    return render_template("cart.html", active_page="cart")


@app.route("/checkout")
def checkout():
    return render_template("checkout.html", active_page="checkout")


@app.route("/track-order")
@app.route("/track-order/<order_id>")
def track_order(order_id=None):
    return render_template("track_order.html", active_page="track_order", order_id=order_id)


@app.route("/orders")
def orders():
    return render_template("orders.html", active_page="orders")


@app.route("/profile")
def profile():
    return render_template("profile.html", active_page="profile")


# ----------------------------
# Admin Portal Routes
# ----------------------------
@app.route("/admin")
def admin_dashboard():
    return render_template("admin/dashboard.html", active_page="admin_dashboard")


@app.route("/admin/menu")
def admin_menu():
    return render_template("admin/menu.html", active_page="admin_menu")


@app.route("/admin/orders")
def admin_orders():
    return render_template("admin/orders.html", active_page="admin_orders")


@app.route("/admin/crowd")
def admin_crowd():
    return render_template("admin/crowd.html", active_page="admin_crowd")


if __name__ == "__main__":
    app.run(debug=True, port=5000)
