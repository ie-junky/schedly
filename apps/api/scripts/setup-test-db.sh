#!/bin/bash

# Setup Test Database Script for Schedly
# This script sets up a test database for running integration tests

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}=== Schedly Test Database Setup ===${NC}\n"

# Configuration
DB_USER="${POSTGRES_USER:-test}"
DB_PASSWORD="${POSTGRES_PASSWORD:-test}"
DB_NAME="${POSTGRES_DB:-schedly_test}"
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"

# Construct DATABASE_URL
DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}"

echo "Database Configuration:"
echo "  Host: ${DB_HOST}"
echo "  Port: ${DB_PORT}"
echo "  Database: ${DB_NAME}"
echo "  User: ${DB_USER}"
echo ""

# Check if PostgreSQL is running
echo -e "${YELLOW}Checking PostgreSQL connection...${NC}"
if pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" >/dev/null 2>&1; then
    echo -e "${GREEN}✓ PostgreSQL is running${NC}"
else
    echo -e "${RED}✗ Cannot connect to PostgreSQL${NC}"
    echo ""
    echo "Please ensure PostgreSQL is running. You can:"
    echo "  1. Start local PostgreSQL: brew services start postgresql"
    echo "  2. Or use Docker: docker run --name schedly-test-db -e POSTGRES_USER=${DB_USER} -e POSTGRES_PASSWORD=${DB_PASSWORD} -e POSTGRES_DB=${DB_NAME} -p ${DB_PORT}:5432 -d postgres:15"
    exit 1
fi

# Check if database exists
echo -e "\n${YELLOW}Checking if database exists...${NC}"
if PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -lqt | cut -d \| -f 1 | grep -qw "$DB_NAME"; then
    echo -e "${YELLOW}Database '${DB_NAME}' already exists${NC}"
    read -p "Do you want to recreate it? This will delete all data. (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}Dropping existing database...${NC}"
        PGPASSWORD="$DB_PASSWORD" dropdb -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" "$DB_NAME" --if-exists
        echo -e "${GREEN}✓ Database dropped${NC}"
    else
        echo -e "${YELLOW}Keeping existing database${NC}"
    fi
fi

# Create database if it doesn't exist
if ! PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -lqt | cut -d \| -f 1 | grep -qw "$DB_NAME"; then
    echo -e "\n${YELLOW}Creating database '${DB_NAME}'...${NC}"
    PGPASSWORD="$DB_PASSWORD" createdb -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" "$DB_NAME"
    echo -e "${GREEN}✓ Database created${NC}"
fi

# Export DATABASE_URL
export DATABASE_URL="$DATABASE_URL"

# Run Prisma migrations
echo -e "\n${YELLOW}Running Prisma migrations...${NC}"
if command -v npx &> /dev/null; then
    npx prisma db push --skip-generate
    echo -e "${GREEN}✓ Schema pushed to database${NC}"
else
    echo -e "${RED}✗ npx not found. Please install Node.js and dependencies${NC}"
    exit 1
fi

# Generate Prisma Client
echo -e "\n${YELLOW}Generating Prisma Client...${NC}"
npx prisma generate
echo -e "${GREEN}✓ Prisma Client generated${NC}"

# Create .env.test file
echo -e "\n${YELLOW}Creating .env.test file...${NC}"
cat > .env.test << EOF
# Test Environment Variables
DATABASE_URL="${DATABASE_URL}"
NODE_ENV=test

# Optional: Add your test API keys here
# STRIPE_SECRET_KEY=sk_test_...
# SENDGRID_API_KEY=SG....
EOF
echo -e "${GREEN}✓ .env.test file created${NC}"

# Summary
echo -e "\n${GREEN}=== Setup Complete ===${NC}\n"
echo "Test database is ready!"
echo ""
echo "To run tests, use:"
echo "  ${GREEN}npm test${NC}                    # Run unit tests"
echo "  ${GREEN}npm run test:e2e${NC}            # Run integration tests"
echo "  ${GREEN}npm run test:cov${NC}            # Run tests with coverage"
echo ""
echo "Database URL:"
echo "  ${DATABASE_URL}"
echo ""
echo "To connect to the test database:"
echo "  ${GREEN}PGPASSWORD=${DB_PASSWORD} psql -h ${DB_HOST} -p ${DB_PORT} -U ${DB_USER} -d ${DB_NAME}${NC}"
echo ""
echo "To view the database in Prisma Studio:"
echo "  ${GREEN}DATABASE_URL=${DATABASE_URL} npx prisma studio${NC}"
echo ""
