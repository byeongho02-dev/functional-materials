const {defineConfig,devices}=require('@playwright/test');
module.exports=defineConfig({
 testDir:'./tests/exam/random',testMatch:'*.spec.cjs',timeout:60000,fullyParallel:false,workers:1,
 outputDir:'test-results/exam-random-artifacts',reporter:[['list'],['json',{outputFile:'test-results/exam-random-results.json'}]],
 use:{baseURL:'http://127.0.0.1:4188',trace:'retain-on-failure'},
 projects:[
  {name:'chromium-random',use:{browserName:'chromium',viewport:{width:1440,height:1000},launchOptions:{...(process.env.FAB_CHROMIUM_PATH?{executablePath:process.env.FAB_CHROMIUM_PATH}:{}),args:['--no-sandbox']}}},
  {name:'webkit-random',use:{...devices['iPhone 13'],browserName:'webkit'}},
 ],
 webServer:{command:'node scripts/start-random-exam-test-server.mjs',url:'http://127.0.0.1:4188/exam/',reuseExistingServer:false,timeout:30000},
});
