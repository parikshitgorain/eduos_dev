#!/bin/bash

# EduOS Platform - Development Startup Script
# Starts both backend and frontend in development mode

set -e

echo "========================================="
echo "EduOS Platform - Development Mode"
echo "========================================="
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Error: Node.js is not installed${NC}"
    echo "Please install Node.js 18+ from https://nodejs.org/"
    exit 1
fi

# Check if PostgreSQL is running
echo -e "${YELLOW}Checking PostgreSQL...${NC}"
if ! pg_isready -h localhost -p 5432 &> /dev/null; then
    echo -e "${YELLOW}PostgreSQL is not running. Starting with Docker Compose...${NC}"
    docker-compose up -d postgres redis
    echo "Waiting for PostgreSQL to be ready..."
    sleep 5
fi

# Check if database is initialized
echo -e "${YELLOW}Checking database setup...${NC}"
if ! PGPASSWORD=postgres psql -h localhost -U postgres -d eduos_db -c '\q' 2>/dev/null; then
    echo -e "${YELLOW}Database not initialized. Running setup...${NC}"
    npm run setup
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}Installing backend dependencies...${NC}"
    npm install
fi

if [ ! -d "client/node_modules" ]; then
    echo -e "${YELLOW}Installing frontend dependencies...${NC}"
    cd client && npm install && cd ..
fi

# Create .env files if they don't exist
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}Creating backend .env file...${NC}"
    cp .env.example .env
fi

if [ ! -f "client/.env" ]; then
    echo -e "${YELLOW}Creating frontend .env file...${NC}"
    cat > client/.env << EOF
VITE_API_URL=http://localhost:3000
VITE_RECAPTCHA_SITE_KEY=your_recaptcha_site_key_here
EOF
fi

echo ""
echo -e "${GREEN}=========================================${NC}"
echo -e "${GREEN}Starting Development Servers${NC}"
echo -e "${GREEN}=========================================${NC}"
echo ""
echo -e "${GREEN}Backend:${NC}  http://localhost:3000"
echo -e "${GREEN}Frontend:${NC} http://localhost:5173"
echo -e "${GREEN}API Docs:${NC} http://localhost:3000/api/v1/docs"
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop all servers${NC}"
echo ""

# Function to cleanup on exit
cleanup() {
    echo ""
    echo -e "${YELLOW}Stopping servers...${NC}"
    kill $(jobs -p) 2>/dev/null
    exit 0
}

trap cleanup SIGINT SIGTERM

# Start backend
echo -e "${YELLOW}Starting backend server...${NC}"
npm run dev &
BACKEND_PID=$!

# Wait a bit for backend to start
sleep 3

# Start frontend
echo -e "${YELLOW}Starting frontend server...${NC}"
cd client && npm run dev &
FRONTEND_PID=$!

# Wait for both processes
wait $BACKEND_PID $FRONTEND_PID
