// ============================================================
// PM2 Ecosystem Config — Pakistan EMS
// Usage: pm2 start ecosystem.config.js
// ============================================================
module.exports = {
  apps: [
    {
      name: 'pakistan-ems',
      script: 'src/server.js',
      cwd: '/home/ubuntu/pakistan-ems/backend',
      instances: 'max',          // use all CPU cores
      exec_mode: 'cluster',      // load balance across cores
      watch: false,
      max_memory_restart: '500M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      error_file: '/home/ubuntu/logs/ems-error.log',
      out_file: '/home/ubuntu/logs/ems-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      restart_delay: 3000,
      max_restarts: 10,
    },
  ],
};
