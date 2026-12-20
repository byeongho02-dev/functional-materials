const {defineConfig,devices}=require('@playwright/test');
module.exports=defineConfig({
  testDir:'./tests/exam/google',testMatch:'*.spec.cjs',timeout:45000,fullyParallel:false,workers:1,
  outputDir:'test-results/exam-google-artifacts',reporter:[['list'],['json',{outputFile:'test-results/exam-google-results.json'}]],
  use:{baseURL:'http://127.0.0.1:4186',trace:'retain-on-failure'},
  projects:[
    {name:'chromium-google',use:{browserName:'chromium',viewport:{width:1440,height:1000},launchOptions:{...(process.env.FAB_CHROMIUM_PATH?{executablePath:process.env.FAB_CHROMIUM_PATH}:{}),args:['--no-sandbox']}}},
    {name:'webkit-google',use:{...devices['iPhone 13'],browserName:'webkit'}},
  ],
  webServer:{command:'node scripts/start-google-exam-test-server.mjs',url:'http://127.0.0.1:4186/exam/',reuseExistingServer:false,timeout:30000},
});
