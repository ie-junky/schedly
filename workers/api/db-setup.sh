#!/bin/bash

# Schedly Database Setup Script
# Initializes D1 database with schema and seed data

set -e

DB_NAME="schedly-db"
DB_ID="561386ae-ba71-4cc6-b083-7f75efe96cdd"

echo "🔧 Schedly Database Setup"
echo "=========================="
echo ""

# Check if wrangler is installed
if ! command -v wrangler &> /dev/null; then
    echo "❌ Error: wrangler is not installed"
    echo "Install with: npm install -g wrangler"
    exit 1
fi

echo "📋 Step 1: Applying schema..."
wrangler d1 execute $DB_NAME --file=schema.sql

echo ""
echo "✅ Schema applied successfully"
echo ""

echo "🌱 Step 2: Seeding test data..."
wrangler d1 execute $DB_NAME --file=seed.sql

echo ""
echo "✅ Seed data loaded successfully"
echo ""

echo "🎉 Database setup complete!"
echo ""
echo "Test providers created:"
echo "  - Dr. Jane Smith (provider-test-1)"
echo "    Email: jane.smith@example.com"
echo "    Services: 30min, 60min, 90min sessions"
echo ""
echo "  - John Doe (provider-test-2)"
echo "    Email: john.doe@example.com  "
echo "    Services: 45min coaching, 60min session"
echo ""
echo "📍 Booking URLs:"
echo "  https://schedly-web.pages.dev/book/provider-test-1"
echo "  https://schedly-web.pages.dev/book/provider-test-2"
echo ""
echo "To view tables: wrangler d1 execute $DB_NAME --command='SELECT name FROM sqlite_master WHERE type=\"table\"'"
echo "To query: wrangler d1 execute $DB_NAME --command='SELECT * FROM providers'"
