import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/browser',fullyParallel:false,workers:1,reporter:'list',use:{baseURL:'http://127.0.0.1:4173',browserName:'chromium',headless:true},webServer:{command:'node tests/browser/server.mjs',url:'http://127.0.0.1:4173/cloud.html',reuseExistingServer:!process.env.CI,timeout:30000}});
