const {defineConfig,devices}=require('@playwright/test');
module.exports=defineConfig({
  testDir:'./tests/exam/mobile',testMatch:'*.spec.cjs',timeout:60000,fullyParallel:false,workers:1,
  outputDir:'test-results/exam-mobile-artifacts',
  reporter:[['list'],['json',{outputFile:'test-results/exam-mobile-results.json'}]],
  use:{baseURL:'http://127.0.0.1:4182',trace:'retain-on-failure'},
  projects:[
    {name:'android-chromium',use:{...devices['Pixel 7'],browserName:'chromium',launchOptions:{...(process.env.FAB_CHROMIUM_PATH?{executablePath:process.env.FAB_CHROMIUM_PATH}:{}),args:['--no-sandbox']}}},
    {name:'iphone-webkit',use:{...devices['iPhone 13'],browserName:'webkit'}},
  ],
  webServer:{command:'node scripts/start-exam-test-server.mjs',url:'http://127.0.0.1:4182/exam/',reuseExistingServer:false,timeout:30000},
});
