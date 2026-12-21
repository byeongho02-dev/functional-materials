// Application access for the student-facing service; the host may serve its login page publicly.
// Credentials, class scope, database and password parameters are supplied by the existing host.
export function operatingExamOptions(options={}){
  return {...options,review:false,allowReviewRestart:false,studentAuthMode:'google',restrictAdministrator:true};
}
