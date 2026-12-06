# CampusBite 🍽️
### Canteen Management and Waste Reduction 

CampusBite is a web-based canteen management system designed to make food ordering and pre-booking easier within college campuses. It helps students and staff order food online, schedule pickup slots and track orders while allowing administrators to manage canteen operations efficiently.

## Features

- **Student Portal:** Registration, login, menu browsing, cart, food ordering and order tracking.
- **Staff Portal:** Dedicated staff login and food ordering.
- **Admin Portal:** Manage users, menus, categories, orders and canteen settings.
- **Pre-Booking:** Select convenient food pickup slots.
- **QR Code:** QR-based order identification.
- **Order Tracking:** Track orders through different preparation stages.
- **Food Reviews:** Submit ratings and feedback.
- **Crowd Management:** View canteen crowd status and estimated waiting time.

## Tech Stack

- **Backend:** Python, Flask
- **Frontend:** HTML, CSS, JavaScript
- **Database:** SQLite
- **Libraries:** Werkzeug, QRCode, Pillow
- **Deployment:** Render
- **Version Control:** Git, GitHub

## Project Structure

```text
CampusBite/
│
├── app.py
├── database.py
├── campusbite.db
├── requirements.txt
├── README.md
│
├── static/
│   ├── css/
│   ├── js/
│   ├── images/
│   └── uploads/
│
└── templates/
```

## Installation

**1. Clone the repository**

```bash
git clone https://github.com/amulyavishnub/CampusBite.git
```

**2. Navigate to the project**

```bash
cd CampusBite
```

**3. Create a virtual environment**

```bash
python -m venv venv
```

**4. Activate the environment (Windows)**

```bash
venv\Scripts\activate
```

**5. Install dependencies**

```bash
pip install -r requirements.txt
```

**6. Run the application**

```bash
python app.py
```

Open `http://127.0.0.1:5000` in your browser.

## Deployment

Deployed using Render.

**Live Website:** https://campusbite-oh9i.onrender.com

## Order Workflow

1. Order Placed
2. Order Accepted
3. Preparing
4. Ready for Pickup
5. Collected

## Future Enhancements

- Persistent cloud database integration
- Advanced analytics and reports
- Automated order notifications
- Enhanced online payment integration
- AI-based food demand prediction



---

*CampusBite – Making campus dining smarter, faster and more convenient.* 🍽️
