const {defineConfig,devices}=require('@playwright/test');
module.exports=defineConfig({
 testDir:'./tests/exam/registration',testMatch:'*.spec.cjs',timeout:60000,fullyParallel:false,workers:1,
 outputDir:'test-results/exam-registration-artifacts',reporter:[['list'],['json',{outputFile:'test-results/exam-registration-results.json'}]],
 use:{baseURL:'http://127.0.0.1:4187',trace:'retain-on-failure'},
 projects:[
  {name:'chromium-registration',use:{browserName:'chromium',viewport:{width:1440,height:1000},launchOptions:{...(process.env.FAB_CHROMIUM_PATH?{executablePath:process.env.FAB_CHROMIUM_PATH}:{}),args:['--no-sandbox']}}},
  {name:'webkit-registration',use:{...devices['iPhone 13'],browserName:'webkit'}},
 ],
 webServer:{command:'node scripts/start-registration-exam-test-server.mjs',url:'http://127.0.0.1:4187/exam/',reuseExistingServer:false,timeout:30000},
});
