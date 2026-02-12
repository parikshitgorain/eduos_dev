# EduOS Database Setup Guide

## Current Issue

PostgreSQL is running but the database hasn't been initialized yet. The logs show:
- ❌ Role "root" does not exist
- ❌ Table "schema_migrations" does not exist

## Quick Fix

### Option 1: Using Docker Compose (Recommended)

If you're using Docker Compose, the database should initialize automatically. Make sure you have the correct environment variables:

```bash
# Stop all containers
docker-compose down

# Remove volumes to start fresh
docker-compose down -v

# Start containers
docker-compose up -d

# Wait for PostgreSQL to be ready (about 10 seconds)
sleep 10

# Run migrations
node database/migrate.js
```

### Option 2: Manual Setup

If you're running PostgreSQL manually:

```bash
# 1. Create the database and user
psql -U postgres -c "CREATE DATABASE eduos_db;"
psql -U postgres -c "CREATE USER eduos_app WITH PASSWORD 'change_me_in_production';"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE eduos_db TO eduos_app;"

# 2. Run migrations
node database/migrate.js

# 3. Verify setup
node database/check_schema.js
```

### Option 3: Using the Setup Script

```bash
# Make the script executable
chmod +x database/setup.sh

# Run the setup script
cd database
./setup.sh
cd ..

# Run remaining migrations
node database/migrate.js
```

## Environment Variables

Make sure your `.env` file has the correct database credentials:

```env
# PostgreSQL Connection
DB_HOST=localhost
DB_PORT=5432
DB_NAME=eduos_db
DB_USER=postgres
DB_PASSWORD=postgres

# PostgreSQL Superuser (for migrations only)
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres_password
```

## Verify Database Connection

After setup, verify the connection:

```bash
# Test database connection
node verify_database_connection.js

# Check schema consistency
node verify_schema_consistency.js
```

## Common Issues

### Issue: "role 'root' does not exist"
**Solution:** The application is trying to connect as 'root' instead of 'postgres'. Check your `.env` file and ensure `DB_USER=postgres`.

### Issue: "relation 'schema_migrations' does not exist"
**Solution:** The database hasn't been initialized with migrations. Run `node database/migrate.js`.

### Issue: Connection refused
**Solution:** PostgreSQL might not be running. Start it with:
- Docker: `docker-compose up -d postgres`
- Linux: `sudo systemctl start postgresql`
- macOS: `brew services start postgresql`

## Migration Status

To check which migrations have been applied:

```bash
node database/verify_all_migrations.js
```

## Clean Database (Development Only)

To reset the database completely:

```bash
# WARNING: This will delete all data!
node database/clean_database.js
node database/migrate.js
```

## Production Deployment

For production, follow these steps:

1. **Backup existing data** (if any):
   ```bash
   pg_dump -U postgres eduos_db > backup_$(date +%Y%m%d).sql
   ```

2. **Run migrations**:
   ```bash
   NODE_ENV=production node database/migrate.js
   ```

3. **Verify migrations**:
   ```bash
   node database/verify_all_migrations.js
   ```

4. **Test connection**:
   ```bash
   node verify_database_connection.js
   ```

## Next Steps

Once the database is set up:

1. ✅ Database initialized
2. ✅ Migrations applied
3. ✅ Connection verified
4. 🚀 Start the application: `npm start`
5. 🧪 Run tests: `npm test`

## Support

If you encounter issues:
1. Check PostgreSQL logs: `docker-compose logs postgres` (if using Docker)
2. Verify environment variables: `cat .env`
3. Check database connection: `node verify_database_connection.js`
4. Review migration status: `node database/verify_all_migrations.js`

---

**Last Updated:** February 12, 2026  
**PostgreSQL Version:** 14.20  
**Status:** Ready for initialization
