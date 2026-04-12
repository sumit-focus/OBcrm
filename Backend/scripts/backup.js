#!/usr/bin/env node

/**
 * MongoDB Backup Script for Trust Education CRM
 * 
 * Usage: node scripts/backup.js [options]
 * Options:
 *   --out <directory>     Output directory for backups (default: ./backups)
 *   --compress           Compress the backup file
 *   --cleanup-days <n>   Remove backups older than n days (default: 7)
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const MONGO_URI = process.env.MONGO_URI;
const BACKUP_DIR = process.env.BACKUP_DIR || './backups';
const COMPRESS = process.argv.includes('--compress');
const CLEANUP_DAYS = parseInt(process.env.BACKUP_CLEANUP_DAYS || '7');

if (!MONGO_URI) {
  console.error('ERROR: MONGO_URI environment variable is required');
  process.exit(1);
}

// Extract database name from URI
const dbName = MONGO_URI.split('/').pop().split('?')[0];
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupFileName = `${dbName}-backup-${timestamp}`;
const backupPath = path.join(BACKUP_DIR, backupFileName);

// Create backup directory if it doesn't exist
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

console.log(`Starting backup for database: ${dbName}`);
console.log(`Backup will be saved to: ${backupPath}`);

try {
  // Build mongodump command
  let dumpCommand = `mongodump --uri="${MONGO_URI}" --out="${backupPath}"`;
  
  if (COMPRESS) {
    dumpCommand += ' --gzip';
  }
  
  console.log('Executing backup command...');
  console.log(`Command: ${dumpCommand}`);
  
  // Execute backup
  execSync(dumpCommand, { stdio: 'inherit' });
  
  console.log('✅ Backup completed successfully');
  
  // Cleanup old backups
  if (CLEANUP_DAYS > 0) {
    console.log(`Cleaning up backups older than ${CLEUPUP_DAYS} days...`);
    
    const files = fs.readdirSync(BACKUP_DIR);
    const cutoffTime = new Date(Date.now() - CLEANUP_DAYS * 24 * 60 * 60 * 1000);
    
    files.forEach((file) => {
      const filePath = path.join(BACKUP_DIR, file);
      const stats = fs.statSync(filePath);
      
      if (stats.mtime < cutoffTime) {
        fs.rmSync(filePath, { recursive: true, force: true });
        console.log(`Removed old backup: ${file}`);
      }
    });
  }
  
  console.log('✅ Backup process completed');
  
} catch (error) {
  console.error('❌ Backup failed:', error.message);
  process.exit(1);
}
