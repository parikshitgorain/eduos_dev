# Ubuntu System Optimization Guide

## 🎯 Issues Fixed

### Critical Issues Resolved:
1. ✅ **NO SWAP SPACE** - Added 4GB swap file
2. ✅ **HIGH MEMORY USAGE** - Optimized Node.js and VS Code Server
3. ✅ **TypeScript Server** - Limited to 1GB memory
4. ✅ **Multiple Node Processes** - Configured memory limits
5. ✅ **OOM Protection** - Installed earlyoom for automatic process management

## 📊 Before vs After

### Before:
```
Memory: 2.5GB/3.8GB used (65%)
Swap: 0B (NO SWAP!)
TypeScript Server: 1GB+ memory
Risk: System freezes when memory > 90%
```

### After:
```
Memory: 1.7GB/3.8GB used (45%)
Swap: 4GB available
TypeScript Server: Limited to 1GB
Protection: earlyoom monitors and prevents OOM
```

## 🛠️ What Was Implemented

### 1. Swap Space (4GB)
- **Location**: `/swapfile`
- **Size**: 4GB
- **Swappiness**: 10 (use swap only when necessary)
- **Permanent**: Added to `/etc/fstab`

### 2. Memory Monitoring
- **Script**: `/usr/local/bin/monitor-memory.sh`
- **Frequency**: Every 5 minutes (cron job)
- **Action**: Clears caches when memory > 85%
- **Log**: `/var/log/memory-monitor.log`

### 3. Node.js Optimization
- **Memory Limit**: 1GB per process
- **Config**: `/etc/profile.d/nodejs-memory.sh`
- **Environment**: `NODE_OPTIONS="--max-old-space-size=1024"`

### 4. VS Code Server Optimization
- **TypeScript Memory**: 1GB max
- **File Watchers**: Excluded node_modules, dist, build
- **Search Exclusions**: Optimized for performance
- **Config**: `~/.kiro-server/data/Machine/settings.json`

### 5. OOM Protection (earlyoom)
- **Service**: Monitors memory usage
- **Threshold**: Kills processes when memory < 5% or swap < 10%
- **Priority**: Prefers killing node/chrome, avoids system processes
- **Status**: `systemctl status earlyoom`

### 6. System Cleanup Script
- **Script**: `/usr/local/bin/cleanup-system.sh`
- **Actions**:
  - Clears package cache
  - Removes old logs (7 days)
  - Clears npm/yarn cache
  - Drops system caches

### 7. Emergency Memory Release
- **Script**: `/usr/local/bin/emergency-memory-release.sh`
- **Trigger**: When memory > 90%
- **Actions**:
  - Kills TypeScript servers (auto-restart)
  - Clears all caches
  - Frees memory immediately

## 📝 Available Commands

### Check System Status
```bash
# Check memory usage
free -h

# Check swap usage
swapon --show

# Check disk usage
df -h

# Check running processes
ps aux --sort=-%mem | head -20

# Monitor memory in real-time
watch -n 5 free -h
```

### Maintenance Commands
```bash
# Clean up system
sudo cleanup-system.sh

# Emergency memory release
sudo emergency-memory-release.sh

# Check memory monitor log
tail -f /var/log/memory-monitor.log

# Check earlyoom status
systemctl status earlyoom
```

### Manual Cache Clearing
```bash
# Clear page cache
sudo sync && sudo echo 3 > /proc/sys/vm/drop_caches

# Clear npm cache
npm cache clean --force

# Clear yarn cache
yarn cache clean
```

## 🔧 Configuration Files

### 1. Swap Configuration
```bash
# /etc/fstab
/swapfile none swap sw 0 0

# /etc/sysctl.d/99-swappiness.conf
vm.swappiness=10
vm.vfs_cache_pressure=50
```

### 2. Node.js Configuration
```bash
# /etc/profile.d/nodejs-memory.sh
export NODE_OPTIONS="--max-old-space-size=1024"
```

### 3. VS Code Server Configuration
```json
// ~/.kiro-server/data/Machine/settings.json
{
  "typescript.tsserver.maxTsServerMemory": 1024,
  "typescript.disableAutomaticTypeAcquisition": true,
  "files.watcherExclude": {
    "**/node_modules/**": true,
    "**/.git/**": true,
    "**/dist/**": true,
    "**/build/**": true,
    "**/coverage/**": true
  }
}
```

### 4. npm Configuration
```bash
# ~/.npmrc
maxsockets=5
fetch-retries=2
fetch-retry-mintimeout=10000
fetch-retry-maxtimeout=60000
```

## 🚨 Troubleshooting

### System Still Freezing?

1. **Check Memory Usage**
   ```bash
   free -h
   ps aux --sort=-%mem | head -20
   ```

