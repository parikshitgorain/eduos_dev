#!/bin/bash

###############################################################################
# Ubuntu System Freeze Prevention Script
# Fixes memory issues, adds swap, optimizes Node.js and VS Code
###############################################################################

set -e

echo "=========================================="
echo "Ubuntu System Freeze Prevention Fix"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}Please run as root (use sudo)${NC}"
    exit 1
fi

echo -e "${YELLOW}Step 1: Creating Swap Space (4GB)${NC}"
echo "Current swap status:"
free -h | grep Swap

# Check if swap already exists
if [ $(swapon --show | wc -l) -eq 0 ]; then
    echo "No swap detected. Creating 4GB swap file..."
    
    # Create swap file
    fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096
    
    # Set permissions
    chmod 600 /swapfile
    
    # Make swap
    mkswap /swapfile
    
    # Enable swap
    swapon /swapfile
    
    # Make swap permanent
    if ! grep -q '/swapfile' /etc/fstab; then
        echo '/swapfile none swap sw 0 0' >> /etc/fstab
    fi
    
    echo -e "${GREEN}✓ Swap created and enabled${NC}"
else
    echo -e "${GREEN}✓ Swap already exists${NC}"
fi

echo ""
echo -e "${YELLOW}Step 2: Optimizing Swap Settings${NC}"

# Set swappiness to 10 (use swap only when necessary)
sysctl vm.swappiness=10
echo "vm.swappiness=10" > /etc/sysctl.d/99-swappiness.conf

# Set cache pressure to 50 (balance between caching and freeing memory)
sysctl vm.vfs_cache_pressure=50
echo "vm.vfs_cache_pressure=50" >> /etc/sysctl.d/99-swappiness.conf

echo -e "${GREEN}✓ Swap settings optimized${NC}"

echo ""
echo -e "${YELLOW}Step 3: Creating Memory Monitoring Script${NC}"

cat > /usr/local/bin/monitor-memory.sh << 'EOF'
#!/bin/bash
# Memory monitoring script

THRESHOLD=85
CURRENT=$(free | grep Mem | awk '{print int($3/$2 * 100)}')

if [ $CURRENT -gt $THRESHOLD ]; then
    echo "$(date): High memory usage detected: ${CURRENT}%" >> /var/log/memory-monitor.log
    
    # Clear page cache, dentries and inodes
    sync
    echo 3 > /proc/sys/vm/drop_caches
    
    echo "$(date): Cleared caches" >> /var/log/memory-monitor.log
fi
EOF

chmod +x /usr/local/bin/monitor-memory.sh

# Add to crontab (run every 5 minutes)
(crontab -l 2>/dev/null | grep -v monitor-memory.sh; echo "*/5 * * * * /usr/local/bin/monitor-memory.sh") | crontab -

echo -e "${GREEN}✓ Memory monitoring script created${NC}"

echo ""
echo -e "${YELLOW}Step 4: Optimizing Node.js Memory Settings${NC}"

# Create Node.js memory optimization config
cat > /etc/profile.d/nodejs-memory.sh << 'EOF'
# Node.js memory optimization
export NODE_OPTIONS="--max-old-space-size=1024"
EOF

echo -e "${GREEN}✓ Node.js memory limit set to 1GB${NC}"

echo ""
echo -e "${YELLOW}Step 5: Optimizing VS Code Server Settings${NC}"

# Create VS Code server optimization config
mkdir -p ~/.kiro-server/data/Machine

cat > ~/.kiro-server/data/Machine/settings.json << 'EOF'
{
  "typescript.tsserver.maxTsServerMemory": 1024,
  "typescript.disableAutomaticTypeAcquisition": true,
  "files.watcherExclude": {
    "**/node_modules/**": true,
    "**/.git/**": true,
    "**/dist/**": true,
    "**/build/**": true,
    "**/coverage/**": true,
    "**/.next/**": true
  },
  "search.exclude": {
    "**/node_modules": true,
    "**/bower_components": true,
    "**/*.code-search": true,
    "**/dist": true,
    "**/build": true,
    "**/coverage": true
  },
  "files.exclude": {
    "**/.git": true,
    "**/.DS_Store": true,
    "**/node_modules": true
  }
}
EOF

