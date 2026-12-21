// Application access for the student-facing service; the host may serve its login page publicly.
// Credentials, class scope, database and password parameters are supplied by the existing host.
export function operatingExamOptions(options={}, {entry='registration',attempts='unlimited'}={}){
  const registration=entry!=='google';
  return {...options,review:false,allowReviewRestart:false,studentAuthMode:registration?'accounts':'google',allowSelfRegistration:registration,requireSelfRegistration:registration,unlimitedAttempts:attempts!=='limited',restrictAdministrator:true};
}
