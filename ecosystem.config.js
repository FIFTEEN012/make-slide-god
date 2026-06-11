// PM2 process config for Hostinger VPS deployment.
// Usage: pm2 start ecosystem.config.js
module.exports = {
  apps: [
    {
      name: 'makeslidegod',
      script: 'node_modules/.bin/next',
      args: 'start',
      cwd: '/var/www/makeslidegod',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
  ],
};
