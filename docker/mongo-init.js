// MongoDB initialization script for GMS
db = db.getSiblingDB('gms_bins');
db.createCollection('bins');
db.bins.createIndex({ "location": "2dsphere" });
db.bins.createIndex({ "code": 1 }, { unique: true });

db = db.getSiblingDB('gms_users');
db.createCollection('users');
db.users.createIndex({ "email": 1 }, { unique: true });

db = db.getSiblingDB('gms_auth');
db.createCollection('refresh_tokens');

db = db.getSiblingDB('gms_fleet');
db.createCollection('vehicles');
db.createCollection('drivers');
db.vehicles.createIndex({ "plate": 1 }, { unique: true });

db = db.getSiblingDB('gms_scheduling');
db.createCollection('schedules');
db.createCollection('tasks');

db = db.getSiblingDB('gms_collection');
db.createCollection('events');
db.events.createIndex({ "collected_at": -1 });

db = db.getSiblingDB('gms_citizen');
db.createCollection('reports');
db.reports.createIndex({ "location": "2dsphere" });

db = db.getSiblingDB('gms_analytics');
db.createCollection('daily_stats');

print("GMS databases initialized successfully");
