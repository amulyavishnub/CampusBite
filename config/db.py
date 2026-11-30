
import os
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()

MONGO_USER = os.getenv("MONGO_USER")
MONGO_PASSWORD = os.getenv("MONGO_PASSWORD")
MONGO_HOST = os.getenv("MONGO_HOST")

client = MongoClient(
    f"mongodb+srv://{MONGO_HOST}/",
    username=MONGO_USER,
    password=MONGO_PASSWORD,
    authSource="admin",
    serverSelectionTimeoutMS=10000
)

db = client["CampusBite"]

users_collection = db["users"]
menu_collection = db["menu"]
orders_collection = db["orders"]
crowd_collection = db["crowd"]

def test_connection():
    try:
        client.admin.command("ping")
        print("MongoDB connected successfully!")
        return True
    except Exception as e:
        print("MongoDB connection failed:", e)
        return False
