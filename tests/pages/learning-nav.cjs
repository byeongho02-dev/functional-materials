const {expect}=require('@playwright/test');
// Follow the same native disclosure path as a learner; never force hidden clicks.
async function chooseChapter(page, selector){
  const button=page.locator(selector).and(page.locator('button'));
  const picker=page.locator('#chapterPicker');
  if(!await button.isVisible() && await picker.count())await picker.locator(':scope > summary').click();
  await expect(button).toBeVisible();
  await button.click();
}
module.exports={chooseChapter};