echo -e "${GREEN}✓ VS Code Server optimized${NC}"

echo ""
echo -e "${YELLOW}Step 6: Creating System Cleanup Script${NC}"

cat > /usr/local/bin/cleanup-system.sh << 'EOF'
#!/bin/bash
# System cleanup script

echo "Starting system cleanup..."

# Clear package cache
apt-get clean
apt-get autoclean
apt-get autoremove -y

# Clear old logs
journalctl --vacuum-time=7d

# Clear thumbnail cache
rm -rf ~/.cache/thumbnails/*

# Clear npm cache
npm cache clean --force 2>/dev/null || true

# Clear yarn cache
yarn cache clean 2>/dev/null || true

# Sync and drop caches
sync
echo 3 > /proc/sys/vm/drop_caches

echo "System cleanup completed"
EOF

chmod +x /usr/local/bin/cleanup-system.sh

echo -e "${GREEN}✓ System cleanup script created${NC}"

echo ""
echo -e "${YELLOW}Step 7: Setting up OOM (Out of Memory) Protection${NC}"

# Install earlyoom if not present
if ! command -v earlyoom &> /dev/null; then
    apt-get update -qq
    apt-get install -y earlyoom
fi

# Configure earlyoom
cat > /etc/default/earlyoom << 'EOF'
EARLYOOM_ARGS="-m 5 -s 10 --avoid '(^|/)(init|systemd|Xorg|sshd)$' --prefer '(^|/)(node|chrome|firefox)$'"
EOF

# Enable and start earlyoom
systemctl enable earlyoom
systemctl restart earlyoom

echo -e "${GREEN}✓ OOM protection enabled${NC}"

echo ""
echo -e "${YELLOW}Step 8: Creating Emergency Memory Release Script${NC}"

cat > /usr/local/bin/emergency-memory-release.sh << 'EOF'
#!/bin/bash
# Emergency memory release script

echo "Releasing memory..."

# Kill heavy processes if memory is critical
MEMORY_USAGE=$(free | grep Mem | awk '{print int($3/$2 * 100)}')

if [ $MEMORY_USAGE -gt 90 ]; then
    echo "Critical memory usage: ${MEMORY_USAGE}%"
    
    # Kill TypeScript servers (they will restart automatically)
    pkill -f tsserver
    
    # Clear all caches
    sync
    echo 3 > /proc/sys/vm/drop_caches
    
    echo "Emergency memory release completed"
else
    echo "Memory usage is acceptable: ${MEMORY_USAGE}%"
fi
EOF

chmod +x /usr/local/bin/emergency-memory-release.sh

echo -e "${GREEN}✓ Emergency memory release script created${NC}"

echo ""
echo -e "${YELLOW}Step 9: Optimizing npm/yarn for CI/CD${NC}"

# Create .npmrc for memory optimization
cat > ~/.npmrc << 'EOF'
# Memory optimization
maxsockets=5
fetch-retries=2
fetch-retry-mintimeout=10000
fetch-retry-maxtimeout=60000
EOF

echo -e "${GREEN}✓ npm optimized${NC}"

echo ""
echo -e "${YELLOW}Step 10: Final System Status${NC}"

echo ""
echo "Memory Status:"
free -h

echo ""
echo "Swap Status:"
swapon --show

echo ""
echo "Disk Usage:"
df -h /

echo ""
echo -e "${GREEN}=========================================="
echo "✓ All fixes applied successfully!"
echo "==========================================${NC}"
echo ""
echo "Available Commands:"
echo "  - cleanup-system.sh          : Clean up system caches and logs"
echo "  - emergency-memory-release.sh: Release memory in emergency"
echo "  - monitor-memory.sh          : Check memory usage"
echo ""
echo "Recommendations:"
echo "  1. Restart VS Code Server: systemctl restart kiro-server"
echo "  2. Run cleanup: cleanup-system.sh"
echo "  3. Monitor memory: watch -n 5 free -h"
echo ""
echo "The system will now use swap when memory is low."
echo "Memory monitoring is active and will run every 5 minutes."
echo ""
