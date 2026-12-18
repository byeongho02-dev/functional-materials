const { defineConfig }=require('@playwright/test');
module.exports=defineConfig({
  testDir:'./tests/exam/browser',testMatch:'*.spec.cjs',timeout:45000,fullyParallel:false,workers:1,outputDir:'test-results/exam-artifacts',
  reporter:[['list'],['json',{outputFile:'test-results/exam-browser-results.json'}]],
  use:{baseURL:'http://127.0.0.1:4182',viewport:{width:1440,height:1000},
    launchOptions:{...(process.env.FAB_CHROMIUM_PATH?{executablePath:process.env.FAB_CHROMIUM_PATH}:{}),args:['--no-sandbox']},trace:'retain-on-failure'},
  webServer:{command:'node scripts/start-exam-test-server.mjs',url:'http://127.0.0.1:4182/exam/',reuseExistingServer:false,timeout:30000},
});
