# Test Database Setup Guide

## Problem
Tests were failing with `AggregateError` at `pg-pool/index.js:45:11` because the PostgreSQL database wasn't running or properly configured.

## Solution

### 1. Start Database Services

The project uses Docker Compose to manage PostgreSQL and Redis:

```bash
# Start PostgreSQL and Redis
docker-compose up -d postgres redis

# Verify PostgreSQL is ready
docker-compose exec postgres pg_isready -U postgres
```

### 2. Initialize Schema Migrations Table

The migration system requires a `schema_migrations` table to track applied migrations:

```bash
# Initialize the schema_migrations table
docker-compose exec -T postgres psql -U postgres -d eduos_db < database/init_schema_migrations.sql
```

### 3. Run Database Migrations

Run the migrations to set up the database schema:

```bash
# Run basic migrations (001-005)
node database/migrate.js

# Run specific migrations that need special handling
node database/run_migration_008.js   # Hierarchy entities
node database/run_migration_009.js   # Schema snapshots
node database/run_migration_009b.js  # Schema immutability constraints
node database/run_migration_014.js   # Merge snapshots
```

### 4. Run Tests

Once the database is set up, tests should pass:

```bash
# Run all tests
npm test

# Run specific test file
npm test -- src/services/studentMergeService.test.js
```

## Database Configuration

The `.env` file contains the database connection settings:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=eduos_db
DB_USER=postgres
DB_PASSWORD=postgres
```

These match the docker-compose.yml configuration.

## Troubleshooting

### Password Authentication Failed

If you see "password authentication failed for user postgres", the database volume may have been created with different credentials. Reset it:

```bash
# Stop and remove volumes
docker-compose down -v

# Start fresh
docker-compose up -d postgres redis

# Wait for PostgreSQL to be ready
sleep 5

# Re-run migrations
docker-compose exec -T postgres psql -U postgres -d eduos_db < database/init_schema_migrations.sql
node database/migrate.js
node database/run_migration_008.js
node database/run_migration_014.js
```

### Connection Refused

If tests can't connect to the database:

1. Check if PostgreSQL is running: `docker-compose ps`
2. Check if the port is accessible: `docker-compose port postgres 5432`
3. Verify the connection: `docker-compose exec postgres psql -U postgres -c "SELECT 1"`

### Migration Syntax Errors

Some migrations contain PL/pgSQL functions that can't be run as a single query. Use the specific migration runners:

- `run_migration_006.js` - RBAC hierarchy
- `run_migration_008.js` - Hierarchy entities
- `run_migration_014.js` - Merge snapshots
- etc.

## Test Database Isolation

Tests create unique tenants per test run using timestamps and random strings to avoid conflicts:

```javascript
const tenantSubdomain = `merge-test-${timestamp}-${randomStr}`;
```

This allows multiple test runs without cleanup issues.

## Cleanup

To stop the database services:

```bash
# Stop services (keep data)
docker-compose stop

# Stop and remove volumes (delete all data)
docker-compose down -v
```

## Status

✅ Database services configured and running
✅ Schema migrations table initialized
✅ Core migrations applied (001-005, 008, 009, 009b, 014)
✅ Notification tables created (templates, analytics, delivery log, opt-outs)
✅ Student merge service tests passing (13/13)
✅ Schema immutability tests passing (17/17)
✅ Notification service integration tests passing (10/10)

## Next Steps

If you encounter test failures:

1. Check if the database is running
2. Verify migrations are applied
3. Check the specific test requirements
4. Run migrations for the required tables