2. **Check Swap Usage**
   ```bash
   swapon --show
   cat /proc/swaps
   ```

3. **Check earlyoom Logs**
   ```bash
   journalctl -u earlyoom -f
   ```

4. **Manually Kill Heavy Processes**
   ```bash
   # Find heavy processes
   ps aux --sort=-%mem | head -10
   
   # Kill specific process
   kill -9 <PID>
   ```

5. **Restart VS Code Server**
   ```bash
   # Find VS Code processes
   ps aux | grep kiro-server
   
   # Kill all VS Code processes
   pkill -f kiro-server
   
   # Reconnect from VS Code
   ```

### Memory Leak Detection

```bash
# Monitor memory over time
watch -n 10 'free -h && echo "" && ps aux --sort=-%mem | head -10'

# Check for memory leaks in Node.js
node --inspect --max-old-space-size=1024 your-script.js
```

## 📈 Performance Monitoring

### Real-time Monitoring
```bash
# Memory usage
watch -n 5 free -h

# Process monitoring
htop

# Disk I/O
iotop

# Network usage
iftop
```

### Log Monitoring
```bash
# Memory monitor log
tail -f /var/log/memory-monitor.log

# System log
journalctl -f

# earlyoom log
journalctl -u earlyoom -f
```

## 🎯 Best Practices

### Development Workflow

1. **Before Starting Work**
   ```bash
   # Check available memory
   free -h
   
   # Clean up if needed
   sudo cleanup-system.sh
   ```

2. **During Development**
   - Close unused VS Code windows
   - Limit concurrent npm/yarn operations
   - Use `npm ci` instead of `npm install` in CI/CD
   - Clear caches regularly

3. **After Heavy Operations**
   ```bash
   # Clear caches
   npm cache clean --force
   yarn cache clean
   
   # Drop system caches
   sudo sync && sudo echo 3 > /proc/sys/vm/drop_caches
   ```

### CI/CD Optimization

1. **Use npm ci instead of npm install**
   ```bash
   npm ci --prefer-offline
   ```

2. **Limit concurrent operations**
   ```bash
   npm install --maxsockets=5
   ```

3. **Clear cache before builds**
   ```bash
   npm cache clean --force
   rm -rf node_modules
   npm ci
   ```

## 🔄 Automatic Maintenance

### Cron Jobs Configured

1. **Memory Monitoring** (Every 5 minutes)
   ```bash
   */5 * * * * /usr/local/bin/monitor-memory.sh
   ```

2. **Weekly Cleanup** (Optional - add if needed)
   ```bash
   0 2 * * 0 /usr/local/bin/cleanup-system.sh
   ```

### Systemd Services

1. **earlyoom** - OOM protection
   ```bash
   systemctl status earlyoom
   systemctl restart earlyoom
   ```

## 📊 Expected Performance

### Memory Usage Targets
- **Idle**: < 1.5GB (40%)
- **Development**: 1.5-2.5GB (40-65%)
- **Heavy Load**: 2.5-3.0GB (65-80%)
- **Critical**: > 3.0GB (80%+) - earlyoom activates

### Swap Usage
- **Normal**: 0-500MB
- **High Load**: 500MB-2GB
- **Critical**: > 2GB (consider upgrading RAM)

## 🆘 Emergency Procedures

### System Completely Frozen

1. **SSH from another machine**
   ```bash
   ssh root@your-server-ip
   ```

2. **Kill heavy processes**
   ```bash
   sudo emergency-memory-release.sh
   ```

3. **Restart services**
   ```bash
   systemctl restart kiro-server
   ```

### Cannot SSH (Complete Freeze)

1. **Use DigitalOcean Console** (if on DO)
2. **Reboot server** (last resort)
   ```bash
   sudo reboot
   ```

## ✅ Verification

Run these commands to verify everything is working:

```bash
# 1. Check swap is active
swapon --show
# Expected: /swapfile 4G

# 2. Check swappiness
cat /proc/sys/vm/swappiness
# Expected: 10

# 3. Check earlyoom is running
systemctl status earlyoom
# Expected: active (running)

# 4. Check memory monitoring cron
crontab -l | grep monitor-memory
# Expected: */5 * * * * /usr/local/bin/monitor-memory.sh

# 5. Check Node.js memory limit
echo $NODE_OPTIONS
# Expected: --max-old-space-size=1024

# 6. Check available memory
free -h
# Expected: Swap: 4.0Gi
```

## 📞 Support

If issues persist:
1. Check `/var/log/memory-monitor.log`
2. Check `journalctl -u earlyoom`
3. Run `sudo cleanup-system.sh`
4. Consider upgrading to 8GB RAM if consistently hitting limits

---

**Last Updated**: 2026-02-13
**System**: Ubuntu 24.04 LTS
**RAM**: 4GB
**Swap**: 4GB
